"""
Final Report API

Endpoints for recruiters to view aggregated hiring reports
with ranked candidates across all evaluation dimensions.
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import get_db
from app.core.auth import get_current_user
from app.services.final_report_service import generate_final_report, get_jobs_with_results

router = APIRouter(prefix="/final-report", tags=["Final Report"])


@router.get("/jobs")
def list_jobs_with_results(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Get all jobs that have completed evaluations (at least one interview result)."""
    if current_user["role"] != "recruiter":
        raise HTTPException(status_code=403, detail="Only recruiters can access reports")

    recruiter = current_user["user"]
    jobs = get_jobs_with_results(db, recruiter.id)
    return {"jobs": jobs}


@router.get("/{job_id}")
def get_final_report(
    job_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """
    Get the full aggregated final report for a specific job.
    Returns candidates ranked by their weighted aggregate score.
    """
    if current_user["role"] != "recruiter":
        raise HTTPException(status_code=403, detail="Only recruiters can access reports")

    recruiter = current_user["user"]
    report = generate_final_report(db, job_id, recruiter.id)

    if report is None:
        raise HTTPException(status_code=404, detail="Job not found or access denied")

    return report
