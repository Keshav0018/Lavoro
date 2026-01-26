from fastapi import APIRouter, HTTPException, Depends
from app.utils.temp_token_store import get_temp_token
from app.services.github_service import fetch_user_repos_oauth
from app.core.auth import get_current_user

router = APIRouter(prefix="/github", tags=["GitHub"])

from fastapi import APIRouter, HTTPException
from app.utils.temp_token_store import get_temp_token
from app.services.github_service import fetch_user_repos_oauth

router = APIRouter(prefix="/github", tags=["GitHub"])


@router.get("/repos")
def get_github_repos():
    user_id = "local-dev-user"  # MUST MATCH CALLBACK

    token = get_temp_token(user_id)
    if not token:
        raise HTTPException(401, "GitHub not connected")

    repos = fetch_user_repos_oauth(token)

    return {
        "total": len(repos),
        "repos": repos,
    }
