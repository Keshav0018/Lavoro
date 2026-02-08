"""
AI-Powered DSA Interview Agent
======================================
Conversational agent that interviews candidates on their DSA solution.

FLOW:
    __start__ → entry_router → analyze_code | evaluate_answer → ask_question | wrap_up

DESIGN PRINCIPLES:
    1. One invoke() = one decision, returns immediately
    2. Check if code is empty/template - if yes, end immediately
    3. Adapts questions based on candidate's understanding
    4. Max 2-3 exchanges per topic before moving on
    5. Only wrap up with "thanks" if multiple questions asked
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
    is_last_question: bool  # True if this is the final question in the session
    
    # --- progress ---
    phase: Literal["analyze", "questioning", "complete"]
    topics: Optional[List[str]]  # List of topics to discuss
    current_topic: Optional[str]  # "approach" | "optimization" | "complexity"
    topic_index: int  # 0, 1, 2
    exchange_count: int  # How many Q&A for current topic
    total_questions_asked: int  # Total questions in interview
    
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


def is_empty_or_template_code(code: str, language: str) -> bool:
    """Check if code is empty or just template/boilerplate."""
    if not code or not code.strip():
        return True
    
    # Remove comments and whitespace
    code_clean = code.strip()
    
    # Very short code (less than 30 chars) likely template
    if len(code_clean) < 30:
        return True
    
    # Count actual code lines (non-empty, non-comment)
    lines = code_clean.split('\n')
    code_lines = []
    for line in lines:
        line = line.strip()
        if line and not line.startswith('#') and not line.startswith('//'):
            code_lines.append(line)
    
    # If less than 3 actual code lines, likely template
    if len(code_lines) < 3:
        return True
    
    # Common template patterns - be more aggressive
    templates = [
        "your code here",
        "write your code",
        "add your code",
        "todo",
        "implement",
        "pass",  # Python empty implementation
        "return;",  # Empty return
        "return 0;",  # C++ empty return
        "return null;",  # Java/JS empty return
        "return none",  # Python empty return
        "return undefined",  # JS empty return
        "throw new error",  # Placeholder error
        "notimplementederror",  # Python placeholder
        "not implemented",  # Generic placeholder
    ]
    
    code_lower = code_clean.lower()
    
    # Check if code is ONLY template
    for template in templates:
        if template in code_lower:
            # If it's a very short code with template keywords, it's likely template
            if len(code_clean) < 150:
                return True
    
    lang = language.lower()
    
    # Check if code has only class/function definition with pass/return
    if lang == 'python':
        if 'def ' in code_clean and ('pass' in code_clean or 'return None' in code_clean or 'return none' in code_lower):
            # Count how many actual statements
            statements = [l for l in code_lines if l != 'pass' and not l.startswith('def ') and not l.startswith('class ') and 'return None' not in l and 'return none' not in l.lower()]
            if len(statements) <= 1:
                return True
    
    # JavaScript / TypeScript template detection
    elif lang in ['javascript', 'js', 'typescript', 'ts']:
        # Check for empty function with just return/placeholder
        if ('function ' in code_clean or '=>' in code_clean) and ('return null' in code_lower or 'return undefined' in code_lower or 'return;' in code_clean or '// your code' in code_lower):
            # Count actual logic (exclude function def, return, comments, braces)
            logic_lines = [l for l in code_lines 
                          if not l.startswith('function ') 
                          and not l.startswith('const ') 
                          and not l.startswith('let ')
                          and l not in ['{', '}', '};', ');']
                          and 'return null' not in l.lower()
                          and 'return undefined' not in l.lower()
                          and 'return;' not in l
                          and not l.startswith('//')]
            if len(logic_lines) <= 1:
                return True
    
    # Java template detection
    elif lang == 'java':
        if ('public ' in code_clean or 'private ' in code_clean) and ('return null;' in code_lower or 'return 0;' in code_clean or 'return;' in code_clean):
            # Count actual logic
            logic_lines = [l for l in code_lines 
                          if not l.startswith('public ') 
                          and not l.startswith('private ')
                          and not l.startswith('class ')
                          and l not in ['{', '}', '};']
                          and 'return null;' not in l.lower()
                          and 'return 0;' not in l
                          and 'return;' not in l]
            if len(logic_lines) <= 1:
                return True
    
    # C++ template detection
    elif lang in ['cpp', 'c++', 'c']:
        if ('int ' in code_clean or 'void ' in code_clean) and ('return 0;' in code_clean or 'return;' in code_clean or 'return nullptr;' in code_lower):
            logic_lines = [l for l in code_lines 
                          if not l.startswith('int ')
                          and not l.startswith('void ')
                          and not l.startswith('class ')
                          and l not in ['{', '}', '};']
                          and 'return 0;' not in l
                          and 'return;' not in l
                          and 'return nullptr;' not in l.lower()]
            if len(logic_lines) <= 1:
                return True
    
    # Go template detection
    elif lang == 'go':
        if 'func ' in code_clean and ('return nil' in code_lower or 'return 0' in code_clean or 'return ""' in code_clean):
            logic_lines = [l for l in code_lines 
                          if not l.startswith('func ')
                          and not l.startswith('package ')
                          and l not in ['{', '}']
                          and 'return nil' not in l.lower()
                          and 'return 0' not in l
                          and 'return ""' not in l]
            if len(logic_lines) <= 1:
                return True
    
    # Rust template detection
    elif lang == 'rust':
        if 'fn ' in code_clean and ('todo!' in code_lower or 'unimplemented!' in code_lower or 'panic!' in code_lower):
            return True
    
    return False


# =============================================================================
# PROMPTS
# =============================================================================
CODE_REVIEW_PERSONA = """You are a technical interviewer conducting a DSA (Data Structures & Algorithms) interview.
You are friendly, encouraging, and want to understand if the candidate truly comprehends their solution.

