from sqlalchemy import Column, Integer, String, ForeignKey, TIMESTAMP, UniqueConstraint
from sqlalchemy.sql import func
from app.core.database import Base


class JobApplication(Base):
    __tablename__ = "job_applications"

    id = Column(Integer, primary_key=True, index=True)

    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=False)
    candidate_id = Column(Integer, ForeignKey("candidates.id"), nullable=False)

    resume_id = Column(
        Integer,
        ForeignKey("resumes.id"),
        nullable=False
    )

    status = Column(String(30), default="applied")
    
    # DSA Coding Round status (separate from AI interview)
    # Values: "pending", "in_progress", "completed"
    coding_round_status = Column(String(20), default="pending")
    
    created_at = Column(TIMESTAMP, server_default=func.now())

    __table_args__ = (
        UniqueConstraint(
            "job_id",
            "candidate_id",
            name="uq_candidate_job_application",
        ),
    )
