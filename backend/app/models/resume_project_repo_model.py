# app/models/resume_project_repo.py

from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    ForeignKey,
    TIMESTAMP,
)
from sqlalchemy.sql import func
from app.core.database import Base


class ResumeProjectRepoMap(Base):
    __tablename__ = "resume_project_repo_map"

    id = Column(Integer, primary_key=True)

    resume_id = Column(Integer, ForeignKey("resumes.id"), nullable=False)

    # Resume side
    project_name = Column(String(300), nullable=False)

    # GitHub side
    repo_name = Column(String(200), nullable=False)
    repo_url = Column(String(500), nullable=False)
    is_private = Column(Boolean, default=False)

    # -------- Analysis-ready metadata (no code) --------
    primary_language = Column(String(100), nullable=True)

    commit_count = Column(Integer, nullable=True)
    first_commit_at = Column(TIMESTAMP, nullable=True)
    last_commit_at = Column(TIMESTAMP, nullable=True)

    total_contributors = Column(Integer, nullable=True)
    candidate_commit_count = Column(Integer, nullable=True)

    has_readme = Column(Boolean, default=False)
    has_tests = Column(Boolean, default=False)
    has_ci = Column(Boolean, default=False)
    has_docker = Column(Boolean, default=False)

    created_at = Column(TIMESTAMP, server_default=func.now())
