"""
AI Interview API

Endpoints:
- POST   /ai-interview/start/{job_id}                      - Start interview
- POST   /ai-interview/session/{interview_id}/answer       - Submit answer, get next question
- POST   /ai-interview/session/{interview_id}/exit         - Exit interview early (fills remaining with empty answers)
- GET    /ai-interview/session/{interview_id}              - Get session details
- GET    /ai-interview/candidates/{job_id}                 - Get eligible candidates
- PATCH  /ai-interview/session/{interview_id}/start        - Mark session started
- GET    /ai-interview/results/{job_id}                    - Get all interview results for a job (recruiter)
- GET    /ai-interview/result/{interview_id}    
           - Get detailed interview result (recruiter)
"""

import uuid
import base64
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from sqlalchemy.orm import Session
from typing import Dict, Any, Optional, List
from pydantic import BaseModel, Field

from app.core.deps import get_db
from app.core.auth import get_current_user

from app.models.job_model import Job
from app.models.resume_model import Resume
from app.models.candidate_model import Candidate
from app.models.job_application_model import JobApplication
from app.models.shortlisted_resume_model import ResumeEvaluation
from app.models.interview_session_model import InterviewSession
from app.models.interview_events_model import InterviewEvent
from app.models.interview_security_report_model import InterviewSecurityReport
from app.models.interview_result_model import InterviewResult

from app.services.interview_question_generator import generate_interview_questions, extract_projects_summary
from app.services.ai_interview.ai_interview_v2 import create_initial_state, process_event
from app.services.ai_interview.interview_report_generator import generate_detailed_report


router = APIRouter(prefix="/ai-interview", tags=["AI Interview"])


# ═══════════════════════════════════════════════════════════════════════════════
# REQUEST / RESPONSE SCHEMAS
# ═══════════════════════════════════════════════════════════════════════════════

class AnswerRequest(BaseModel):
    """Body for POST /session/{interview_id}/answer"""
    answer: str = Field(..., min_length=1, description="Candidate's spoken/typed answer")


class AnswerResponse(BaseModel):
    """What the frontend gets back after submitting an answer."""
    interview_id: str
    speech_text: str                          # feed directly to TTS
    next_action: str                          # "wait_for_answer" | "end_interview"
    next_question: Optional[str] = None       # raw question text (for UI display)
    current_round: str
    current_question_index: int
    interview_complete: bool
    final_report: Optional[Dict[str, Any]] = None   # only when interview ends

    class Config:
        from_attributes = True


class InterviewStartResponse(BaseModel):
    interview_id: str
    candidate_id: int
    job_id: int
    candidate_name: str
    candidate_email: str
    config: Dict[str, Any]
    status: str
    started_at: Optional[datetime]

    class Config:
        from_attributes = True


class CandidateForInterviewResponse(BaseModel):
    candidate_id: int
    candidate_name: str
    candidate_email: str
    resume_id: int
    final_score: float
    decision: str
    has_existing_session: bool
    session_status: Optional[str]


# ═══════════════════════════════════════════════════════════════════════════════
# HELPERS
# ═══════════════════════════════════════════════════════════════════════════════

def _load_and_authorize_session(
    interview_id: str,
    db: Session,
    current: dict,
) -> InterviewSession:
    """
    Shared helper: loads the session, checks it exists, checks the logged-in
    user is the owning candidate.  Raises the right HTTP errors if not.
    """
    session = (
        db.query(InterviewSession)
        .filter(InterviewSession.interview_id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Interview session not found",
        )

    if current["role"] != "candidate" or current["user"].id != session.candidate_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the owning candidate can interact with this interview",
        )

    return session


def _restore_state(session: InterviewSession) -> dict:
    """
    Rebuild the full InterviewState dict that process_event expects.

    interview_plan holds the complete state including the questions array.
    We preserve config for reference but the questions array is what's used.
    """
    state = dict(session.interview_plan or {})
    # Keep config for reference (not used by process_event, which uses questions array)
    if "config" not in state:
        state["config"] = session.interview_config
    return state


# ═══════════════════════════════════════════════════════════════════════════════
# GET CANDIDATES
# ═══════════════════════════════════════════════════════════════════════════════

