from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import get_db
from app.core.auth import get_current_user
from app.models.resume_project_repo_model import ResumeProjectRepoMap
from app.services.github_repo_analysis import analyze_repo
from app.utils.temp_token_store import get_temp_token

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
    current=Depends(get_current_user),
):
    user_id = "local-dev-user"

    # 1️⃣ Get OAuth token
    token = get_temp_token(user_id)  # MUST MATCH CALLBACK
    if not token:
        raise HTTPException(401, "GitHub not connected")

    # 2️⃣ Analyze repo (GitHub API calls)
    repo_data = analyze_repo(token, repo_full_name)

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

        has_readme=repo_data["has_readme"],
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

    print("total_contributors:", mapping.total_contributors)
    print("candidate_commit_count:", mapping.candidate_commit_count)
    print("has_readme:", mapping.has_readme)
    print("has_tests:", mapping.has_tests)
    print("has_ci:", mapping.has_ci)
    print("has_docker:", mapping.has_docker)

    print("=====================================")
    
    

    db.add(mapping)
    db.commit()
    db.refresh(mapping)

    return {
        "message": "Project mapped to GitHub repo successfully",
        "mapping_id": mapping.id,
    }

