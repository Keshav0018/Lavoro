"""
Final Report Aggregator Service

Aggregates scores from three evaluation dimensions:
- Resume Evaluation (shortlisted_resume_model)
- DSA Coding Round (coding_result_model)
- AI Interview (interview_result_model)

Weighting:
- With coding round:  30% Resume + 30% Coding + 40% AI Interview
- Without coding round: 40% Resume + 60% AI Interview

Produces a ranked list of candidates per job with detailed breakdowns.
"""

from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session

from app.models.interview_result_model import InterviewResult
from app.models.shortlisted_resume_model import ResumeEvaluation
from app.models.coding_result_model import CodingResult
from app.models.job_model import Job
from app.models.candidate_model import Candidate
from app.models.resume_model import Resume


def _extract_resume_score(evaluation: ResumeEvaluation) -> Dict[str, Any]:
    """
    Extract a normalised 0-100 score and detailed evaluation data
    from the resume evaluation JSON.
    """
    result = evaluation.result or {}

    # Try to get a numeric overall score
    score = None

    # Pattern 1: result has "overall_score" or "total_score"
    for key in ("overall_score", "total_score", "score", "final_score", "match_score"):
        if key in result and result[key] is not None:
            score = float(result[key])
            break

    # Pattern 2: result has "scores" dict with sub-scores
    if score is None and "scores" in result and isinstance(result["scores"], dict):
        scores = result["scores"]
        if scores:
            score = sum(float(v) for v in scores.values() if v is not None) / len(scores)

    # Pattern 3: result has "evaluation" with score
    if score is None and "evaluation" in result:
        ev = result["evaluation"]
        if isinstance(ev, dict):
            for key in ("overall_score", "total_score", "score"):
                if key in ev and ev[key] is not None:
                    score = float(ev[key])
                    break

    # Default if we couldn't find anything
    if score is None:
        score = 0.0

    # Normalise to 0-100 range
    if score <= 1.0:
        score = score * 100  # 0-1 scale from shortlisting
    elif score <= 10:
        score = score * 10  # 0-10 scale

    # ── Extract detailed resume evaluation data ──
    stages = result.get("stages", {})
    summary = result.get("summary", {})
    ai_review = result.get("ai_review", {}) or stages.get("ai_reviewer", {})
    hard_filter = stages.get("hard_filter", {})
    skill_scorer = stages.get("skill_scorer", {})
    github_analyzer = stages.get("github_analyzer", {})
    project_interpreter = stages.get("project_interpreter", {})

    # Core skills analysis
    core_skills_matched = skill_scorer.get("core_skills_found_list", []) or hard_filter.get("matched_core_skills", [])
    core_skills_missing = skill_scorer.get("core_skills_missing", []) or hard_filter.get("missing_signals", [])
    core_match_ratio = skill_scorer.get("core_skill_match_ratio", 0)
    avg_core_score = skill_scorer.get("avg_core_skill_score", 0)

    # GitHub analysis summary
    github_summary = github_analyzer.get("summary", {})
    github_data = {
        "available": github_analyzer.get("github_available", False),
        "repos_analyzed": github_summary.get("repos_analyzed", 0),
        "authentic_count": github_summary.get("authentic_count", 0),
        "tutorial_count": github_summary.get("tutorial_count", 0),
        "verdict": github_summary.get("verdict", "no_github_data"),
        "overall_score": round(github_analyzer.get("overall_github_score", 0) * 100, 1) if github_analyzer.get("overall_github_score") else 0,
    }

    # Projects interpreted
    projects = []
    for p in project_interpreter.get("interpreted_projects", []):
        projects.append({
            "name": p.get("name", ""),
            "domain": p.get("domain", ""),
            "tech_stack": p.get("inferred_tech_stack", []),
            "confidence": p.get("confidence", 0),
        })

    # AI review strengths/weaknesses
    strengths = []
    for s in (ai_review.get("strengths", []) or []):
        if isinstance(s, dict):
            strengths.append(s.get("point", "") + (": " + s.get("detail", "") if s.get("detail") else ""))
        elif isinstance(s, str):
            strengths.append(s)

    weaknesses = []
    for w in (ai_review.get("weaknesses", []) or []):
        if isinstance(w, dict):
            weaknesses.append(w.get("point", "") + (": " + w.get("detail", "") if w.get("detail") else ""))
        elif isinstance(w, str):
            weaknesses.append(w)

    return {
        "score": round(min(score, 100.0), 2),
        "selected_for_interview": evaluation.selected_for_ai_interview,
        "decision": result.get("decision", "unknown"),
        "decision_reason": result.get("decision_reason", ""),
        "passed": result.get("passed", False),
        "core_skills_matched": core_skills_matched,
        "core_skills_missing": core_skills_missing,
        "core_match_ratio": round(core_match_ratio * 100, 1) if core_match_ratio and core_match_ratio <= 1 else round(core_match_ratio or 0, 1),
        "avg_core_score": round((avg_core_score or 0) * 100, 1) if avg_core_score and avg_core_score <= 1 else round(avg_core_score or 0, 1),
        "github": github_data,
        "projects": projects,
        "strengths": strengths,
        "weaknesses": weaknesses,
        "overall_assessment": ai_review.get("overall_assessment", ""),
        "recommendation": ai_review.get("recommendation", ""),
        "recommendation_reasoning": ai_review.get("recommendation_reasoning", ""),
        "interview_focus_areas": ai_review.get("interview_focus_areas", []),
        "red_flags": ai_review.get("red_flags", []),
        "green_flags": ai_review.get("green_flags", []),
        "notable_observations": ai_review.get("notable_observations", []),
    }


