"""
AI-Powered Interview System
Run this script to start an interactive interview session.
"""

from typing import TypedDict, List, Optional, Dict, Any, Literal
from typing_extensions import Annotated
from dataclasses import dataclass, field
from enum import Enum
import uuid
import json
import os
import random
import re
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# Check for API key
if not os.getenv("GROQ_API_KEY"):
    print("=" * 60)
    print("ERROR: GROQ_API_KEY not found!")
    print("=" * 60)
    print("\nPlease set your Groq API key in one of these ways:")
    print("1. Create a .env file with: GROQ_API_KEY=your_api_key_here")
    print("2. Set environment variable: export GROQ_API_KEY=your_api_key_here")
    print("\nGet your free API key at: https://console.groq.com/keys")
    print("=" * 60)
    exit(1)

from langgraph.graph import StateGraph, END, START
from langgraph.graph.message import add_messages
from langchain_core.messages import HumanMessage, AIMessage, SystemMessage
from langchain_groq import ChatGroq
from langchain_core.prompts import ChatPromptTemplate
from prompts.prompt_templates import (
    EVAL_CORRECTNESS_SYSTEM,
    EVAL_DEPTH_SYSTEM,
    EVAL_COMMUNICATION_SYSTEM,
    EVAL_JSON_INSTRUCTION,
    INTERVIEWER_PERSONA,
    ASK_QUESTION_PROMPT,
    GIVE_HINT_PROMPT,
    ASK_CLARIFICATION_PROMPT,
    ROUND_TRANSITION_PROMPT,
    INTRODUCTION_PROMPT,
)
from prompts.human_prompts import (
    INTRO_WARMUP,
    ACKNOWLEDGEMENTS,
    QUESTION_LEADIN_INITIAL,
    QUESTION_LEADIN_NEXT,
    QUESTION_TRANSITIONS,
    HINT_TEXTS,
    CLARIFICATION_TEXTS,
    ROUND_TRANSITIONS,
    ENCOURAGEMENT_PHRASES,
)


# =============================================================================
# STATE DEFINITIONS
# =============================================================================

class InterviewState(TypedDict):
    """State object that flows through the LangGraph."""

    # Conversation
    messages: Annotated[list, add_messages]
    
    # Candidate Identity
    candidate_name: str
    interview_id: str
    
    # Configuration
    config: dict

    # Interview progression
    current_round: Literal["introduction", "technical", "behavioural", "wrap_up"]
    questions_asked_in_round: int
    current_question: str
    waiting_for_response: bool
    interview_complete: bool

    # Evaluation & control
    evaluations: List[dict]
    last_answer_quality: Literal[
        "excellent", "good", "partial", "poor", "non_answer"
    ]
    follow_up_count: int
    non_answer_count: int
    original_answer: Optional[str]  # Stores first answer for combined evaluation after hint/clarification

    # Decision hint for routing
    next_action: Optional[Literal[
        "ask_question",
        "give_hint",
        "ask_for_clarification",
        "transition",
        "wrap_up"
    ]]
    wrap_up_asked: bool
    # Output
    final_report: Optional[dict]


class EvaluationState(TypedDict):
    question: str
    answer: str

    correctness: Optional[dict]
    depth: Optional[dict]
    communication: Optional[dict]

    final_result: Optional[dict]


# =============================================================================
# EVALUATION SUBGRAPH NODES
# =============================================================================

MODEL_NAME = "llama-3.3-70b-versatile"


def extract_json_from_response(response_text: str) -> dict:
    """
    Extract JSON from LLM response that may be wrapped in markdown code blocks.
    
    Args:
        response_text: Raw LLM response that may contain JSON wrapped in ```json...``` or plain JSON
    
    Returns:
        Parsed JSON as a dictionary
    
    Raises:
        json.JSONDecodeError: If no valid JSON can be extracted
    """
    # Try to parse as-is first
    try:
        return json.loads(response_text.strip())
    except json.JSONDecodeError:
        pass
    
    # Try to extract JSON from markdown code blocks
    # Match ```json ... ``` or ``` ... ```
    code_block_pattern = r'```(?:json)?\s*\n?([\s\S]*?)\n?```'
    matches = re.findall(code_block_pattern, response_text)
    
    for match in matches:
        try:
            return json.loads(match.strip())
        except json.JSONDecodeError:
            continue
    
    # Try to find JSON object pattern { ... }
    json_pattern = r'\{[\s\S]*\}'
    json_matches = re.findall(json_pattern, response_text)
    
    for match in json_matches:
        try:
            return json.loads(match.strip())
        except json.JSONDecodeError:
            continue
    
    # If nothing worked, raise an error
    raise json.JSONDecodeError("No valid JSON found in response", response_text, 0)


