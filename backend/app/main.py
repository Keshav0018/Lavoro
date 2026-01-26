from fastapi import FastAPI
from app.core.database import engine, Base
from app.models.recruiter_model import Recruiter
from app.api import recruiter_api
from app.api import auth_api
from app.api import jobs_api

app = FastAPI()

# Create database tables
Base.metadata.create_all(bind=engine)

@app.get("/")
def read_root():
    return {"message": "Welcome to the Recruitment API"}

app.include_router(recruiter_api.router)
app.include_router(auth_api.router)
app.include_router(jobs_api.router)