@router.get("/candidates/{job_id}")
def get_candidates_for_interview(
    job_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """
    Get all candidates eligible for AI interview for a specific job.
    Only returns candidates where selected_for_ai_interview = True.
    """

    if current["role"] != "recruiter":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only recruiters can access interview data",
        )

    job = db.query(Job).filter(Job.id == job_id).first()
    if not job or job.recruiter_id != current["user"].id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this job",
        )

    evaluations = (
        db.query(ResumeEvaluation)
        .filter(
            ResumeEvaluation.job_id == job_id,
            ResumeEvaluation.selected_for_ai_interview == True,
        )
        .all()
    )

    candidates = []
    for evaluation in evaluations:
        resume = db.query(Resume).filter(Resume.id == evaluation.resume_id).first()
        if not resume:
            continue

        candidate = db.query(Candidate).filter(Candidate.id == resume.candidate_id).first()
        if not candidate:
            continue

        existing_session = (
            db.query(InterviewSession)
            .filter(
                InterviewSession.candidate_id == candidate.id,
                InterviewSession.job_id == job_id,
            )
            .first()
        )

        result = evaluation.result or {}
        candidates.append({
            "candidate_id":         candidate.id,
            "candidate_name":       candidate.name,
            "candidate_email":      candidate.email,
            "resume_id":            resume.id,
            "final_score":          result.get("final_score", 0),
            "decision":             result.get("decision", "unknown"),
            "has_existing_session": existing_session is not None,
            "session_status":       existing_session.status if existing_session else None,
            "interview_id":         existing_session.interview_id if existing_session else None,
        })

    return {
        "job_id":            job_id,
        "job_title":         job.title,
        "total_candidates":  len(candidates),
        "candidates":        candidates,
    }


# ═══════════════════════════════════════════════════════════════════════════════
# START INTERVIEW
# ═══════════════════════════════════════════════════════════════════════════════

@router.post("/start/{job_id}")
def start_interview(
    job_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """
    Start an AI interview for the logged-in candidate.

    1. Validates candidate is eligible (selected_for_ai_interview = True)
    2. Generates personalised questions via LLM
    3. Creates InterviewSession row
    4. Runs the first process_event (intro) and persists the resulting state
    5. Returns the intro speech so the frontend can start TTS immediately
    """

    if current["role"] != "candidate":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only candidates can start their interview",
        )

    candidate_id = current["user"].id

    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")

    candidate = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not candidate:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate not found")

    resume = (
        db.query(Resume)
        .filter(Resume.candidate_id == candidate_id, Resume.job_id == job_id)
        .first()
    )
    if not resume:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No resume found for this candidate and job",
        )

    evaluation = (
        db.query(ResumeEvaluation)
        .filter(
            ResumeEvaluation.job_id == job_id,
            ResumeEvaluation.resume_id == resume.id,
            ResumeEvaluation.selected_for_ai_interview == True,
        )
        .first()
    )
    if not evaluation:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Candidate is not selected for AI interview",
        )

    # ── question generation ────────────────────────────────────────────────
    job_data = {
        "title":              job.title,
        "role_level":         job.role_level,
        "difficulty":         job.difficulty,
        "core_skills":        job.core_skills,
        "optional_skills":    job.optional_skills,
        "interview_domains":  job.interview_domains,
        "description":        job.description,
    }
    resume_data = {
        "resume_structured":  resume.resume_structured,
        "resume_summary":     resume.resume_summary,
        "resume_text":        resume.resume_text,
        "github_url":         resume.github_url,
    }

    interview_config = generate_interview_questions(
        job=job_data,
        resume=resume_data,
        evaluation_result=evaluation.result,
    )

    # ── Extract candidate's projects from resume evaluation ────────────────
    candidate_projects = extract_projects_summary(evaluation.result)

    # ── Check for existing session ─────────────────────────────────────────
    existing_session = (
        db.query(InterviewSession)
        .filter(
            InterviewSession.candidate_id == candidate_id,
            InterviewSession.job_id == job_id,
        )
        .first()
    )
    
    # Prevent duplicate interviews - candidate can only interview once per job
    if existing_session:
        if existing_session.status == "completed":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You have already completed the interview for this position. Each candidate can only interview once per job.",
            )
        else:
            # Return existing session info for resuming
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You already have an interview in progress for this position. Please complete your existing interview.",
            )

    # ── Create initial state ───────────────────────────────────────────────
    initial_state = create_initial_state(
        candidate_name=candidate.name,
        job_title=job.title,
        config=interview_config,
        candidate_projects=candidate_projects,
    )
    interview_id = initial_state["interview_id"]

    # ── Create session in database ─────────────────────────────────────────
    new_session = InterviewSession(
        interview_id=interview_id,
        candidate_id=candidate_id,
        job_id=job_id,
        resume_id=resume.id,
        interview_config=interview_config,
        interview_plan=initial_state,
        current_round="intro",
        current_question_index=0,
        responses=[],
        status="pending",
    )
    db.add(new_session)
    db.commit()

    # ── Run intro event (no answer = just intro speech) ────────────────────
    result = process_event(initial_state, answer=None)

    # ── Update session with intro state ────────────────────────────────────
    new_session.interview_plan = result["state"]
    new_session.current_round = "intro"  # Still in intro, waiting for acknowledgment
    new_session.current_question_index = 0
    new_session.status = "in_progress"
    new_session.started_at = datetime.utcnow()
    db.commit()
    db.refresh(new_session)

    # ── Return intro response (waiting for acknowledgment) ─────────────────
    return {
        "message": "Interview started - waiting for candidate acknowledgment",
        "interview_id": interview_id,
        "candidate_id": candidate_id,
        "job_id": job_id,
        "candidate_name": candidate.name,
        "candidate_email": candidate.email,
        "config": interview_config,
        "speech_text": result["speech_text"],
        "next_question": None,  # No question yet, waiting for acknowledgment
        "next_action": result["next_action"],  # "wait_for_acknowledgment"
        "current_round": "intro",
        "current_question_index": 0,
        "total_questions": initial_state.get("total_questions", 6),
        "technical_questions": initial_state.get("technical_count", 4),
        "behavioral_questions": initial_state.get("behavioral_count", 2),
        "status": "in_progress",
        "started_at": new_session.started_at,
    }


