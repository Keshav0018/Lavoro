from fastapi import FastAPI
from app.core.database import engine, Base
from app.models.recruiter_model import Recruiter
from app.api import recruiter_api

app = FastAPI()

# Create database tables
Base.metadata.create_all(bind=engine)

app.include_router(recruiter_api.router)
