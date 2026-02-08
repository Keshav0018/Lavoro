"""
Code Submission Model

Stores candidate's code submissions for each question in a coding session:
- Links to coding session
- Question details (id, index)
- Submitted code and language
- Test execution results
- Timestamp
"""

from sqlalchemy import Column, Integer, String, TIMESTAMP, Text, JSON, ForeignKey
from sqlalchemy.sql import func
from app.core.database import Base


class CodeSubmission(Base):
    __tablename__ = "code_submissions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    
    # Foreign key to coding session
    coding_session_id = Column(Integer, ForeignKey("coding_sessions.id"), nullable=False, index=True)
    
    # Question identification
    question_id = Column(String(36), nullable=False)  # UUID of the question
    question_index = Column(Integer, nullable=False)  # 0 or 1
    
    # Submitted code
    candidate_code = Column(Text, nullable=False)
    language = Column(String(20), default="python")
    
    # Test results - stores results of running against all test cases
    # Format: { "visible": [...], "hidden": [...], "passed": 5, "failed": 2, "total": 7 }
    test_results = Column(JSON, nullable=True)
    
    # Summary counts
    passed_count = Column(Integer, default=0)
    failed_count = Column(Integer, default=0)
    
    # AI Code Review Interview
    ai_interview_state = Column(JSON, nullable=True)  # Full conversational agent state
    ai_interview_status = Column(String(20), default="pending")  # pending, in_progress, completed
    ai_responses = Column(JSON, nullable=True)  # Array of Q&A exchanges with AI
    ai_evaluation = Column(JSON, nullable=True)  # Final assessment: understands_code, can_optimize, scores, feedback
    
    
    # Timestamp
    submitted_at = Column(TIMESTAMP, server_default=func.now())

    def __repr__(self):
        return f"<CodeSubmission(id={self.id}, session={self.coding_session_id}, question_index={self.question_index})>"
