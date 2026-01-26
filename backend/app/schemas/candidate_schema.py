from pydantic import BaseModel, EmailStr


class CandidateSignup(BaseModel):
    name: str
    email: EmailStr
    password: str


class CandidateLogin(BaseModel):
    email: EmailStr
    password: str
