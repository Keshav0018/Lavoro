"""
AI-Powered Interview System v2
==============================
Event-driven, graph-based interview agent using LangGraph.

FLOW (BASED ON DIAGRAM):
    __start__ → entry_router → introduction | evaluate | next_question
    
    evaluate → route_after_evaluate → give_hint | ask_clarification | next_question
    
    next_question → route_after_next_question → wrap_up | __end__
    
    introduction, give_hint, ask_clarification, wrap_up → __end__

DESIGN PRINCIPLES:
    1. One invoke() = one decision, returns immediately
    2. No loops, no input(), no blocking
    3. State is a flat dict — Redis-serialisable
    4. Questions + metadata come from config dict
    5. Prompts live in the prompts/ package
"""

from typing import TypedDict, List, Optional, Literal, Dict, Any
import uuid
import json
import random
import re
import os
import logging
from datetime import datetime

from dotenv import load_dotenv
load_dotenv()

from langgraph.graph import StateGraph, END

from app.services.llm import call_llm

# ---------------------------------------------------------------------------
# Prompt imports from prompts/ package
# ---------------------------------------------------------------------------
from app.services.ai_interview.prompts.prompt_templates import (
    EVAL_CORRECTNESS_SYSTEM,
    EVAL_DEPTH_SYSTEM,
    EVAL_STAR_SYSTEM,
    INTERVIEWER_PERSONA,
    GIVE_HINT_PROMPT,
    ASK_CLARIFICATION_PROMPT,
    ASK_QUESTION_PROMPT,
    FIRST_QUESTION_AFTER_INTRO_PROMPT,
    ROUND_TRANSITION_PROMPT,
)
from app.services.ai_interview.prompts.human_prompts import (
    ACKNOWLEDGEMENTS,
    QUESTION_TRANSITIONS,
    SKIP_QUESTION_TRANSITIONS,
    ROUND_TRANSITIONS,
    ENCOURAGEMENT_PHRASES,
    GRACEFUL_SKIP_PHRASES,
    STUCK_INDICATORS,
    MINIMAL_STUCK_RESPONSES,
    VALIDATION_BEFORE_HINT,
    CONFIDENCE_CLOSURES,
    NEUTRAL_ACKNOWLEDGEMENTS,
)

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------
# The two round keys, in order
ROUND_ORDER: List[str] = ["technical", "behavioral"]


# =============================================================================
# STATE
# =============================================================================
class InterviewState(TypedDict):
    # --- identity / config ---
    interview_id: str
    candidate_name: str
    job_title: str
    config: dict  # full questions config
    candidate_projects: List[str]  # projects from candidate's resume

    # --- progress pointers ---
    phase: Literal["intro", "questioning", "wrap_up"]
    current_round: str  # "technical" | "behavioral"
    question_index: int  # index within current round
    follow_up_count: int  # 0 or 1 — resets per question
    
    # --- question counts ---
    technical_count: int
    behavioral_count: int
    total_questions: int

    # --- current turn data ---
    current_question: Optional[str]
    current_answer: Optional[str]
    original_answer: Optional[str]  # saved before hint/clarification

    # --- accumulated results ---
    evaluations: List[dict]
    responses: List[dict]
    last_score: Optional[float]

    # --- OUTPUT FIELDS (populated by nodes) ---
    output_speech_text: Optional[str]
    output_next_question: Optional[str]
    output_evaluation: Optional[dict]
    output_next_action: Optional[str]  # "wait_for_answer" | "wait_for_acknowledgment" | "end_interview"
    output_final_report: Optional[dict]
    interview_complete: bool


# =============================================================================
# LLM HELPERS
# =============================================================================
def extract_json_from_response(text: str) -> dict:
    """
    Try multiple strategies to extract JSON:
      1. Whole text is JSON
      2. Pull JSON from ```json ... ``` code block
      3. Pull first {...} blob from text
    """
    # 1 - raw
    try:
        return json.loads(text.strip())
    except json.JSONDecodeError:
        pass

    # 2 - fenced code block
    for match in re.findall(r'```(?:json)?\s*\n?([\s\S]*?)\n?```', text):
        try:
            return json.loads(match.strip())
        except json.JSONDecodeError:
            continue

    # 3 - bare JSON object
    for match in re.findall(r'\{[\s\S]*\}', text):
        try:
            return json.loads(match.strip())
        except json.JSONDecodeError:
            continue

    raise json.JSONDecodeError("No valid JSON found", text, 0)


