from datetime import datetime, timedelta
from typing import Dict, Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import get_db
from app.models.recruiter_model import Recruiter
from app.models.candidate_model import Candidate

# -------------------------------------------------
# OAuth2 scheme (Swagger + Bearer token support)
# -------------------------------------------------
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


# -------------------------------------------------
# Create JWT access token
# -------------------------------------------------
def create_access_token(user_id: int, role: str) -> str:
    payload = {
        "sub": str(user_id),   # user id
        "role": role,          # recruiter / candidate
        "exp": datetime.utcnow()
        + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    }

    return jwt.encode(
        payload,
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )


# -------------------------------------------------
# Decode token (utility)
# -------------------------------------------------
def decode_token(token: str) -> Optional[Dict]:
    try:
        return jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
        )
    except JWTError:
        return None


# -------------------------------------------------
# Dependency: get current authenticated user
# -------------------------------------------------
def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
):
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
        )

        user_id = payload.get("sub")
        role = payload.get("role")
        print("Role in auth.py:", role)

        if not user_id or not role:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token payload",
            )

        user_id = int(user_id)

    except (JWTError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )

    # ---------------- Role-based loading ----------------
    if role == "recruiter":
        user = db.query(Recruiter).filter(Recruiter.id == user_id).first()
    elif role == "candidate":
         user = db.query(Candidate).filter(Candidate.id == user_id).first()    
    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid role",
        )

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )

    return {
        "user": user,
        "role": role,
    }
