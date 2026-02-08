from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import Dict, Any

from pydantic import BaseModel
from app.core.deps import get_db
from app.core.auth import get_current_user


from app.models.resume_model import Resume
from app.models.resume_project_repo_model import ResumeProjectRepoMap
from app.models.candidate_model import Candidate

from app.services.resume_shortlisting_service import run_full_shortlist
from app.models.job_model import Job
from app.models.shortlisted_resume_model import ResumeEvaluation
from app.models.job_application_model import JobApplication

router = APIRouter(prefix="/shortlist", tags=["Shortlist"])


@router.get("/resumes/{job_id}")
def get_resumes_for_shortlisting(
    job_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """
    Get all resumes for a specific job and run AI shortlisting (Node 1).
    Only recruiters can access this.
    """

    # 1️⃣ Authorization
    if current["role"] != "recruiter":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only recruiters can access shortlisting data",
        )
        
    # check if recruiter owns the job
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job or job.recruiter_id != current["user"].id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this job's resumes",
        )   

    # 2️⃣ Fetch resumes
    resumes = db.query(Resume).filter(Resume.job_id == job_id).all()

    if not resumes:
        return {
            "job_id": job_id,
            "total_resumes": 0,
            "resumes": [],
        }

    # 3️⃣ Check if evaluations already exist for ALL resumes
    all_have_evaluations = True
    for resume in resumes:
        existing_eval = (
            db.query(ResumeEvaluation)
            .filter(
                ResumeEvaluation.job_id == job_id,
                ResumeEvaluation.resume_id == resume.id,
            )
            .first()
        )
        if not existing_eval:
            all_have_evaluations = False
            break
    
    # If all resumes already have evaluations, return them immediately
    if all_have_evaluations:
        shortlisted_resumes = []
        for resume in resumes:
            candidate = db.query(Candidate).filter(Candidate.id == resume.candidate_id).first()
            repos = db.query(ResumeProjectRepoMap).filter(ResumeProjectRepoMap.resume_id == resume.id).all()
            
            repos_data = [
                {
                    "id": repo.id,
                    "project_name": repo.project_name,
                    "repo_name": repo.repo_name,
                    "repo_url": repo.repo_url,
                    "is_private": repo.is_private,
                    "primary_language": repo.primary_language,
                    "commit_count": repo.commit_count,
                    "total_contributors": repo.total_contributors,
                    "candidate_commit_count": repo.candidate_commit_count,
                    "first_commit_at": repo.first_commit_at,
                    "last_commit_at": repo.last_commit_at,
                    "avg_commits_per_day": repo.avg_commits_per_day,
                    "active_days": repo.active_days,
                    "longest_gap_days": repo.longest_gap_days,
                    "commit_burst_score": repo.commit_burst_score,
                    "weekend_commit_ratio": repo.weekend_commit_ratio,
                    "structure": repo.structure,
                    "has_readme": repo.has_readme,
                    "has_tests": repo.has_tests,
                    "has_ci": repo.has_ci,
                    "has_docker": repo.has_docker,
                    "created_at": repo.created_at,
                }
                for repo in repos
            ]
            
            existing_eval = db.query(ResumeEvaluation).filter(
                ResumeEvaluation.job_id == job_id,
                ResumeEvaluation.resume_id == resume.id,
            ).first()
            
            resume_data = {
                "resume_id": resume.id,
                "candidate_id": resume.candidate_id,
                "candidate_name": candidate.name if candidate else None,
                "candidate_email": candidate.email if candidate else None,
                "job_id": resume.job_id,
                "resume_url": resume.resume_url,
                "resume_text": resume.resume_text,
                "resume_summary": resume.resume_summary,
                "resume_structured": resume.resume_structured,
                "github_url": resume.github_url,
                "github_verified": resume.github_verified,
                "github_score": resume.github_score,
                "created_at": resume.created_at,
                "github_repos": repos_data,
                "total_repos": len(repos_data),
                "shortlist_evaluation": existing_eval.result if existing_eval else {},
            }
            shortlisted_resumes.append(resume_data)
        
        return {
            "job_id": job_id,
            "total_resumes": len(shortlisted_resumes),
            "resumes": shortlisted_resumes,
        }

    # 4️⃣ If not all have evaluations, run the full pipeline
    # fetch from db  job details using id 
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job not found",
        )
        
    job_context = {
        "min_experience": job.experience_min,
        "core_skills": job.core_skills,
        "job_description": job.description,
        "role_level": job.role_level,
    }

    shortlisted_resumes = []

    # 5️⃣ Process each resume
    for resume in resumes:
        candidate = (
            db.query(Candidate)
            .filter(Candidate.id == resume.candidate_id)
            .first()
        )

        repos = (
            db.query(ResumeProjectRepoMap)
            .filter(ResumeProjectRepoMap.resume_id == resume.id)
            .all()
        )

        repos_data = [
            {
                "id": repo.id,
                "project_name": repo.project_name,
                "repo_name": repo.repo_name,
                "repo_url": repo.repo_url,
                "is_private": repo.is_private,
                "primary_language": repo.primary_language,
                "commit_count": repo.commit_count,
                "total_contributors": repo.total_contributors,
                "candidate_commit_count": repo.candidate_commit_count,
                "first_commit_at": repo.first_commit_at,
                "last_commit_at": repo.last_commit_at,
                "avg_commits_per_day": repo.avg_commits_per_day,
                "active_days": repo.active_days,
                "longest_gap_days": repo.longest_gap_days,
                "commit_burst_score": repo.commit_burst_score,
                "weekend_commit_ratio": repo.weekend_commit_ratio,
                "structure": repo.structure,
                "has_readme": repo.has_readme,
                "has_tests": repo.has_tests,
                "has_ci": repo.has_ci,
                "has_docker": repo.has_docker,
                "created_at": repo.created_at,
            }
            for repo in repos
        ]

        # 🔹 Resume payload sent to AI
        resume_data: Dict[str, Any] = {
            "resume_id": resume.id,
            "candidate_id": resume.candidate_id,
            "candidate_name": candidate.name if candidate else None,
            "candidate_email": candidate.email if candidate else None,
            "job_id": resume.job_id,
            "resume_url": resume.resume_url,
            "resume_text": resume.resume_text,
            "resume_summary": resume.resume_summary,
            "resume_structured": resume.resume_structured,
            "github_url": resume.github_url,
            "github_verified": resume.github_verified,
            "github_score": resume.github_score,
            "created_at": resume.created_at,
            "github_repos": repos_data,
            "total_repos": len(repos_data),
        }

        # Check if this specific resume already has an evaluation
        existing_eval = (
            db.query(ResumeEvaluation)
            .filter(
                ResumeEvaluation.job_id == job_id,
                ResumeEvaluation.resume_id == resume.id,
            )
            .first()
        )

        # If evaluation exists, use it; otherwise run the pipeline
        if existing_eval:
            shortlist_result = existing_eval.result
        else:
            # 🤖 RUN FULL SHORTLISTING GRAPH (5 nodes)
            shortlist_result = run_full_shortlist(
                job=job_context,
                resume=resume_data,
            )

            decision = shortlist_result.get("decision")
            is_selected_for_ai = (decision == "ai_interview")

            # Store new evaluation
            new_eval = ResumeEvaluation(
                job_id=job_id,
                resume_id=resume.id,
                result=shortlist_result,
                selected_for_ai_interview=is_selected_for_ai,
            )
            db.add(new_eval)

            # Update JobApplication status
            job_app = (
                db.query(JobApplication)
                .filter(
                    JobApplication.job_id == job_id,
                    JobApplication.candidate_id == resume.candidate_id
                )
                .first()
            )

            if job_app:
                if decision == "ai_interview":
                    job_app.status = "resume shortlisted for ai interview"
                elif decision == "reject":
                    job_app.status = "rejected"

            db.commit()

        shortlisted_resumes.append(
            {
                **resume_data,
                "shortlist_evaluation": shortlist_result,
            }
        )

    # After processing all resumes, update job status
    job.status = "closed"
    job.stage = "resume shortlisted"
    db.commit()

    return {
        "job_id": job_id,
        "total_resumes": len(shortlisted_resumes),
        "resumes": shortlisted_resumes,
    }


