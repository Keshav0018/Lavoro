"""
Interview Session Model

Stores the state of an AI interview session including:
- Interview configuration (questions)
- Current progress (round, question index)
- Candidate responses and evaluations
- Session status (pending, in_progress, completed)
"""

from sqlalchemy import Column, Integer, String, TIMESTAMP, Text, ForeignKey, JSON, Float
from sqlalchemy.sql import func
from app.core.database import Base


class InterviewSession(Base):
    __tablename__ = "interview_sessions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    
    # Unique interview identifier (UUID)
    interview_id = Column(String(36), unique=True, nullable=False, index=True)
    
    # Foreign keys
    candidate_id = Column(Integer, ForeignKey("candidates.id"), nullable=False, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=False, index=True)
    resume_id = Column(Integer, ForeignKey("resumes.id"), nullable=False)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # INTERVIEW CONFIGURATION
    # ═══════════════════════════════════════════════════════════════════════════════
    # The generated questions - immutable after creation
    # Format: { "question_text": { "type": "technical", "reference_answers": [...], "keywords": [...], "max_marks": 10 } }
    interview_config = Column(JSON, nullable=False)
    
    # The full interview state - mutable, updated after each answer
    # Contains: questions list, current state, evaluations, etc.
    interview_plan = Column(JSON, nullable=True)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # PROGRESS TRACKING
    # ═══════════════════════════════════════════════════════════════════════════════
    # Current round: "intro" | "technical" | "behavioral" | "wrap_up"
    current_round = Column(String(50), default="intro")
    
    # Index of current question within the questions list
    current_question_index = Column(Integer, default=0)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # RESPONSES
    # ═══════════════════════════════════════════════════════════════════════════════
    # List of all candidate responses with evaluations
    # Format: [{ "question": str, "answer": str, "evaluation": {...}, "round": str, "answered_at": str }]
    responses = Column(JSON, default=list)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # STATUS
    # ═══════════════════════════════════════════════════════════════════════════════
    # Session status: "pending" | "in_progress" | "completed" | "abandoned"
    status = Column(String(20), default="pending", nullable=False)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # TIMESTAMPS
    # ═══════════════════════════════════════════════════════════════════════════════
    created_at = Column(TIMESTAMP, server_default=func.now())
    started_at = Column(TIMESTAMP, nullable=True)
    completed_at = Column(TIMESTAMP, nullable=True)
    updated_at = Column(TIMESTAMP, server_default=func.now(), onupdate=func.now())
    final_risk_score = Column(Float, default=0)

    def __repr__(self):
        return f"<InterviewSession(id={self.id}, interview_id={self.interview_id}, status={self.status})>"
