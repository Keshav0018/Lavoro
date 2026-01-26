from pydantic import BaseModel


class ApplyJobRequest(BaseModel):
    job_id: int
    resume_url: str | None = None
