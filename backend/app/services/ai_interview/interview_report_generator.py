"""
Interview Report Generator Service

Generates detailed, structured interview reports for recruiters.
Separates report generation from the interview flow.
"""

import logging
from typing import Dict, Any, List, Optional
from datetime import datetime

from app.services.llm import call_llm

logger = logging.getLogger(__name__)


# =============================================================================
# REPORT GENERATION PROMPTS
# =============================================================================

GENERATE_SUMMARY_PROMPT = """You are an expert HR analyst reviewing an AI interview report.

CANDIDATE: {candidate_name}
POSITION: {job_title}
OVERALL SCORE: {percentage}%
PERFORMANCE LEVEL: {performance_level}

QUESTION EVALUATIONS:
{evaluations_text}

Based on this interview data, generate:

1. EXECUTIVE SUMMARY (2-3 sentences):
   - Overall impression of the candidate
   - Key strengths and concerns
   - Fit for the role

2. OVERALL STRENGTHS (3-5 bullet points):
   - Technical competencies demonstrated
   - Problem-solving approach
   - Communication skills

3. AREAS FOR IMPROVEMENT (2-4 bullet points):
   - Gaps in knowledge
   - Skills to develop
   - Areas needing more depth

4. TECHNICAL SKILLS DEMONSTRATED (list specific technologies/concepts they showed knowledge of)

5. SOFT SKILLS ASSESSMENT:
   - communication: score 1-10 with brief note
   - problem_solving: score 1-10 with brief note
   - clarity: score 1-10 with brief note
   - confidence: score 1-10 with brief note

6. HIRING RECOMMENDATION: One of "strong_yes", "yes", "maybe", "no", "strong_no"
   - Include brief justification

Return as JSON:
{{
    "executive_summary": "...",
    "overall_strengths": ["...", "..."],
    "areas_for_improvement": ["...", "..."],
    "technical_skills_demonstrated": ["...", "..."],
    "soft_skills_assessment": {{
        "communication": {{"score": 7, "note": "..."}},
        "problem_solving": {{"score": 8, "note": "..."}},
        "clarity": {{"score": 7, "note": "..."}},
        "confidence": {{"score": 6, "note": "..."}}
    }},
    "hiring_recommendation": "yes",
    "recommendation_justification": "..."
}}"""


# =============================================================================
# REPORT GENERATION FUNCTIONS
# =============================================================================