# Question bank with reference answers and keywords for evaluation
QUESTION_DATA = {
    "What is the difference between a list and a tuple in Python?": {
        "type": "technical",
        "reference_answers": [
            "Lists are mutable, tuples are immutable. Lists use [] while tuples use ().",
            "The main difference is mutability - lists can be modified after creation, tuples cannot."
        ],
        "keywords": ["mutable", "immutable", "modify", "list", "tuple", "brackets", "parentheses"],
        "max_marks": 10
    },
    "Explain how indexing works in a database.": {
        "type": "technical",
        "reference_answers": [
            "Database indexing creates a data structure (B-tree or hash) that speeds up data retrieval by storing sorted column values with pointers to rows.",
            "Indexes are lookup structures that help databases find data quickly without scanning the entire table."
        ],
        "keywords": ["index", "B-tree", "hash", "speed", "retrieval", "query", "pointer", "table scan"],
        "max_marks": 10
    },
    "Tell me about a time you faced a challenge at work.": {
        "type": "behavioral",
        "max_marks": 10
    },
    "How do you handle feedback?": {
        "type": "behavioral",
        "max_marks": 10
    }
}


def get_question_data(question: str, question_type: str) -> dict:
    """Get question data including reference answers and keywords."""
    # Try exact match first
    if question in QUESTION_DATA:
        return QUESTION_DATA[question]
    
    # Fuzzy match - check if question contains key words
    for q_text, data in QUESTION_DATA.items():
        if q_text.lower() in question.lower() or question.lower() in q_text.lower():
            return data
    
    # Default fallback
    if question_type == "technical":
        return {"reference_answers": [], "keywords": [], "max_marks": 10}
    else:
        return {"max_marks": 10}


def route_evaluation(state: EvaluationState) -> str:
    """Route to appropriate evaluation path based on question type."""
    question_type = state.get("question_type", "technical")
    if question_type == "behavioral":
        return "behavioral_eval"
    else:
        return "technical_eval"


def evaluate_technical(state: EvaluationState) -> dict:
    """Evaluate technical answer using LLM with reference answers."""
    question = state["question"]
    answer = state["answer"]
    question_data = get_question_data(question, "technical")
    
    llm = ChatGroq(model=MODEL_NAME, temperature=0.3)
    
    # Evaluate correctness with reference answers
    ref_answers_text = "\n".join(f"- {ref}" for ref in question_data.get("reference_answers", ["No reference available"]))
    correctness_prompt = EVAL_CORRECTNESS_SYSTEM.format(
        reference_answers=ref_answers_text,
        question=question,
        answer=answer
    )
    
    try:
        correctness_response = llm.invoke([HumanMessage(content=correctness_prompt)])
        correctness_result = extract_json_from_response(correctness_response.content)
    except Exception as e:
        print(f"[Warning] Correctness eval failed: {e}")
        correctness_result = {"score": 5, "feedback": "Evaluation unavailable"}
    
    # Evaluate depth with keywords
    keywords_text = ", ".join(question_data.get("keywords", ["general understanding"]))
    depth_prompt = EVAL_DEPTH_SYSTEM.format(
        keywords=keywords_text,
        question=question,
        answer=answer
    )
    
    try:
        depth_response = llm.invoke([HumanMessage(content=depth_prompt)])
        depth_result = extract_json_from_response(depth_response.content)
    except Exception as e:
        print(f"[Warning] Depth eval failed: {e}")
        depth_result = {"score": 5, "feedback": "Evaluation unavailable", "matched_keywords": [], "missing_keywords": []}
    
    # Calculate final score
    correctness_score = correctness_result.get("score", 5)
    depth_score = depth_result.get("score", 5)
    final_score = (correctness_score + depth_score) / 2
    
    overall_feedback = f"Correctness: {correctness_result.get('feedback', '')}. Depth: {depth_result.get('feedback', '')}"
    
    return {
        "correctness": {"score": correctness_score, "feedback": correctness_result.get("feedback", "")},
        "depth": {"score": depth_score, "feedback": depth_result.get("feedback", ""), 
                  "matched_keywords": depth_result.get("matched_keywords", []),
                  "missing_keywords": depth_result.get("missing_keywords", [])},
        "communication": None,
        "final_result": {
            "question_type": "technical",
            "correctness": {"score": correctness_score, "explanation": correctness_result.get("feedback", "")},
            "depth": {"score": depth_score, "explanation": depth_result.get("feedback", ""),
                      "matched_keywords": depth_result.get("matched_keywords", []),
                      "missing_keywords": depth_result.get("missing_keywords", [])},
            "final": {"weighted_score": round(final_score, 1), "overall_feedback": overall_feedback}
        }
    }


