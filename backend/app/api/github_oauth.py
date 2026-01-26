import os
import requests
from fastapi import APIRouter, HTTPException
from fastapi.responses import RedirectResponse
from app.utils.temp_token_store import store_temp_token

router = APIRouter(prefix="/auth/github", tags=["GitHub OAuth"])

CLIENT_ID = os.getenv("CLIENT_ID")
CLIENT_SECRET = os.getenv("CLIENT_SECRET")

if not CLIENT_ID or not CLIENT_SECRET:
    raise RuntimeError("GitHub OAuth env vars missing")


# ------------------------------------------------
# STEP 1 — Redirect user to GitHub
# ------------------------------------------------
@router.get("/login")
def github_login(user_id: str = "local-dev-user"):
    """
    Open in browser.
    user_id is TEMP (later replace with real auth user id)
    """
    github_url = (
        "https://github.com/login/oauth/authorize"
        f"?client_id={CLIENT_ID}"
        "&scope=repo"
        f"&state={user_id}"
    )
    return RedirectResponse(github_url)


# ------------------------------------------------
# STEP 2 — GitHub callback (NO AUTH HERE)
# ------------------------------------------------
@router.get("/callback")
def github_callback(code: str, state: str | None = None):
    user_id = state or "local-dev-user"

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

    store_temp_token(user_id, access_token)

    return {
        "message": "GitHub connected successfully",
        "user_id": user_id,
    }
