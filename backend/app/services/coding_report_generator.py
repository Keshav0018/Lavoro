"""
Coding Report Generator Service

Generates detailed, structured reports for DSA coding rounds.
Analyzes code submissions, test results, and AI code review evaluations.
"""

import logging
import json
from typing import Dict, Any, List, Optional
from datetime import datetime

from app.services.llm import call_llm

logger = logging.getLogger(__name__)


# =============================================================================
# REPORT GENERATION PROMPTS
# =============================================================================

GENERATE_CODING_SUMMARY_PROMPT = """You are an expert technical interviewer reviewing a DSA coding round.

CANDIDATE: {candidate_name}
POSITION: {job_title}
OVERALL SCORE: {percentage}%
PERFORMANCE LEVEL: {performance_level}

QUESTION EVALUATIONS:
{evaluations_text}

Based on this coding round data, generate:

1. EXECUTIVE SUMMARY (2-3 sentences):
   - Overall impression of the candidate's coding abilities
   - Key strengths and concerns
   - Problem-solving approach

2. OVERALL STRENGTHS (3-5 bullet points):
   - Algorithm knowledge demonstrated
   - Code quality and structure
   - Problem-solving approach
   - Communication during code review

3. AREAS FOR IMPROVEMENT (2-4 bullet points):
   - Gaps in algorithm knowledge
   - Code quality issues
   - Areas needing more practice

4. TECHNICAL SKILLS DEMONSTRATED (list specific technologies/concepts they showed knowledge of)

5. CODE QUALITY ASSESSMENT:
   - readability: score 1-10 with brief note
   - efficiency: score 1-10 with brief note
   - correctness: score 1-10 with brief note
   - edge_cases: score 1-10 with brief note

6. HIRING RECOMMENDATION: One of "strong_yes", "yes", "maybe", "no", "strong_no"
   - Include brief justification

Return as JSON:
{{
    "executive_summary": "...",
    "overall_strengths": ["...", "..."],
    "areas_for_improvement": ["...", "..."],
    "technical_skills_demonstrated": ["...", "..."],
    "code_quality_assessment": {{
        "readability": {{"score": 7, "note": "..."}},
        "efficiency": {{"score": 8, "note": "..."}},
        "correctness": {{"score": 7, "note": "..."}},
        "edge_cases": {{"score": 6, "note": "..."}}
    }},
    "hiring_recommendation": "yes",
    "recommendation_justification": "..."
}}"""


# =============================================================================
# REPORT GENERATION FUNCTIONS
# =============================================================================

