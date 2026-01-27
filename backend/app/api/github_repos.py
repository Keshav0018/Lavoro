from fastapi import APIRouter, HTTPException, Depends
from app.utils.temp_token_store import get_github_token
from app.services.github_service import fetch_user_repos_oauth
from app.core.auth import get_current_user

from fastapi import APIRouter, HTTPException
from app.utils.temp_token_store import get_github_token
from app.core.auth import get_current_user
from app.services.github_service import fetch_user_repos_oauth
from app.core.deps import get_db

router = APIRouter(prefix="/github", tags=["GitHub"])


@router.get("/repos")
def get_github_repos(current=Depends(get_current_user),db=Depends(get_db)):
    user_id = current["user"].id  # MUST MATCH CALLBACK

    token = get_github_token(db,user_id)
    if not token:
        raise HTTPException(401, "GitHub not connected")

    repos = fetch_user_repos_oauth(token)

    return {
        "total": len(repos),
        "repos": repos,
    }
