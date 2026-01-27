from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
import json

from app.core.deps import get_db
from app.core.auth import get_current_user
from app.models.resume_project_repo_model import ResumeProjectRepoMap
from app.services.github_repo_analysis import analyze_repo
from app.utils.temp_token_store import get_github_token

router = APIRouter(prefix="/projects")

from datetime import datetime


def parse_github_datetime(value: str | None):
    if not value:
        return None
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


@router.post("/map-repo")
def map_project_to_repo(
    resume_id: int,
    project_name: str,
    repo_full_name: str,
    db: Session = Depends(get_db),
    current=Depends(get_current_user)
):
    user_id = current["user"].id  # MUST MATCH CALLBACK

    # 1️⃣ Get OAuth token
    token = get_github_token(db, user_id)  # MUST MATCH CALLBACK
    print("OAuth Token:", token)
    if not token:
        raise HTTPException(401, "GitHub not connected")

    # 2️⃣ Analyze repo (GitHub API calls)
  
    repo_data = analyze_repo(token, repo_full_name)
    
    print("========== REPO DATA ==========")
    print(repo_data)
    
    print(f"DEBUG analyzed dict: {repo_data}")
    print(f"DEBUG total_contributors: {repo_data.get('total_contributors')}")
    print(f"DEBUG candidate_commit_count: {repo_data.get('candidate_commit_count')}")

    # 3️⃣ Persist mapping
    mapping = ResumeProjectRepoMap(
    resume_id=resume_id,
    project_name=project_name,

    repo_name=repo_data["name"],
    repo_url=repo_data["html_url"],
    is_private=repo_data["private"],

    primary_language=repo_data["language"],
    commit_count=repo_data["commit_count"],
    first_commit_at=repo_data["first_commit_at"],
    last_commit_at=repo_data["last_commit_at"],

    total_contributors=repo_data["total_contributors"],
    candidate_commit_count=repo_data["candidate_commit_count"],

    avg_commits_per_day=repo_data.get("avg_commits_per_day"),
    active_days=repo_data.get("active_days"),
    longest_gap_days=repo_data.get("longest_gap_days"),
    commit_burst_score=repo_data.get("commit_burst_score"),
    weekend_commit_ratio=repo_data.get("weekend_commit_ratio"),

    # ✅ ADD THIS
    structure=repo_data.get("structure"),  # SQLAlchemy handles JSON automatically

    has_readme=repo_data["has_readme"],
    has_tests=repo_data["structure"].get("has_tests") if repo_data.get("structure") else None,
    has_ci=repo_data["has_ci"],
    has_docker=repo_data["has_docker"],
)
    print("========== MAPPING DETAILS ==========")
    print("resume_id:", mapping.resume_id)
    print("project_name:", mapping.project_name)

    print("repo_name:", mapping.repo_name)
    print("repo_url:", mapping.repo_url)
    print("is_private:", mapping.is_private)
    print("primary_language:", mapping.primary_language)

    print("commit_count:", mapping.commit_count)
    print("first_commit_at:", mapping.first_commit_at, type(mapping.first_commit_at))
    print("last_commit_at:", mapping.last_commit_at, type(mapping.last_commit_at))
    print("first_commit_at (raw):", repo_data["first_commit_at"], type(repo_data["first_commit_at"]))
    print("avg commits per day:", mapping.avg_commits_per_day)
    print("active_days:", mapping.active_days)
    print("longest_gap_days:", mapping.longest_gap_days)
    print("commit_burst_score:", mapping.commit_burst_score)
    print("weekend_commit_ratio:", mapping.weekend_commit_ratio)
    

    print("total_contributors:", mapping.total_contributors)
    print("candidate_commit_count:", mapping.candidate_commit_count)
    print("has_readme:", mapping.has_readme)
    print("has_tests:", mapping.has_tests)
    print("has_ci:", mapping.has_ci)
    print("has_docker:", mapping.has_docker)
    print(mapping.structure)

    print("=====================================")
    
    

    db.add(mapping)
    db.commit()
    db.refresh(mapping)

    return {
        "message": "Project mapped to GitHub repo successfully",
        "mapping_id": mapping.id,
    }