def evaluate_behavioral(state: EvaluationState) -> dict:
    """Evaluate behavioral answer using STAR framework via LLM."""
    from prompts.prompt_templates import EVAL_STAR_SYSTEM
    
    question = state["question"]
    answer = state["answer"]
    
    llm = ChatGroq(model=MODEL_NAME, temperature=0.3)
    
    # Evaluate using STAR framework
    star_prompt = EVAL_STAR_SYSTEM.format(question=question, answer=answer)
    
    try:
        star_response = llm.invoke([HumanMessage(content=star_prompt)])
        star_result = extract_json_from_response(star_response.content)
    except Exception as e:
        print(f"[Warning] STAR eval failed: {e}")
        star_result = {
            "situation": {"present": False, "clarity": "absent", "evidence": ""},
            "task": {"present": False, "clarity": "absent", "evidence": ""},
            "action": {"present": False, "clarity": "absent", "evidence": ""},
            "result": {"present": False, "clarity": "absent", "evidence": ""},
            "reflection": {"present": False, "clarity": "absent", "evidence": ""},
            "overall_score": 5,
            "feedback": "Evaluation unavailable"
        }
    
    # Calculate component scores
    clarity_scores = {"clear": 1.0, "partial": 0.5, "absent": 0.0}
    component_scores = {}
    strengths = []
    improvements = []
    
    for comp in ["situation", "task", "action", "result", "reflection"]:
        comp_data = star_result.get(comp, {})
        clarity = comp_data.get("clarity", "absent")
        score = clarity_scores.get(clarity, 0.0)
        component_scores[comp] = {
            "score": score,
            "clarity": clarity,
            "present": comp_data.get("present", False)
        }
        if clarity == "clear":
            strengths.append(comp.capitalize())
        elif clarity == "partial":
            improvements.append(f"{comp.capitalize()} (needs more detail)")
        else:
            improvements.append(f"{comp.capitalize()} (missing)")
    
    final_score = star_result.get("overall_score", 5)
    
    return {
        "correctness": None, "depth": None, "communication": None,
        "final_result": {
            "question_type": "behavioral",
            "star_analysis": star_result,
            "component_scores": component_scores,
            "final": {"weighted_score": final_score, "overall_feedback": star_result.get("feedback", "")},
            "strengths": strengths,
            "areas_for_improvement": improvements
        }
    }


def aggregate_results(state: EvaluationState) -> EvaluationState:
    """Finalize evaluation results."""
    return state

# =============================================================================
# BUILD EVALUATION SUBGRAPH
# =============================================================================

evaluation_graph = StateGraph(EvaluationState)

# Add evaluation nodes
evaluation_graph.add_node("technical_eval", evaluate_technical)
evaluation_graph.add_node("behavioral_eval", evaluate_behavioral)
evaluation_graph.add_node("final_result", aggregate_results)

# Entry point with conditional routing
evaluation_graph.set_conditional_entry_point(
    route_evaluation,
    {
        "technical_eval": "technical_eval",
        "behavioral_eval": "behavioral_eval"
    }
)

# Both paths converge to final_result
evaluation_graph.add_edge("technical_eval", "final_result")
evaluation_graph.add_edge("behavioral_eval", "final_result")
evaluation_graph.add_edge("final_result", END)

evaluation_subgraph = evaluation_graph.compile()


# =============================================================================
# HELPER FUNCTIONS
# =============================================================================

