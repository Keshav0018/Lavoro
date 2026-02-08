from sqlalchemy import Column, Integer, String, Float, JSON
from app.core.database import Base


class InterviewSecurityReport(Base):
    __tablename__ = "interview_security_reports"

    id = Column(Integer, primary_key=True, index=True)

    interview_id = Column(String, index=True)

    security_score = Column(Float)
    risk_level = Column(String)

    looking_away_percent = Column(Float)
    no_face_percent = Column(Float)
    tab_hidden_percent = Column(Float)

    tab_switch_count = Column(Integer)
    multiple_faces_count = Column(Integer)
    fullscreen_exit_count = Column(Integer)

    timeline = Column(JSON)   # frontend timeline data
