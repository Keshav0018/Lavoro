# app/api/email_api.py

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from datetime import datetime

from app.core.deps import get_db
from app.core.auth import get_current_user
from app.services.email_service import EmailService
from app.models.candidate_model import Candidate
from app.models.job_model import Job
from app.models.recruiter_model import Recruiter

router = APIRouter(prefix="/email", tags=["Email"])


class InterviewInviteRequest(BaseModel):
    candidate_id: int
    job_id: int
    interview_date: str  # e.g. "2026-02-15"
    interview_time: str  # e.g. "10:00 AM"
    message: str | None = None


@router.post("/send-interview-invite")
async def send_interview_invite(
    payload: InterviewInviteRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    if current_user["role"] != "recruiter":
        raise HTTPException(status_code=403, detail="Only recruiters can send invites")

    recruiter: Recruiter = current_user["user"]

    candidate = db.query(Candidate).filter(Candidate.id == payload.candidate_id).first()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    job = db.query(Job).filter(Job.id == payload.job_id, Job.recruiter_id == recruiter.id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found or access denied")

    custom_message = payload.message or (
        f"After reviewing your profile and evaluation results, we are impressed with your skills "
        f"and would like to invite you for an in-person / virtual interview for the "
        f"<strong>{job.title}</strong> position."
    )

    html_body = f"""
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 32px 28px; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 600;">Interview Invitation</h1>
        <p style="color: #94a3b8; margin: 8px 0 0; font-size: 13px;">from {recruiter.company_name}</p>
      </div>

      <div style="padding: 28px;">
        <p style="color: #334155; font-size: 15px; margin: 0 0 16px;">Hi <strong>{candidate.name}</strong>,</p>

        <p style="color: #475569; font-size: 14px; line-height: 1.7; margin: 0 0 20px;">{custom_message}</p>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; margin: 0 0 20px;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="padding: 6px 0; color: #64748b; font-size: 13px; width: 110px;">Position</td>
              <td style="padding: 6px 0; color: #0f172a; font-size: 13px; font-weight: 600;">{job.title}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #64748b; font-size: 13px;">Company</td>
              <td style="padding: 6px 0; color: #0f172a; font-size: 13px; font-weight: 600;">{recruiter.company_name}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #64748b; font-size: 13px;">Date</td>
              <td style="padding: 6px 0; color: #0f172a; font-size: 13px; font-weight: 600;">{payload.interview_date}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #64748b; font-size: 13px;">Time</td>
              <td style="padding: 6px 0; color: #0f172a; font-size: 13px; font-weight: 600;">{payload.interview_time}</td>
            </tr>
          </table>
        </div>

        <p style="color: #475569; font-size: 13px; line-height: 1.6; margin: 0 0 20px;">
          Please reply to this email or reach out to <a href="mailto:{recruiter.email}" style="color: #2563eb;">{recruiter.email}</a> if you have any questions or need to reschedule.
        </p>

        <p style="color: #475569; font-size: 14px; margin: 0;">
          Best regards,<br />
          <strong>{recruiter.name}</strong><br />
          <span style="color: #94a3b8; font-size: 12px;">{recruiter.company_name}</span>
        </p>
      </div>

      <div style="background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 16px 28px; text-align: center;">
        <p style="color: #94a3b8; font-size: 11px; margin: 0;">This email was sent via Lavoro AI Hiring Platform</p>
      </div>
    </div>
    """

    try:
        print(f"\n{'='*60}")
        print(f"[EMAIL] Sending interview invite...")
        print(f"[EMAIL] To: {candidate.email} ({candidate.name})")
        print(f"[EMAIL] Subject: Interview Invitation — {job.title} at {recruiter.company_name}")
        print(f"[EMAIL] Interview Date: {payload.interview_date} at {payload.interview_time}")
        print(f"{'='*60}")

        await EmailService.send_email(
            recipient_email=candidate.email,
            subject=f"Interview Invitation — {job.title} at {recruiter.company_name}",
            body=html_body,
        )

        print(f"[EMAIL] ✅ Email sent successfully to {candidate.email}")
        print(f"{'='*60}\n")
    except Exception as e:
        import traceback
        print(f"\n{'='*60}")
        print(f"[EMAIL] ❌ Failed to send email to {candidate.email}")
        print(f"[EMAIL] Error Type: {type(e).__name__}")
        print(f"[EMAIL] Error Message: {str(e)}")
        print(f"[EMAIL] Full Traceback:")
        traceback.print_exc()
        print(f"{'='*60}\n")
        raise HTTPException(status_code=500, detail=f"Failed to send email: {str(e)}")

    return {
        "message": "Interview invite sent successfully",
        "candidate_email": candidate.email,
        "candidate_name": candidate.name,
    }
