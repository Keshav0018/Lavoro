from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.core.deps import get_db
from app.core.security import verify_password
from app.core.auth import create_access_token
from app.models.recruiter_model import Recruiter

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/login")
def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    recruiter = db.query(Recruiter).filter(
        Recruiter.email == form_data.username
    ).first()

    if not recruiter or not verify_password(
        form_data.password, recruiter.password_hash
    ):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token(
        user_id=recruiter.id,
        role="recruiter",
    )

    return {
        "access_token": token,
        "token_type": "bearer",
    }