def _extract_coding_score(coding_result: CodingResult) -> Dict[str, Any]:
    """Extract coding round score details."""
    return {
        "score": round(coding_result.percentage, 2),
        "total_score": coding_result.total_score,
        "max_score": coding_result.max_score,
        "performance_level": coding_result.performance_level,
        "easy_passed": coding_result.easy_passed,
        "easy_total": coding_result.easy_total,
        "medium_passed": coding_result.medium_passed,
        "medium_total": coding_result.medium_total,
        "hiring_recommendation": coding_result.hiring_recommendation,
        "strengths": coding_result.overall_strengths,
        "improvements": coding_result.areas_for_improvement,
        "executive_summary": coding_result.executive_summary,
    }


def _extract_interview_score(interview_result: InterviewResult) -> Dict[str, Any]:
    """Extract AI interview score details."""
    return {
        "score": round(interview_result.percentage, 2),
        "total_score": interview_result.total_score,
        "max_score": interview_result.max_score,
        "average_score": interview_result.average_score,
        "performance_level": interview_result.performance_level,
        "technical_score": interview_result.technical_score,
        "technical_max": interview_result.technical_max,
        "technical_percentage": interview_result.technical_percentage,
        "behavioral_score": interview_result.behavioral_score,
        "behavioral_max": interview_result.behavioral_max,
        "behavioral_percentage": interview_result.behavioral_percentage,
        "hiring_recommendation": interview_result.hiring_recommendation,
        "strengths": interview_result.overall_strengths,
        "improvements": interview_result.areas_for_improvement,
        "technical_skills": interview_result.technical_skills_demonstrated,
        "soft_skills": interview_result.soft_skills_assessment,
        "executive_summary": interview_result.executive_summary,
    }


def _compute_aggregate_score(
    resume_score: float,
    coding_score: Optional[float],
    interview_score: float,
    has_coding: bool,
) -> Dict[str, Any]:
    """
    Compute weighted aggregate score.
    With coding:    30% resume + 30% coding + 40% interview
    Without coding: 40% resume + 60% interview
    """
    if has_coding and coding_score is not None:
        weights = {"resume": 0.30, "coding": 0.30, "interview": 0.40}
        aggregate = (
            resume_score * weights["resume"]
            + coding_score * weights["coding"]
            + interview_score * weights["interview"]
        )
    else:
        weights = {"resume": 0.40, "coding": 0.0, "interview": 0.60}
        aggregate = (
            resume_score * weights["resume"]
            + interview_score * weights["interview"]
        )

    # Determine performance level
    if aggregate >= 80:
        level = "excellent"
    elif aggregate >= 65:
        level = "good"
    elif aggregate >= 50:
        level = "average"
    elif aggregate >= 35:
        level = "needs_improvement"
    else:
        level = "poor"

    # Hiring recommendation
    if aggregate >= 80:
        recommendation = "strong_yes"
    elif aggregate >= 65:
        recommendation = "yes"
    elif aggregate >= 50:
        recommendation = "maybe"
    elif aggregate >= 35:
        recommendation = "no"
    else:
        recommendation = "strong_no"

    return {
        "aggregate_score": round(aggregate, 2),
        "performance_level": level,
        "hiring_recommendation": recommendation,
        "weights": weights,
    }