def generate_llm_response(prompt: str, temperature: float = 0.7) -> str:
    """Single-shot generation with the interviewer persona as system msg."""
    try:
        response = call_llm(
            system_prompt=INTERVIEWER_PERSONA,
            user_prompt=prompt,
        )
        return response.strip() if response else "Let's continue with the next part."
    except Exception as e:
        logger.warning(f"LLM generation failed: {e}")
        return "Let's continue with the next part."


# =============================================================================
# EVALUATION FUNCTIONS
# =============================================================================
def _evaluate_technical(question: str, answer: str, question_meta: dict) -> dict:
    """
    Evaluate a technical answer using correctness and depth metrics.
    """
    # --- correctness ---
    ref_answers = question_meta.get("reference_answers", [])
    ref_text = "\n".join(f"- {r}" for r in ref_answers) if ref_answers else "No reference provided"
    
    try:
        raw = call_llm(
            system_prompt="You are an interview evaluator. Return valid JSON only.",
            user_prompt=EVAL_CORRECTNESS_SYSTEM.format(
                reference_answers=ref_text,
                question=question,
                answer=answer,
            )
        )
        correctness = extract_json_from_response(raw)
    except Exception:
        correctness = {"score": 5, "feedback": "Evaluation unavailable"}

    # --- depth ---
    keywords = question_meta.get("keywords", ["general understanding"])
    kw_text = ", ".join(keywords)
    
    try:
        raw = call_llm(
            system_prompt="You are an interview evaluator. Return valid JSON only.",
            user_prompt=EVAL_DEPTH_SYSTEM.format(
                keywords=kw_text,
                question=question,
                answer=answer,
            )
        )
        depth = extract_json_from_response(raw)
    except Exception:
        depth = {"score": 5, "feedback": "Evaluation unavailable", "matched_keywords": [], "missing_keywords": []}

    c_score = correctness.get("score", 5)
    d_score = depth.get("score", 5)
    final_score = round((c_score + d_score) / 2, 1)

    return {
        "question_type": "technical",
        "correctness": {"score": c_score, "feedback": correctness.get("feedback", "")},
        "depth": {"score": d_score, "feedback": depth.get("feedback", "")},
        "final_score": final_score,
        "score": final_score,  # For compatibility
        "keywords_matched": depth.get("matched_keywords", []),
        "overall_feedback": (
            f"Correctness: {correctness.get('feedback', '')}. "
            f"Depth: {depth.get('feedback', '')}."
        ),
        "feedback": correctness.get("feedback", "Answer recorded."),
        "needs_clarification": final_score < 5,
        "clarification_prompt": None,
    }


def _evaluate_behavioral(question: str, answer: str) -> dict:
    """STAR-based evaluation for behavioral questions."""
    try:
        raw = call_llm(
            system_prompt="You are an interview evaluator. Return valid JSON only.",
            user_prompt=EVAL_STAR_SYSTEM.format(
                question=question,
                answer=answer,
            )
        )
        star = extract_json_from_response(raw)
    except Exception:
        star = {"overall_score": 5, "feedback": "Evaluation unavailable"}

    final_score = star.get("overall_score", 5)
    
    return {
        "question_type": "behavioral",
        "star_analysis": star,
        "final_score": final_score,
        "score": final_score,  # For compatibility
        "overall_feedback": star.get("feedback", ""),
        "feedback": star.get("feedback", "Answer recorded."),
        "keywords_matched": [],
        "needs_clarification": final_score < 5,
        "clarification_prompt": None,
    }


# =============================================================================
# HELPER FUNCTIONS
# =============================================================================
def _get_question_at(config: dict, round_name: str, index: int) -> Optional[dict]:
    """
    Get question object from config at specified round and index.
    Handles both list of dicts and list of strings formats.
    """
    questions_list = config.get("questions", {}).get(round_name, [])
    if index < 0 or index >= len(questions_list):
        return None

    item = questions_list[index]
    if isinstance(item, str):
        return {"question": item, "reference_answers": [], "keywords": []}
    return item


