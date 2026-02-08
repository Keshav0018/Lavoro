"""
AI Interview Question Generator

Generates personalized technical and behavioral interview questions based on:
- Job requirements (skills, role level)
- Candidate's resume and skills
- Resume evaluation results

Output format matches the QUESTION_DATA structure for AI interview system.
"""

import json
import logging
import re
from typing import Dict, List, Any, Optional

from app.services.llm import call_llm

logger = logging.getLogger(__name__)


# ═══════════════════════════════════════════════════════════════════════════════
# PROMPT (Simplified for better LLM compliance)
# ═══════════════════════════════════════════════════════════════════════════════

QUESTION_GENERATOR_PROMPT = """You are an expert technical interviewer. Generate interview questions in JSON format.

RULES:
1. Create exactly 4 TECHNICAL + 2 BEHAVIORAL questions (6 total)
2. Keep questions SHORT (under 50 words each)
3. Technical questions need: reference_answers (2 short answers), keywords (8 words), max_marks: 10
4. Behavioral questions need only: type and max_marks: 10

NOTE:
1. Behavioral questions should be questions based on the hypothetical situations and not on projects.
eg. Tell me if you get a bug 10 mins before the final deployement and it is not a easy one how will you tackle it?


RESPOND WITH ONLY THIS JSON FORMAT (no explanation, no markdown):
{"questions":{"Q1 text":{"type":"technical","reference_answers":["ans1","ans2"],"keywords":["k1","k2","k3","k4","k5","k6","k7","k8"],"max_marks":10},"Q2 text":{"type":"behavioral","max_marks":10}}}"""


# ═══════════════════════════════════════════════════════════════════════════════
# HELPER FUNCTIONS
# ═══════════════════════════════════════════════════════════════════════════════

def safe_json_parse(text: str) -> Optional[Dict]:
    """Safely parse JSON from LLM response with multiple fallback strategies."""
    if not text:
        logger.error("Empty text received for JSON parsing")
        return None
    
    text = text.strip()
    logger.info(f"Attempting to parse JSON response (length: {len(text)})")
    
    # Remove markdown code blocks
    if "```" in text:
        # Handle ```json or ``` blocks
        text = re.sub(r'```(?:json)?\s*', '', text)
        text = text.strip()
    
    # Find JSON object - look for the outermost braces
    start = text.find("{")
    end = text.rfind("}") + 1
    
    if start == -1 or end <= start:
        logger.error(f"No valid JSON object found in response: {text[:200]}...")
        return None
    
    json_str = text[start:end]
    
    # Try direct parsing first
    try:
        return json.loads(json_str)
    except json.JSONDecodeError as e:
        logger.warning(f"Initial JSON parse failed: {e}")
    
    # Try fixing common issues
    try:
        # Remove trailing commas before } or ]
        fixed_json = re.sub(r',\s*([}\]])', r'\1', json_str)
        # Fix unescaped quotes in strings (common LLM error)
        # Replace newlines in strings
        fixed_json = fixed_json.replace('\n', ' ')
        return json.loads(fixed_json)
    except json.JSONDecodeError as e:
        logger.error(f"Failed to parse JSON even after fixes: {e}")
        logger.error(f"JSON string (first 500 chars): {json_str[:500]}")
        return None


def extract_top_skills(evaluation_result: Dict, limit: int = 5) -> List[Dict[str, Any]]:
    """Extract top-scored skills from evaluation result."""
    if not evaluation_result:
        return []
    try:
        scorer_data = evaluation_result.get("stages", {}).get("skill_scorer", {})
        scored_skills = scorer_data.get("scored_skills", [])
        
        # Filter and sort by adjusted score
        skills = [
            {
                "skill": s.get("skill"),
                "score": s.get("adjusted_score", 0),
            }
            for s in scored_skills
            if s.get("skill")
        ]
        
        # Sort by score descending
        skills.sort(key=lambda x: x["score"], reverse=True)
        
        return skills[:limit]
    except Exception as e:
        logger.error(f"Error extracting skills: {e}")
        return []


def extract_projects_summary(evaluation_result: Dict) -> List[str]:
    """Extract project names from evaluation result."""
    if not evaluation_result:
        return []
    try:
        project_data = evaluation_result.get("stages", {}).get("project_interpreter", {})
        projects = project_data.get("interpreted_projects", [])
        return [p.get("name", "") for p in projects if p.get("name")][:3]
    except Exception as e:
        logger.error(f"Error extracting projects: {e}")
        return []


def extract_core_skills(job: Dict) -> List[str]:
    """Extract core skills from job data."""
    core_skills = job.get("core_skills", [])
    if isinstance(core_skills, str):
        try:
            core_skills = json.loads(core_skills)
        except:
            core_skills = [core_skills]
    return core_skills[:5] if core_skills else []


