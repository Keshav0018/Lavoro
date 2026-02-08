from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.core.deps import get_db
from app.core.security import verify_password
from app.core.auth import create_access_token
from app.models.recruiter_model import Recruiter
from app.models.candidate_model import Candidate

router = APIRouter(prefix="/auth", tags=["Auth"])


# =====================================================
# LOGIN (RECRUITER OR CANDIDATE)
# =====================================================
@router.post("/login")
def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    # -----------------------------
    # 1️⃣ Try recruiter login
    # -----------------------------
    user = db.query(Recruiter).filter(
        Recruiter.email == form_data.username
    ).first()

    role = "recruiter"

    # -----------------------------
    # 2️⃣ If not recruiter, try candidate
    # -----------------------------
    if not user:
        user = db.query(Candidate).filter(
            Candidate.email == form_data.username
        ).first()
        role = "candidate"

    # -----------------------------
    # 3️⃣ Validate credentials
    # -----------------------------
    if not user or not verify_password(
        form_data.password,
        user.password_hash,
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password",
        )

    # -----------------------------
    # 4️⃣ Create JWT
    # -----------------------------
    token = create_access_token(
        user_id=user.id,
        role=role,
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "role": role,
        "user_name": user.name if hasattr(user, 'name') else user.email.split('@')[0],
    }