def generate_interviewer_response(prompt: str, temperature: float = 0.8) -> str:
    """
    Generate a natural, context-aware interviewer response using LLM.
    
    Args:
        prompt: The prompt containing context and instructions
        temperature: Higher = more creative/varied (default 0.8 for natural conversation)
    
    Returns:
        The generated interviewer response
    """
    llm = ChatGroq(model=MODEL_NAME, temperature=temperature)
    
    messages = [
        SystemMessage(content=INTERVIEWER_PERSONA),
        HumanMessage(content=prompt)
    ]
    
    try:
        response = llm.invoke(messages)
        return response.content.strip()
    except Exception as e:
        print(f"[Warning] LLM generation failed: {e}")
        # Fallback to simple response
        return "Let's continue."


# =============================================================================
# INTERVIEW GRAPH NODES
# =============================================================================

def introduction(state: InterviewState) -> InterviewState:
    """
    Introduction node:
    - If name not known: ask for name
    - If name known: greet, explain role, ask self-introduction question
    """
    # name will always be collected through intial state
    # Case 1: Name already collected → greet & ask first question
    name = state["candidate_name"]
    role = state["config"].get("role_name", "this role")

    # More natural, varied greetings
    greetings = [
        f"Great to meet you, {name}!",
        f"Nice to meet you, {name}.",
        f"Hey {name}, thanks for being here!",
        f"Pleasure to meet you, {name}.",
    ]
    
    greeting_and_question = (
        f"{random.choice(greetings)}\n\n"
        f"So, we're chatting today about the {role} position. "
        f"I'm excited to learn more about you.\n\n"
        f"{INTRO_WARMUP}"
    )

    state["messages"].append(
        AIMessage(content=greeting_and_question)
    )

    # Initialize interview metadata
    state["interview_id"] = state.get("interview_id") or str(uuid.uuid4())
    state["current_round"] = "technical"
    state["current_question"] = "Tell me about yourself"
    state["questions_asked_in_round"] = 0
    state["follow_up_count"] = 0
    state["non_answer_count"] = 0
    state["waiting_for_response"] = True
    state["next_action"] = None

    return _prompt_user(state, "You (intro): ")


def ask_question(state: InterviewState) -> InterviewState:
    """Ask the next question based on current_round."""

    questions = state["config"]["questions"]
    round_name = state["current_round"]
    index = state["questions_asked_in_round"]

    # Safety: round must exist
    if round_name not in questions:
        state["interview_complete"] = True
        state["next_action"] = "wrap_up"
        return state

    round_questions = questions[round_name]

    # Safety: no more questions in this round
    if index >= len(round_questions):
        state["next_action"] = "transition"
        return state

    # Pick next question
    question = round_questions[index]

    # Update state
    state["current_question"] = question
    state["questions_asked_in_round"] += 1
    state["waiting_for_response"] = True
    state["next_action"] = None

    # Generate question text
    if state.get("evaluations") and len(state["evaluations"]) > 0:
        # Moving to a NEW question - use simple acknowledgement, don't deeply reference previous answer
        # Pick a random acknowledgement and transition template
        ack = random.choice(ACKNOWLEDGEMENTS)
        
        # Use QUESTION_TRANSITIONS for variety
        transition_template = random.choice(QUESTION_TRANSITIONS)
        question_text = transition_template.format(ack=ack, question=question)
    else:
        # First question - no previous context
        question_text = QUESTION_LEADIN_INITIAL.format(question=question)

    state["messages"].append(
        AIMessage(content=question_text)
    )

    state["waiting_for_response"] = True
    return _prompt_user(state, "You: ")


def evaluate_answer(state: InterviewState) -> InterviewState:
    """Evaluate the candidate's answer using the evaluation subgraph."""
    question = state["current_question"]
    answer = state["messages"][-1].content

    eval_state = {
        "question": question,
        "answer": answer,
        "correctness": None,
        "depth": None,
        "communication": None,
        "final_result": None
    }

    result = evaluation_subgraph.invoke(eval_state)

    # Store structured evaluation
    state["evaluations"].append({
        "question": question,
        "answer": answer,
        "evaluation": result["final_result"]
    })

    # Store original answer in case we need hint/clarification
    # This will be used to combine with follow-up answer
    state["original_answer"] = answer

    # Use weighted score for control decisions
    score = result["final_result"]["final"]["weighted_score"]

    if score >= 7:
        state["last_answer_quality"] = "good"
        state["next_action"] = "transition"
    else:
        state["last_answer_quality"] = "partial"
        state["next_action"] = "transition"

    return state