def _round_length(config: dict, round_name: str) -> int:
    """Get number of questions in a round."""
    return len(config.get("questions", {}).get(round_name, []))


def _is_candidate_stuck(answer: str) -> bool:
    """
    Check if candidate's answer indicates they're stuck.
    """
    if not answer:
        return False
    answer_lower = answer.lower().strip()

    # Check for phrase indicators
    if any(indicator in answer_lower for indicator in STUCK_INDICATORS):
        return True

    # Check for minimal responses
    if answer_lower in MINIMAL_STUCK_RESPONSES:
        return True

    # Check for very short negative responses
    if len(answer_lower) < 15 and answer_lower.startswith("no "):
        return True

    return False


# =============================================================================
# GRAPH NODES
# =============================================================================

def handle_introduction(state: InterviewState) -> InterviewState:
    """
    Generate intro speech. Sets phase to "questioning" and prepares for first question.
    """
    name = state["candidate_name"]
    job_title = state["job_title"]
    total_qs = state["total_questions"]
    tech_count = state["technical_count"]
    beh_count = state["behavioral_count"]

    greeting = random.choice([
        f"Hi {name}, great to meet you!",
        f"Hello {name}, nice to have you here today.",
        f"Hey {name}, welcome!",
    ])

    intro_text = (
        f"{greeting} I'm excited to chat with you about the {job_title} role. "
        f"We'll go through {total_qs} questions — {tech_count} technical and {beh_count} situational. "
        f"Take your time to think before answering. "
        f"When you're ready to begin, just say 'I'm ready' or tell me a bit about yourself."
    )

    return {
        **state,
        "phase": "questioning",
        "current_round": ROUND_ORDER[0],  # "technical"
        "question_index": 0,
        "current_question": None,
        "follow_up_count": 0,
        "current_answer": None,
        "original_answer": None,
        # outputs
        "output_speech_text": intro_text,
        "output_next_question": None,
        "output_evaluation": None,
        "output_next_action": "wait_for_acknowledgment",
        "output_final_report": None,
        "interview_complete": False,
    }


def handle_evaluate(state: InterviewState) -> InterviewState:
    """
    Evaluate current_answer. Decides: give_hint | ask_clarification | next_question
    """
    question = state["current_question"]
    answer = state["current_answer"] or ""
    follow_up = state["follow_up_count"]
    current_round = state["current_round"]

    # Self-intro reply: no scoring, proceed to first question
    if question is None:
        return {
            **state,
            "output_evaluation": None,
            "output_next_action": "next_question",
            "output_speech_text": None,
            "output_next_question": None,
            "output_final_report": None,
            "interview_complete": False,
        }

    # Combine answers if this is a follow-up
    combined_answer = answer
    if follow_up > 0 and state.get("original_answer"):
        combined_answer = f"{state['original_answer']}\n\nFollow-up: {answer}"

    # Run evaluation
    if current_round == "behavioral":
        evaluation = _evaluate_behavioral(question, combined_answer)
    else:
        q_obj = _get_question_at(state["config"], current_round, state["question_index"])
        evaluation = _evaluate_technical(question, combined_answer, q_obj or {})

    score = evaluation["final_score"]

    # Decide next action
    raw_answer = state["current_answer"] or ""
    is_stuck = _is_candidate_stuck(raw_answer)

    # After follow-up or if stuck, always move on
    if follow_up > 0 or is_stuck:
        next_action = "next_question"
    elif score < 3:
        next_action = "give_hint"
    elif score < 5:
        next_action = "ask_clarification"
    else:
        next_action = "next_question"

    # Persist evaluation
    evaluations = list(state.get("evaluations") or [])
    evaluations.append({
        "question": question,
        "answer": combined_answer,
        "evaluation": evaluation,
        "round": current_round,
    })

    # Save response for report
    responses = list(state.get("responses") or [])
    responses.append({
        "question": question,
        "answer": combined_answer,
        "evaluation": evaluation,
        "round": current_round,
        "answered_at": datetime.utcnow().isoformat(),
    })

    return {
        **state,
        "evaluations": evaluations,
        "responses": responses,
        "last_score": score,
        "original_answer": combined_answer if next_action in ("give_hint", "ask_clarification") else None,
        "output_speech_text": None,
        "output_next_question": None,
        "output_evaluation": evaluation,
        "output_next_action": next_action,
        "output_final_report": None,
        "interview_complete": False,
    }


