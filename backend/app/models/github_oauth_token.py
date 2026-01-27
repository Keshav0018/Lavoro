# app/models/github_oauth_token.py

from sqlalchemy import Column, Integer, String, TIMESTAMP, ForeignKey
from sqlalchemy.sql import func
from app.core.database import Base


class GithubOAuthToken(Base):
    __tablename__ = "github_oauth_tokens"

    id = Column(Integer, primary_key=True)

    user_id = Column(Integer, ForeignKey("candidates.id"), nullable=False, unique=True)

    access_token = Column(String(500), nullable=False)

    created_at = Column(TIMESTAMP, server_default=func.now())
