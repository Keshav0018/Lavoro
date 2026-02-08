"""
Interview Result Model

Stores the final evaluation results of an AI interview including:
- Individual question scores and feedback
- Technical and behavioral round scores
- Overall performance assessment
- Structured feedback for recruiters
"""

from sqlalchemy import Column, Integer, String, Float, TIMESTAMP, Text, ForeignKey, JSON, Boolean
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.core.database import Base


class InterviewResult(Base):
    __tablename__ = "interview_results"

    id = Column(Integer, primary_key=True, autoincrement=True)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # FOREIGN KEYS
    # ═══════════════════════════════════════════════════════════════════════════════
    interview_id = Column(String(36), ForeignKey("interview_sessions.interview_id"), unique=True, nullable=False, index=True)
    candidate_id = Column(Integer, ForeignKey("candidates.id"), nullable=False, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=False, index=True)
    resume_id = Column(Integer, ForeignKey("resumes.id"), nullable=False)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # CANDIDATE INFO (denormalized for quick access)
    # ═══════════════════════════════════════════════════════════════════════════════
    candidate_name = Column(String(255), nullable=False)
    candidate_email = Column(String(255), nullable=True)
    job_title = Column(String(255), nullable=False)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # OVERALL SCORES
    # ═══════════════════════════════════════════════════════════════════════════════
    # Total scores
    total_score = Column(Float, nullable=False, default=0.0)
    max_score = Column(Float, nullable=False, default=60.0)  # 6 questions * 10 max each
    percentage = Column(Float, nullable=False, default=0.0)
    average_score = Column(Float, nullable=False, default=0.0)
    
    # Performance level: "excellent" | "good" | "average" | "needs_improvement" | "poor"
    performance_level = Column(String(50), nullable=False, default="average")
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # ROUND-WISE SCORES
    # ═══════════════════════════════════════════════════════════════════════════════
    # Technical round (4 questions)
    technical_score = Column(Float, nullable=False, default=0.0)
    technical_max = Column(Float, nullable=False, default=40.0)
    technical_percentage = Column(Float, nullable=False, default=0.0)
    technical_questions_count = Column(Integer, nullable=False, default=4)
    
    # Behavioral round (2 questions)
    behavioral_score = Column(Float, nullable=False, default=0.0)
    behavioral_max = Column(Float, nullable=False, default=20.0)
    behavioral_percentage = Column(Float, nullable=False, default=0.0)
    behavioral_questions_count = Column(Integer, nullable=False, default=2)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # DETAILED EVALUATIONS
    # ═══════════════════════════════════════════════════════════════════════════════
    # Individual question evaluations with full details
    # Format: [
    #   {
    #     "question_number": 1,
    #     "question": "What is...",
    #     "answer": "The candidate said...",
    #     "round": "technical",
    #     "score": 7.5,
    #     "max_score": 10,
    #     "feedback": "Good understanding of...",
    #     "strengths": ["..."],
    #     "improvements": ["..."],
    #     "correctness": { "score": 8, "feedback": "..." },
    #     "depth": { "score": 7, "feedback": "..." },
    #     "keywords_matched": ["..."]
    #   }
    # ]
    question_evaluations = Column(JSON, nullable=False, default=list)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # STRUCTURED FEEDBACK
    # ═══════════════════════════════════════════════════════════════════════════════
    # Overall strengths identified across all answers
    overall_strengths = Column(JSON, nullable=False, default=list)
    
    # Areas where candidate can improve
    areas_for_improvement = Column(JSON, nullable=False, default=list)
    
    # Key technical skills demonstrated
    technical_skills_demonstrated = Column(JSON, nullable=False, default=list)
    
    # Communication and soft skills assessment
    soft_skills_assessment = Column(JSON, nullable=False, default=dict)
    
    # Hiring recommendation: "strong_yes" | "yes" | "maybe" | "no" | "strong_no"
    hiring_recommendation = Column(String(50), nullable=False, default="maybe")
    
    # Summary text for quick recruiter review
    executive_summary = Column(Text, nullable=True)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # RAW DATA
    # ═══════════════════════════════════════════════════════════════════════════════
    # Full responses array from interview session (for reference)
    raw_responses = Column(JSON, nullable=True)
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # TIMESTAMPS
    # ═══════════════════════════════════════════════════════════════════════════════
    interview_started_at = Column(TIMESTAMP, nullable=True)
    interview_completed_at = Column(TIMESTAMP, nullable=False, server_default=func.now())
    created_at = Column(TIMESTAMP, nullable=False, server_default=func.now())
    
    # ═══════════════════════════════════════════════════════════════════════════════
    # FLAGS
    # ═══════════════════════════════════════════════════════════════════════════════
    # Whether recruiter has reviewed this result
    reviewed_by_recruiter = Column(Boolean, default=False)
    recruiter_notes = Column(Text, nullable=True)