def _prompt_user(state: InterviewState, prompt_text: str) -> InterviewState:
    """Prompt for CLI input and append to messages."""
    # Print the latest interviewer message before prompting
    if state["messages"]:
        last_msg = state["messages"][-1]
        if isinstance(last_msg, AIMessage):
            print(f"Interviewer: {last_msg.content}\n")
            state["last_prompted"] = True

    user_input = input(prompt_text).strip()
    while not user_input:
        user_input = input(prompt_text).strip()
    state["messages"].append(HumanMessage(content=user_input))
    state["waiting_for_response"] = False
    return state


def give_hint(state: InterviewState) -> InterviewState:
    """Give a single hint to help the candidate."""

    question = state["current_question"]
    answer = state["messages"][-1].content
    
    # Generate context-aware hint using LLM
    prompt = GIVE_HINT_PROMPT.format(
        question=question,
        answer=answer
    )
    
    hint_text = generate_interviewer_response(prompt, temperature=0.7)

    state["messages"].append(
        AIMessage(content=hint_text)
    )

    state["follow_up_count"] += 1
    state["waiting_for_response"] = True
    state["next_action"] = None

    return _prompt_user(state, "You (after hint): ")


def ask_for_clarification(state: InterviewState) -> InterviewState:
    """Ask candidate to clarify or go deeper."""

    question = state["current_question"]
    answer = state["messages"][-1].content
    
    # Generate context-aware clarification request using LLM
    prompt = ASK_CLARIFICATION_PROMPT.format(
        question=question,
        answer=answer
    )
    
    clarification_prompt = generate_interviewer_response(prompt, temperature=0.7)

    state["messages"].append(
        AIMessage(content=clarification_prompt)
    )

    state["follow_up_count"] += 1
    state["waiting_for_response"] = True
    state["next_action"] = None

    return _prompt_user(state, "You (clarify): ")


def re_evaluate_combined(state: InterviewState) -> InterviewState:
    """
    Re-evaluate the combined answer after hint/clarification.
    Appends the follow-up answer to the original answer and evaluates the combined response.
    This replaces the previous evaluation for the same question.
    """
    question = state["current_question"]
    original_answer = state.get("original_answer", "")
    follow_up_answer = state["messages"][-1].content
    
    # Combine original answer with follow-up answer
    combined_answer = f"{original_answer}\n\nFollow-up: {follow_up_answer}"
    
    # Determine question type based on current round
    question_type = "behavioral" if state["current_round"] == "behavioural" else "technical"
    
    eval_state = {
        "question": question,
        "answer": combined_answer,
        "question_type": question_type,
        "correctness": None,
        "depth": None,
        "communication": None,
        "final_result": None
    }
    
    result = evaluation_subgraph.invoke(eval_state)
    
    # Replace the last evaluation with the combined evaluation
    # This ensures only one score per question
    if state["evaluations"]:
        state["evaluations"][-1] = {
            "question": question,
            "answer": combined_answer,
            "original_answer": original_answer,
            "follow_up_answer": follow_up_answer,
            "evaluation": result["final_result"]
        }
    
    # Clear original answer after combining
    state["original_answer"] = None
    
    # Use weighted score for control decisions
    score = result["final_result"]["final"]["weighted_score"]
    
    if score >= 7:
        state["last_answer_quality"] = "good"
    else:
        state["last_answer_quality"] = "partial"
    
    state["next_action"] = "transition"
    
    return state


