from sqlalchemy import Column, Integer, Boolean, JSON, DateTime
from sqlalchemy.sql import func
from app.core.database import Base


class ResumeEvaluation(Base):
    __tablename__ = "resume_evaluations"

    id = Column(Integer, primary_key=True)

    job_id = Column(Integer, index=True, nullable=False)
    resume_id = Column(Integer, index=True, nullable=False)

    # 🤖 AI evaluation output (explainable, frontend-facing)
    result = Column(JSON, nullable=False)

    # 🎯 Hiring pipeline control
    selected_for_ai_interview = Column(
        Boolean,
        default=False,
        nullable=False
    )

    created_at = Column(DateTime, server_default=func.now())
