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

    jobs = (
        db.query(Job)
        .filter(Job.status == "open")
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
        raise HTTPException(status_code=400, detail="Already applied")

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

    print(parsed["resume_structured"])
    print(parsed["resume_summary"])
    
    print("Projects in resume structured:")
    print(parsed["resume_structured"].get("projects"))
    
    

    github_url = (
        github_url
        or (
            parsed["resume_structured"].get("github_url")
            if parsed["resume_structured"]
            else None
         )
    )

    github_url = normalize_github_url(github_url)

         
    # --------------------------------------------------
    # 7️⃣ Create Resume record
    # --------------------------------------------------
    resume_record = Resume(
        candidate_id=candidate.id,
        job_id=job_id,
        resume_url=file_path,
        resume_text=parsed["resume_text"],
        resume_summary=parsed["resume_summary"],
        resume_structured=parsed["resume_structured"],
        github_url=github_url,
    )

    print(resume_record.resume_structured)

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
    }
