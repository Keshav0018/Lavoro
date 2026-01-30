from sqlalchemy import Column, Integer, String, Boolean, ForeignKey, TIMESTAMP, Float, JSON
from sqlalchemy.sql import func
from app.core.database import Base
from sqlalchemy import Enum, DateTime


class ResumeProjectRepoMap(Base):
    __tablename__ = "resume_project_repo_map"

    id = Column(Integer, primary_key=True)
    resume_id = Column(Integer, ForeignKey("resumes.id"), nullable=False)
    
    # ═══════════════════════════════════════════════════════════════════
    # PROJECT & REPO IDENTIFIERS
    # ═══════════════════════════════════════════════════════════════════
    project_name = Column(String(300), nullable=False)
    
    repo_name = Column(String(200), nullable=False)
    repo_url = Column(String(500), nullable=False)
    is_private = Column(Boolean, default=False)
    
    primary_language = Column(String(100), nullable=True)
    
    # ═══════════════════════════════════════════════════════════════════
    # COMMIT STATISTICS
    # ═══════════════════════════════════════════════════════════════════
    commit_count = Column(Integer, nullable=True)
    total_contributors = Column(Integer, nullable=True)
    candidate_commit_count = Column(Integer, nullable=True)
    
    first_commit_at = Column(TIMESTAMP, nullable=True)
    last_commit_at = Column(TIMESTAMP, nullable=True)
    
    # ═══════════════════════════════════════════════════════════════════
    # ACTIVITY METRICS
    # ═══════════════════════════════════════════════════════════════════
    avg_commits_per_day = Column(Float, nullable=True)
    active_days = Column(Integer, nullable=True)
    longest_gap_days = Column(Integer, nullable=True)
    commit_burst_score = Column(Float, nullable=True)
    weekend_commit_ratio = Column(Float, nullable=True)
    
    # ═══════════════════════════════════════════════════════════════════
    # STRUCTURE ANALYSIS
    # ═══════════════════════════════════════════════════════════════════
    structure = Column(JSON, nullable=True)  # Full structure dict
    
    has_readme = Column(Boolean, default=False)
    has_tests = Column(Boolean, default=False)
    has_ci = Column(Boolean, default=False)
    has_docker = Column(Boolean, default=False)
    has_dependencies = Column(Boolean, default=False)  # ✅ NEW
    
    total_files = Column(Integer, nullable=True)   # ✅ NEW
    total_dirs = Column(Integer, nullable=True)    # ✅ NEW
    
    # Analysis lifecycle
    analysis_status = Column(
        Enum("pending", "completed", "failed", name="analysis_status"),
        default="pending"
    )
    analyzed_at = Column(DateTime)
    
    # ═══════════════════════════════════════════════════════════════════
    # CODE CHURN ANALYSIS (NEW)
    # ═══════════════════════════════════════════════════════════════════
    churn_window = Column(String(50), nullable=True)       # e.g. "last_30_commits"
    total_churn = Column(Integer, nullable=True)           # Sum of additions + deletions
    core_size_bucket = Column(String(20), nullable=True)   # tiny | small | medium | large
    
    # ═══════════════════════════════════════════════════════════════════
    # TIMESTAMPS
    # ═══════════════════════════════════════════════════════════════════
    created_at = Column(TIMESTAMP, server_default=func.now())