# ═══════════════════════════════════════════════════════════════════════════════
# SUBMIT ANSWER
# ═══════════════════════════════════════════════════════════════════════════════
#
# WHY IT WORKS — step by step:
#
#   1. We load the session row and pull interview_plan (the full
#      InterviewState dict that was saved at the end of the previous call).
#
#   2. We stamp config back from interview_config.  Config never changes
#      after session creation but we don't want to rely on the copy that's
#      inside interview_plan (could be missing after a Redis round-trip etc.).
#
#   3. process_event(state, answer) does ONE agent invoke:
#        • If the agent decides the answer needs a hint  → returns hint speech
#        • If it needs clarification                     → returns clarification speech
#        • If it's satisfied                             → advances to next question
#        • If all questions are done                     → runs wrap_up, sets final_report
#      The caller doesn't need to know which branch was taken; it just
#      plays speech_text and waits for the next answer (unless next_action
#      is "end_interview").
#
#   4. We append a response record to session.responses whenever there IS
#      an evaluation (i.e. not on a hint/clarification pass — those just
#      re-ask without producing a new eval).  This keeps the responses list
#      clean: one entry per question, with the final (possibly combined)
#      answer and its eval.
#
#   5. If the interview is complete we flip status → "completed" and
#      stamp completed_at.
#
# ═══════════════════════════════════════════════════════════════════════════════

@router.post("/session/{interview_id}/answer", response_model=AnswerResponse)
def submit_answer(
    interview_id: str,
    body: AnswerRequest,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """
    Submit the candidate's answer to the current question.

    The endpoint:
        - restores the full agent state from the DB
        - feeds the answer through process_event (one LangGraph invoke)
        - persists the new state + any evaluation back to the DB
        - returns the next piece of speech for TTS + control signals
    """

    # ── 1. load & authorise ────────────────────────────────────────────────
    session = _load_and_authorize_session(interview_id, db, current)

    if session.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This interview has already been completed",
        )

    # ── 2. guard: blank / whitespace-only answer ──────────────────────────
    answer_text = body.answer.strip()
    if not answer_text:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Answer cannot be empty. Please try speaking again.",
        )

    # ── 3. restore state ───────────────────────────────────────────────────
    state = _restore_state(session)

    # ── 4. run the agent ───────────────────────────────────────────────────
    result = process_event(state, answer=answer_text)

    new_state      = result["state"]
    speech_text    = result["speech_text"] or "Let's keep going."
    next_action    = result["next_action"] or "wait_for_answer"
    evaluation     = result["evaluation"]          # None on hint/clarification
    next_question  = result["next_question"]       # None when not advancing
    final_report   = result["final_report"]        # None until wrap_up
    is_complete    = result["interview_complete"]

    # ── 5. persist evaluation into responses ───────────────────────────────
    # We only append when there IS an evaluation.  Hints and clarifications
    # don't produce one — the combined answer will be evaluated on the
    # follow-up call and appended then.
    if evaluation and evaluation.get("question_type") != "intro":
        responses = list(session.responses or [])
        responses.append({
            "question":        new_state.get("current_question") or state.get("current_question"),
            "answer":          answer_text,
            "evaluation":      evaluation,
            "round":           new_state.get("current_round"),
            "answered_at":     datetime.utcnow().isoformat(),
        })
        session.responses = responses

    # ── 6. update session row ──────────────────────────────────────────────
    session.interview_plan          = new_state
    session.current_round           = new_state.get("current_round", session.current_round)
    session.current_question_index  = new_state.get("question_index", session.current_question_index)

    # Mark complete if interview_complete is True OR next_action is "end_interview"
    is_complete = is_complete or next_action == "end_interview"
    
    if is_complete:
        session.status       = "completed"
        session.completed_at = datetime.utcnow()
        
        # ── 6a. Generate and save detailed report ──────────────────────────
        _save_interview_result(db, session)
        
        # ── 6b. Update job application status to "ai_interview_done" ───────
        job_application = (
            db.query(JobApplication)
            .filter(
                JobApplication.candidate_id == session.candidate_id,
                JobApplication.job_id == session.job_id,
            )
            .first()
        )
        if job_application:
            job_application.status = "ai_interview_done"

    db.commit()

    # ── 7. respond (don't include final_report for candidates) ─────────────
    return AnswerResponse(
        interview_id            = interview_id,
        speech_text             = speech_text,
        next_action             = next_action,
        next_question           = next_question,
        current_round           = new_state.get("current_round", "technical"),
        current_question_index  = new_state.get("question_index", 0),
        interview_complete      = is_complete,
        final_report            = None,  # Don't expose results to candidate
    )