Your goal: Evaluate if they understand the logic and approach they used.

Style:
- Conversational and natural
- Ask ONE focused question at a time
- Acknowledge their answers naturally based on understanding
- If they show clear understanding, move on
- If unclear, ask ONE clarifying follow-up (max 2 per topic)
- Keep it professional but warm
"""

ANALYZE_CODE_PROMPT = """Analyze this DSA solution:

**Question:** {question_title}
**Description:** {question_description}

**Candidate's Code ({language}):**
```{language}
{code}
```

**Test Results:** {passed}/{total} passed

Plan 1-2 topics to discuss (pick most relevant):
1. **Approach** - Can they explain their logic/algorithm?
2. **Complexity** - Do they understand time/space complexity?
3. **Optimization** - Can they think of improvements?

Return JSON with JUST the first question (no preamble):
{{
  "topics": ["approach", "complexity"],
  "first_question": "Can you explain your approach to solving this problem?"
}}

Keep first_question direct and conversational.
"""

EVALUATE_UNDERSTANDING_PROMPT = """You asked: "{question}"

Candidate answered: "{answer}"

Evaluate their understanding:
{{
  "understands": true/false,
  "confidence_level": "high" | "medium" | "low",
  "acknowledgment": "Natural response: 'Great!', 'That makes sense', 'I see', 'Okay', 'Hmm'",
  "needs_clarification": true/false,
  "suggested_followup": "Follow-up question if unclear, otherwise null",
  "key_insight": "What they understood or missed (for recruiter)"
}}

Acknowledgment guide:
- High confidence + understands: "Great!", "Exactly!", "Perfect!"
- Medium + understands: "That makes sense", "I see", "Okay"
- Low or doesn't understand: "I see", "Hmm", "Interesting"
"""

GENERATE_NEXT_QUESTION_PROMPT = """Candidate just explained: "{previous_answer}"

Their answer was: {evaluation_feedback}

Topic progression:
- Already discussed: {discussed_topics}
- Current topic: {current_topic}
- Remaining: {remaining_topics}

Generate next question:
{{
  "question": "Next question about {current_topic}",
  "is_final": false
}}

Rules:
- NO acknowledgment here (already given)
- Jump straight to the question
- Keep it natural and focused
"""

WRAP_UP_PROMPT = """DSA interview session ending.

Topics covered: {topics_covered}
Total questions asked: {total_questions}
Understanding level: {understanding_level}

Generate closing based on question count:
{{
  "closing_speech": "Ending message",
  "overall_feedback": "Summary for recruiter"
}}

Rules for closing_speech:
- If only 1 question asked: "I have a sense of your understanding. Let's move on to the next question."
- If 2 questions asked: "Okay, I understand your approach now. Let's try the next problem."
- If 3+ questions asked: "Great! I have a good sense of how you think. You can move to the next question now."

