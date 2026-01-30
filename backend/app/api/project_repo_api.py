from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import get_db
from app.core.auth import get_current_user
from app.models.resume_project_repo_model import ResumeProjectRepoMap
from app.services.github_repo_analysis import analyze_repo
from app.utils.temp_token_store import get_github_token

router = APIRouter(prefix="/projects")


@router.post("/map-repo")
def map_project_to_repo(
    resume_id: int,
    project_name: str,
    repo_full_name: str,
    db: Session = Depends(get_db),
    current=Depends(get_current_user)
):
    user_id = current["user"].id

    # 1️⃣ Get OAuth token
    token = get_github_token(db, user_id)
    if not token:
        raise HTTPException(401, "GitHub not connected")

    # 2️⃣ Analyze repo (GitHub API calls)
    repo_data = analyze_repo(token, repo_full_name)
    
    
    
    if not repo_data:
        raise HTTPException(404, "Repository not found or inaccessible")

    # 3️⃣ Extract nested data
    structure = repo_data.get("structure", {}) or {}
    churn = repo_data.get("churn", {}) or {}

    # 4️⃣ Create mapping
    mapping = ResumeProjectRepoMap(
        resume_id=resume_id,
        project_name=project_name,
        
        # Repo identifiers
        repo_name=repo_data.get("name", ""),
        repo_url=repo_data.get("html_url", ""),
        is_private=repo_data.get("private", False),
        primary_language=repo_data.get("language"),
        
        # Commit statistics
        commit_count=repo_data.get("commit_count"),
        total_contributors=repo_data.get("total_contributors"),
        candidate_commit_count=repo_data.get("candidate_commit_count"),
        first_commit_at=repo_data.get("first_commit_at"),
        last_commit_at=repo_data.get("last_commit_at"),
        
        # Activity metrics
        avg_commits_per_day=repo_data.get("avg_commits_per_day"),
        active_days=repo_data.get("active_days"),
        longest_gap_days=repo_data.get("longest_gap_days"),
        commit_burst_score=repo_data.get("commit_burst_score"),
        weekend_commit_ratio=repo_data.get("weekend_commit_ratio"),
        
        # Structure
        structure=structure,
        has_readme=repo_data.get("has_readme", False) or structure.get("has_readme", False),
        has_tests=structure.get("has_tests", False),
        has_ci=repo_data.get("has_ci", False) or structure.get("has_ci", False),
        has_docker=repo_data.get("has_docker", False) or structure.get("has_docker", False),
        has_dependencies=structure.get("has_dependencies", False),
        total_files=structure.get("total_files"),
        total_dirs=structure.get("total_dirs"),
        
        # Churn
        churn_window=churn.get("churn_window"),
        total_churn=churn.get("total_churn"),
        core_size_bucket=churn.get("core_size_bucket"),
    )

    db.add(mapping)
    db.commit()
    db.refresh(mapping)

    # 5️⃣ Return response with key metrics
    return {
        "message": "Project mapped to GitHub repo successfully",
        "mapping_id": mapping.id,
        "summary": {
            "repo_name": mapping.repo_name,
            "repo_url": mapping.repo_url,
            "primary_language": mapping.primary_language,
            "commit_count": mapping.commit_count,
            "candidate_commit_count": mapping.candidate_commit_count,
            "active_days": mapping.active_days,
            "core_size_bucket": mapping.core_size_bucket,
            "total_churn": mapping.total_churn,
            "has_tests": mapping.has_tests,
            "has_ci": mapping.has_ci,
            "has_dependencies": mapping.has_dependencies
        }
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

