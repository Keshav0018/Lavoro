import os
import requests
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import RedirectResponse
from app.utils.temp_token_store import store_github_token
from app.core.deps import get_db
from app.core.auth import get_current_user
from app.models.job_application_model import JobApplication

router = APIRouter(prefix="/auth/github", tags=["GitHub OAuth"])

CLIENT_ID = os.getenv("CLIENT_ID")
CLIENT_SECRET = os.getenv("CLIENT_SECRET")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:8080")

if not CLIENT_ID or not CLIENT_SECRET:
    raise RuntimeError("GitHub OAuth env vars missing")


# ------------------------------------------------
# STEP 1 — Redirect user to GitHub
# ------------------------------------------------
@router.get("/login")
def github_login(user_id: int, resume_id: int | None = None):
    """
    Open in browser.
    user_id comes from frontend
    resume_id is optional - used to redirect back to project mapping
    """
    # Encode state as user_id:resume_id
    state = f"{user_id}:{resume_id}" if resume_id else str(user_id)
    
    github_url = (
        "https://github.com/login/oauth/authorize"
        f"?client_id={CLIENT_ID}"
        "&scope=repo"
        f"&state={state}"
    )
    return RedirectResponse(github_url)


# ------------------------------------------------
# STEP 2 — GitHub callback (NO AUTH HERE)
# ------------------------------------------------
@router.get("/callback")
def github_callback(code: str, state: str | None = None, db=Depends(get_db)):
    # Parse state: could be "user_id" or "user_id:resume_id"
    parts = state.split(":") if state else []
    user_id = parts[0] if parts else None
    resume_id = parts[1] if len(parts) > 1 and parts[1] != "None" else None
    

    token_res = requests.post(
        "https://github.com/login/oauth/access_token",
        headers={"Accept": "application/json"},
        data={
            "client_id": CLIENT_ID,
            "client_secret": CLIENT_SECRET,
            "code": code,
        },
        timeout=10,
    ).json()

    if "access_token" not in token_res:
        raise HTTPException(400, "GitHub OAuth failed")

    access_token = token_res["access_token"]

    store_github_token(db, user_id, access_token)
    
    # Redirect to frontend project mapping page if resume_id exists
    if resume_id:
        redirect_url = f"{FRONTEND_URL}/candidate/map-projects?resume_id={resume_id}"
    else:
        redirect_url = f"{FRONTEND_URL}/candidate?tab=me&github=connected"
    
    return RedirectResponse(redirect_url)
