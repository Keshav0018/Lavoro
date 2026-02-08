from fastapi import FastAPI

from app.core.database import  Base,engine

# Models (important: ensure tables are registered)
from app.models.recruiter_model import Recruiter
from app.models.candidate_model import Candidate
from app.models.job_model import Job
from app.models.resume_model import Resume
from app.models.interview_session_model import InterviewSession
from app.models.interview_result_model import InterviewResult
from app.models.interview_events_model import InterviewEvent
from app.models.interview_security_report_model import InterviewSecurityReport
from app.models.coding_session_model import CodingSession
from app.models.code_submission_model import CodeSubmission
from app.models.coding_result_model import CodingResult
from fastapi.staticfiles import StaticFiles
from app.api.email_api import router as email_router

# Routers
from app.api import auth_api
from app.api import recruiter_api
from app.api import candidate_api
from app.api import jobs_api
from app.api.github_oauth import router as github_oauth_router
from app.api.github_repos import router as github_repos_router
from app.api.project_repo_api import router as project_repo_router
from app.api.shortlist_api import router as shortlist_router
from app.api.ai_interview_api import router as ai_interview_router
from fastapi.middleware.cors import CORSMiddleware
from app.api.interview_event import router as interview_event_router
from app.api.coding_api import router as coding_router
from app.api.coding_results_api import router as coding_results_router
from app.api.final_report_api import router as final_report_router



# -------------------------------------------------
# App
# -------------------------------------------------
app = FastAPI(title="LAVORO Recruitment API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# -------------------------------------------------
# DB
# -------------------------------------------------
Base.metadata.create_all(bind=engine)


# -------------------------------------------------
# Health
# -------------------------------------------------
@app.get("/")
def root():
    return {"message": "LAVORO API running"}



#
# Mount static files

app.mount(
    "/uploads",
    StaticFiles(directory="uploads"),
    name="uploads"
)
    


# -------------------------------------------------
# Core APIs
# -------------------------------------------------
app.include_router(auth_api.router)
app.include_router(recruiter_api.router)
app.include_router(candidate_api.router)
app.include_router(jobs_api.router)
app.include_router(shortlist_router)
app.include_router(ai_interview_router)
app.include_router(interview_event_router)
app.include_router(coding_router)
app.include_router(coding_results_router)
app.include_router(final_report_router)
app.include_router(email_router)



# -------------------------------------------------
# GitHub OAuth + Repo APIs
# -------------------------------------------------
app.include_router(github_oauth_router)
app.include_router(github_repos_router)


# -------------------------------------------------
# Project ↔ Repo Mapping
# -------------------------------------------------
app.include_router(project_repo_router)


