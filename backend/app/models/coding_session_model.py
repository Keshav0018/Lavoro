"""
Coding Session Model

Tracks a candidate's DSA coding round session including:
- Associated job, candidate, and application
- Generated questions (2 questions: 1 Easy, 1 Medium)
- Current progress (which question they're on)
- Session status and timestamps
"""

from sqlalchemy import Column, Integer, String, TIMESTAMP, JSON, ForeignKey
from sqlalchemy.sql import func
from app.core.database import Base


class CodingSession(Base):
    __tablename__ = "coding_sessions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    
    # Unique session identifier (UUID)
    session_id = Column(String(36), unique=True, nullable=False, index=True)
    
    # Foreign keys
    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=False, index=True)
    candidate_id = Column(Integer, ForeignKey("candidates.id"), nullable=False, index=True)
    application_id = Column(Integer, ForeignKey("job_applications.id"), nullable=False, index=True)
    
    # Questions - stores 2 question objects with all details
    # Format: [{ "id": "uuid", "title": "...", "description": "...", "difficulty": "Easy/Medium", ... }, ...]
    questions = Column(JSON, nullable=False)
    
    # Progress tracking - which question are they currently on (0 or 1)
    current_question_index = Column(Integer, default=0)
    
    # Session status: "in_progress", "completed", "expired"
    status = Column(String(20), default="in_progress", nullable=False)
    
    # Timestamps
    created_at = Column(TIMESTAMP, server_default=func.now())
    started_at = Column(TIMESTAMP, server_default=func.now())
    completed_at = Column(TIMESTAMP, nullable=True)
    updated_at = Column(TIMESTAMP, server_default=func.now(), onupdate=func.now())

    def __repr__(self):
        return f"<CodingSession(id={self.id}, session_id={self.session_id}, status={self.status})>"
