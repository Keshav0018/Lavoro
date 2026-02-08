"""
Coding Result Model

Stores the final evaluation results of a DSA coding round including:
- Individual question scores and code review feedback
- Overall performance assessment
- Structured feedback for recruiters
"""

from sqlalchemy import Column, Integer, String, Float, TIMESTAMP, Text, ForeignKey, JSON, Boolean
from sqlalchemy.sql import func
from app.core.database import Base


class CodingResult(Base):
    __tablename__ = "coding_results"

    id = Column(Integer, primary_key=True, autoincrement=True)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # FOREIGN KEYS
    # ═══════════════════════════════════════════════════════════════════════════════
    session_id = Column(String(36), ForeignKey("coding_sessions.session_id"), unique=True, nullable=False, index=True)
    candidate_id = Column(Integer, ForeignKey("candidates.id"), nullable=False, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=False, index=True)
    application_id = Column(Integer, ForeignKey("job_applications.id"), nullable=False)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # CANDIDATE INFO (denormalized for quick access)
    # ═══════════════════════════════════════════════════════════════════════════════
    candidate_name = Column(String(255), nullable=False)
    candidate_email = Column(String(255), nullable=True)
    job_title = Column(String(255), nullable=False)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # OVERALL SCORES
    # ═══════════════════════════════════════════════════════════════════════════════
    total_score = Column(Float, nullable=False, default=0.0)
    max_score = Column(Float, nullable=False, default=20.0)  # 2 questions * 10 max each
    percentage = Column(Float, nullable=False, default=0.0)
    
    # Performance level: "excellent" | "good" | "average" | "needs_improvement" | "poor"
    performance_level = Column(String(50), nullable=False, default="average")
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # QUESTION-WISE SCORES
    # ═══════════════════════════════════════════════════════════════════════════════
    # Easy question (index 0)
    easy_score = Column(Float, nullable=False, default=0.0)
    easy_passed = Column(Integer, nullable=False, default=0)
    easy_total = Column(Integer, nullable=False, default=0)
    
    # Medium question (index 1)
    medium_score = Column(Float, nullable=False, default=0.0)
    medium_passed = Column(Integer, nullable=False, default=0)
    medium_total = Column(Integer, nullable=False, default=0)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # DETAILED EVALUATIONS
    # ═══════════════════════════════════════════════════════════════════════════════
    # Individual question evaluations with full details
    # Format: [
    #   {
    #     "question_index": 0,
    #     "question_title": "...",
    #     "difficulty": "Easy",
    #     "submitted_code": "...",
    #     "language": "python",
    #     "test_results": { "passed": 5, "failed": 2, "total": 7 },
    #     "code_review": { 
    #       "score": 7.5,
    #       "feedback": "...",
    #       "understands_code": true,
    #       "can_optimize": true
    #     }
    #   }
    # ]
    question_evaluations = Column(JSON, nullable=False, default=list)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # STRUCTURED FEEDBACK
    # ═══════════════════════════════════════════════════════════════════════════════
    # Overall strengths identified
    overall_strengths = Column(JSON, nullable=False, default=list)
    
    # Areas where candidate can improve
    areas_for_improvement = Column(JSON, nullable=False, default=list)
    
    # Key technical skills demonstrated
    technical_skills_demonstrated = Column(JSON, nullable=False, default=list)
    
    # Code quality assessment
    code_quality_assessment = Column(JSON, nullable=False, default=dict)
    
    # Hiring recommendation: "strong_yes" | "yes" | "maybe" | "no" | "strong_no"
    hiring_recommendation = Column(String(50), nullable=False, default="maybe")
    
    # Summary text for quick recruiter review
    executive_summary = Column(Text, nullable=True)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # TIMESTAMPS
    # ═══════════════════════════════════════════════════════════════════════════════
    session_started_at = Column(TIMESTAMP, nullable=True)
    session_completed_at = Column(TIMESTAMP, nullable=False, server_default=func.now())
    created_at = Column(TIMESTAMP, nullable=False, server_default=func.now())
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # FLAGS
    # ═══════════════════════════════════════════════════════════════════════════════
    reviewed_by_recruiter = Column(Boolean, default=False)
    recruiter_notes = Column(Text, nullable=True)

    def __repr__(self):
        return f"<CodingResult(id={self.id}, session_id={self.session_id}, percentage={self.percentage}%)>"