def transition_node(state: InterviewState) -> InterviewState:
    """
    Transition node:
    - Resets per-question flow
    - Checks if current round is complete
    - Moves to next round or wrap-up
    - Adds natural conversational transitions
    """

    questions = state["config"]["questions"]
    current_round = state["current_round"]

    # Reset per-question flags
    state["follow_up_count"] = 0
    state["non_answer_count"] = 0
    state["waiting_for_response"] = False
    state["current_question"] = None
    state["next_action"] = None

    # --- TECHNICAL ROUND ---
    if current_round == "technical":
        total_questions = len(questions["technical"])

        if state["questions_asked_in_round"] < total_questions:
            state["next_action"] = "ask_question"
            return state
        else:
            # Generate context-aware transition to behavioral round
            last_answer = state["evaluations"][-1]["answer"] if state.get("evaluations") else "N/A"
            
            prompt = ROUND_TRANSITION_PROMPT.format(
                current_round="Technical Questions",
                next_round="Behavioral Questions",
                last_answer=last_answer
            )
            
            transition_msg = generate_interviewer_response(prompt, temperature=0.7)
            state["messages"].append(AIMessage(content=transition_msg))
            
            state["current_round"] = "behavioural"
            state["questions_asked_in_round"] = 0
            state["next_action"] = "ask_question"
            return state

    # --- BEHAVIOURAL ROUND ---
    if current_round == "behavioural":
        total_questions = len(questions["behavioural"])

        if state["questions_asked_in_round"] < total_questions:
            state["next_action"] = "ask_question"
            return state
        else:
            # Generate context-aware transition to wrap-up
            last_answer = state["evaluations"][-1]["answer"] if state.get("evaluations") else "N/A"
            
            prompt = ROUND_TRANSITION_PROMPT.format(
                current_round="Behavioral Questions",
                next_round="Wrap-up",
                last_answer=last_answer
            )
            
            transition_msg = generate_interviewer_response(prompt, temperature=0.7)
            state["messages"].append(AIMessage(content=transition_msg))
            
            state["current_round"] = "wrap_up"
            state["interview_complete"] = True
            state["next_action"] = "wrap_up"
            return state

    # --- FALLBACK SAFETY ---
    state["interview_complete"] = True
    state["next_action"] = "wrap_up"
    return state


def wrap_up(state: InterviewState) -> InterviewState:
    """
    Wrap-up node:
    - Ask if candidate has questions
    - If answered, respond and end interview
    """

    # Case 1: Wrap-up question not yet asked
    if not state.get("wrap_up_asked", False):
        # Varied wrap-up prompts
        wrap_up_prompts = [
            "Alright, we're just about wrapped up here.\n\n"
            "Thankyou for your time. The results will be sent via email.\n\n"
            "Have a great day!",
            
            "Well, I think that covers everything on my end.\n\n"
            "Thankyou for your time. The results will be sent via email.\n\n"
            "Have a great day!",
            
            "Great, I think we've covered a lot today.\n\n"
            "Thankyou for your time. The results will be sent via email.\n\n"
            "Have a great day!",
        ]
        
        wrap_up_prompt = random.choice(wrap_up_prompts)

        state["messages"].append(
            AIMessage(content=wrap_up_prompt)
        )

        state["wrap_up_asked"] = True
        state["interview_complete"] = True
        state["waiting_for_response"] = False
        state["next_action"] = None

        return state

    # Case 2: Candidate has responded
    candidate_reply = state["messages"][-1].content.lower()

    no_question_keywords = ["no", "none", "nope", "nothing", "all good", "i'm good", "that's all"]

    if any(k in candidate_reply for k in no_question_keywords):
        # Varied closing messages when no questions
        closing_messages = [
            "Perfect! Well, thanks so much for your time today, {name}.\n\n"
            "It was really great chatting with you. "
            "We'll be in touch with next steps within the next few days.\n\n"
            "Take care!",
            
            "Sounds good! I really enjoyed our conversation today.\n\n"
            "We'll review everything and get back to you soon. "
            "Thanks again for taking the time to speak with me.\n\n"
            "Have a great rest of your day!",
            
            "Alright, awesome. Thanks for being here today, {name}.\n\n"
            "I appreciate you sharing your experiences with me. "
            "You'll hear from us shortly about next steps.\n\n"
            "All the best!",
        ]
        closing_message = random.choice(closing_messages).format(
            name=state.get("candidate_name", "")
        )
    else:
        # Varied responses when candidate asks questions
        answer_intros = [
            "That's a great question!",
            "Good question.",
            "I'm glad you asked that.",
            "Oh, absolutely—let me tell you about that.",
        ]
        
        answer_message = (
            f"{random.choice(answer_intros)}\n\n"
            "The team is really collaborative and focused on building impactful solutions. "
            "We value innovation and there's a lot of room for growth. "
            "The culture is pretty supportive—people genuinely help each other out."
        )

        closing_messages = [
            "Thanks for asking! And thanks for your time today.\n\n"
            "We'll be in touch soon with next steps. Have a great day!",
            
            "Hope that helps! Really enjoyed talking with you today.\n\n"
            "We'll get back to you shortly. Take care!",
            
            "Glad I could answer that. Thanks so much for being here today.\n\n"
            "You'll hear from us soon. All the best!",
        ]
        
        closing_message = (
            f"{answer_message}\n\n"
            f"{random.choice(closing_messages)}"
        )

    state["messages"].append(
        AIMessage(content=closing_message)
    )

    state["interview_complete"] = True
    state["waiting_for_response"] = False
    state["next_action"] = None
    
    return state


