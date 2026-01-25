from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.schemas.recruiter_schema import RecruiterSignup, RecruiterLogin
from app.models.recruiter_model import Recruiter
from app.core.security import hash_password, verify_password
from app.core.deps import get_db
from app.core.jwt import create_access_token

router = APIRouter(prefix="/recruiters", tags=["Recruiters"])

# ---------- SIGNUP ----------
@router.post("/signup")
def signup(data: RecruiterSignup, db: Session = Depends(get_db)):
    if db.query(Recruiter).filter(Recruiter.email == data.email).first():
        raise HTTPException(status_code=400, detail="Email already exists")

    recruiter = Recruiter(
        name=data.name,
        email=data.email,
        password_hash=hash_password(data.password),
        company_name=data.company_name
    )

    db.add(recruiter)
    db.commit()
    db.refresh(recruiter)

    token = create_access_token({"sub": str(recruiter.id)})

    return {
        "access_token": token,
        "token_type": "bearer"
    }


# ---------- LOGIN ----------
@router.post("/login")
def login(data: RecruiterLogin, db: Session = Depends(get_db)):
    recruiter = db.query(Recruiter).filter(
        Recruiter.email == data.email
    ).first()

    if not recruiter or not verify_password(data.password, recruiter.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token({"sub": str(recruiter.id)})

    return {
        "access_token": token,
        "token_type": "bearer"
    }