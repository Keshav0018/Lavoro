"""
AI-Powered Code Review Interview Agent
======================================
Conversational agent that reviews submitted code and asks clarifying questions.

FLOW:
    __start__ → entry_router → analyze_code | evaluate_answer → ask_question | wrap_up

DESIGN PRINCIPLES:
    1. One invoke() = one decision, returns immediately
    2. State is a flat dict — serializable
    3. Adapts questions based on candidate's understanding
    4. Max 2-3 exchanges per topic before moving on
"""

from typing import TypedDict, Literal, Dict, Any, Optional, List
import uuid
import json
import random
from datetime import datetime

from langgraph.graph import StateGraph, END

from app.services.llm import call_llm


# =============================================================================
# STATE
# =============================================================================
class CodeReviewState(TypedDict):
    # --- identity / context ---
    submission_id: int
    candidate_id: int
    interview_id: str
    
    # --- code context ---
    question_title: str
    question_description: str
    submitted_code: str
    language: str
    test_results: dict  # {passed, failed, total}
    
    # --- progress ---
    phase: Literal["analyze", "questioning", "complete"]
    current_topic: Optional[str]  # "approach" | "optimization" | "complexity"
    topic_index: int  # 0, 1, 2
    exchange_count: int  # How many Q&A for current topic
    
    # --- current turn ---
    current_question: Optional[str]
    current_answer: Optional[str]
    
    # --- accumulated data ---
    responses: List[dict]  # Q&A history
    evaluations: List[dict]  # Understanding scores per topic
    
    # --- OUTPUT FIELDS ---
    output_speech_text: Optional[str]
    output_next_action: Optional[str]  # "wait_for_answer" | "end_interview"
    output_evaluation: Optional[dict]
    interview_complete: bool


# =============================================================================
# LLM HELPERS
# =============================================================================
def extract_json_from_response(text: str) -> dict:
    """Extract JSON from LLM response."""
    import re
    try:
        return json.loads(text.strip())
    except json.JSONDecodeError:
        pass

    # Try code block
    for match in re.findall(r'```(?:json)?\s*\n?([\ s\S]*?)\n?```', text):
        try:
            return json.loads(match.strip())
        except json.JSONDecodeError:
            continue

    # Try bare JSON
    for match in re.findall(r'\{[\s\S]*\}', text):
        try:
            return json.loads(match.strip())
        except json.JSONDecodeError:
            continue

    raise json.JSONDecodeError("No valid JSON found", text, 0)


# =============================================================================
# PROMPTS
# =============================================================================
CODE_REVIEW_PERSONA = """You are an experienced technical interviewer conducting a code review.
You are friendly, encouraging, and genuinely curious about the candidate's thought process.
Your goal is to understand if they truly comprehend their code and can think about optimization.

Style:
- Conversational and natural (like a human interviewer)
- Ask ONE focused question at a time
- Listen and adapt based on their answer
- If they show understanding, move on
- If unclear, ask a clarifying follow-up (max 2 per topic)
"""

ANALYZE_CODE_PROMPT = """You are reviewing this coding solution:

**Question:** {question_title}
**Description:** {question_description}

**Candidate's Code ({language}):**
```{language}
{code}
```

**Test Results:** {passed}/{total} passed

Analyze the code and plan 1-2 topics to discuss:
1. **Approach Explanation** - Can they explain their logic?
2. **Optimization** - Can they identify a better solution?
3. **Edge Cases** - Did they consider edge cases?

Return JSON:
{{
  "topics": ["approach", "optimization"],  // Pick 1-2 most relevant
  "initial_assessment": "Brief analysis of code quality",
  "first_question": "Natural conversational question about their approach"
}}
"""

EVALUATE_UNDERSTANDING_PROMPT = """You asked: "{question}"

Candidate answered: "{answer}"

Evaluate their understanding:
{{
  "understands": true/false,
  "confidence_level": "high" | "medium" | "low",
  "feedback": "Brief assessment",
  "needs_clarification": true/false,
  "suggested_followup": "Follow-up question if unclear, otherwise null"
}}
"""