@router.get("/resume/{resume_id}/repos")
def get_resume_repos(
    resume_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """
    Get all GitHub repos for a specific resume.
    """

    resume = db.query(Resume).filter(Resume.id == resume_id).first()

    if not resume:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resume not found",
        )

    repos = (
        db.query(ResumeProjectRepoMap)
        .filter(ResumeProjectRepoMap.resume_id == resume_id)
        .all()
    )

    repos_data = [
        {
            "id": repo.id,
            "project_name": repo.project_name,
            "repo_name": repo.repo_name,
            "repo_url": repo.repo_url,
            "is_private": repo.is_private,
            "primary_language": repo.primary_language,
            "commit_count": repo.commit_count,
            "total_contributors": repo.total_contributors,
            "candidate_commit_count": repo.candidate_commit_count,
            "first_commit_at": repo.first_commit_at,
            "last_commit_at": repo.last_commit_at,
            "avg_commits_per_day": repo.avg_commits_per_day,
            "active_days": repo.active_days,
            "longest_gap_days": repo.longest_gap_days,
            "commit_burst_score": repo.commit_burst_score,
            "weekend_commit_ratio": repo.weekend_commit_ratio,
            "structure": repo.structure,
            "has_readme": repo.has_readme,
            "has_tests": repo.has_tests,
            "has_ci": repo.has_ci,
            "has_docker": repo.has_docker,
            "created_at": repo.created_at,
        }
        for repo in repos
    ]

    return {
        "resume_id": resume_id,
        "total_repos": len(repos_data),
        "repos": repos_data,
    }


