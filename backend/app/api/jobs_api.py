from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
import json

from app.core.deps import get_db
from app.core.auth import get_current_user
from app.models.job_model import Job
from app.models.job_application_model import JobApplication
from app.schemas.job_schema import (
    JobCreate,
    JobUpdate,
    JobInterviewSetup,
)
from app.services.job_description import generate_job_description
from app.services.interview_setup import generate_interview_setup


router = APIRouter(prefix="/jobs", tags=["Jobs"])


# =====================================================
# 1️⃣ CREATE JOB (DRAFT)
# -----------------------------------------------------
# Creates a job with minimal required info.
# Status is set to "draft".
# Returns job_id which is used in all next steps.
# =====================================================
@router.post("")
def create_job(
    data: JobCreate,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    recruiter = current["user"]

    job = Job(
        recruiter_id=recruiter.id,
        title=data.title,
        role_level=data.role_level,
        experience_min=data.experience_min,
        experience_max=data.experience_max,
        difficulty=data.difficulty,
        status="draft",
        dsa_round=data.dsa_round,
    )

    print(job.dsa_round)

    db.add(job)
    db.commit()
    db.refresh(job)

    return {
        "job_id": job.id,
        "status": job.status,
    }


# =====================================================
# 2️⃣ GET ALL JOBS FOR RECRUITER
# -----------------------------------------------------
# Fetches all jobs created by the current recruiter.
# Returns list of jobs with basic info.
# =====================================================
@router.get("")
def get_all_jobs(
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    recruiter = current["user"]
    
    jobs = db.query(Job).filter(Job.recruiter_id == recruiter.id).all()
    
    # Get application counts for all jobs in one query
    application_counts = dict(
        db.query(JobApplication.job_id, func.count(JobApplication.id))
        .filter(JobApplication.job_id.in_([job.id for job in jobs]))
        .group_by(JobApplication.job_id)
        .all()
    )
    
    result = []
    for job in jobs:
        # Parse JSON fields
        domains = json.loads(job.interview_domains) if job.interview_domains else []
        core_skills = json.loads(job.core_skills) if job.core_skills else []
        optional_skills = json.loads(job.optional_skills) if job.optional_skills else []
      
        
        result.append({
            "id": job.id,
            "title": job.title,
            "role_level": job.role_level,
            "experience_min": job.experience_min,
            "experience_max": job.experience_max,
            "difficulty": job.difficulty,
            "status": job.status,
            "stage": job.stage,
            "description": job.description,
            "domains": domains,
            "core_skills": core_skills,
            "optional_skills": optional_skills,
            "applicants": application_counts.get(job.id, 0),
            "created_at": job.created_at.isoformat() if hasattr(job, 'created_at') else None,
            
        })
    
    return result


# =====================================================
# 2.5️⃣ GET JOBS IN APPLICATION STAGE
# -----------------------------------------------------
# Fetches all jobs in "application" stage for shortlisting.
# =====================================================
@router.get("/application-stage")
def get_jobs_in_application_stage(
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    recruiter = current["user"]
    
    jobs = db.query(Job).filter(
        Job.recruiter_id == recruiter.id,
        Job.stage == "application"
    ).all()
    
    # Get application counts
    application_counts = dict(
        db.query(JobApplication.job_id, func.count(JobApplication.id))
        .filter(JobApplication.job_id.in_([job.id for job in jobs]))
        .group_by(JobApplication.job_id)
        .all()
    )
    
    result = []
    for job in jobs:
        result.append({
            "id": job.id,
            "title": job.title,
            "role_level": job.role_level,
            "applicants": application_counts.get(job.id, 0),
        })
    
    return result


# =====================================================
# 2.6️⃣ GET ALL RECRUITER JOBS (FOR AI INTERVIEW)
# -----------------------------------------------------
# Fetches all jobs for the recruiter regardless of stage.
# Used for AI Interview Results page.
# =====================================================
@router.get("/all-jobs")
def get_all_recruiter_jobs(
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """Get all jobs for the current recruiter (for AI Interview Results)."""
    recruiter = current["user"]
    
    jobs = db.query(Job).filter(
        Job.recruiter_id == recruiter.id
    ).order_by(Job.created_at.desc()).all()
    
    # Get application counts
    application_counts = dict(
        db.query(JobApplication.job_id, func.count(JobApplication.id))
        .filter(JobApplication.job_id.in_([job.id for job in jobs]))
        .group_by(JobApplication.job_id)
        .all()
    )
    
    result = []
    for job in jobs:
        result.append({
            "id": job.id,
            "title": job.title,
            "role_level": job.role_level,
            "applicants": application_counts.get(job.id, 0),
        })
    
    return result


# =====================================================
# 3️⃣ GET SINGLE JOB DETAILS
# -----------------------------------------------------
# Fetches full job data for the recruiter.
# Used when loading edit/setup screens.
# =====================================================
@router.get("/{job_id}")
def get_job(
    job_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    job = db.query(Job).filter(Job.id == job_id).first()

    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    if job.recruiter_id != current["user"].id:
        raise HTTPException(status_code=403, detail="Not authorized")

    return job


# =====================================================
# 3️⃣ AI-GENERATED JOB DESCRIPTION (DUMMY)
# -----------------------------------------------------
# Generates a sample job description using job data.
# DOES NOT save automatically.
# Frontend must call PUT /jobs/{job_id} to save.
# =====================================================
@router.post("/{job_id}/ai-description")
def generate_ai_description(
    job_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    job = db.query(Job).filter(Job.id == job_id).first()
    
    if not job:
        raise HTTPException(status_code=404)

    if job.recruiter_id != current["user"].id:
        raise HTTPException(status_code=403)

    print(job.title)

    description = generate_job_description(
        title=job.title,
        role_level=job.role_level,
        experience_min=job.experience_min,
        experience_max=job.experience_max,
        company_name=current["user"].company_name,
        existing_description=job.description
    )
    print(description)

    return {
        "description": description,
        "generated_by": "groq",
    }


# =====================================================
# 4️⃣ UPDATE JOB DETAILS
# -----------------------------------------------------
# Saves edited job fields (description, title, etc).
# Used after AI description or manual edits.
# =====================================================
@router.put("/{job_id}")
def update_job(
    job_id: int,
    data: JobUpdate,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    job = db.query(Job).filter(Job.id == job_id).first()

    if not job:
        raise HTTPException(status_code=404)

    if job.recruiter_id != current["user"].id:
        raise HTTPException(status_code=403)

    for field, value in data.dict(exclude_unset=True).items():
        setattr(job, field, value)

    db.commit()
    return {"message": "Job updated"}


# =====================================================
# 5️⃣ AI-GENERATED INTERVIEW SETUP (DUMMY)
# -----------------------------------------------------
# Generates domains + skills based on job title.
# DOES NOT save automatically.
# Frontend can edit and then save via PUT /setup.
# =====================================================
@router.post("/{job_id}/ai-setup")
def generate_ai_setup(
    job_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    job = db.query(Job).filter(Job.id == job_id).first()

    if not job:
        raise HTTPException(status_code=404)

    if job.recruiter_id != current["user"].id:
        raise HTTPException(status_code=403)

    setup = generate_interview_setup(
        title=job.title,
        role_level=job.role_level,
        experience_min=job.experience_min,
        experience_max=job.experience_max,
        job_description=job.description,
        existing_domains=json.loads(job.interview_domains)
        if job.interview_domains
        else None,
        existing_core_skills=json.loads(job.core_skills)
        if job.core_skills
        else None,
        existing_optional_skills=json.loads(job.optional_skills)
        if job.optional_skills
        else None,
    )

    return {
        "domains": setup["domains"],
        "core_skills": setup["core_skills"],
        "optional_skills": setup["optional_skills"],
        "generated_by": "groq",
    }


# =====================================================
# 6️⃣ SAVE INTERVIEW SETUP (MANUAL OR AI-EDITED)
# -----------------------------------------------------
# Persists the final interview setup chosen by recruiter.
# =====================================================
@router.put("/{job_id}/setup")
def save_interview_setup(
    job_id: int,
    data: JobInterviewSetup,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    job = db.query(Job).filter(Job.id == job_id).first()

    if not job:
        raise HTTPException(status_code=404)

    if job.recruiter_id != current["user"].id:
        raise HTTPException(status_code=403)

    job.interview_domains = json.dumps(data.domains)
    job.core_skills = json.dumps(data.core_skills)
    job.optional_skills = json.dumps(data.optional_skills)

    db.commit()
    return {"message": "Interview setup saved"}


# =====================================================
# 7️⃣ FINALIZE JOB
# -----------------------------------------------------
# Marks job as "open".
# After this, job is ready for applications.
# =====================================================
@router.post("/{job_id}/finalize")
def finalize_job(
    job_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    job = db.query(Job).filter(Job.id == job_id).first()

    if not job:
        raise HTTPException(status_code=404)

    if job.recruiter_id != current["user"].id:
        raise HTTPException(status_code=403)

    job.status = "open"
    db.commit()

    return {
        "message": "Job finalized successfully",
        "status": job.status,
    }
