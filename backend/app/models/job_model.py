from sqlalchemy import Column, Integer, String, TIMESTAMP,Text, ForeignKey
from sqlalchemy.sql import func
from app.core.database import Base

class Job(Base):
    __tablename__ = "jobs"

    id = Column(Integer, primary_key=True)
    recruiter_id = Column(Integer, ForeignKey("recruiters.id"))

    title = Column(String(150), nullable=False)
    role_level = Column(String(50))
    experience_min = Column(Integer)
    experience_max = Column(Integer)

    core_skills = Column(Text)        # JSON string
    optional_skills = Column(Text)    # JSON string

    description = Column(Text)

    status = Column(String(20), default="open")
    created_at = Column(TIMESTAMP, server_default=func.now())
    updated_at = Column(
        TIMESTAMP,
        server_default=func.now(),
        onupdate=func.now()
    )
