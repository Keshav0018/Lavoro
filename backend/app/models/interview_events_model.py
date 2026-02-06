from sqlalchemy import Column, Integer, String, Float, ForeignKey
from app.core.database import Base

class InterviewEvent(Base):
    __tablename__ = "interview_events"

    id = Column(Integer, primary_key=True, index=True)
    interview_id = Column(String, ForeignKey("interview_sessions.interview_id"))
    event_type = Column(String)
    timestamp = Column(Float)
    risk_added = Column(Float)
    image_path = Column(String)