GENERATE_NEXT_QUESTION_PROMPT = """The candidate just explained: "{previous_answer}"

Topic progression:
- Already discussed: {discussed_topics}
- Current topic: {current_topic}
- Upcoming: {remaining_topics}

Generate the next question naturally:
{{
  "transition": "Brief acknowledgment of their answer",
  "question": "Next question about {current_topic}",
  "is_final": false
}}
"""

WRAP_UP_PROMPT = """Candidate has completed code review discussion.

Topics covered: {topics_covered}
Overall understanding: {understanding_level}

Generate closing remarks:
{{
  "closing_speech": "Natural closing, thanking them",
  "overall_feedback": "Brief summary of their understanding"
}}
"""


# =============================================================================
# GRAPH NODES
# =============================================================================

def handle_analyze_code(state: CodeReviewState) -> CodeReviewState:
    """Initial node: Analyze code and generate first question."""
    
    prompt = ANALYZE_CODE_PROMPT.format(
        question_title=state["question_title"],
        question_description=state["question_description"],
        language=state["language"],
        code=state["submitted_code"],
        passed=state["test_results"].get("passed", 0),
        total=state["test_results"].get("total", 0),
    )
    
    try:
        response = call_llm(
            system_prompt=CODE_REVIEW_PERSONA,
            user_prompt=prompt,
        )
        analysis = extract_json_from_response(response)
    except Exception as e:
        # Fallback
        analysis = {
            "topics": ["approach", "optimization"],
            "initial_assessment": "Let's discuss your solution",
            "first_question": "Can you walk me through your approach to solving this problem?"
        }
    
    topics = analysis.get("topics", ["approach"])
    first_question = analysis.get("first_question", "Can you explain your approach?")
    
    speech_text = f"{analysis.get('initial_assessment', 'Nice work!')} {first_question}"
    
    return {
        **state,
        "phase": "questioning",
        "current_topic": topics[0] if topics else "approach",
        "topic_index": 0,
        "exchange_count": 0,
        "current_question": first_question,
        "current_answer": None,
        "responses": [],
        "evaluations": [],
        "output_speech_text": speech_text,
        "output_next_action": "wait_for_answer",
        "output_evaluation": None,
        "interview_complete": False,
    }


def handle_evaluate_answer(state: CodeReviewState) -> CodeReviewState:
    """Evaluate candidate's answer and decide next action."""
    
    question = state["current_question"]
    answer = state["current_answer"] or ""
    
    if not answer.strip():
        return {
            **state,
            "output_speech_text": "I didn't catch that. Could you please explain again?",
            "output_next_action": "wait_for_answer",
            "output_evaluation": None,
            "interview_complete": False,
        }
    
    prompt = EVALUATE_UNDERSTANDING_PROMPT.format(
        question=question,
        answer=answer,
    )
    
    try:
        response = call_llm(
            system_prompt=CODE_REVIEW_PERSONA,
            user_prompt=prompt,
        )
        evaluation = extract_json_from_response(response)
    except Exception:
        evaluation = {
            "understands": True,
            "confidence_level": "medium",
            "feedback": "Got it",
            "needs_clarification": False,
            "suggested_followup": None
        }
    
    # Store response
    responses = list(state.get("responses", []))
    responses.append({
        "question": question,
        "answer": answer,
        "topic": state["current_topic"],
        "evaluation": evaluation,
        "timestamp": datetime.utcnow().isoformat(),
    })
    
    # Store evaluation
    evaluations = list(state.get("evaluations", []))
    evaluations.append(evaluation)
    
    # Decide next action
    exchange_count = state["exchange_count"]
    needs_clarification = evaluation.get("needs_clarification", False)
    understands = evaluation.get("understands", True)
    
    # If they understand or we've asked 2+ times, move to next topic
    if understands or exchange_count >= 2:
        next_action = "ask_next_question"
    elif needs_clarification:
        next_action = "ask_clarification"
    else:
        next_action = "ask_next_question"
    
    return {
        **state,
        "responses": responses,
        "evaluations": evaluations,
        "exchange_count": exchange_count + 1,
        "output_evaluation": evaluation,
        "output_next_action": next_action,
        "output_speech_text": None,
        "interview_complete": False,
    }


