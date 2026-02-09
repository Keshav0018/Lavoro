from app.services.llm import call_llm


JOB_DESCRIPTION_SYSTEM_PROMPT = """
You are a professional technical recruiter.

You help recruiters write high-quality job descriptions.
You must respect the recruiter's original intent while responsibly expanding
the description with clear responsibilities and expectations.
Avoid marketing fluff and unrealistic claims.
"""


def generate_job_description(
    *,
    title: str,
    role_level: str | None,
    experience_min: int | None,
    experience_max: int | None,
    company_name: str | None,
    existing_description: str | None,
) -> str:
    """
    Generates or improves a job description using Groq.

    - If an existing description is provided, AI enhances and expands it
      using job context.
    - If not provided, AI generates a fresh description.
    """

    role_level = role_level or "mid-level"
    company_name = company_name or "our company"

    # ---------------- Experience handling ----------------
    if experience_min == 0 and experience_max == 0:
        experience_text = "No prior experience required (entry-level role)"
    elif experience_min is not None and experience_max is not None:
        experience_text = f"{experience_min}–{experience_max} years of experience"
    elif experience_min is not None:
        experience_text = f"{experience_min}+ years of experience"
    else:
        experience_text = "relevant experience"

    # ---------------- Prompt building ----------------
    if existing_description and existing_description.strip():
        user_prompt = f"""
**JOB TITLE: {title}** (This is the PRIMARY role - the description MUST be specifically about this title)

A recruiter has written an initial job description draft below. Your job is to BUILD UPON it, not replace it.

Recruiter's existing description:
\"\"\"
{existing_description}
\"\"\"

Your task:
- The job title "{title}" is the MOST IMPORTANT context - tailor everything to this specific role
- BUILD UPON the existing description - do NOT discard or ignore the recruiter's words
- Keep the recruiter's original content and intent as the foundation
- Add relevant responsibilities and expectations specific to a "{title}" role
- Improve clarity, tone, and structure while preserving the original message
- Expand with job context where it adds value
- Do NOT contradict or remove the recruiter's key points

Job context:
- Title: {title} (PRIMARY - must be the focus)
- Level: {role_level}
- Experience: {experience_text}
- Company: {company_name}

Rules (STRICT):
- No headings or labels
- No degree requirements
- No notes or disclaimers
- Do NOT mention AI or tools
- Write in 1-2 SHORT, impactful paragraphs only
- Do NOT use bullet points or numbered lists
- Be concise and direct - avoid repetition and fluff
- Focus on key responsibilities specific to "{title}"
- Avoid corporate jargon and generic statements
- Maximum 150 words total
- Output ONLY the improved job description text
"""
    else:
        user_prompt = f"""
Write a professional job description for a **{title}** position.

The title "{title}" is the PRIMARY focus - make sure the description is specifically tailored for this role.

Job context:
- Title: {title} (PRIMARY - must be the focus)
- Level: {role_level}
- Experience: {experience_text}
- Company: {company_name}

Rules (STRICT):
- No headings or labels
- No degree requirements
- No notes or disclaimers
- Do NOT mention AI or tools
- Write in 1-2 SHORT, impactful paragraphs only
- Do NOT use bullet points or numbered lists
- Be concise and direct - avoid repetition and fluff
- Focus on key responsibilities specific to "{title}"
- Avoid corporate jargon and generic statements
- Maximum 150 words total
- Output ONLY the job description text
"""

    return call_llm(
        user_prompt=user_prompt,
        system_prompt=JOB_DESCRIPTION_SYSTEM_PROMPT,
    )
