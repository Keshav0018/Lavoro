from app.services.llm import call_llm
from app.services.llm_utils import extract_json


INTERVIEW_SETUP_SYSTEM_PROMPT = """
You are a senior technical interviewer.

Your task is to design interview focus areas and skills
based on the job role and description.
Be realistic and role-appropriate.
Avoid unnecessary complexity.
"""


def generate_interview_setup(
    *,
    title: str,
    role_level: str | None,
    experience_min: int | None,
    experience_max: int | None,
    job_description: str | None,
    existing_domains: list[str] | None,
    existing_core_skills: list[str] | None,
    existing_optional_skills: list[str] | None,
) -> dict:
    """
    Generates or improves interview setup.
    Returns dict with interview_domains, core_skills, optional_skills.
    """

    role_level = role_level or "mid-level"

    # -------- Experience text --------
    if experience_min == 0 and experience_max == 0:
        experience_text = "entry-level"
    elif experience_min is not None and experience_max is not None:
        experience_text = f"{experience_min}–{experience_max} years"
    elif experience_min is not None:
        experience_text = f"{experience_min}+ years"
    else:
        experience_text = "relevant experience"

    # -------- Existing setup context --------
    existing_setup_text = ""
    if existing_domains or existing_core_skills or existing_optional_skills:
        existing_setup_text = f"""
Existing interview setup:
Domains: {existing_domains or []}
Core skills: {existing_core_skills or []}
Optional skills: {existing_optional_skills or []}
"""

    user_prompt = f"""
Design an interview focus setup for the following job.

Job context:
- Title: {title}
- Level: {role_level}
- Experience: {experience_text}

Job description:
\"\"\"
{job_description or "No description provided."}
\"\"\"

{existing_setup_text}

Your task:
- Identify interview domains
- Identify must-have (core) skills
- Identify nice-to-have (optional) skills
- Improve existing setup if present

Rules (STRICT):
- Return ONLY valid JSON
- JSON keys must be:
  - interview_domains
  - core_skills
  - optional_skills
- Each value must be an array of strings
"""

    raw_response = call_llm(
        user_prompt=user_prompt,
        system_prompt=INTERVIEW_SETUP_SYSTEM_PROMPT,
    )

    return extract_json(raw_response)