def handle_give_hint(state: InterviewState) -> InterviewState:
    """Generate a helpful hint for the candidate using their actual projects."""
    # Add validation before hint (human principle)
    validation = random.choice(VALIDATION_BEFORE_HINT)
    
    # Format projects list for the prompt
    projects = state.get("candidate_projects", [])
    projects_text = ", ".join(projects) if projects else "No specific projects available"
    
    prompt = GIVE_HINT_PROMPT.format(
        question=state["current_question"],
        answer=state["current_answer"] or "",
        candidate_projects=projects_text,
    )
    hint_text = generate_llm_response(prompt)

    return {
        **state,
        "follow_up_count": state["follow_up_count"] + 1,
        "output_speech_text": f"{validation} {hint_text}",
        "output_next_question": None,
        "output_evaluation": state.get("output_evaluation"),
        "output_next_action": "wait_for_answer",
        "output_final_report": None,
        "interview_complete": False,
    }


def handle_ask_clarification(state: InterviewState) -> InterviewState:
    """Ask the candidate to elaborate using their actual projects."""
    # Format projects list for the prompt
    projects = state.get("candidate_projects", [])
    projects_text = ", ".join(projects) if projects else "No specific projects available"
    
    prompt = ASK_CLARIFICATION_PROMPT.format(
        question=state["current_question"],
        answer=state["current_answer"] or "",
        candidate_projects=projects_text,
    )
    clarification_text = generate_llm_response(prompt)

    return {
        **state,
        "follow_up_count": state["follow_up_count"] + 1,
        "output_speech_text": clarification_text,
        "output_next_question": None,
        "output_evaluation": state.get("output_evaluation"),
        "output_next_action": "wait_for_answer",
        "output_final_report": None,
        "interview_complete": False,
    }


