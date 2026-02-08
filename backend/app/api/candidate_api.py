from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    UploadFile,
    File,
    Form,
)
import uuid
from sqlalchemy.orm import Session

from app.core.deps import get_db
from app.core.security import hash_password
from app.core.auth import create_access_token, get_current_user
from app.models.candidate_model import Candidate
from app.schemas.candidate_schema import CandidateSignup
from app.models.resume_model import Resume
from app.models.job_application_model import JobApplication
from app.models.job_model import Job
from app.models.recruiter_model import Recruiter
from app.models.shortlisted_resume_model import ResumeEvaluation
from app.models.interview_session_model import InterviewSession
import os
from app.services.resume_parser import process_resume
import json

from app.utils.github import normalize_github_url


UPLOAD_DIR = "uploads/resumes"
os.makedirs(UPLOAD_DIR, exist_ok=True)


router = APIRouter(prefix="/candidates", tags=["Candidates"])


# =====================================================
# CANDIDATE SIGNUP
# =====================================================
@router.post("/signup")
def candidate_signup(
    data: CandidateSignup,
    db: Session = Depends(get_db),
):
    # ---- Check if email already exists ----
    existing_candidate = (
        db.query(Candidate)
        .filter(Candidate.email == data.email)
        .first()
    )

    if existing_candidate:
        raise HTTPException(
            status_code=400,
            detail="Email already registered",
        )

    # ---- Create candidate ----
    candidate = Candidate(
        name=data.name,
        email=data.email,
        password_hash=hash_password(data.password),
    )

    db.add(candidate)
    db.commit()
    db.refresh(candidate)

    # ---- Create JWT token ----
    token = create_access_token(
        user_id=candidate.id,
        role="candidate",
    )

    return {
        "message": "Candidate registered successfully",
        "access_token": token,
        "token_type": "bearer",
    }
    
    
 #=====================================================
