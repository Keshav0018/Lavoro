from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
import requests

from app.core.deps import get_db
from app.core.auth import get_current_user
from app.models.resume_project_repo_model import ResumeProjectRepoMap
from app.models.resume_model import Resume
from app.services.github_repo_analysis import analyze_repo
from app.utils.temp_token_store import get_github_token
from fastapi import BackgroundTasks

from app.core.database import SessionLocal
from datetime import datetime

router = APIRouter(prefix="/projects")

def run_github_analysis_job(mapping_id: int, user_id: int):
    db = SessionLocal()

    
    try:
        mapping = db.query(ResumeProjectRepoMap).get(mapping_id)
        print("Running GitHub analysis for mapping ID:", mapping.project_name)
        if not mapping:
            return

        token = get_github_token(db, user_id)
        if not token:
            mapping.analysis_status = "failed"
            db.commit()
            return

        repo_data = analyze_repo(token, mapping.repo_name)
        if not repo_data:
            mapping.analysis_status = "failed"
            db.commit()
            return

        # Save analysis
        mapping.repo_name = repo_data.get("name")
        mapping.repo_url = repo_data.get("html_url")
        mapping.primary_language = repo_data.get("language")
        mapping.is_private = repo_data.get("private", False)

        mapping.commit_count = repo_data.get("commit_count")
        mapping.candidate_commit_count = repo_data.get("candidate_commit_count")
        mapping.total_contributors = repo_data.get("total_contributors")
        mapping.first_commit_at = repo_data.get("first_commit_at")
        mapping.last_commit_at = repo_data.get("last_commit_at")

        mapping.avg_commits_per_day = repo_data.get("avg_commits_per_day")
        mapping.active_days = repo_data.get("active_days")
        mapping.longest_gap_days = repo_data.get("longest_gap_days")
        mapping.commit_burst_score = repo_data.get("commit_burst_score")
        mapping.weekend_commit_ratio = repo_data.get("weekend_commit_ratio")

        mapping.structure = repo_data.get("structure")
        mapping.churn = repo_data.get("churn")

        mapping.analysis_status = "completed"
        mapping.analyzed_at = datetime.utcnow()

        db.commit()
        print("GitHub analysis completed for mapping ID:", mapping.project_name)
        print(mapping.active_days)
        print(mapping.commit_burst_score)
        print(mapping.structure)
        print(mapping.repo_url)
        print(mapping.repo_name)
        print("Everyhting")
        print(mapping.candidate_commit_count)
        

    except Exception:
        mapping.analysis_status = "failed"
        db.commit()
    finally:
        db.close()


@router.post("/map-repo")
def map_project_to_repo(
    resume_id: int,
    project_name: str,
    repo_full_name: str,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current=Depends(get_current_user)
):
    user_id = current["user"].id

    token = get_github_token(db, user_id)
    if not token:
        raise HTTPException(401, "GitHub not connected")

    # Save mapping only
    mapping = ResumeProjectRepoMap(
    resume_id=resume_id,
    project_name=project_name,

       # REQUIRED
    repo_name=repo_full_name,
    repo_url="updated after analysis",

    analysis_status="pending"
)

    db.add(mapping)
    db.commit()
    db.refresh(mapping)

    # Queue background analysis
    background_tasks.add_task(
        run_github_analysis_job,
        mapping.id,
        user_id
    )

    return {
        "message": "Repo mapped successfully. Analysis in progress.",
        "mapping_id": mapping.id,
        "status": "pending"
    }




@router.get("/repo-mapping/{resume_id}")
def get_repo_mappings(
    resume_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_user)
):
    """Get all repo mappings for a resume."""
    mappings = db.query(ResumeProjectRepoMap).filter(
        ResumeProjectRepoMap.resume_id == resume_id
    ).all()

    return {
        "resume_id": resume_id,
        "total_mappings": len(mappings),
        "mappings": [
            {
                "id": m.id,
                "project_name": m.project_name,
                "repo_name": m.repo_name,
                "repo_url": m.repo_url,
                "primary_language": m.primary_language,
                "commit_count": m.commit_count,
                "candidate_commit_count": m.candidate_commit_count,
                "active_days": m.active_days,
                "weekend_commit_ratio": m.weekend_commit_ratio,
                "core_size_bucket": m.core_size_bucket,
                "total_churn": m.total_churn,
                "has_readme": m.has_readme,
                "has_tests": m.has_tests,
                "has_ci": m.has_ci,
                "has_dependencies": m.has_dependencies,
                "total_files": m.total_files,
                "total_dirs": m.total_dirs,
                "created_at": m.created_at
            }
            for m in mappings
        ]
    }