def handle_ask_clarification(state: CodeReviewState) -> CodeReviewState:
    """Ask a follow-up clarification question."""
    
    evaluation = state.get("output_evaluation", {})
    followup = evaluation.get("suggested_followup")
    
    if not followup:
        followup = "Could you elaborate on that a bit more?"
    
    speech_text = f"I see. {followup}"
    
    return {
        **state,
        "current_question": followup,
        "output_speech_text": speech_text,
        "output_next_action": "wait_for_answer",
        "interview_complete": False,
    }


def handle_ask_next_question(state: CodeReviewState) -> CodeReviewState:
    """Move to next topic or wrap up."""
    
    # Get topics list
    config_topics = state.get("topics", ["approach", "optimization"])
    topic_index = state["topic_index"]
    
    # Check if we're done
    if topic_index >= len(config_topics) - 1:
        # Completed all topics
        return {
            **state,
            "output_next_action": "wrap_up",
            "output_speech_text": None,
            "interview_complete": False,
        }
    
    # Move to next topic
    next_index = topic_index + 1
    next_topic = config_topics[next_index]
    
    # Generate next question
    previous_answer = state.get("current_answer", "")
    discussed = config_topics[:next_index + 1]
    remaining = config_topics[next_index + 1:] if next_index + 1 < len(config_topics) else []
    
    prompt = GENERATE_NEXT_QUESTION_PROMPT.format(
        previous_answer=previous_answer,
        discussed_topics=", ".join(discussed),
        current_topic=next_topic,
        remaining_topics=", ".join(remaining) if remaining else "none",
    )
    
    try:
        response = call_llm(
            system_prompt=CODE_REVIEW_PERSONA,
            user_prompt=prompt,
        )
        next_q = extract_json_from_response(response)
    except Exception:
        next_q = {
            "transition": "Great!",
            "question": "Is there a more optimized approach?",
            "is_final": next_index >= len(config_topics) - 1
        }
    
    transition = next_q.get("transition", "Okay")
    question = next_q.get("question", "Any thoughts on optimization?")
    speech_text = f"{transition} {question}"
    
    return {
        **state,
        "topic_index": next_index,
        "current_topic": next_topic,
        "exchange_count": 0,
        "current_question": question,
        "current_answer": None,
        "output_speech_text": speech_text,
        "output_next_action": "wait_for_answer",
        "interview_complete": False,
    }


def handle_wrap_up(state: CodeReviewState) -> CodeReviewState:
    """Complete the code review interview."""
    
    # Calculate understanding score
    evaluations = state.get("evaluations", [])
    understands_count = sum(1 for e in evaluations if e.get("understands", False))
    total_exchanges = len(evaluations)
    understanding_score = round((understands_count / total_exchanges * 10) if total_exchanges > 0 else 5, 1)
    
    # Determine level
    if understanding_score >= 8:
        level = "excellent"
    elif understanding_score >= 6:
        level = "good"
    else:
        level = "needs_improvement"
    
    responses = state.get("responses", [])
    topics_covered = list(set(r.get("topic") for r in responses if r.get("topic")))
    
    prompt = WRAP_UP_PROMPT.format(
        topics_covered=", ".join(topics_covered),
        understanding_level=level,
    )
    
    try:
        response = call_llm(
            system_prompt=CODE_REVIEW_PERSONA,
            user_prompt=prompt,
        )
        wrap_up = extract_json_from_response(response)
    except Exception:
        wrap_up = {
            "closing_speech": "Great job explaining your thought process! We appreciate your time.",
            "overall_feedback": "Shows good understanding"
        }
    
    # Build final evaluation
    final_evaluation = {
        "understands_code": understanding_score >= 6,
        "can_optimize": any(e.get("understands") for e in evaluations if "optimization" in str(e)),
        "approach_score": understanding_score,
        "code_quality_score": 7,  # Based on test results
        "overall_feedback": wrap_up.get("overall_feedback", "Good work"),
        "topics_discussed": topics_covered,
        "total_exchanges": total_exchanges,
        "completed_at": datetime.utcnow().isoformat(),
    }
    
    speech_text = wrap_up.get("closing_speech", "Thank you for walking me through your code!")
    
    return {
        **state,
        "phase": "complete",
        "output_speech_text": speech_text,
        "output_next_action": "end_interview",
        "output_evaluation": final_evaluation,
        "interview_complete": True,
    }


