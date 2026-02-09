# app/services/email_service.py

import os
from dotenv import load_dotenv
from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail, Email, To, Content

# Load environment variables
load_dotenv()

# Get SendGrid API key from environment
SENDGRID_API_KEY = os.getenv("SENDGRID_API_KEY")
MAIL_FROM = os.getenv("MAIL_FROM", "keshavchandak018@gmail.com")
MAIL_FROM_NAME = os.getenv("MAIL_FROM_NAME", "LAVORO")


class EmailService:

    @staticmethod
    async def send_email(
        recipient_email: str,
        subject: str,
        body: str
    ):
        """
        Send an email using SendGrid API.
        
        Args:
            recipient_email: The recipient's email address
            subject: Email subject line
            body: HTML body content
        """
        if not SENDGRID_API_KEY:
            print("❌ [EmailService] SENDGRID_API_KEY not configured")
            raise ValueError("SENDGRID_API_KEY is not configured in environment variables")
        
        print(f"📧 [EmailService] Sending email to: {recipient_email}")
        print(f"   └─ Subject: {subject}")
        
        try:
            message = Mail(
                from_email=Email(MAIL_FROM, MAIL_FROM_NAME),
                to_emails=To(recipient_email),
                subject=subject,
                html_content=Content("text/html", body)
            )
            
            sg = SendGridAPIClient(SENDGRID_API_KEY)
            response = sg.send(message)
            
            print(f"✅ [EmailService] Email sent successfully")
            print(f"   └─ Status Code: {response.status_code}")
            
            return response
            
        except Exception as e:
            print(f"❌ [EmailService] Failed to send email")
            print(f"   └─ Error: {str(e)}")
            raise e