# =============================================================================
# BUILD INTERVIEW GRAPH
# =============================================================================

graph = StateGraph(InterviewState)

graph.add_node('introduction', introduction)
graph.add_node('ask_question', ask_question)
graph.add_node('evaluate_answer', evaluate_answer)
graph.add_node('give_hint', give_hint)
graph.add_node('ask_for_clarification', ask_for_clarification)
graph.add_node('re_evaluate_combined', re_evaluate_combined)
graph.add_node('transition_node', transition_node)
graph.add_node('wrap_up', wrap_up)

# Edges
graph.add_edge(START, "introduction")
graph.add_edge("introduction", "ask_question")
graph.add_edge("ask_question", "evaluate_answer")


def route_after_evaluation(state: InterviewState):
    """Route based on evaluation scores."""
    if not state["evaluations"]:
        return "transition_node"
    
    last_eval = state["evaluations"][-1]["evaluation"]
    depth_score = last_eval["depth"]["score"]
    correctness_score = last_eval["correctness"]["score"]

    if correctness_score < 2 and state["follow_up_count"] == 0:
        return "give_hint"

    if depth_score < 4 and state["follow_up_count"] == 1:
        return "ask_for_clarification"


    return "transition_node"


graph.add_conditional_edges(
    "evaluate_answer",
    route_after_evaluation,
    {
        "give_hint": "give_hint",
        "ask_for_clarification": "ask_for_clarification",
        "transition_node": "transition_node",
    },
)

graph.add_edge("give_hint", "re_evaluate_combined")
graph.add_edge("ask_for_clarification", "re_evaluate_combined")
graph.add_edge("re_evaluate_combined", "transition_node")


def route_after_transition(state: InterviewState):
    """Route after transition based on interview completion."""
    if state["interview_complete"]:
        return "wrap_up"
    return "ask_question"


graph.add_conditional_edges(
    "transition_node",
    route_after_transition,
    {
        "ask_question": "ask_question",
        "wrap_up": "wrap_up",
    },
)

graph.add_edge("wrap_up", END)

# Compile the graph
interview_graph = graph.compile()

# Save LangGraph flow as PNG
try:
    from PIL import Image
    import io
    
    # Get the graph visualization
    graph_image = interview_graph.get_graph().draw_mermaid_png()
    
    # Save to file
    with open("interview_flow.png", "wb") as f:
        f.write(graph_image)
    
    print("[OK] LangGraph flow saved as interview_flow.png")
except ImportError:
    print("[WARNING] PIL/Pillow not installed. Skipping PNG generation.")
    print("  Install with: pip install pillow")
except Exception as e:
    print(f"[WARNING] Could not generate PNG: {e}")
    print("  Continuing without PNG visualization...")


# =============================================================================
# INITIAL STATE
# =============================================================================

def create_initial_state() -> dict:
    """Create the initial interview state."""
    return {
        "messages": [
            SystemMessage(
                content=(
                    "You are an AI interviewer conducting a structured interview. "
                    "Follow the interview flow strictly and professionally."
                )
            )
        ],
        "candidate_name": "Atharva",
        "interview_id": None,
        "config": {
            "role_name": "Software Engineer",
            "questions": {
                "technical": [
                    "What is the difference between a list and a tuple in Python?",
                    "Explain how indexing works in a database."
                ],
                "behavioural": [
                    "Tell me about a time you faced a challenge at work.",
                    "How do you handle feedback?"
                ]
            }
        },
        "current_round": "introduction",
        "questions_asked_in_round": 0,
        "current_question": None,
        "waiting_for_response": False,
        "interview_complete": False,
        "evaluations": [],
        "last_answer_quality": "good",
        "follow_up_count": 0,
        "non_answer_count": 0,
        "original_answer": None,
        "next_action": None,
        "wrap_up_asked": False,
        "last_prompted": False,
        "final_report": None
    }


