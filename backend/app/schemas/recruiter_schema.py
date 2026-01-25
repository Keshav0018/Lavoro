from pydantic import BaseModel, EmailStr

class RecruiterSignup(BaseModel):
    name: str
    email: EmailStr
    password: str
    company_name: str


class RecruiterLogin(BaseModel):
    email: EmailStr
    password: str
