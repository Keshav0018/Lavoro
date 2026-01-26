from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    ForeignKey,
    TIMESTAMP,
    UniqueConstraint,
    JSON,
)
from sqlalchemy.sql import func
from app.core.database import Base


class Resume(Base):
    __tablename__ = "resumes"

    id = Column(Integer, primary_key=True, index=True)

    candidate_id = Column(Integer, ForeignKey("candidates.id"), nullable=False)
    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=False)

    # --------------------
    # Resume content
    # --------------------
    resume_url = Column(String(500), nullable=False)
    resume_text = Column(Text, nullable=True)            # extracted raw text
    resume_summary = Column(Text, nullable=True)         # AI summary
    resume_structured = Column(JSON, nullable=True)      # AI structured JSON

    # --------------------
    # GitHub (future phase)
    # --------------------
    github_url = Column(String(300), nullable=True)
    github_verified = Column(Integer, default=0)         # 0 = no, 1 = yes
    github_score = Column(Integer, nullable=True)

    created_at = Column(TIMESTAMP, server_default=func.now())

    # 🚨 One resume per candidate per job
    __table_args__ = (
        UniqueConstraint(
            "candidate_id",
            "job_id",
            name="uq_candidate_job_resume",
        ),
    )