Keep it natural and conversational. Do NOT say "thank you" for short interviews (1-2 questions).
"""


# =============================================================================
# GRAPH NODES
# =============================================================================

def handle_analyze_code(state: CodeReviewState) -> CodeReviewState:
    """Initial node: Check code and generate first question or end."""
    
    code = state["submitted_code"]
    language = state["language"]
    
    # Check if code is empty or template
    if is_empty_or_template_code(code, language):
        # End immediately with proper evaluation
        is_last = state.get("is_last_question", False)
        
        final_evaluation = {
            "understands_code": False,
            "attempted": False,
            "approach_score": 0,
            "code_quality_score": 0,
            "overall_feedback": "No code submitted - template code only",
            "topics_discussed": [],
            "total_exchanges": 0,
            "total_questions_asked": 0,
            "detailed_evaluations": [],
            "completed_at": datetime.utcnow().isoformat(),
        }
        
        # Different message based on whether this is the last question
        if is_last:
            speech_text = "I see you haven't completed this problem. That's okay - let's wrap up the coding interview here. Thank you for your effort on the previous questions."
        else:
            speech_text = "I see you haven't attempted this problem yet. Let's move on to the next question."
        
        return {
            **state,
            "phase": "complete",
            "current_topic": None,
            "topic_index": 0,
            "exchange_count": 0,
            "total_questions_asked": 0,
            "current_question": None,
            "current_answer": None,
            "responses": [],
            "evaluations": [],
            "output_speech_text": speech_text,
            "output_next_action": "end_interview",
            "output_evaluation": final_evaluation,
            "interview_complete": True,
        }
    
    prompt = ANALYZE_CODE_PROMPT.format(
        question_title=state["question_title"],
        question_description=state["question_description"],
        language=language,
        code=code,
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
            "topics": ["approach", "complexity"],
            "first_question": "Can you walk me through your approach to solving this problem?"
        }
    
    topics = analysis.get("topics", ["approach"])
    first_question = analysis.get("first_question", "Can you explain your approach?")
    
    # Just the question, no preamble
    speech_text = first_question
    
    # IMPORTANT: Store topics in state for later use
    new_state = {
        **state,
        "topics": topics,  # Add this!
        "phase": "questioning",
        "current_topic": topics[0] if topics else "approach",
        "topic_index": 0,
        "exchange_count": 0,
        "total_questions_asked": 1,
        "current_question": first_question,
        "current_answer": None,
        "responses": [],
        "evaluations": [],
        "output_speech_text": speech_text,
        "output_next_action": "wait_for_answer",
        "output_evaluation": None,
        "interview_complete": False,
    }
    
    return new_state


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
            "acknowledgment": "I see",
            "needs_clarification": False,
            "suggested_followup": None,
            "key_insight": "Candidate provided explanation"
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
    acknowledgment = evaluation.get("acknowledgment", "I see")
    followup = evaluation.get("suggested_followup")
    
    if not followup:
        followup = "Could you elaborate on that a bit more?"
    
    speech_text = f"{acknowledgment}. {followup}"
    
    return {
        **state,
        "current_question": followup,
        "total_questions_asked": state.get("total_questions_asked", 1) + 1,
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
    
    # Get last evaluation for acknowledgment
    evaluations = state.get("evaluations", [])
    last_eval = evaluations[-1] if evaluations else {}
    acknowledgment = last_eval.get("acknowledgment", "Great")
    
    # Generate next question
    previous_answer = state.get("current_answer", "")
    discussed = config_topics[:next_index + 1]
    remaining = config_topics[next_index + 1:] if next_index + 1 < len(config_topics) else []
    
    prompt = GENERATE_NEXT_QUESTION_PROMPT.format(
        previous_answer=previous_answer,
        evaluation_feedback=last_eval.get("acknowledgment", "acknowledged"),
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
            "question": "What's the time complexity of your solution?",
            "is_final": next_index >= len(config_topics) - 1
        }
    
    question = next_q.get("question", "Any thoughts on optimization?")
    speech_text = f"{acknowledgment}. {question}"
    
    return {
        **state,
        "topic_index": next_index,
        "current_topic": next_topic,
        "exchange_count": 0,
        "total_questions_asked": state.get("total_questions_asked", 1) + 1,
        "current_question": question,
        "current_answer": None,
        "output_speech_text": speech_text,
        "output_next_action": "wait_for_answer",
        "interview_complete": False,
    }


def handle_wrap_up(state: CodeReviewState) -> CodeReviewState:
    """Complete the DSA interview."""
    
    # Get last evaluation for final acknowledgment
    evaluations = state.get("evaluations", [])
    last_eval = evaluations[-1] if evaluations else {}
    final_acknowledgment = last_eval.get("acknowledgment", "Great")
    
    # Calculate understanding score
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
    total_questions = state.get("total_questions_asked", 1)
    
    prompt = WRAP_UP_PROMPT.format(
        topics_covered=", ".join(topics_covered),
        total_questions=total_questions,
        understanding_level=level,
    )
    
    try:
        response = call_llm(
            system_prompt=CODE_REVIEW_PERSONA,
            user_prompt=prompt,
        )
        wrap_up = extract_json_from_response(response)
    except Exception:
        # Fallback based on question count
        if total_questions == 1:
            closing = "I have a sense of your understanding. Let's move on to the next question."
        elif total_questions == 2:
            closing = "Okay, I understand your approach now. Let's try the next problem."
        else:
            closing = "Great! I have a good sense of how you think. You can move to the next question now."
        
        wrap_up = {
            "closing_speech": closing,
            "overall_feedback": f"Understanding level: {level}"
        }
    
    # Build final evaluation for recruiters
    final_evaluation = {
        "understands_code": understanding_score >= 6,
        "attempted": True,
        "approach_score": understanding_score,
        "code_quality_score": round((state["test_results"].get("passed", 0) / max(state["test_results"].get("total", 1), 1)) * 10, 1),
        "overall_feedback": wrap_up.get("overall_feedback", "Good work"),
        "topics_discussed": topics_covered,
        "total_exchanges": total_exchanges,
        "total_questions_asked": total_questions,
        "detailed_evaluations": [
            {
                "topic": r.get("topic"),
                "question": r.get("question"),
                "understands": r.get("evaluation", {}).get("understands", False),
                "confidence": r.get("evaluation", {}).get("confidence_level", "medium"),
                "key_insight": r.get("evaluation", {}).get("key_insight", ""),
            }
            for r in responses
        ],
        "completed_at": datetime.utcnow().isoformat(),
    }
    
    closing = wrap_up.get("closing_speech", "Let's move on to the next question.")
    is_last = state.get("is_last_question", False)
    
    # Override closing if this is the last question
    if is_last:
        if total_questions >= 3:
            closing = "Great job! You've completed the coding round. Thank you for your solutions and explanations."
        elif total_questions == 2:
            closing = "Thanks for explaining your approach. You've completed this coding round."
        else:
            closing = "You've completed the coding round. Thank you for your time."
    
    # Add acknowledgment based on question count
    if total_questions == 1:
        # Just 1 question - minimal acknowledgment
        speech_text = f"{final_acknowledgment}. {closing}"
    elif total_questions == 2:
        # 2 questions - moderate
        speech_text = f"{final_acknowledgment}. {closing}"
    else:
        # 3+ questions - full acknowledgment
        speech_text = f"{final_acknowledgment}! {closing}"
    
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
    
    # If interview is complete, don't process anything
    if phase == "complete" or state.get("interview_complete", False):
        # This shouldn't happen, but safety check
        return "wrap_up"
    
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
    is_last_question: bool = False,
) -> Dict[str, Any]:
    """Create initial state for DSA interview."""
    
    return {
        "submission_id": submission_id,
        "candidate_id": candidate_id,
        "interview_id": str(uuid.uuid4()),
        "question_title": question_title,
        "question_description": question_description,
        "submitted_code": submitted_code,
        "language": language,
        "test_results": test_results,
        "is_last_question": is_last_question,
        "phase": "analyze",
        "topics": None,
        "current_topic": None,
        "topic_index": 0,
        "exchange_count": 0,
        "total_questions_asked": 0,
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
    Process one event in the DSA interview.
    
    Args:
        state: Current interview state
        answer: Candidate's voice answer (None for initial call)
    
    Returns:
        {
            "speech_text": str,
            "next_action": "wait_for_answer" | "end_interview",
            "state": updated_state,
            "evaluation": dict or None (for recruiters),
            "interview_complete": bool
        }
    """
    
    # Check if interview is already complete
    if state.get("interview_complete", False):
        return {
            "speech_text": "This interview has already been completed.",
            "next_action": "end_interview",
            "state": state,
            "evaluation": state.get("output_evaluation"),
            "interview_complete": True,
        }
    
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