def generate_detailed_report(
    interview_id: str,
    candidate_name: str,
    candidate_email: Optional[str],
    job_title: str,
    responses: List[Dict[str, Any]],
    interview_started_at: Optional[datetime] = None,
) -> Dict[str, Any]:
    """
    Generate a comprehensive interview report from responses.
    
    Args:
        interview_id: Unique interview ID
        candidate_name: Name of the candidate
        candidate_email: Email of the candidate
        job_title: Position applied for
        responses: List of question/answer/evaluation dicts
        interview_started_at: When the interview started
    
    Returns:
        Complete report dict ready to be saved to InterviewResult model
    """
    
    logger.info(f"Generating detailed report for interview {interview_id}")
    
    # ── Calculate scores ───────────────────────────────────────────────────
    total_score = 0.0
    max_score = 0.0
    tech_score = 0.0
    tech_max = 0.0
    tech_count = 0
    beh_score = 0.0
    beh_max = 0.0
    beh_count = 0
    
    question_evaluations = []
    
    for idx, response in enumerate(responses):
        eval_data = response.get("evaluation", {})
        score = float(eval_data.get("final_score", eval_data.get("score", 5)))
        question_max = 10.0
        
        total_score += score
        max_score += question_max
        
        round_type = response.get("round", "technical")
        if round_type == "behavioral":
            beh_score += score
            beh_max += question_max
            beh_count += 1
        else:
            tech_score += score
            tech_max += question_max
            tech_count += 1
        
        # Build detailed question evaluation
        question_eval = {
            "question_number": idx + 1,
            "question": response.get("question", ""),
            "answer": response.get("answer", ""),
            "round": round_type,
            "score": score,
            "max_score": question_max,
            "feedback": eval_data.get("feedback", eval_data.get("overall_feedback", "")),
            "strengths": _extract_strengths(eval_data),
            "improvements": _extract_improvements(eval_data),
        }
        
        # Add technical-specific fields
        if round_type == "technical":
            question_eval["correctness"] = eval_data.get("correctness", {})
            question_eval["depth"] = eval_data.get("depth", {})
            question_eval["keywords_matched"] = eval_data.get("keywords_matched", [])
        
        # Add behavioral-specific fields
        if round_type == "behavioral":
            question_eval["star_analysis"] = eval_data.get("star_analysis", {})
        
        question_evaluations.append(question_eval)
    
    # ── Calculate percentages and averages ─────────────────────────────────
    num_questions = len(responses) or 1
    average_score = round(total_score / num_questions, 2)
    percentage = round((total_score / max_score * 100) if max_score > 0 else 0, 1)
    
    tech_percentage = round((tech_score / tech_max * 100) if tech_max > 0 else 0, 1)
    beh_percentage = round((beh_score / beh_max * 100) if beh_max > 0 else 0, 1)
    
    # ── Determine performance level ────────────────────────────────────────
    if percentage >= 80:
        performance_level = "excellent"
    elif percentage >= 65:
        performance_level = "good"
    elif percentage >= 50:
        performance_level = "average"
    elif percentage >= 35:
        performance_level = "needs_improvement"
    else:
        performance_level = "poor"
    
    # ── Generate AI-powered summary and recommendations ────────────────────
    ai_analysis = _generate_ai_analysis(
        candidate_name=candidate_name,
        job_title=job_title,
        percentage=percentage,
        performance_level=performance_level,
        question_evaluations=question_evaluations,
    )
    
    # ── Build final report ─────────────────────────────────────────────────
    report = {
        "interview_id": interview_id,
        "candidate_name": candidate_name,
        "candidate_email": candidate_email,
        "job_title": job_title,
        
        # Overall scores
        "total_score": round(total_score, 2),
        "max_score": round(max_score, 2),
        "percentage": percentage,
        "average_score": average_score,
        "performance_level": performance_level,
        
        # Round-wise scores
        "technical_score": round(tech_score, 2),
        "technical_max": round(tech_max, 2),
        "technical_percentage": tech_percentage,
        "technical_questions_count": tech_count,
        
        "behavioral_score": round(beh_score, 2),
        "behavioral_max": round(beh_max, 2),
        "behavioral_percentage": beh_percentage,
        "behavioral_questions_count": beh_count,
        
        # Detailed evaluations
        "question_evaluations": question_evaluations,
        
        # AI-generated analysis
        "overall_strengths": ai_analysis.get("overall_strengths", []),
        "areas_for_improvement": ai_analysis.get("areas_for_improvement", []),
        "technical_skills_demonstrated": ai_analysis.get("technical_skills_demonstrated", []),
        "soft_skills_assessment": ai_analysis.get("soft_skills_assessment", {}),
        "hiring_recommendation": ai_analysis.get("hiring_recommendation", "maybe"),
        "executive_summary": ai_analysis.get("executive_summary", ""),
        
        # Raw data
        "raw_responses": responses,
        
        # Timestamps
        "interview_started_at": interview_started_at,
        "interview_completed_at": datetime.utcnow(),
    }
    
    logger.info(f"Report generated: {performance_level} ({percentage}%)")
    return report


def _extract_strengths(eval_data: Dict[str, Any]) -> List[str]:
    """Extract strengths from evaluation data."""
    strengths = []
    
    # From correctness feedback
    correctness = eval_data.get("correctness", {})
    if correctness.get("score", 0) >= 7:
        strengths.append("Strong understanding of core concepts")
    
    # From depth feedback
    depth = eval_data.get("depth", {})
    if depth.get("score", 0) >= 7:
        strengths.append("Good depth of knowledge")
    
    # From keywords
    keywords = eval_data.get("keywords_matched", [])
    if len(keywords) >= 5:
        strengths.append(f"Covered key topics: {', '.join(keywords[:3])}")
    
    # From STAR analysis
    star = eval_data.get("star_analysis", {})
    if star.get("overall_score", 0) >= 7:
        strengths.append("Well-structured response with clear examples")
    
    return strengths if strengths else ["Showed willingness to engage with questions"]