def handle_next_question(state: InterviewState) -> InterviewState:
    """
    Advance to next question. Handles round transitions and wrap-up trigger.
    
    CRITICAL: When candidate is stuck (is_skipping=True), we IMMEDIATELY use
    GRACEFUL_SKIP_PHRASES + SKIP_QUESTION_TRANSITIONS without any positive
    acknowledgements or LLM-generated transitions.
    """
    config = state["config"]
    current_round = state["current_round"]
    idx = state["question_index"]

    # Advance pointer if we answered a question (not intro)
    if state["current_question"] is not None:
        idx += 1

    round_idx = ROUND_ORDER.index(current_round) if current_round in ROUND_ORDER else 0
    transition_prefix = ""

    # Check if current round is exhausted
    if idx >= _round_length(config, current_round):
        round_idx += 1
        if round_idx >= len(ROUND_ORDER):
            # All rounds done - trigger wrap_up
            return {
                **state,
                "output_speech_text": None,
                "output_next_question": None,
                "output_evaluation": state.get("output_evaluation"),
                "output_next_action": "wrap_up",
                "output_final_report": None,
                "interview_complete": False,
            }

        # Transition to next round
        current_round = ROUND_ORDER[round_idx]
        idx = 0

        # Get transition phrase
        transitions = ROUND_TRANSITIONS.get("technical_to_behavioral", [
            "Alright, great work on the technical side. Let's shift gears now."
        ])
        transition_prefix = random.choice(transitions) + " "

    # Get next question
    q_obj = _get_question_at(config, current_round, idx)
    if q_obj is None:
        # Safety: wrap up
        return {
            **state,
            "output_speech_text": None,
            "output_next_question": None,
            "output_evaluation": state.get("output_evaluation"),
            "output_next_action": "wrap_up",
            "output_final_report": None,
            "interview_complete": False,
        }

    next_question_text = q_obj["question"]
    prev_question = state.get("current_question", "")
    prev_answer = state.get("current_answer", "")

    # Determine transition type
    is_first_question = prev_question is None or prev_question == ""
    is_skipping = prev_answer and _is_candidate_stuck(prev_answer)
    is_round_transition = bool(transition_prefix)
    last_score = state.get("last_score", 5)

    # =========================================================================
    # HARD GUARD: If candidate is SKIPPING, use graceful skip IMMEDIATELY
    # DO NOT generate acknowledgements, confidence closures, or LLM transitions
    # =========================================================================
    if is_skipping and not is_first_question and not is_round_transition:
        # Graceful skip - no positive acknowledgement, no LLM call
        graceful_skip = random.choice(GRACEFUL_SKIP_PHRASES) + " "
        template = random.choice(SKIP_QUESTION_TRANSITIONS)
        speech_text = graceful_skip + template.format(question=next_question_text)

    elif is_first_question and prev_answer:
        # First question after self-intro
        prompt = FIRST_QUESTION_AFTER_INTRO_PROMPT.format(
            self_intro=prev_answer,
            first_question=next_question_text,
        )
        speech_text = generate_llm_response(prompt)

    elif is_round_transition:
        # Round transition - check if was stuck for appropriate tone
        from_round = ROUND_ORDER[ROUND_ORDER.index(current_round) - 1] if ROUND_ORDER.index(current_round) > 0 else "technical"
        prompt = ROUND_TRANSITION_PROMPT.format(
            current_round=from_round,
            next_round=current_round,
            last_answer=prev_answer or "(no answer)",
            was_stuck=str(is_skipping),
        )
        transition_speech = generate_llm_response(prompt)
        speech_text = transition_speech + " " + next_question_text

    elif prev_question and prev_answer:
        # Normal transition with context-aware acknowledgement
        # =========================================================================
        # CONFIDENCE_CLOSURES: ONLY when score >= 7 AND NOT skipping
        # NEUTRAL_ACKNOWLEDGEMENTS: For low-score or vague answers
        # =========================================================================
        if last_score and last_score >= 7 and not is_skipping:
            # Good answer - use confidence closure
            closure = random.choice(CONFIDENCE_CLOSURES) + " "
        elif last_score and last_score < 5:
            # Weak answer - use neutral acknowledgement (no praise)
            closure = random.choice(NEUTRAL_ACKNOWLEDGEMENTS) + " "
        else:
            # Medium answer - no special closure
            closure = ""
            
        prompt = ASK_QUESTION_PROMPT.format(
            previous_question=prev_question,
            previous_answer=prev_answer,
            next_question=next_question_text,
        )
        transition = generate_llm_response(prompt)
        speech_text = closure + transition if closure else transition

    else:
        # Fallback
        ack = random.choice(ACKNOWLEDGEMENTS)
        speech_text = f"{ack} Here's the next one: {next_question_text}"

    # Calculate question number for display
    tech_count = state["technical_count"]
    if current_round == "technical":
        question_num = idx + 1
    else:
        question_num = tech_count + idx + 1

    return {
        **state,
        "current_round": current_round,
        "question_index": idx,
        "current_question": next_question_text,
        "follow_up_count": 0,
        "original_answer": None,
        "current_answer": None,
        "output_speech_text": speech_text,
        "output_next_question": next_question_text,
        "output_evaluation": state.get("output_evaluation"),
        "output_next_action": "wait_for_answer",
        "output_final_report": None,
        "interview_complete": False,
    }



