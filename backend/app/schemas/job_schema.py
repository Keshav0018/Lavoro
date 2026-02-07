from pydantic import BaseModel
from typing import List, Optional

class JobCreate(BaseModel):
    title: str
    role_level: Optional[str] = None
    experience_min: Optional[int] = None
    experience_max: Optional[int] = None
    difficulty: Optional[str] = None
    dsa_round: Optional[bool] = False


class JobUpdate(BaseModel):
    title: Optional[str] = None
    role_level: Optional[str] = None
    experience_min: Optional[int] = None
    experience_max: Optional[int] = None
    difficulty: Optional[str] = None
    description: Optional[str] = None


class JobInterviewSetup(BaseModel):
    domains: List[str]
    core_skills: List[str]
    optional_skills: Optional[List[str]] = []