# ═══════════════════════════════════════════════════════════════════════════════
# MAIN GENERATOR
# ═══════════════════════════════════════════════════════════════════════════════

def generate_interview_questions(
    job: Dict[str, Any],
    resume: Dict[str, Any],
    evaluation_result: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Generate personalized interview questions based on job, resume, and evaluation.
    
    Returns:
        Dictionary with questions in the format:
        {
          "QUESTION_TEXT": {
            "type": "technical" | "behavioral",
            "reference_answers": [...],  # only for technical
            "keywords": [...],           # only for technical
            "max_marks": 10
          }
        }
    """
    
    logger.info("Generating interview questions")
    
    # Extract relevant data (keep it minimal to reduce prompt size)
    top_skills = extract_top_skills(evaluation_result)
    projects = extract_projects_summary(evaluation_result)
    core_skills = extract_core_skills(job)
    
    resume_structured = resume.get("resume_structured", {}) or {}
    candidate_name = resume_structured.get("name", "Candidate")
    
    # Build a CONCISE prompt for better LLM compliance
    skill_list = ", ".join([s["skill"] for s in top_skills]) if top_skills else ", ".join(core_skills)
    project_list = ", ".join(projects) if projects else "various projects"
    
    user_prompt = f"""Generate 6 interview questions for a {job.get("role_level", "entry")} level {job.get("title", "Developer")} position.

Candidate skills: {skill_list}
Candidate projects: {project_list}

Create exactly:
- 4 technical questions about the skills listed above
- 2 behavioral questions about situaltional hypothetical scenarios of teamwork and problem solving

Return ONLY valid JSON in this exact format:
{{"questions":{{"What is X?": {{"type":"technical","reference_answers":["answer1","answer2"],"keywords":["k1","k2","k3","k4","k5","k6","k7","k8"],"max_marks":10}},"Tell me about Y": {{"type":"behavioral","max_marks":10}}}}}}"""

    # Call LLM with high token limit
    try:
        logger.info("Calling LLM for question generation...")
        response = call_llm(
            system_prompt=QUESTION_GENERATOR_PROMPT,
            user_prompt=user_prompt,
            high_tokens=True  # Use higher token limit
        )
        
        if not response:
            logger.error("LLM returned no response for question generation")
            return generate_fallback_questions(job, top_skills, projects)
        
        logger.info(f"LLM response received (length: {len(response)})")
        
        # Parse response
        result = safe_json_parse(response)
        
        if not result:
            logger.error("Failed to parse LLM response as JSON")
            return generate_fallback_questions(job, top_skills, projects)
        
        if "questions" not in result:
            logger.error(f"LLM response missing 'questions' key. Keys found: {list(result.keys())}")
            return generate_fallback_questions(job, top_skills, projects)
        
        questions = result["questions"]
        
        # Validate structure
        if not isinstance(questions, dict):
            logger.error(f"Questions is not a dictionary, got: {type(questions)}")
            return generate_fallback_questions(job, top_skills, projects)
        
        # Count question types
        technical_count = sum(1 for q in questions.values() if q.get("type") == "technical")
        behavioral_count = sum(1 for q in questions.values() if q.get("type") == "behavioral")
        
        logger.info(f"Generated {technical_count} technical, {behavioral_count} behavioral questions")
        
        # If counts are way off, use fallback
        if technical_count < 2 or behavioral_count < 1:
            logger.warning(f"Question counts too low: {technical_count} technical, {behavioral_count} behavioral")
            return generate_fallback_questions(job, top_skills, projects)
        
        # Ensure all questions have required fields
        validated_questions = {}
        for q_text, q_data in questions.items():
            if isinstance(q_data, dict) and q_data.get("type"):
                validated_questions[q_text] = {
                    "type": q_data.get("type", "technical"),
                    "max_marks": q_data.get("max_marks", 10),
                }
                if q_data.get("type") == "technical":
                    validated_questions[q_text]["reference_answers"] = q_data.get("reference_answers", ["Good answer"])
                    validated_questions[q_text]["keywords"] = q_data.get("keywords", ["skill", "experience"])
        
        if len(validated_questions) < 3:
            logger.warning(f"Only {len(validated_questions)} valid questions after validation")
            return generate_fallback_questions(job, top_skills, projects)
        
        # Enforce stable order: technical first, then behavioral

        technical = [(q, d) for q, d in validated_questions.items() if d["type"] == "technical"]
        behavioral = [(q, d) for q, d in validated_questions.items() if d["type"] == "behavioral"]

        # Enforce exact counts
        technical = technical[:4]
        behavioral = behavioral[:2]

        # Final ordered dict: technical first, then behavioral
        final_questions = dict(technical + behavioral)

        logger.info(
            f"QUESTION SET → "
            f"{sum(1 for q in final_questions.values() if q['type']=='technical')} technical, "
            f"{sum(1 for q in final_questions.values() if q['type']=='behavioral')} behavioral"
        )

        return final_questions

        
    except Exception as e:
        logger.error(f"Error generating questions: {e}", exc_info=True)
        return generate_fallback_questions(job, top_skills, projects)


# ═══════════════════════════════════════════════════════════════════════════════
# FALLBACK GENERATOR
# ═══════════════════════════════════════════════════════════════════════════════

def generate_fallback_questions(
    job: Dict[str, Any],
    top_skills: List[Dict[str, Any]],
    projects: List[str]
) -> Dict[str, Any]:
    """
    Generate basic fallback questions when LLM fails.
    Creates relevant questions based on available skill and project data.
    """
    logger.warning("Using fallback question generator")
    
    questions = {}
    
    # Get skill names from top_skills or job's core skills
    skill_names = []
    if top_skills:
        skill_names = [s.get("skill", "") for s in top_skills if s.get("skill")][:4]
    
    if not skill_names:
        core_skills = extract_core_skills(job)
        skill_names = core_skills[:4] if core_skills else ["programming", "software development", "problem-solving", "coding"]
    
    # Ensure we have at least 4 skills for questions
    default_skills = ["Python", "JavaScript", "data structures", "algorithms"]
    while len(skill_names) < 4:
        for ds in default_skills:
            if ds not in skill_names:
                skill_names.append(ds)
                if len(skill_names) >= 4:
                    break
    
    # Technical questions based on skills
    technical_templates = [
        ("What is {skill} and how have you used it in your work?", 
         ["I have used {skill} for building applications and solving problems.", "{skill} is a technology I've applied in multiple projects."],
         ["{skill_lower}", "experience", "project", "used", "application", "development", "work", "build"]),
        ("Can you explain a concept in {skill} that you find important?",
         ["An important concept in {skill} is its core functionality.", "I find the main principles of {skill} essential for good development."],
         ["{skill_lower}", "concept", "important", "explain", "understand", "principle", "functionality", "development"]),
        ("How would you approach debugging an issue related to {skill}?",
         ["I would start by understanding the error and checking logs.", "My debugging approach involves isolating the problem and testing solutions."],
         ["{skill_lower}", "debug", "error", "issue", "logs", "testing", "problem", "solution"]),
        ("What best practices do you follow when working with {skill}?",
         ["I follow clean code principles and proper documentation.", "Best practices include testing, code reviews, and following standards."],
         ["{skill_lower}", "best practices", "clean code", "testing", "documentation", "standards", "quality", "review"]),
    ]
    
    for i, skill in enumerate(skill_names[:4]):
        template = technical_templates[i % len(technical_templates)]
        question_text = template[0].format(skill=skill)
        ref_answers = [ans.format(skill=skill) for ans in template[1]]
        keywords = [kw.format(skill_lower=skill.lower()) for kw in template[2]]
        
        questions[question_text] = {
            "type": "technical",
            "reference_answers": ref_answers,
            "keywords": keywords,
            "max_marks": 10
        }
    
    # Behavioral questions
    questions["Tell me about a challenging technical problem you faced and how you solved it."] = {
        "type": "behavioral",
        "max_marks": 10
    }
    
    questions["Describe a situation where you had to work with a team to complete a project. What was your role?"] = {
        "type": "behavioral",
        "max_marks": 10
    }
    
    logger.info(f"Fallback generated {len(questions)} questions")
    return questions


# ═══════════════════════════════════════════════════════════════════════════════
# VALIDATION
# ═══════════════════════════════════════════════════════════════════════════════

def validate_questions(questions: Dict[str, Any]) -> bool:
    """
    Validate that questions follow the correct format.
    
    Returns True if valid, False otherwise.
    """
    if not isinstance(questions, dict):
        return False
    
    technical_count = 0
    behavioral_count = 0
    
    for question_text, data in questions.items():
        if not isinstance(data, dict):
            return False
        
        question_type = data.get("type")
        if question_type not in ["technical", "behavioral"]:
            return False
        
        if question_type == "technical":
            technical_count += 1
            # Must have reference_answers and keywords
            if "reference_answers" not in data or "keywords" not in data:
                return False
            if not isinstance(data["reference_answers"], list) or not isinstance(data["keywords"], list):
                return False
        else:
            behavioral_count += 1
        
        # All questions must have max_marks
        if "max_marks" not in data:
            return False
    
    # Should have at least some questions
    if technical_count < 2 or behavioral_count < 1:
        return False
    
    return True