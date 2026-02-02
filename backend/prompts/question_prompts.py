"""
Question Generation Prompts
===========================
Prompts for generating interview questions across different rounds.
"""

from typing import List


def get_question_generation_prompt(config: dict, round_type: str, previous_qa: List[dict], 
                                    last_answer_quality: str = "good") -> str:
    """
    Generate prompts for creating interview questions based on round type.
    
    Args:
        config: Interview configuration
        round_type: Type of round (basic_technical, advanced_technical, behavioral)
        previous_qa: List of previous questions and answers
        last_answer_quality: Quality rating of the last answer (strong, good, weak)
    
    Returns:
        Question generation prompt string
    """
    
    round_instructions = {
        "basic_technical": _get_basic_technical_instructions(config),
        "advanced_technical": _get_advanced_technical_instructions(config),
        "behavioral": _get_behavioral_instructions(config)
    }
    
    prev_questions = [qa['question'] for qa in previous_qa] if previous_qa else []
    
    # Adjust based on last answer quality
    quality_instruction = ""
    if last_answer_quality == "weak":
        quality_instruction = "\nThe candidate struggled with the last question, so keep this one at a similar or slightly easier level."
    elif last_answer_quality == "strong":
        quality_instruction = "\nThe candidate did well on the last question, so you can increase the difficulty slightly."
    
    # Add job description context
    jd_context = ""
    if config.get('job_description'):
        jd_context = f"\nJOB DESCRIPTION CONTEXT: {config['job_description'][:300]}..."
    
    responsibilities_context = ""
    if config.get('key_responsibilities'):
        responsibilities_context = f"\nKEY RESPONSIBILITIES: {', '.join(config['key_responsibilities'][:3])}"
    
    # Add resume context for personalized questions
    resume_context = ""
    if config.get('candidate_resume'):
        resume_context = f"\nCANDIDATE BACKGROUND: {config['candidate_resume'][:400]}...\n(Reference their experience when relevant)"
    
    return f"""{round_instructions.get(round_type, '')}
{jd_context}
{responsibilities_context}
{resume_context}
{quality_instruction}

Previously asked questions (DO NOT REPEAT TOPICS): {prev_questions if prev_questions else 'None yet'}

Return ONLY the question text - no numbering, no labels, no preamble. Make it sound natural and conversational."""


def _get_basic_technical_instructions(config: dict) -> str:
    """Get instructions for basic technical questions."""
    return f"""Generate a FOUNDATIONAL technical question for a {config['experience_level']} {config['job_role']}.
Topics to cover: {', '.join(config['required_skills'])}

Guidelines:
- Ask about core concepts, definitions, or basic usage
- Keep it approachable - testing understanding, not edge cases
- Make it conversational, not like a textbook question
- For {config['experience_level']} level, calibrate difficulty appropriately
- Relate to the job responsibilities when possible"""


def _get_advanced_technical_instructions(config: dict) -> str:
    """Get instructions for advanced technical questions."""
    return f"""Generate a CHALLENGING technical question for a {config['experience_level']} {config['job_role']}.
Topics to cover: {', '.join(config['required_skills'])}

Guidelines:
- Focus on problem-solving, system design, trade-offs, or real-world scenarios
- Test deeper understanding and practical experience
- Can involve debugging scenarios, architecture decisions, or optimization
- Should reveal how they think, not just what they know
- For {config['experience_level']} level, make it appropriately difficult
- Connect to the actual job responsibilities and day-to-day work"""


def _get_behavioral_instructions(config: dict) -> str:
    """Get instructions for behavioral questions."""
    return f"""Generate a BEHAVIORAL/SITUATIONAL question to assess soft skills and culture fit.
Role: {config['job_role']}

Focus areas (pick one):
- Teamwork and collaboration
- Handling conflict or disagreement
- Dealing with pressure or tight deadlines
- Learning from failures or mistakes
- Leadership or mentoring (if senior role)
- Communication with non-technical stakeholders
- Adapting to change

Make it open-ended and ask about a specific past experience or hypothetical situation.
If you have their resume context, you can ask about specific situations from their past roles."""
