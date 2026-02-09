import os
import time
from typing import Optional
from fastapi import APIRouter, UploadFile, File, Form, Depends
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models.interview_session_model import InterviewSession
from app.models.interview_events_model import InterviewEvent

router = APIRouter()

# Physical storage folder
MEDIA_ROOT = "uploads/media"

# Public URL prefix (must match FastAPI static mount)
MEDIA_URL_PREFIX = "/uploads/media"


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@router.post("/interview/event")
async def receive_event(
    interview_id: str = Form(...),
    event_type: str = Form(...),
    timestamp: float = Form(...),
    risk_added: float = Form(...),
    image: Optional[UploadFile] = File(None),
    metadata: Optional[str] = Form(None),
    db: Session = Depends(get_db)
):

    image_url = None

    # -------- Save image (if provided) ----------
    if image and image.filename:

        # Folder on disk
        interview_folder = os.path.join(MEDIA_ROOT, interview_id)
        os.makedirs(interview_folder, exist_ok=True)

        filename = f"{int(time.time())}_{event_type}.jpg"

        # Physical disk path
        file_disk_path = os.path.join(interview_folder, filename)

        # Public URL path (IMPORTANT)
        image_url = f"{MEDIA_URL_PREFIX}/{interview_id}/{filename}"

        # Save file
        with open(file_disk_path, "wb") as buffer:
            buffer.write(await image.read())

            

    # -------- Store event ----------
    event = InterviewEvent(
        interview_id=interview_id,
        event_type=event_type,
        timestamp=timestamp,
        risk_added=risk_added,
        image_path=image_url  # store URL, not disk path
    )


    print(f"📥 [EVENT] {event_type.upper()}")
    print(f"   └─ Interview: {interview_id}")
    print(f"   └─ Risk added: {risk_added}")

    if metadata:
        print(f"   └─ Metadata: {metadata}")

    if image_url:
        print(f"   └─ Image URL: {image_url}")

    db.add(event)

    # -------- Update interview score ----------
    interview = db.query(InterviewSession).filter(
        InterviewSession.interview_id == interview_id
    ).first()

    if interview:
        interview.final_risk_score += risk_added

    db.commit()

    return {
        "status": "event stored",
        "event_type": event_type,
        "image_url": image_url
    }
