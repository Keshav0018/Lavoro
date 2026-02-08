# app/api/email_routes.py

from fastapi import APIRouter
from app.services.email_service import EmailService

router = APIRouter(prefix="/email", tags=["Email"])


@router.post("/send-test")
async def send_test_email():

    await EmailService.send_email(
        recipient_email="test@gmail.com",
        subject="AI Interview Result",
        body="""
        <h3>Congratulations!</h3>
        <p>Your interview has been completed successfully.</p>
        """
    )

    return {"message": "Email sent successfully"}