def _extract_improvements(eval_data: Dict[str, Any]) -> List[str]:
    """Extract areas for improvement from evaluation data."""
    improvements = []
    
    # From correctness feedback
    correctness = eval_data.get("correctness", {})
    if correctness.get("score", 0) < 5:
        feedback = correctness.get("feedback", "")
        if feedback:
            improvements.append(f"Technical accuracy: {feedback[:100]}")
    
    # From depth feedback
    depth = eval_data.get("depth", {})
    missing_keywords = depth.get("missing_keywords", [])
    if missing_keywords:
        improvements.append(f"Could explore: {', '.join(missing_keywords[:3])}")
    
    # From STAR analysis
    star = eval_data.get("star_analysis", {})
    if star.get("overall_score", 0) < 5:
        improvements.append("Consider using more specific examples")
    
    return improvements


def _generate_ai_analysis(
    candidate_name: str,
    job_title: str,
    percentage: float,
    performance_level: str,
    question_evaluations: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Use LLM to generate detailed analysis and recommendations."""
    
    # Build evaluations text for the prompt
    eval_lines = []
    for qe in question_evaluations:
        line = f"Q{qe['question_number']} ({qe['round']}): {qe['question'][:100]}..."
        line += f"\n  Score: {qe['score']}/10"
        line += f"\n  Feedback: {qe.get('feedback', 'N/A')[:150]}"
        eval_lines.append(line)
    
    evaluations_text = "\n\n".join(eval_lines)
    
    try:
        prompt = GENERATE_SUMMARY_PROMPT.format(
            candidate_name=candidate_name,
            job_title=job_title,
            percentage=percentage,
            performance_level=performance_level,
            evaluations_text=evaluations_text,
        )
        
        response = call_llm(
            system_prompt="You are an expert HR analyst. Return only valid JSON.",
            user_prompt=prompt,
            high_tokens=True,
        )
        
        # Parse JSON from response
        import json
        import re
        
        # Try to extract JSON
        try:
            result = json.loads(response.strip())
        except json.JSONDecodeError:
            # Try to find JSON in response
            match = re.search(r'\{[\s\S]*\}', response)
            if match:
                result = json.loads(match.group())
            else:
                raise ValueError("No valid JSON found")
        
        return result
        
    except Exception as e:
        logger.warning(f"AI analysis generation failed: {e}")
        # Return fallback analysis
        return _generate_fallback_analysis(percentage, performance_level, question_evaluations)


def _generate_fallback_analysis(
    percentage: float,
    performance_level: str,
    question_evaluations: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Generate basic analysis when LLM fails."""
    
    # Extract skills from keywords
    all_keywords = []
    for qe in question_evaluations:
        all_keywords.extend(qe.get("keywords_matched", []))
    unique_skills = list(set(all_keywords))[:5]
    
    # Determine recommendation based on score
    if percentage >= 75:
        recommendation = "yes"
        summary = f"Strong candidate showing good technical knowledge and communication skills."
    elif percentage >= 60:
        recommendation = "maybe"
        summary = f"Candidate shows potential but may need development in some areas."
    else:
        recommendation = "no"
        summary = f"Candidate may need more experience before being considered for this role."
    
    return {
        "executive_summary": summary,
        "overall_strengths": [
            "Participated actively in the interview",
            "Showed willingness to engage with technical topics",
        ],
        "areas_for_improvement": [
            "Could provide more detailed technical explanations",
            "Consider more specific real-world examples",
        ],
        "technical_skills_demonstrated": unique_skills if unique_skills else ["General programming knowledge"],
        "soft_skills_assessment": {
            "communication": {"score": 6, "note": "Adequate communication"},
            "problem_solving": {"score": 6, "note": "Shows basic problem-solving approach"},
            "clarity": {"score": 6, "note": "Responses were understandable"},
            "confidence": {"score": 6, "note": "Moderate confidence displayed"},
        },
        "hiring_recommendation": recommendation,
        "recommendation_justification": f"Based on {performance_level} performance with {percentage}% score.",
    }