def handle_wrap_up(state: InterviewState) -> InterviewState:
    """Close the interview and produce final report."""
    name = state["candidate_name"]

    closing_line = random.choice(
        ROUND_TRANSITIONS.get("behavioral_to_wrapup", [
            "I think we've covered a lot of ground today."
        ])
    )

    wrap_up_speech = (
        f"{closing_line} Thank you so much for your time, {name}. "
        f"We'll review your responses and be in touch with the results soon. Have a great day!"
    )

    # Build report
    responses = list(state.get("responses") or [])
    evaluations = list(state.get("evaluations") or [])
    
    total_score = 0
    max_score = 0
    tech_score = 0
    tech_max = 0
    beh_score = 0
    beh_max = 0

    for response in responses:
        eval_data = response.get("evaluation", {})
        score = eval_data.get("final_score", eval_data.get("score", 5))
        total_score += score
        max_score += 10

        if response.get("round") == "technical":
            tech_score += score
            tech_max += 10
        else:
            beh_score += score
            beh_max += 10

    avg_score = round(total_score / len(responses), 1) if responses else 0.0
    percentage = round((total_score / max_score * 100) if max_score > 0 else 0, 1)

    if avg_score >= 8:
        performance = "excellent"
    elif avg_score >= 6:
        performance = "good"
    elif avg_score >= 4:
        performance = "average"
    else:
        performance = "needs_improvement"

    final_report = {
        "interview_id": state["interview_id"],
        "candidate_name": name,
        "total_questions": len(responses),
        "questions_answered": len(responses),
        "average_score": avg_score,
        "total_score": total_score,
        "max_score": max_score,
        "percentage": percentage,
        "technical_score": tech_score,
        "technical_max": tech_max,
        "behavioral_score": beh_score,
        "behavioral_max": beh_max,
        "performance_level": performance,
        "evaluations": evaluations,
        "responses": responses,
        "completed_at": datetime.utcnow().isoformat(),
    }

    return {
        **state,
        "phase": "wrap_up",
        "current_question": None,
        "output_speech_text": wrap_up_speech,
        "output_next_question": None,
        "output_evaluation": None,
        "output_next_action": "end_interview",
        "output_final_report": final_report,
        "interview_complete": True,
    }


# =============================================================================
# ROUTING FUNCTIONS
# =============================================================================
def entry_router(state: InterviewState) -> str:
    """
    Conditional entry point. Reads state, returns node name.
    """
    if state.get("phase") == "intro":
        return "introduction"

    if state.get("current_answer") is not None:
        return "evaluate"

    return "next_question"


def route_after_evaluate(state: dict) -> str:
    """evaluate → hint | clarification | next_question"""
    action = state.get("output_next_action", "next_question")
    if action == "give_hint":
        return "give_hint"
    if action == "ask_clarification":
        return "ask_clarification"
    return "next_question"


def route_after_next_question(state: dict) -> str:
    """next_question → END (normal) | wrap_up (all done)"""
    if state.get("output_next_action") == "wrap_up":
        return "wrap_up"
    return END


# =============================================================================
# BUILD THE GRAPH
# =============================================================================
_graph = StateGraph(InterviewState)

# --- nodes ---
_graph.add_node("introduction", handle_introduction)
_graph.add_node("evaluate", handle_evaluate)
_graph.add_node("give_hint", handle_give_hint)
_graph.add_node("ask_clarification", handle_ask_clarification)
_graph.add_node("next_question", handle_next_question)
_graph.add_node("wrap_up", handle_wrap_up)

# --- entry ---
_graph.set_conditional_entry_point(
    entry_router,
    {
        "introduction": "introduction",
        "evaluate": "evaluate",
        "next_question": "next_question",
    },
)

# --- terminal edges ---
_graph.add_edge("introduction", END)
_graph.add_edge("give_hint", END)
_graph.add_edge("ask_clarification", END)
_graph.add_edge("wrap_up", END)

# --- conditional edges ---
_graph.add_conditional_edges(
    "evaluate",
    route_after_evaluate,
    {
        "give_hint": "give_hint",
        "ask_clarification": "ask_clarification",
        "next_question": "next_question",
    },
)

_graph.add_conditional_edges(
    "next_question",
    route_after_next_question,
    {
        "wrap_up": "wrap_up",
        END: END,
    },
)

interview_agent = _graph.compile()


# =============================================================================
# PUBLIC API (Compatible with existing endpoints)
# =============================================================================

