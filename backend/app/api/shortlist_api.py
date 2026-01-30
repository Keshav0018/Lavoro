from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import Dict, Any

from app.core.deps import get_db
from app.core.auth import get_current_user

from app.models.resume_model import Resume
from app.models.resume_project_repo_model import ResumeProjectRepoMap
from app.models.candidate_model import Candidate

from app.services.resume_shortlisting_service import run_full_shortlist
from app.models.job_model import Job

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

    # 3️⃣ Process each resume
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

        # 🤖 RUN FULL SHORTLISTING GRAPH (5 nodes)
        shortlist_result = run_full_shortlist(
            job=job_context,
            resume=resume_data,
        )

        shortlisted_resumes.append(
            {
                **resume_data,
                "shortlist_evaluation": shortlist_result,
            }
        )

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