# 2️⃣ GET ALL OPEN JOBS (CANDIDATE VIEW)
# =====================================================
@router.get("/jobs")
def get_open_jobs(
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    
    # ---- Only candidates allowed ----
    if current["role"] != "candidate":
        raise HTTPException(
            status_code=403,
            detail="Only candidates can view jobs",
        )

    candidate = current["user"]
    
    # Get job IDs that candidate has already applied to
    applied_job_ids = (
        db.query(JobApplication.job_id)
        .filter(JobApplication.candidate_id == candidate.id)
        .subquery()
    )

    # Get open jobs that candidate hasn't applied to
    jobs = (
        db.query(Job)
        .filter(Job.status == "open")
        .filter(Job.id.notin_(applied_job_ids))
        .order_by(Job.created_at.desc())
        .all()
    )

    return jobs

@router.post("/apply")
def apply_to_job(
    job_id: int = Form(...),
    resume: UploadFile = File(...),
    github_url: str | None = Form(None),
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    # --------------------------------------------------
    # 1️⃣ Authorization
    # --------------------------------------------------
    if current["role"] != "candidate":
        raise HTTPException(status_code=403, detail="Only candidates can apply")

    candidate = current["user"]

    # --------------------------------------------------
    # 2️⃣ Job validation
    # --------------------------------------------------
    job = (
        db.query(Job)
        .filter(Job.id == job_id, Job.status == "open")
        .first()
    )

    if not job:
        raise HTTPException(status_code=404, detail="Job not found or not open")

    # --------------------------------------------------
    # 3️⃣ Prevent duplicate applications
    # --------------------------------------------------
    exists = (
        db.query(JobApplication)
        .filter(
            JobApplication.job_id == job_id,
            JobApplication.candidate_id == candidate.id,
        )
        .first()
    )

    if exists:
        raise HTTPException(status_code=400, detail="You have already applied to this job")

    # --------------------------------------------------
    # 4️⃣ Validate resume file type
    # --------------------------------------------------
    allowed_types = {
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }

    if resume.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="Invalid resume format")

    # --------------------------------------------------
    # 5️⃣ Save resume file
    # --------------------------------------------------
    ext = resume.filename.split(".")[-1].lower()
    filename = f"job_{job_id}_candidate_{candidate.id}_{uuid.uuid4()}.{ext}"
    file_path = os.path.join(UPLOAD_DIR, filename)

    with open(file_path, "wb") as f:
        f.write(resume.file.read())

    # --------------------------------------------------
    # 6️⃣ Parse resume (text + summary + structured)
    # --------------------------------------------------
    parsed = process_resume(file_path)
    
    # Safely get structured data (may be None if parsing failed)
    resume_structured = parsed.get("resume_structured") or {}
    print("parsed", parsed.get("resume_structured"))
    
    # Validate that resume was parsed successfully
    if not resume_structured or not isinstance(resume_structured, dict) or len(resume_structured) == 0:
        # Delete the uploaded file since parsing failed
        if os.path.exists(file_path):
            os.remove(file_path)
        raise HTTPException(
            status_code=400,
            detail="Failed to parse resume. Please ensure your resume is properly formatted and try uploading again."
        )
    
    print("Resume structured:", resume_structured)
    print("Resume summary:", parsed.get("resume_summary"))
    print("Projects in resume structured:", resume_structured.get("projects"))

    # Get GitHub URL from form or from parsed resume
    github_url = (
        github_url
        or resume_structured.get("github_url")
    )

    github_url = normalize_github_url(github_url)

         
    # --------------------------------------------------
    # 7️⃣ Create Resume record
    # --------------------------------------------------
    resume_record = Resume(
        candidate_id=candidate.id,
        job_id=job_id,
        resume_url=file_path,
        resume_text=parsed.get("resume_text"),
        resume_summary=parsed.get("resume_summary"),
        resume_structured=resume_structured if resume_structured else None,
        github_url=github_url,
    )

    db.add(resume_record)
    db.flush()  # get resume_record.id

    # --------------------------------------------------
    # 8️⃣ Create Job Application
    # --------------------------------------------------
    application = JobApplication(
        job_id=job_id,
        candidate_id=candidate.id,
        resume_id=resume_record.id,
        status="applied",
        
    )

    db.add(application)
    db.commit()
    db.refresh(application)
    

    return {
        "message": "Application submitted successfully",
        "application_id": application.id,
        "resume_id": resume_record.id,
        "github_url": github_url,
        "candidate_id": candidate.id,
    }


# =====================================================
# 3️⃣ GET MY APPLICATIONS (CANDIDATE VIEW)
# =====================================================
@router.get("/my-applications")
def get_my_applications(
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """Get all job applications for the current candidate with job details."""
    
    if current["role"] != "candidate":
        raise HTTPException(
            status_code=403,
            detail="Only candidates can view their applications",
        )

    candidate = current["user"]
    
    # Get all applications for this candidate with job and recruiter details
    applications = (
        db.query(JobApplication, Job, Recruiter)
        .join(Job, JobApplication.job_id == Job.id)
        .join(Recruiter, Job.recruiter_id == Recruiter.id)
        .filter(JobApplication.candidate_id == candidate.id)
        .order_by(JobApplication.created_at.desc())
        .all()
    )

    result = []
    for application, job, recruiter in applications:
        result.append({
            "application_id": application.id,
            "status": application.status,
            "coding_round_status": application.coding_round_status if hasattr(application, 'coding_round_status') else "pending",
            "applied_at": application.created_at.isoformat() if application.created_at else None,
            "resume_id": application.resume_id,
            "company_name": recruiter.company_name,
            "job": {
                "id": job.id,
                "title": job.title,
                "company_name": recruiter.company_name,
                "dsa_round": job.dsa_round,
                "role_level": job.role_level,
                "experience_min": job.experience_min,
                "experience_max": job.experience_max,
                "difficulty": job.difficulty,
                "status": job.status,
                "description": job.description,
                "core_skills": json.loads(job.core_skills) if job.core_skills else [],
                "optional_skills": json.loads(job.optional_skills) if job.optional_skills else [],
                "interview_domains": json.loads(job.interview_domains) if job.interview_domains else [],
                "created_at": job.created_at.isoformat() if job.created_at else None,
            }
        })

    print(result[0].get("job").get("dsa_round"),result[0].get("status"))
    print(result[0].get("coding_round_status"))

    return {
        "total_applications": len(result),
        "applications": result
    }


# =====================================================
# 4️⃣ GET ELIGIBLE INTERVIEWS (FOR AI INTERVIEW)
# =====================================================
@router.get("/eligible-interviews")
def get_eligible_interviews(
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """
    Get all jobs where the candidate is selected for AI interview.
    
    Returns jobs where selected_for_ai_interview = True in ResumeEvaluation.
    """
    
    if current["role"] != "candidate":
        raise HTTPException(
            status_code=403,
            detail="Only candidates can view their eligible interviews",
        )

    candidate = current["user"]
    
    # Get all resumes for this candidate
    resumes = db.query(Resume).filter(Resume.candidate_id == candidate.id).all()
    resume_ids = [r.id for r in resumes]
    
    if not resume_ids:
        return {"jobs": []}
    
    # Get evaluations where candidate is selected for AI interview
    evaluations = (
        db.query(ResumeEvaluation)
        .filter(
            ResumeEvaluation.resume_id.in_(resume_ids),
            ResumeEvaluation.selected_for_ai_interview == True,
        )
        .all()
    )
    
    jobs = []
    for evaluation in evaluations:
        job = db.query(Job).filter(Job.id == evaluation.job_id).first()
        if not job:
            continue
            
        recruiter = db.query(Recruiter).filter(Recruiter.id == job.recruiter_id).first()
        
        # Check if there's an existing interview session
        existing_session = (
            db.query(InterviewSession)
            .filter(
                InterviewSession.candidate_id == candidate.id,
                InterviewSession.job_id == job.id,
            )
            .first()
        )

        print("existing_session", existing_session)
        
        jobs.append({
            "job_id": job.id,
            "job_title": job.title,
            "company_name": recruiter.company_name if recruiter else "Unknown",
            "role_level": job.role_level,
            "selected_for_interview": True,
            "interview_status": existing_session.status if existing_session else None,
            "interview_id": existing_session.interview_id if existing_session else None,
        })
    
    return {"jobs": jobs}
