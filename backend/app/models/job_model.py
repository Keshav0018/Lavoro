from sqlalchemy import Column, Integer, String, TIMESTAMP,Text, ForeignKey, Boolean
from sqlalchemy.sql import func
from app.core.database import Base

class Job(Base):
    __tablename__ = "jobs"

    id = Column(Integer, primary_key=True)
    recruiter_id = Column(Integer, ForeignKey("recruiters.id"))

    title = Column(String(150), nullable=False)
    role_level = Column(String(50))            # intern / junior / mid / senior
    difficulty = Column(String(20))            # easy / medium / hard

    experience_min = Column(Integer)
    experience_max = Column(Integer)

    core_skills = Column(Text)                 # JSON
    optional_skills = Column(Text)             # JSON
    interview_domains = Column(Text)            # JSON

    description = Column(Text)

    shortlist_top_n = Column(Integer)
    shortlist_after_days = Column(Integer)

    status = Column(String(20), default="open")
    stage = Column(String(20), default="application")
    created_at = Column(TIMESTAMP, server_default=func.now())
    updated_at = Column(
        TIMESTAMP,
        server_default=func.now(),
        onupdate=func.now()
    )

    dsa_round = Column(Boolean, default=False)
  