# ═══════════════════════════════════════════════════════════════════════════════
# HELPER: SAVE INTERVIEW RESULT
# ═══════════════════════════════════════════════════════════════════════════════

def _save_interview_result(db: Session, session: InterviewSession) -> InterviewResult:
    """
    Generate and save detailed interview result when interview completes.
    """
    # Get candidate and job info
    candidate = db.query(Candidate).filter(Candidate.id == session.candidate_id).first()
    job = db.query(Job).filter(Job.id == session.job_id).first()
    
    # Generate detailed report
    report = generate_detailed_report(
        interview_id=session.interview_id,
        candidate_name=candidate.name if candidate else "Unknown",
        candidate_email=candidate.email if candidate else None,
        job_title=job.title if job else "Unknown Position",
        responses=session.responses or [],
        interview_started_at=session.started_at,
    )

    # Generate security report
    duration = (
    session.completed_at - session.started_at
).total_seconds() * 1000
    security_report = analyze_interview_security(
        db=db,
        interview_id=session.interview_id,
        interview_duration_ms=duration
    )
    
    # Create InterviewResult record
    result = InterviewResult(
        interview_id=session.interview_id,
        candidate_id=session.candidate_id,
        job_id=session.job_id,
        resume_id=session.resume_id,
        
        candidate_name=report["candidate_name"],
        candidate_email=report["candidate_email"],
        job_title=report["job_title"],
        
        total_score=report["total_score"],
        max_score=report["max_score"],
        percentage=report["percentage"],
        average_score=report["average_score"],
        performance_level=report["performance_level"],
        
        technical_score=report["technical_score"],
        technical_max=report["technical_max"],
        technical_percentage=report["technical_percentage"],
        technical_questions_count=report["technical_questions_count"],
        
        behavioral_score=report["behavioral_score"],
        behavioral_max=report["behavioral_max"],
        behavioral_percentage=report["behavioral_percentage"],
        behavioral_questions_count=report["behavioral_questions_count"],
        
        question_evaluations=report["question_evaluations"],
        overall_strengths=report["overall_strengths"],
        areas_for_improvement=report["areas_for_improvement"],
        technical_skills_demonstrated=report["technical_skills_demonstrated"],
        soft_skills_assessment=report["soft_skills_assessment"],
        hiring_recommendation=report["hiring_recommendation"],
        executive_summary=report["executive_summary"],
        
        raw_responses=report["raw_responses"],
        interview_started_at=report["interview_started_at"],
        interview_completed_at=report["interview_completed_at"],
    )
    
    db.add(result)
    return result


# ═══════════════════════════════════════════════════════════════════════════════
# GET SESSION
# ═══════════════════════════════════════════════════════════════════════════════