# =============================================================================
# MAIN EXECUTION
# =============================================================================

def run_interview():
    """Run the interactive interview session."""
    
    print("=" * 60)
    print("        AI-POWERED INTERVIEW SYSTEM")
    print("=" * 60)
    print()
    
    
    # Initialize state
    state = create_initial_state()
    
    # First run (intro will greet and ask first question)
    state = interview_graph.invoke(state)
    
    # Display the initial greeting
    for msg in state["messages"]:
        if isinstance(msg, AIMessage):
            print(f"Interviewer: {msg.content}\n")
    
    # Main interview loop
    while not state["interview_complete"]:
        try:
            print("\n[Evaluating your response...]\n")
            state["last_prompted"] = False
            state = interview_graph.invoke(state)

            # Display interviewer response only if not already printed during prompt
            if not state.get("last_prompted") and state["messages"]:
                last_msg = state["messages"][-1]
                if isinstance(last_msg, AIMessage):
                    print(f"Interviewer: {last_msg.content}\n")

        except KeyboardInterrupt:
            print("\n\nInterview interrupted.")
            break
        except Exception as e:
            print(f"\nError during interview: {e}")
            print("Continuing with next question...\n")
    
    # Interview complete
    print("=" * 60)
    print("              INTERVIEW COMPLETE")
    print("=" * 60)
    
    # Display evaluation summary
    if state["evaluations"]:
        print("=== EVALUATION SUMMARY ===")
        print("-" * 60)
        
        total_score = 0
        for i, eval_item in enumerate(state["evaluations"], 1):
            question_type = eval_item.get("question_type", "technical")
            
            print(f"\n[Q{i}] [{question_type.upper()}]: {eval_item['question']}")
            print(f"   Your Answer: {eval_item['answer'][:100]}..." if len(eval_item['answer']) > 100 else f"   Your Answer: {eval_item['answer']}")
            
            result = eval_item['evaluation']
            final = result['final']
            
            print(f"Scores:")
            
            if question_type == "technical":
                # Technical evaluation - show correctness and depth
                correctness_data = result.get('correctness', {})
                depth_data = result.get('depth', {})
                
                if correctness_data:
                    print(f"   • Correctness: {correctness_data['score']:.1f}/10")
                    print(f"     {correctness_data['explanation']}")
                
                if depth_data:
                    print(f"   • Depth: {depth_data['score']:.1f}/10")
                    print(f"     {depth_data['explanation']}")
                    
                    # Show keyword details if available
                    matched = depth_data.get('matched_keywords', [])
                    missing = depth_data.get('missing_keywords', [])
                    if matched:
                        print(f"     Matched keywords: {', '.join(matched)}")
                    if missing:
                        print(f"     Missing keywords: {', '.join(missing)}")
                
            elif question_type == "behavioral":
                # Behavioral evaluation - show STAR components
                print(f"   STAR Framework Analysis:")
                component_scores = result.get('component_scores', {})
                for component, data in component_scores.items():
                    status = "[Y]" if data['present'] else "[N]"
                    clarity = data['clarity'].capitalize()
                    print(f"     {status} {component.capitalize()}: {clarity}")
                
                if result.get('strengths'):
                    print(f"Strengths: {', '.join(result['strengths'])}")
                if result.get('areas_for_improvement'):
                    print(f"   Areas for Improvement: {', '.join(result['areas_for_improvement'])}")
            
            print(f"   >> Overall Score: {final['weighted_score']:.1f}/10")
            print(f"   Feedback: {final['overall_feedback']}")
            print("-" * 60)
            
            total_score += final['weighted_score']
        
        avg_score = total_score / len(state["evaluations"])
        print(f"\n>>> FINAL AVERAGE SCORE: {avg_score:.1f}/10")
        
        if avg_score >= 8:
            print("*** Excellent performance! ***")
        elif avg_score >= 6:
            print("Good performance!")
        elif avg_score >= 4:
            print("Room for improvement.")
        else:
            print("Keep practicing!")
    
    print("\nThank you for using the AI Interview System!")


if __name__ == "__main__":
    run_interview()
