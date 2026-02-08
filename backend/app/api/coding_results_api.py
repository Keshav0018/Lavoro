"""
Coding Results API

Endpoints for recruiters to view DSA coding round results.
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional, List
from sqlalchemy.orm import Session

from app.core.deps import get_db
from app.core.auth import get_current_user
from app.models.coding_result_model import CodingResult
from app.models.coding_session_model import CodingSession
from app.models.job_model import Job
from app.models.candidate_model import Candidate
from app.models.resume_model import Resume
from app.models.interview_security_report_model import InterviewSecurityReport
from app.models.interview_events_model import InterviewEvent

router = APIRouter(prefix="/coding-results", tags=["Coding Results"])


# ========== RESPONSE MODELS ==========

class DSAJobResponse(BaseModel):
    id: int
    title: str
    role_level: Optional[str]
    applicants: int


class CodingResultSummary(BaseModel):
    session_id: str
    candidate_id: int
    candidate_name: str
    candidate_email: Optional[str]
    percentage: float
    performance_level: str
    hiring_recommendation: str
    easy_passed: int
    easy_total: int
    medium_passed: int
    medium_total: int
    session_completed_at: Optional[str]
    reviewed_by_recruiter: bool


class PendingCodingSession(BaseModel):
    session_id: str
    candidate_id: int
    candidate_name: str
    candidate_email: Optional[str]
    status: str
    current_question_index: int
    started_at: Optional[str]


class CodingResultsListResponse(BaseModel):
    job_id: int
    job_title: str
    total_completed: int
    total_pending: int
    completed_sessions: List[CodingResultSummary]
    pending_sessions: List[PendingCodingSession]


class UpdateNotesRequest(BaseModel):
    notes: str


# ========== ENDPOINTS ==========

@router.get("/jobs-with-dsa", response_model=List[DSAJobResponse])
def get_jobs_with_dsa_round(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Get all jobs with DSA round enabled for the current recruiter.
    """
    if current_user["role"] != "recruiter":
        raise HTTPException(status_code=403, detail="Access denied")
    
    recruiter = current_user["user"]
    
    # Get jobs with dsa_round=True
    jobs = db.query(Job).filter(
        Job.recruiter_id == recruiter.id,
        Job.dsa_round == True
    ).all()
    
    result = []
    for job in jobs:
        # Count applicants (coding sessions for this job)
        applicant_count = db.query(CodingSession).filter(
            CodingSession.job_id == job.id
        ).count()
        
        result.append({
            "id": job.id,
            "title": job.title,
            "role_level": job.role_level,
            "applicants": applicant_count,
        })
    
    return result