def create_initial_state(
    candidate_name: str,
    job_title: str,
    config: Dict[str, Any],
    candidate_projects: List[str] = None
) -> Dict[str, Any]:
    """
    Create the initial interview state from questions config.
    
    Args:
        candidate_name: Name of the candidate
        job_title: Job title for the position
        config: Questions configuration dict
        candidate_projects: List of project names from candidate's resume
    
    Config format expected:
        {
            "question_text": {
                "type": "technical" | "behavioral",
                "reference_answers": [...],
                "keywords": [...],
                "max_marks": 10
            },
            ...
        }
    
    This is converted to the internal format:
        {
            "questions": {
                "technical": [...],
                "behavioral": [...]
            }
        }
    """
    interview_id = str(uuid.uuid4())

    # Convert config dict to structured questions format
    technical_questions = []
    behavioral_questions = []

    for question_text, question_data in config.items():
        if isinstance(question_data, dict):
            question_entry = {
                "question": question_text,
                "reference_answers": question_data.get("reference_answers", []),
                "keywords": question_data.get("keywords", []),
                "max_marks": question_data.get("max_marks", 10),
            }

            if question_data.get("type") == "behavioral":
                behavioral_questions.append(question_entry)
            else:
                technical_questions.append(question_entry)

    # Build internal config format
    internal_config = {
        "role_name": job_title,
        "questions": {
            "technical": technical_questions,
            "behavioral": behavioral_questions,
        }
    }

    state = InterviewState(
        interview_id=interview_id,
        candidate_name=candidate_name,
        job_title=job_title,
        config=internal_config,
        candidate_projects=candidate_projects or [],
        phase="intro",
        current_round=ROUND_ORDER[0],
        question_index=0,
        follow_up_count=0,
        technical_count=len(technical_questions),
        behavioral_count=len(behavioral_questions),
        total_questions=len(technical_questions) + len(behavioral_questions),
        current_question=None,
        current_answer=None,
        original_answer=None,
        evaluations=[],
        responses=[],
        last_score=None,
        output_speech_text=None,
        output_next_question=None,
        output_evaluation=None,
        output_next_action=None,
        output_final_report=None,
        interview_complete=False,
    )

    logger.info(f"Created interview state: {interview_id} with {state['total_questions']} questions, projects: {candidate_projects}")
    return dict(state)


def process_event(state: Dict[str, Any], answer: Optional[str] = None) -> Dict[str, Any]:
    """
    Main entry point for processing interview events.
    
    Call pattern:
        1. First call:  process_event(state)              → intro speech
        2. Subsequent:  process_event(state, answer="…")  → eval + next speech
    
    Returns:
        {
            "state": updated state dict,
            "speech_text": text to speak to candidate,
            "next_question": question text or None,
            "next_action": "wait_for_acknowledgment" | "wait_for_answer" | "end_interview",
            "evaluation": evaluation dict or None,
            "final_report": report dict or None,
            "interview_complete": bool,
            
            # Additional fields for API compatibility
            "current_round": str,
            "current_question_index": int,
        }
    """
    # Inject the answer
    state["current_answer"] = answer if answer else None
    
    # Clear previous outputs
    state["output_speech_text"] = None
    state["output_next_question"] = None
    state["output_evaluation"] = None
    state["output_next_action"] = None
    state["output_final_report"] = None

    # Run the graph
    result_state = interview_agent.invoke(state)

    # Calculate current question index for API response
    tech_count = result_state.get("technical_count", 0)
    current_round = result_state.get("current_round", "technical")
    question_index = result_state.get("question_index", 0)
    
    if current_round == "technical":
        current_question_index = question_index
    else:
        current_question_index = tech_count + question_index

    return {
        "state": result_state,
        "speech_text": result_state.get("output_speech_text"),
        "next_question": result_state.get("output_next_question"),
        "next_action": result_state.get("output_next_action"),
        "evaluation": result_state.get("output_evaluation"),
        "final_report": result_state.get("output_final_report"),
        "interview_complete": result_state.get("interview_complete", False),
        "current_round": current_round,
        "current_question_index": current_question_index,
    }


def get_question_at_index(state: Dict[str, Any], index: int) -> Optional[Dict[str, Any]]:
    """Get question at specific index (for API compatibility)."""
    config = state.get("config", {})
    tech_questions = config.get("questions", {}).get("technical", [])
    beh_questions = config.get("questions", {}).get("behavioral", [])
    
    all_questions = tech_questions + beh_questions
    if 0 <= index < len(all_questions):
        return all_questions[index]
    return None