@router.get("/session/{interview_id}")
def get_interview_session(
    interview_id: str,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """Get interview session details by interview_id."""

    session = (
        db.query(InterviewSession)
        .filter(InterviewSession.interview_id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview session not found")

    is_recruiter = current["role"] == "recruiter"
    is_candidate = current["role"] == "candidate" and current["user"].id == session.candidate_id

    if not (is_recruiter or is_candidate):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view this session")

    if is_recruiter:
        job = db.query(Job).filter(Job.id == session.job_id).first()
        if not job or job.recruiter_id != current["user"].id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this interview")

    candidate = db.query(Candidate).filter(Candidate.id == session.candidate_id).first()
    job       = db.query(Job).filter(Job.id == session.job_id).first()

    return {
        "interview_id":           session.interview_id,
        "candidate_id":           session.candidate_id,
        "candidate_name":         candidate.name if candidate else None,
        "candidate_email":        candidate.email if candidate else None,
        "job_id":                 session.job_id,
        "job_title":              job.title if job else None,
        "config":                 session.interview_config,
        "interview_plan":         session.interview_plan,
        "current_round":          session.current_round,
        "current_question_index": session.current_question_index,
        "responses":              session.responses,
        "status":                 session.status,
        "started_at":             session.started_at,
        "completed_at":           session.completed_at,
        "created_at":             session.created_at,
    }


# ═══════════════════════════════════════════════════════════════════════════════
# MARK STARTED
# ═══════════════════════════════════════════════════════════════════════════════

@router.patch("/session/{interview_id}/start")
def mark_interview_started(
    interview_id: str,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """Mark an interview session as started (in_progress)."""

    session = _load_and_authorize_session(interview_id, db, current)

    if session.status == "completed":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Interview already completed")

    session.status     = "in_progress"
    session.started_at = datetime.utcnow()
    db.commit()

    return {
        "interview_id": interview_id,
        "status":       "in_progress",
        "started_at":   session.started_at,
        "message":      "Interview started",
    }


# ═══════════════════════════════════════════════════════════════════════════════
# RECRUITER: GET ALL INTERVIEW RESULTS FOR A JOB
# ═══════════════════════════════════════════════════════════════════════════════

@router.get("/results/{job_id}")
def get_interview_results_for_job(
    job_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """
    Get all completed interview results for a job (recruiter only).
    Returns summary data for the results list view.
    """
    # Verify recruiter access
    if current["role"] != "recruiter":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only recruiters can view interview results",
        )
    
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")
    
    if job.recruiter_id != current["user"].id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this job's interviews",
        )
    
    # Get all results for this job
    results = (
        db.query(InterviewResult)
        .filter(InterviewResult.job_id == job_id)
        .order_by(InterviewResult.interview_completed_at.desc())
        .all()
    )
    
    # Also get pending/in-progress sessions (interviews not yet completed)
    pending_sessions = (
        db.query(InterviewSession)
        .filter(
            InterviewSession.job_id == job_id,
            InterviewSession.status.in_(["pending", "in_progress"]),
        )
        .all()
    )
    
    # Format results for frontend
    completed_interviews = []
    for r in results:
        # Get security report for this interview
        security_report = (
            db.query(InterviewSecurityReport)
            .filter(InterviewSecurityReport.interview_id == r.interview_id)
            .first()
        )
        
        completed_interviews.append({
            "interview_id": r.interview_id,
            "candidate_id": r.candidate_id,
            "candidate_name": r.candidate_name,
            "candidate_email": r.candidate_email,
            "percentage": r.percentage,
            "performance_level": r.performance_level,
            "hiring_recommendation": r.hiring_recommendation,
            "technical_percentage": r.technical_percentage,
            "behavioral_percentage": r.behavioral_percentage,
            "interview_completed_at": r.interview_completed_at,
            "reviewed_by_recruiter": r.reviewed_by_recruiter,
            # Security data
            "security_score": security_report.security_score if security_report else None,
            "security_risk_level": security_report.risk_level if security_report else None,
        })
    
    pending_interviews = []
    for s in pending_sessions:
        candidate = db.query(Candidate).filter(Candidate.id == s.candidate_id).first()
        pending_interviews.append({
            "interview_id": s.interview_id,
            "candidate_id": s.candidate_id,
            "candidate_name": candidate.name if candidate else "Unknown",
            "candidate_email": candidate.email if candidate else None,
            "status": s.status,
            "current_round": s.current_round,
            "current_question_index": s.current_question_index,
            "started_at": s.started_at,
        })
    
    return {
        "job_id": job_id,
        "job_title": job.title,
        "total_completed": len(completed_interviews),
        "total_pending": len(pending_interviews),
        "completed_interviews": completed_interviews,
        "pending_interviews": pending_interviews,
    }


# ═══════════════════════════════════════════════════════════════════════════════
# RECRUITER: GET DETAILED INTERVIEW RESULT
# ═══════════════════════════════════════════════════════════════════════════════

@router.get("/result/{interview_id}")
def get_interview_result_detail(
    interview_id: str,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """
    Get detailed interview result for a specific interview (recruiter only).
    Returns full evaluation data, scores, and feedback.
    """
    # Verify recruiter access
    if current["role"] != "recruiter":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only recruiters can view interview results",
        )
    
    result = (
        db.query(InterviewResult)
        .filter(InterviewResult.interview_id == interview_id)
        .first()
    )
    
    if not result:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Interview result not found. The interview may not be completed yet.",
        )
    
    # Verify recruiter owns this job
    job = db.query(Job).filter(Job.id == result.job_id).first()
    if not job or job.recruiter_id != current["user"].id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this interview result",
        )
    
    # Get resume info for additional context
    resume = db.query(Resume).filter(Resume.id == result.resume_id).first()
    
    # Mark as reviewed
    if not result.reviewed_by_recruiter:
        result.reviewed_by_recruiter = True
        db.commit()
    
    return {
        "interview_id": result.interview_id,
        "candidate": {
            "id": result.candidate_id,
            "name": result.candidate_name,
            "email": result.candidate_email,
            "resume_summary": resume.resume_summary if resume else None,
        },
        "job": {
            "id": result.job_id,
            "title": result.job_title,
        },
        "scores": {
            "total_score": result.total_score,
            "max_score": result.max_score,
            "percentage": result.percentage,
            "average_score": result.average_score,
            "performance_level": result.performance_level,
        },
        "technical_round": {
            "score": result.technical_score,
            "max_score": result.technical_max,
            "percentage": result.technical_percentage,
            "questions_count": result.technical_questions_count,
        },
        "behavioral_round": {
            "score": result.behavioral_score,
            "max_score": result.behavioral_max,
            "percentage": result.behavioral_percentage,
            "questions_count": result.behavioral_questions_count,
        },
        "question_evaluations": result.question_evaluations,
        "analysis": {
            "overall_strengths": result.overall_strengths,
            "areas_for_improvement": result.areas_for_improvement,
            "technical_skills_demonstrated": result.technical_skills_demonstrated,
            "soft_skills_assessment": result.soft_skills_assessment,
        },
        "recommendation": {
            "hiring_recommendation": result.hiring_recommendation,
            "executive_summary": result.executive_summary,
        },
        "metadata": {
            "interview_started_at": result.interview_started_at,
            "interview_completed_at": result.interview_completed_at,
            "reviewed_by_recruiter": result.reviewed_by_recruiter,
            "recruiter_notes": result.recruiter_notes,
        },
    }


# ═══════════════════════════════════════════════════════════════════════════════
# RECRUITER: GET SECURITY REPORT DETAIL
# ═══════════════════════════════════════════════════════════════════════════════

@router.get("/security/{interview_id}")
def get_security_report_detail(
    interview_id: str,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """
    Get detailed security/proctoring report for a specific interview (recruiter only).
    Returns all proctoring events, risk analysis, and timeline with image URLs.
    """
    print(f"[SECURITY ENDPOINT] GET /security/{interview_id} called")
    
    # Verify recruiter access
    if current["role"] != "recruiter":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only recruiters can view security reports",
        )
    
    # Get security report
    report = (
        db.query(InterviewSecurityReport)
        .filter(InterviewSecurityReport.interview_id == interview_id)
        .first()
    )
    
    print(f"[SECURITY ENDPOINT] Security report found: {report is not None}")
    
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Security report not found. The interview may not be completed yet.",
        )
    
    # Verify recruiter owns this job by checking interview session
    session = (
        db.query(InterviewSession)
        .filter(InterviewSession.interview_id == interview_id)
        .first()
    )
    
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Interview session not found",
        )
    
    job = db.query(Job).filter(Job.id == session.job_id).first()
    if not job or job.recruiter_id != current["user"].id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this security report",
        )
    
    # Get candidate info
    candidate = db.query(Candidate).filter(Candidate.id == session.candidate_id).first()
    
    # Get all events for detailed timeline
    events = (
        db.query(InterviewEvent)
        .filter(InterviewEvent.interview_id == interview_id)
        .order_by(InterviewEvent.timestamp)
        .all()
    )
    
    # Format events for frontend
    event_timeline = []
    for event in events:
        event_timeline.append({
            "id": event.id,
            "event_type": event.event_type,
            "timestamp": event.timestamp,
            "risk_added": event.risk_added,
            "image_url": f"{event.image_path}" if event.image_path else None,
        })
    
    return {
        "interview_id": interview_id,
        "candidate": {
            "id": candidate.id if candidate else None,
            "name": candidate.name if candidate else "Unknown",
            "email": candidate.email if candidate else None,
        },
        "job": {
            "id": job.id,
            "title": job.title,
        },
        "security_score": report.security_score,
        "risk_level": report.risk_level,
        "metrics": {
            "looking_away_percent": report.looking_away_percent,
            "no_face_percent": report.no_face_percent,
            "tab_hidden_percent": report.tab_hidden_percent,
        },
        "event_counts": {
            "tab_switch_count": report.tab_switch_count,
            "multiple_faces_count": report.multiple_faces_count,
            "fullscreen_exit_count": report.fullscreen_exit_count,
        },
        "timeline": event_timeline,
        "summary_timeline": report.timeline or [],
    }