class ManualReviewRequest(BaseModel):
    decision: str  # "proceed" or "reject"
    job_id: int | None = None


@router.put("/review/{resume_id}")
def manual_review_resume(
    resume_id: int,
    review_data: ManualReviewRequest,
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    """
    Manually review a candidate (Proceed or Reject).
    """

    # 1. Get the Resume to find the job_id if not provided
    resume = db.query(Resume).filter(Resume.id == resume_id).first()
    if not resume:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resume not found",
        )

    job_id = review_data.job_id or resume.job_id

    # 2. Check authorization (Recruiter only)
    if current["role"] != "recruiter":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only recruiters can review candidates",
        )

    # Verify job ownership
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job or job.recruiter_id != current["user"].id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this job",
        )

    # 3. Update JobApplication
    job_app = (
        db.query(JobApplication)
        .filter(
            JobApplication.job_id == job_id, JobApplication.candidate_id == resume.candidate_id
        )
        .first()
    )

    if not job_app:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job Application not found",
        )

    # 4. Update ResumeEvaluation
    existing_eval = (
        db.query(ResumeEvaluation)
        .filter(
            ResumeEvaluation.job_id == job_id,
            ResumeEvaluation.resume_id == resume_id,
        )
        .first()
    )

    if review_data.decision == "proceed":
        job_app.status = "resume shortlisted for ai interview"
        if existing_eval:
            existing_eval.selected_for_ai_interview = True
    elif review_data.decision == "reject":
        job_app.status = "rejected"
        if existing_eval:
            existing_eval.selected_for_ai_interview = False
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid decision. Must be 'proceed' or 'reject'",
        )

    db.commit()

    return {"message": "Review status updated successfully", "status": job_app.status}

