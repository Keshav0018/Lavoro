from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.schemas.recruiter_schema import RecruiterSignup
from app.models.recruiter_model import Recruiter
from app.core.security import hash_password
from app.core.deps import get_db
from app.core.auth import create_access_token   # 👈 ADD THIS

router = APIRouter(prefix="/recruiters", tags=["Recruiters"])


@router.post("/signup")
def signup(data: RecruiterSignup, db: Session = Depends(get_db)):
    # ---- Check existing user ----
    if db.query(Recruiter).filter(Recruiter.email == data.email).first():
        raise HTTPException(status_code=400, detail="Email already exists")

    # ---- Create recruiter ----
    recruiter = Recruiter(
        name=data.name,
        email=data.email,
        password_hash=hash_password(data.password),
        company_name=data.company_name,
    )

    db.add(recruiter)
    db.commit()
    db.refresh(recruiter)

    # ---- Create JWT ----
    token = create_access_token(
        user_id=recruiter.id,
        role="recruiter"
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "role": "recruiter"
    }