# ═══════════════════════════════════════════════════════════════════════════════
# RECRUITER: ADD NOTES TO INTERVIEW RESULT
# ═══════════════════════════════════════════════════════════════════════════════

class RecruiterNotesRequest(BaseModel):
    notes: str = Field(..., max_length=5000, description="Recruiter's notes about the candidate")


@router.patch("/result/{interview_id}/notes")
def update_recruiter_notes(
    interview_id: str,
    body: RecruiterNotesRequest,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """Update recruiter notes for an interview result."""
    if current["role"] != "recruiter":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only recruiters can add notes")
    
    result = db.query(InterviewResult).filter(InterviewResult.interview_id == interview_id).first()
    if not result:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview result not found")
    
    job = db.query(Job).filter(Job.id == result.job_id).first()
    if not job or job.recruiter_id != current["user"].id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    
    result.recruiter_notes = body.notes
    db.commit()
    
    return {"message": "Notes updated", "interview_id": interview_id}


# ═══════════════════════════════════════════════════════════════════════════════
# EXIT INTERVIEW (CANDIDATE)
# ═══════════════════════════════════════════════════════════════════════════════

@router.post("/session/{interview_id}/exit")
def exit_interview(
    interview_id: str,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """
    Exit the interview early (candidate only).
    
    This endpoint:
    1. Marks the interview session as "completed"
    2. Fills all remaining unanswered questions with empty answers
    3. Updates the job application status to "ai_interview_done"
    4. Generates the interview result with partial answers
    
    Use this when a candidate wants to exit the interview before completing all questions.
    """
    # ── 1. load & authorize ────────────────────────────────────────────────
    session = _load_and_authorize_session(interview_id, db, current)
    
    if session.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This interview has already been completed",
        )
    
    # ── 2. Get the interview plan to see all questions ─────────────────────
    state = _restore_state(session)
    all_questions = state.get("questions", [])
    current_responses = list(session.responses or [])
    
    # ── 3. Fill remaining questions with empty answers ─────────────────────
    # Get the number of questions already answered
    answered_count = len(current_responses)
    total_questions = len(all_questions)
    
    # For each unanswered question, add an empty response
    for i in range(answered_count, total_questions):
        question = all_questions[i]
        current_responses.append({
            "question": question.get("text", ""),
            "answer": "",
            "evaluation": {
                "question_type": question.get("round", "unknown"),
                "score": 0,
                "max_score": 10,
                "feedback": "Question not answered - candidate exited interview early",
                "strengths": [],
                "improvements": ["Question was not answered"],
            },
            "round": question.get("round", "unknown"),
            "answered_at": datetime.utcnow().isoformat(),
        })
    
    # ── 4. Update session with all responses ───────────────────────────────
    session.responses = current_responses
    session.status = "completed"
    session.completed_at = datetime.utcnow()
    
    # ── 5. Generate and save detailed report ───────────────────────────────
    _save_interview_result(db, session)
    
    # ── 6. Update job application status to "ai_interview_done" ────────────
    job_application = (
        db.query(JobApplication)
        .filter(
            JobApplication.candidate_id == session.candidate_id,
            JobApplication.job_id == session.job_id,
        )
        .first()
    )
    if job_application:
        job_application.status = "ai_interview_done"
    
    db.commit()
    
    # ── 7. Return success response ──────────────────────────────────────────
    return {
        "message": "Interview exited successfully",
        "interview_id": interview_id,
        "status": "completed",
        "completed_at": session.completed_at,
        "questions_answered": answered_count,
        "total_questions": total_questions,
        "questions_skipped": total_questions - answered_count,
    }


# ═══════════════════════════════════════════════════════════════════════════════
# TEXT TO SPEECH (Deepgram)
# ═══════════════════════════════════════════════════════════════════════════════
class TTSRequest(BaseModel):
    """Request body for TTS endpoint."""
    text: str = Field(..., min_length=1, max_length=5000, description="Text to convert to speech")
    voice: Optional[str] = Field(default="aura-asteria-en", description="Voice ID: aura-asteria-en, aura-orion-en, aura-luna-en, etc.")


from app.services.tts import text_to_speech_sync, TTSError
import logging

tts_logger = logging.getLogger("tts_endpoint")


@router.post("/tts")
def text_to_speech_endpoint(
    body: TTSRequest,
    current=Depends(get_current_user),
):
    """
    Convert text to speech using Deepgram.
    
    Returns MP3 audio bytes.
    """
    import os
    api_key = os.getenv("DEEPGRAM_API_KEY", "")
    tts_logger.info(f"TTS Request - Text length: {len(body.text)}, Voice: {body.voice}")
    tts_logger.info(f"DEEPGRAM_API_KEY present: {bool(api_key)}, Key prefix: {api_key[:10] if api_key else 'NONE'}...")
    print(f"[TTS DEBUG] Text length: {len(body.text)}, Voice: {body.voice}")
    print(f"[TTS DEBUG] DEEPGRAM_API_KEY present: {bool(api_key)}, Key prefix: {api_key[:10] if api_key else 'NONE'}...")
    
    try:
        audio_bytes = text_to_speech_sync(
            text=body.text,
            voice=body.voice or "aura-asteria-en",
        )
        print(f"[TTS DEBUG] Success! Audio bytes: {len(audio_bytes)}")

        return Response(
            content=audio_bytes,
            media_type="audio/mpeg",
            headers={
                "Content-Disposition": "inline; filename=speech.mp3",
            },
        )

    except TTSError as e:
        print(f"[TTS ERROR] TTSError: {str(e)}")
        tts_logger.error(f"TTS Error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(e),
        )

    except Exception as e:
        print(f"[TTS ERROR] Exception: {str(e)}")
        tts_logger.error(f"TTS Exception: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e),
        )


# Generate intervew security report 



def analyze_interview_security(db, interview_id, interview_duration_ms):
    print(f"[SECURITY] analyze_interview_security called for interview_id: {interview_id}")
    print(f"[SECURITY] interview_duration_ms: {interview_duration_ms}")

    if interview_duration_ms <= 0:
        interview_duration_ms = 1

    events = db.query(InterviewEvent).filter(
        InterviewEvent.interview_id == interview_id
    ).order_by(InterviewEvent.timestamp).all()
    
    print(f"[SECURITY] Found {len(events)} events for interview {interview_id}")

    # -----------------------------
    # METRICS INITIALIZATION
    # -----------------------------
    looking_away_ms = 0
    no_face_ms = 0
    tab_hidden_ms = 0

    tab_switch_count = 0
    multiple_faces_count = 0
    fullscreen_exit_count = 0

    timeline = []

    # -----------------------------
    # EVENT PROCESSING
    # -----------------------------
    for event in events:

        timeline.append({
            "timestamp": event.timestamp,
            "event_type": event.event_type,
            "risk_added": event.risk_added,
            "image_url": event.image_path or ""
        })

        if event.event_type == "looking_away":
            looking_away_ms += 3500

        elif event.event_type == "no_face":
            no_face_ms += 1500

        elif event.event_type == "tab_switch":
            tab_switch_count += 1
            tab_hidden_ms += 2000

        elif event.event_type == "multiple_faces":
            multiple_faces_count += 1

        elif event.event_type == "fullscreen_exit":
            fullscreen_exit_count += 1

    # -----------------------------
    # NORMALIZED RATIOS
    # -----------------------------
    looking_away_ratio = looking_away_ms / interview_duration_ms
    no_face_ratio = no_face_ms / interview_duration_ms
    tab_hidden_ratio = tab_hidden_ms / interview_duration_ms

    # ---- Saturation (NEW)
    looking_away_ratio = min(looking_away_ratio, 0.25)

    # -----------------------------
    # VISUAL RISK
    # -----------------------------
    visual_risk = (
        looking_away_ratio * 0.4 +
        no_face_ratio * 0.3 +
        multiple_faces_count * 0.1
    )

    visual_risk = min(visual_risk, 0.35)

    # -----------------------------
    # BROWSER RISK
    # -----------------------------
    browser_risk = (
        tab_hidden_ratio * 0.6 +
        tab_switch_count * 0.05 +
        fullscreen_exit_count * 0.08
    )

    # ---- Pattern Amplification (NEW)
    if tab_switch_count >= 5:
        browser_risk *= 1.4
    elif tab_switch_count >= 3:
        browser_risk *= 1.25

    # ---- Time-based escalation (NEW)
    if tab_hidden_ratio > 0.05:
        browser_risk *= 1.2

    browser_risk = min(browser_risk, 0.50)

    # -----------------------------
    # TOTAL RISK
    # -----------------------------
    total_risk = (visual_risk * 0.45) + (browser_risk * 0.55)
    total_risk = min(total_risk, 1)

    security_score = round((1 - total_risk) * 100, 2)

    # -----------------------------
    # RISK LEVEL
    # -----------------------------
    if security_score < 40:
        risk_level = "HIGH_RISK"
    elif security_score < 60:
        risk_level = "SUSPICIOUS"
    elif security_score < 80:
        risk_level = "MILD"
    else:
        risk_level = "SECURE"

    # -----------------------------
    # STORE RESULT
    # -----------------------------
    report = InterviewSecurityReport(
        interview_id=interview_id,
        security_score=security_score,
        risk_level=risk_level,

        looking_away_percent=round(looking_away_ratio * 100, 2),
        no_face_percent=round(no_face_ratio * 100, 2),
        tab_hidden_percent=round(tab_hidden_ratio * 100, 2),

        tab_switch_count=tab_switch_count,
        multiple_faces_count=multiple_faces_count,
        fullscreen_exit_count=fullscreen_exit_count,

        timeline=timeline
    )

    db.add(report)
    db.commit()
    
    # Print security report to command line
    print(f"\n{'='*60}")
    print(f"[SECURITY REPORT] Interview ID: {interview_id}")
    print(f"{'='*60}")
    print(f"  Security Score: {security_score}%")
    print(f"  Risk Level: {risk_level}")
    print(f"  Looking Away: {round(looking_away_ratio * 100, 2)}%")
    print(f"  No Face: {round(no_face_ratio * 100, 2)}%")
    print(f"  Tab Hidden: {round(tab_hidden_ratio * 100, 2)}%")
    print(f"  Tab Switches: {tab_switch_count}")
    print(f"  Multiple Faces: {multiple_faces_count}")
    print(f"  Fullscreen Exits: {fullscreen_exit_count}")
    print(f"  Total Events: {len(timeline)}")
    print(f"{'='*60}\n")

    return report