def generate_coding_report(
    session_id: str,
    candidate_name: str,
    candidate_email: Optional[str],
    job_title: str,
    submissions: List[Dict[str, Any]],
    questions: List[Dict[str, Any]],
    session_started_at: Optional[datetime] = None,
) -> Dict[str, Any]:
    """
    Generate a comprehensive coding round report from submissions.
    
    Args:
        session_id: Unique session ID
        candidate_name: Name of the candidate
        candidate_email: Email of the candidate
        job_title: Position applied for
        submissions: List of code submission dicts with test results and AI evaluations
        questions: List of question details
        session_started_at: When the session started
    
    Returns:
        Complete report dict ready to be saved to CodingResult model
    """
    
    logger.info(f"Generating coding report for session {session_id}")
    
    # ── Calculate scores ───────────────────────────────────────────────────
    total_score = 0.0
    max_score = 20.0  # 2 questions * 10 max each
    
    easy_score = 0.0
    easy_passed = 0
    easy_total = 0
    
    medium_score = 0.0
    medium_passed = 0
    medium_total = 0
    
    question_evaluations = []
    
    for submission in submissions:
        question_index = submission.get("question_index", 0)
        
        # Get question details
        question = questions[question_index] if question_index < len(questions) else {}
        difficulty = question.get("difficulty", "Easy" if question_index == 0 else "Medium")
        
        # Parse test results
        test_results = submission.get("test_results", {})
        if isinstance(test_results, str):
            test_results = json.loads(test_results)
        
        passed = test_results.get("passed", 0)
        total = test_results.get("total", 0)
        
        # Calculate test score (0-5 based on pass rate)
        test_score = (passed / total * 5) if total > 0 else 0
        
        # Get AI code review evaluation
        ai_evaluation = submission.get("ai_evaluation", {})
        if isinstance(ai_evaluation, str):
            ai_evaluation = json.loads(ai_evaluation) if ai_evaluation else {}
        
        # Code review score (0-5)
        code_review_score = 0.0
        understands_code = False
        can_optimize = False
        
        if ai_evaluation:
            # Extract understanding from AI evaluation
            understands_code = ai_evaluation.get("understands_code", False)
            can_optimize = ai_evaluation.get("can_optimize", False)
            
            if understands_code:
                code_review_score += 2.5
            if can_optimize:
                code_review_score += 2.5
        
        # Total question score
        question_score = test_score + code_review_score
        total_score += question_score
        
        # Update difficulty-specific scores
        if difficulty.lower() == "easy":
            easy_score = question_score
            easy_passed = passed
            easy_total = total
        else:
            medium_score = question_score
            medium_passed = passed
            medium_total = total
        
        # Build detailed question evaluation
        question_eval = {
            "question_index": question_index,
            "question_title": question.get("title", f"Question {question_index + 1}"),
            "difficulty": difficulty,
            "submitted_code": submission.get("candidate_code", ""),
            "language": submission.get("language", "python"),
            "test_results": {
                "passed": passed,
                "failed": test_results.get("failed", 0),
                "total": total,
                "visible": test_results.get("visible", []),
                "hidden": test_results.get("hidden", []),
            },
            "score": round(question_score, 2),
            "max_score": 10.0,
            "code_review": {
                "status": submission.get("ai_interview_status", "pending"),
                "understands_code": understands_code,
                "can_optimize": can_optimize,
                "evaluation": ai_evaluation,
                "responses": submission.get("ai_responses", []),
            }
        }
        
        question_evaluations.append(question_eval)
    
    # ── Calculate percentage and performance level ─────────────────────────
    percentage = round((total_score / max_score * 100) if max_score > 0 else 0, 1)
    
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
        "session_id": session_id,
        "candidate_name": candidate_name,
        "candidate_email": candidate_email,
        "job_title": job_title,
        
        # Overall scores
        "total_score": round(total_score, 2),
        "max_score": round(max_score, 2),
        "percentage": percentage,
        "performance_level": performance_level,
        
        # Question-wise scores
        "easy_score": round(easy_score, 2),
        "easy_passed": easy_passed,
        "easy_total": easy_total,
        
        "medium_score": round(medium_score, 2),
        "medium_passed": medium_passed,
        "medium_total": medium_total,
        
        # Detailed evaluations
        "question_evaluations": question_evaluations,
        
        # AI-generated analysis
        "overall_strengths": ai_analysis.get("overall_strengths", []),
        "areas_for_improvement": ai_analysis.get("areas_for_improvement", []),
        "technical_skills_demonstrated": ai_analysis.get("technical_skills_demonstrated", []),
        "code_quality_assessment": ai_analysis.get("code_quality_assessment", {}),
        "hiring_recommendation": ai_analysis.get("hiring_recommendation", "maybe"),
        "executive_summary": ai_analysis.get("executive_summary", ""),
        
        # Timestamps
        "session_started_at": session_started_at,
        "session_completed_at": datetime.utcnow(),
    }
    
    logger.info(f"Coding report generated: {performance_level} ({percentage}%)")
    return report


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
        line = f"Q{qe['question_index'] + 1} ({qe['difficulty']}): {qe['question_title']}"
        line += f"\n  Test Results: {qe['test_results']['passed']}/{qe['test_results']['total']} passed"
        line += f"\n  Score: {qe['score']}/10"
        
        code_review = qe.get('code_review', {})
        if code_review.get('status') == 'completed':
            line += f"\n  Understands Code: {'Yes' if code_review.get('understands_code') else 'No'}"
            line += f"\n  Can Optimize: {'Yes' if code_review.get('can_optimize') else 'No'}"
        
        # Add code snippet (truncated)
        code = qe.get('submitted_code', '')
        if code:
            code_lines = code.split('\n')[:10]
            line += f"\n  Code Preview:\n    " + "\n    ".join(code_lines)
        
        eval_lines.append(line)
    
    evaluations_text = "\n\n".join(eval_lines)
    
    try:
        prompt = GENERATE_CODING_SUMMARY_PROMPT.format(
            candidate_name=candidate_name,
            job_title=job_title,
            percentage=percentage,
            performance_level=performance_level,
            evaluations_text=evaluations_text,
        )
        
        response = call_llm(
            system_prompt="You are an expert technical interviewer. Return only valid JSON.",
            user_prompt=prompt,
            high_tokens=True,
        )
        
        # Parse JSON from response
        import re
        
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
    
    # Determine recommendation based on score
    if percentage >= 75:
        recommendation = "yes"
        summary = f"Strong candidate showing good problem-solving skills and code quality."
    elif percentage >= 60:
        recommendation = "maybe"
        summary = f"Candidate shows potential but may need development in some areas."
    else:
        recommendation = "no"
        summary = f"Candidate may need more practice before being considered for this role."
    
    # Count passed tests
    total_passed = sum(qe.get('test_results', {}).get('passed', 0) for qe in question_evaluations)
    total_tests = sum(qe.get('test_results', {}).get('total', 0) for qe in question_evaluations)
    
    return {
        "executive_summary": summary,
        "overall_strengths": [
            "Participated in the coding round",
            f"Passed {total_passed}/{total_tests} test cases",
        ],
        "areas_for_improvement": [
            "Could improve algorithm efficiency",
            "Consider edge cases more carefully",
        ],
        "technical_skills_demonstrated": ["Problem solving", "Basic programming"],
        "code_quality_assessment": {
            "readability": {"score": 6, "note": "Code is understandable"},
            "efficiency": {"score": 5, "note": "Basic efficiency"},
            "correctness": {"score": round(percentage / 10, 1), "note": f"Based on {percentage}% score"},
            "edge_cases": {"score": 5, "note": "Some edge cases may be missed"},
        },
        "hiring_recommendation": recommendation,
        "recommendation_justification": f"Based on {performance_level} performance with {percentage}% score.",
    }