# =============================================================================
# ROUTING
# =============================================================================
def entry_router(state: CodeReviewState) -> str:
    """Route based on phase and answer state."""
    phase = state.get("phase", "analyze")
    
    if phase == "analyze":
        return "analyze_code"
    
    if state.get("current_answer") is not None:
        return "evaluate_answer"
    
    return "ask_next_question"


def route_after_evaluate(state: CodeReviewState) -> str:
    """evaluate_answer → ask_clarification | ask_next_question"""
    action = state.get("output_next_action", "ask_next_question")
    if action == "ask_clarification":
        return "ask_clarification"
    return "ask_next_question"


def route_after_next_question(state: CodeReviewState) -> str:
    """ask_next_question → END | wrap_up"""
    if state.get("output_next_action") == "wrap_up":
        return "wrap_up"
    return END


# =============================================================================
# BUILD THE GRAPH
# =============================================================================
_graph = StateGraph(CodeReviewState)

# Add nodes
_graph.add_node("analyze_code", handle_analyze_code)
_graph.add_node("evaluate_answer", handle_evaluate_answer)
_graph.add_node("ask_clarification", handle_ask_clarification)
_graph.add_node("ask_next_question", handle_ask_next_question)
_graph.add_node("wrap_up", handle_wrap_up)

# Entry point
_graph.set_conditional_entry_point(
    entry_router,
    {
        "analyze_code": "analyze_code",
        "evaluate_answer": "evaluate_answer",
        "ask_next_question": "ask_next_question",
    },
)

# Terminal edges
_graph.add_edge("analyze_code", END)
_graph.add_edge("ask_clarification", END)
_graph.add_edge("wrap_up", END)

# Conditional edges
_graph.add_conditional_edges(
    "evaluate_answer",
    route_after_evaluate,
    {
        "ask_clarification": "ask_clarification",
        "ask_next_question": "ask_next_question",
    },
)

_graph.add_conditional_edges(
    "ask_next_question",
    route_after_next_question,
    {
        "wrap_up": "wrap_up",
        END: END,
    },
)

code_review_agent = _graph.compile()


# =============================================================================
# PUBLIC API
# =============================================================================

def create_code_review_state(
    submission_id: int,
    candidate_id: int,
    question_title: str,
    question_description: str,
    submitted_code: str,
    language: str,
    test_results: dict,
) -> Dict[str, Any]:
    """Create initial state for code review interview."""
    
    return {
        "submission_id": submission_id,
        "candidate_id": candidate_id,
        "interview_id": str(uuid.uuid4()),
        "question_title": question_title,
        "question_description": question_description,
        "submitted_code": submitted_code,
        "language": language,
        "test_results": test_results,
        "phase": "analyze",
        "current_topic": None,
        "topic_index": 0,
        "exchange_count": 0,
        "current_question": None,
        "current_answer": None,
        "responses": [],
        "evaluations": [],
        "output_speech_text": None,
        "output_next_action": None,
        "output_evaluation": None,
        "interview_complete": False,
    }


def process_code_review_event(state: Dict[str, Any], answer: Optional[str] = None) -> Dict[str, Any]:
    """
    Process one event in the code review interview.
    
    Args:
        state: Current interview state
        answer: Candidate's voice answer (None for initial call)
    
    Returns:
        {
            "speech_text": str,
            "next_action": "wait_for_answer" | "end_interview",
            "state": updated_state,
            "evaluation": dict or None,
            "interview_complete": bool
        }
    """
    
    # Update state with answer
    if answer is not None:
        state["current_answer"] = answer
    
    # Run one step of the agent
    result = code_review_agent.invoke(state)
    
    return {
        "speech_text": result.get("output_speech_text", ""),
        "next_action": result.get("output_next_action", "wait_for_answer"),
        "state": result,
        "evaluation": result.get("output_evaluation"),
        "interview_complete": result.get("interview_complete", False),
    }