@router.delete("/repo-mapping/{mapping_id}")
def delete_repo_mapping(
    mapping_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_user)
):
    """Delete a repo mapping."""
    mapping = db.query(ResumeProjectRepoMap).filter(
        ResumeProjectRepoMap.id == mapping_id
    ).first()

    if not mapping:
        raise HTTPException(404, "Mapping not found")

    db.delete(mapping)
    db.commit()

    return {"message": "Mapping deleted successfully"}


# =====================================================
# GET PROJECTS FROM RESUME
# =====================================================
@router.get("/resume/{resume_id}/projects")
def get_resume_projects(
    resume_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_user)
):
    """Get projects extracted from resume structured data."""
    resume = db.query(Resume).filter(Resume.id == resume_id).first()
    
    if not resume:
        raise HTTPException(404, "Resume not found")
    
    # Check if current user owns this resume
    if current["role"] == "candidate" and resume.candidate_id != current["user"].id:
        raise HTTPException(403, "Not authorized to view this resume")
    
    # Get projects from resume_structured
    structured = resume.resume_structured or {}
    projects = structured.get("projects", [])
    
    # Get already mapped projects
    mapped = db.query(ResumeProjectRepoMap).filter(
        ResumeProjectRepoMap.resume_id == resume_id
    ).all()
    mapped_project_names = {m.project_name for m in mapped}
    
    return {
        "resume_id": resume_id,
        "projects": [
            {
                "name": p.get("name", "Unnamed Project"),
                "description": p.get("description", ""),
                "technologies": p.get("technologies", []),
                "is_mapped": p.get("name", "") in mapped_project_names
            }
            for p in projects
        ],
        "total_projects": len(projects),
        "mapped_count": len(mapped_project_names)
    }


# =====================================================
# GET USER'S GITHUB REPOS
# =====================================================
@router.get("/github/repos")
def get_github_repos(
    db: Session = Depends(get_db),
    current=Depends(get_current_user)
):
    """Get user's GitHub repositories."""
    user_id = current["user"].id
    
    token = get_github_token(db, user_id)
    if not token:
        raise HTTPException(401, "GitHub not connected. Please connect your GitHub account.")
    
    # Fetch repos from GitHub API
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github.v3+json"
    }
    
    repos = []
    page = 1
    per_page = 100
    
    while True:
        response = requests.get(
            f"https://api.github.com/user/repos?page={page}&per_page={per_page}&sort=updated",
            headers=headers,
            timeout=15
        )
        
        if response.status_code != 200:
            raise HTTPException(400, "Failed to fetch GitHub repos")
        
        page_repos = response.json()
        if not page_repos:
            break
            
        repos.extend(page_repos)
        
        if len(page_repos) < per_page:
            break
        page += 1
        
        # Limit to 300 repos max
        if len(repos) >= 300:
            break
    
    return {
        "total_repos": len(repos),
        "repos": [
            {
                "id": r["id"],
                "name": r["name"],
                "full_name": r["full_name"],
                "description": r["description"],
                "html_url": r["html_url"],
                "language": r["language"],
                "stargazers_count": r["stargazers_count"],
                "forks_count": r["forks_count"],
                "updated_at": r["updated_at"],
                "private": r["private"]
            }
            for r in repos
        ]
    }


# =====================================================
# CHECK GITHUB CONNECTION STATUS
# =====================================================
@router.get("/github/status")
def check_github_status(
    db: Session = Depends(get_db),
    current=Depends(get_current_user)
):
    """Check if user has connected their GitHub account."""
    user_id = current["user"].id
    token = get_github_token(db, user_id)
    
    if not token:
        return {"connected": False}
    
    # Verify token is still valid
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github.v3+json"
    }
    
    response = requests.get(
        "https://api.github.com/user",
        headers=headers,
        timeout=10
    )
    
    if response.status_code == 200:
        user_data = response.json()
        return {
            "connected": True,
            "username": user_data.get("login"),
            "avatar_url": user_data.get("avatar_url"),
            "profile_url": user_data.get("html_url")
        }
    
    return {"connected": False}