@router.get("/{job_id}", response_model=CodingResultsListResponse)
def get_coding_results_for_job(
    job_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Get all coding results for a specific job.
    """
    if current_user["role"] != "recruiter":
        raise HTTPException(status_code=403, detail="Access denied")
    
    recruiter = current_user["user"]
    
    # Verify job belongs to recruiter
    job = db.query(Job).filter(
        Job.id == job_id,
        Job.recruiter_id == recruiter.id
    ).first()
    
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    # Get completed results
    completed_results = db.query(CodingResult).filter(
        CodingResult.job_id == job_id
    ).all()
    
    completed_list = []
    for result in completed_results:
        # Get security report for this session
        security_report = db.query(InterviewSecurityReport).filter(
            InterviewSecurityReport.interview_id == result.session_id
        ).first()
        
        completed_list.append({
            "session_id": result.session_id,
            "candidate_id": result.candidate_id,
            "candidate_name": result.candidate_name,
            "candidate_email": result.candidate_email,
            "percentage": result.percentage,
            "performance_level": result.performance_level,
            "hiring_recommendation": result.hiring_recommendation,
            "easy_passed": result.easy_passed,
            "easy_total": result.easy_total,
            "medium_passed": result.medium_passed,
            "medium_total": result.medium_total,
            "session_completed_at": result.session_completed_at.isoformat() if result.session_completed_at else None,
            "reviewed_by_recruiter": result.reviewed_by_recruiter,
            # Security data
            "security_score": security_report.security_score if security_report else None,
            "security_risk_level": security_report.risk_level if security_report else None,
        })
    
    # Get pending sessions (not yet completed)
    completed_session_ids = [r.session_id for r in completed_results]
    
    pending_sessions = db.query(CodingSession).filter(
        CodingSession.job_id == job_id,
        CodingSession.session_id.notin_(completed_session_ids) if completed_session_ids else True,
        CodingSession.status != "completed"
    ).all()
    
    pending_list = []
    for session in pending_sessions:
        # Get candidate info
        candidate = db.query(Candidate).filter(Candidate.id == session.candidate_id).first()
        
        pending_list.append({
            "session_id": session.session_id,
            "candidate_id": session.candidate_id,
            "candidate_name": candidate.name if candidate else "Unknown",
            "candidate_email": candidate.email if candidate else None,
            "status": session.status,
            "current_question_index": session.current_question_index,
            "started_at": session.started_at.isoformat() if session.started_at else None,
        })
    
    return {
        "job_id": job_id,
        "job_title": job.title,
        "total_completed": len(completed_list),
        "total_pending": len(pending_list),
        "completed_sessions": completed_list,
        "pending_sessions": pending_list,
    }


@router.get("/detail/{session_id}")
def get_coding_result_detail(
    session_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Get detailed coding result for a specific session.
    """
    if current_user["role"] != "recruiter":
        raise HTTPException(status_code=403, detail="Access denied")
    
    recruiter = current_user["user"]
    
    # Get the result
    result = db.query(CodingResult).filter(
        CodingResult.session_id == session_id
    ).first()
    
    if not result:
        raise HTTPException(status_code=404, detail="Coding result not found")
    
    # Verify job belongs to recruiter
    job = db.query(Job).filter(
        Job.id == result.job_id,
        Job.recruiter_id == recruiter.id
    ).first()
    
    if not job:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Mark as reviewed
    if not result.reviewed_by_recruiter:
        result.reviewed_by_recruiter = True
        db.commit()
    
    # Get candidate resume summary
    resume = db.query(Resume).filter(Resume.candidate_id == result.candidate_id).first()
    resume_summary = resume.resume_summary if resume else None
    
    return {
        "session_id": result.session_id,
        "candidate": {
            "id": result.candidate_id,
            "name": result.candidate_name,
            "email": result.candidate_email,
            "resume_summary": resume_summary,
        },
        "job": {
            "id": result.job_id,
            "title": result.job_title,
        },
        "scores": {
            "total_score": result.total_score,
            "max_score": result.max_score,
            "percentage": result.percentage,
            "performance_level": result.performance_level,
        },
        "easy_question": {
            "score": result.easy_score,
            "passed": result.easy_passed,
            "total": result.easy_total,
        },
        "medium_question": {
            "score": result.medium_score,
            "passed": result.medium_passed,
            "total": result.medium_total,
        },
        "question_evaluations": result.question_evaluations,
        "analysis": {
            "overall_strengths": result.overall_strengths,
            "areas_for_improvement": result.areas_for_improvement,
            "technical_skills_demonstrated": result.technical_skills_demonstrated,
            "code_quality_assessment": result.code_quality_assessment,
        },
        "recommendation": {
            "hiring_recommendation": result.hiring_recommendation,
            "executive_summary": result.executive_summary,
        },
        "metadata": {
            "session_started_at": result.session_started_at.isoformat() if result.session_started_at else None,
            "session_completed_at": result.session_completed_at.isoformat() if result.session_completed_at else None,
            "reviewed_by_recruiter": result.reviewed_by_recruiter,
            "recruiter_notes": result.recruiter_notes,
        },
    }


@router.patch("/detail/{session_id}/notes")
def update_coding_result_notes(
    session_id: str,
    request: UpdateNotesRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Update recruiter notes for a coding result.
    """
    if current_user["role"] != "recruiter":
        raise HTTPException(status_code=403, detail="Access denied")
    
    recruiter = current_user["user"]
    
    # Get the result
    result = db.query(CodingResult).filter(
        CodingResult.session_id == session_id
    ).first()
    
    if not result:
        raise HTTPException(status_code=404, detail="Coding result not found")
    
    # Verify job belongs to recruiter
    job = db.query(Job).filter(
        Job.id == result.job_id,
        Job.recruiter_id == recruiter.id
    ).first()
    
    if not job:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Update notes
    result.recruiter_notes = request.notes
    result.reviewed_by_recruiter = True
    db.commit()
    
    return {"message": "Notes updated successfully"}


# ========== SECURITY ENDPOINTS ==========

@router.get("/security/{session_id}")
def get_coding_session_security(
    session_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Get security report for a coding session.
    Returns security score, risk analysis, and event timeline including copy/paste events.
    """
    if current_user["role"] != "recruiter":
        raise HTTPException(status_code=403, detail="Access denied")
    
    recruiter = current_user["user"]
    
    # Get the security report (uses session_id as interview_id)
    report = db.query(InterviewSecurityReport).filter(
        InterviewSecurityReport.interview_id == session_id
    ).first()
    
    if not report:
        raise HTTPException(status_code=404, detail="Security report not found")
    
    # Verify session belongs to recruiter's job
    session = db.query(CodingSession).filter(
        CodingSession.session_id == session_id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Coding session not found")
    
    job = db.query(Job).filter(
        Job.id == session.job_id,
        Job.recruiter_id == recruiter.id
    ).first()
    
    if not job:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Get candidate info
    candidate = db.query(Candidate).filter(Candidate.id == session.candidate_id).first()
    
    # Get proctoring events for the timeline
    events = db.query(InterviewEvent).filter(
        InterviewEvent.interview_id == session_id
    ).order_by(InterviewEvent.timestamp).all()
    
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
        "session_id": session_id,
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