def generate_final_report(db: Session, job_id: int, recruiter_id: int) -> Dict[str, Any]:
    """
    Generate the final aggregated report for all candidates of a given job.
    Returns a ranked list with detailed breakdowns.
    """
    # Verify job belongs to recruiter
    job = db.query(Job).filter(Job.id == job_id, Job.recruiter_id == recruiter_id).first()
    if not job:
        return None

    has_dsa_round = bool(job.dsa_round)

    # Get all interview results for this job
    interview_results = db.query(InterviewResult).filter(
        InterviewResult.job_id == job_id
    ).all()

    if not interview_results:
        return {
            "job_id": job_id,
            "job_title": job.title,
            "has_dsa_round": has_dsa_round,
            "total_candidates": 0,
            "candidates": [],
        }

    # Collect all candidate IDs who completed the interview
    candidate_ids = [ir.candidate_id for ir in interview_results]

    # Get resume evaluations for these candidates
    resume_evaluations = db.query(ResumeEvaluation).filter(
        ResumeEvaluation.job_id == job_id
    ).all()
    resume_map: Dict[int, ResumeEvaluation] = {}
    for re_eval in resume_evaluations:
        # Map by resume_id; we need to find candidate_id via Resume
        resume = db.query(Resume).filter(Resume.id == re_eval.resume_id).first()
        if resume:
            resume_map[resume.candidate_id] = re_eval

    # Get coding results if DSA round exists
    coding_map: Dict[int, CodingResult] = {}
    if has_dsa_round:
        coding_results = db.query(CodingResult).filter(
            CodingResult.job_id == job_id,
            CodingResult.candidate_id.in_(candidate_ids),
        ).all()
        for cr in coding_results:
            coding_map[cr.candidate_id] = cr

    # Build candidate reports
    candidates_report = []
    for ir in interview_results:
        cid = ir.candidate_id

        # Get candidate info
        candidate = db.query(Candidate).filter(Candidate.id == cid).first()

        # Resume dimension
        resume_eval = resume_map.get(cid)
        resume_data = _extract_resume_score(resume_eval) if resume_eval else {
            "score": 0.0, "raw_result": {}, "selected_for_interview": False
        }

        # Coding dimension
        coding_result = coding_map.get(cid)
        coding_data = _extract_coding_score(coding_result) if coding_result else None

        # Interview dimension
        interview_data = _extract_interview_score(ir)

        # Aggregate
        agg = _compute_aggregate_score(
            resume_score=resume_data["score"],
            coding_score=coding_data["score"] if coding_data else None,
            interview_score=interview_data["score"],
            has_coding=has_dsa_round,
        )

        candidates_report.append({
            "candidate_id": cid,
            "candidate_name": ir.candidate_name or (candidate.name if candidate else "Unknown"),
            "candidate_email": ir.candidate_email or (candidate.email if candidate else ""),
            "aggregate": agg,
            "resume": resume_data,
            "coding": coding_data,
            "interview": interview_data,
        })

    # Sort by aggregate score descending (rank 1 = highest)
    candidates_report.sort(key=lambda c: c["aggregate"]["aggregate_score"], reverse=True)

    # Assign ranks
    for i, c in enumerate(candidates_report):
        c["rank"] = i + 1

    return {
        "job_id": job_id,
        "job_title": job.title,
        "has_dsa_round": has_dsa_round,
        "total_candidates": len(candidates_report),
        "weights": candidates_report[0]["aggregate"]["weights"] if candidates_report else {},
        "candidates": candidates_report,
    }


def get_jobs_with_results(db: Session, recruiter_id: int) -> List[Dict[str, Any]]:
    """Get all jobs that have at least one interview result."""
    jobs = db.query(Job).filter(Job.recruiter_id == recruiter_id).all()

    result = []
    for job in jobs:
        count = db.query(InterviewResult).filter(
            InterviewResult.job_id == job.id
        ).count()

        if count > 0:
            result.append({
                "id": job.id,
                "title": job.title,
                "role_level": job.role_level,
                "has_dsa_round": bool(job.dsa_round),
                "candidates_evaluated": count,
            })

    return result
