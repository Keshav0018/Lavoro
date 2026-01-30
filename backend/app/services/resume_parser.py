"""
Unified Resume Processing Service

Responsibilities:
- Extract resume text using PyMuPDF4LLM
- Generate recruiter-friendly summary
- Extract structured JSON for AI logic (best-effort)
"""

import json
import re
from typing import Optional, Dict, Any

from pymupdf4llm import to_markdown
from app.services.llm import call_llm


# =====================================================
# SYSTEM PROMPTS
# =====================================================

RESUME_SUMMARY_SYSTEM_PROMPT = """
You are a senior technical recruiter.

Summarize resumes clearly for hiring managers.

Rules:
- Do NOT invent information
- Do NOT add degrees unless explicitly mentioned
- Use bullet points
- Focus on skills, experience, and projects
- Keep it concise
"""

RESUME_STRUCTURED_SYSTEM_PROMPT = """
You are an information extraction engine.

Extract structured data from resumes.
Return VALID JSON ONLY.
No explanations.
No markdown.
"""


# =====================================================
# HELPERS
# =====================================================

def safe_json_load(text: str) -> Optional[Dict[str, Any]]:
    """
    Safely parse JSON from LLM output.
    Removes markdown/code fences if present.
    """
    if not text:
        return None

    # Remove everything before the first { and after the last }
    # This handles cases like "**OUTPUT**\n```json\n{...}\n```"
    text = text.strip()
    
    # Try to find JSON object boundaries
    start_idx = text.find('{')
    end_idx = text.rfind('}')
    
    if start_idx != -1 and end_idx != -1 and start_idx < end_idx:
        cleaned = text[start_idx:end_idx + 1]
    else:
        # Fallback: remove code fences
        cleaned = re.sub(r'```(?:json)?\s*|\s*```', '', text).strip()

    try:
        return json.loads(cleaned)
    except Exception as e:
        print(f"❌ JSON parse error: {e}")
        print(f"Attempted to parse: {cleaned[:200]}...")
        return None


# =====================================================
# MAIN FUNCTION
# =====================================================

def process_resume(file_path: str) -> Dict[str, Any]:
    """
    Full resume processing pipeline.

    Returns:
    {
        resume_text: str | None,
        resume_summary: str | None,
        resume_structured: dict | None
    }
    """

    resume_text: Optional[str] = None
    resume_summary: Optional[str] = None
    resume_structured: Optional[Dict[str, Any]] = None

    # -------------------------
    # 1️⃣ Extract resume text
    # -------------------------
    try:
        resume_text = to_markdown(file_path).strip()
    except Exception:
        resume_text = None

    if not resume_text:
        return {
            "resume_text": None,
            "resume_summary": None,
            "resume_structured": None,
        }

    # -------------------------
    # 2️⃣ Generate summary
    # -------------------------
    try:
        summary_prompt = f"""
Summarize the following resume into 4–6 concise bullet points.

Resume:
\"\"\"
{resume_text}
\"\"\"

Rules:
- Bullet points only
- No headings
- No extra commentary
- Do NOT mention AI
"""

        resume_summary = call_llm(
            user_prompt=summary_prompt,
            system_prompt=RESUME_SUMMARY_SYSTEM_PROMPT,
        )

    except Exception:
        resume_summary = None

    # -------------------------
    # 3️⃣ Extract structured JSON (ROBUST)
    # -------------------------
    try:
        structured_prompt = f"""
Extract structured information from the resume below.

Resume:
\"\"\"
{resume_text}
\"\"\"

Return JSON with this EXACT structure:

{{
  "experience_level": "entry | junior | mid | senior | unknown",
  "skills": [],
  "projects": [],
  "organizations": [],
  "github_url": null
}}

Rules:
- skills = list of strings (languages, tools, frameworks mixed)
- projects = list of objects with "name" and "description" fields
  Example: [{{"name": "Project Name", "description": "Brief description of what the project does"}}]
  - Extract project descriptions from the resume if available
  - If no description is found, use empty string for description
  - Include ALL projects mentioned in the resume
- organizations = list of objects with "name", "role", and "description" fields
  Example: [{{"name": "Company/Club Name", "role": "Job Title or Position", "description": "Brief description of what they did there"}}]
  - Include companies, internships, clubs, institutions, volunteer work
  - Extract the role/title held at each organization
  - Extract description of responsibilities, achievements, or work done
  - If no description is found, use empty string for description
  - Include ALL organizations mentioned in the resume
- experience_level = infer from years of experience, job titles, or project complexity
- github_url = extract GitHub profile URL if present, otherwise null
- Use empty arrays if not found
- Use null if GitHub not found
- Do NOT add extra fields
- Return ONLY raw JSON, no markdown, no code fences
"""

        response = call_llm(
            user_prompt=structured_prompt,
            system_prompt=RESUME_STRUCTURED_SYSTEM_PROMPT,
        )

        # 🔍 IMPORTANT: log once during dev
        print("RAW STRUCTURED RESPONSE:\n", response)

        resume_structured = safe_json_load(response)

    except Exception:
        resume_structured = None

    return {
        "resume_text": resume_text,
        "resume_summary": resume_summary,
        "resume_structured": resume_structured,
    }
