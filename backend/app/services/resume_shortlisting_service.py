"""
Resume Shortlisting Service - Clean Architecture

Node Order:
1. Hard Filter          → Pass/Fail on core skills
2. Project Interpreter  → WHAT is the project? (tech stack, domain)
3. GitHub Analyzer      → HOW REAL is the repo? (rule-based, no LLM)
4. Skill Classifier     → WHERE does evidence come from?
5. Skill Scorer         → PURE MATH scoring
"""

import json
import re
import logging
from typing import Dict, List, Any, Optional
from datetime import datetime, timezone

from app.services.llm import call_llm

logger = logging.getLogger(__name__)

# ═══════════════════════════════════════════════════════════════════════════════
# PROMPTS
# ═══════════════════════════════════════════════════════════════════════════════

HARD_FILTER_PROMPT = """You are a STRICT resume screener. Your job is to determine if a candidate meets MINIMUM requirements.

RULES:
- Be conservative. When in doubt, FAIL the candidate.
- Only mark skills as matched if there is CLEAR evidence.
- Look for skills in: resume skills list, project descriptions, experience sections.

OUTPUT FORMAT (JSON only, no markdown):
{
  "passed": boolean,
  "matched_core_skills": ["skill1", "skill2"],
  "missing_signals": ["skill3"],
  "reasoning": [
    {"claim": "string", "evidence": "string", "source": "string"}
  ],
  "confidence": 0.0 to 1.0
}

PASSING CRITERIA:
- Candidate must show evidence of at least 50% of core skills.
- If fewer than 50% matched, set passed=false.
"""

PROJECT_INTERPRETER_PROMPT = """You are a smart technical recruiter analyzing candidate projects to identify their tech stack.

You have access to:
1. Project name and description
2. GitHub data (if available): primary language, folders, dependencies
3. Candidate's listed skills (for context)

Your job: Infer what technologies each project uses. Think like a developer - what would you need to build this?

INFERENCE LOGIC:
- Read the description carefully for explicit tech mentions ("JavaScript game", "React app", "Node.js API")
- If GitHub data exists, use primary_language and folder names (css folder = CSS, etc.)
- For backend/server projects with no explicit tech, check candidate's skills for Node.js/Python/etc.
- For data/ML projects, Python + standard libs (Pandas, NumPy) are almost always used
- Web projects always need HTML + CSS. Interactive ones need JavaScript.
- Design projects (Figma, Adobe XD) are not code projects

WHAT TO AVOID:
- Don't leave tech_stack empty if you can reasonably infer
- Don't add frameworks (React, Vue) without evidence
- Don't include tools (Kaggle, Jupyter, VS Code, GitHub)
- Don't guess randomly - use evidence

DOMAINS: web_frontend, web_backend, web_fullstack, mobile, data_science, machine_learning, game, automation, design, other

OUTPUT (JSON only):
{
  "interpreted_projects": [
    {
      "name": "string",
      "domain": "string",
      "inferred_tech_stack": ["tech1", "tech2"],
      "evidence": "brief reason",
      "confidence": 0.0-1.0
    }
  ],
  "overall_confidence": 0.0-1.0
}
"""

SKILL_CLASSIFIER_PROMPT = """You are a SKILL EVIDENCE CLASSIFIER. Your job is to find WHERE each skill appears and explain WHY.

For each skill, classify:
1. skill_type: "technical" or "process"
2. evidence_tier: "project" | "experience" | "skills_only" | "not_found"
3. sources: which project/experience shows this skill
4. reasoning: brief explanation of how you found the evidence

EVIDENCE TIERS:
- project: Skill is used in a named project (check project tech stacks)
- experience: Skill mentioned in work/internship experience
- skills_only: Listed in skills section but no usage shown
- not_found: No evidence of this skill anywhere

RULES:
- Do NOT score or judge quality
- Just find evidence locations and explain your reasoning
- Be specific about which project or experience shows the skill
- If skill is in project tech stack, cite that project

OUTPUT FORMAT (JSON only):
{
  "classified_skills": [
    {
      "skill": "JavaScript",
      "skill_type": "technical",
      "evidence_tier": "project",
      "sources": ["Forkify", "To-Do App"],
      "reasoning": "JavaScript is in the inferred tech stack of Forkify (recipe app with API calls) and To-Do App (interactive CRUD application)"
    },
    {
      "skill": "Docker",
      "skill_type": "technical",
      "evidence_tier": "skills_only",
      "sources": [],
      "reasoning": "Docker is listed in candidate's skills but not used in any project or experience"
    },
    {
      "skill": "Kubernetes",
      "skill_type": "technical",
      "evidence_tier": "not_found",
      "sources": [],
      "reasoning": "No mention of Kubernetes in skills, projects, or experience"
    }
  ]
}
"""


# ═══════════════════════════════════════════════════════════════════════════════
# UTILITY FUNCTIONS
# ═══════════════════════════════════════════════════════════════════════════════

def safe_json_parse(text: str) -> Optional[Dict]:
    """Safely parse JSON from LLM response."""
    if not text:
        return None
    
    # Clean up common LLM artifacts
    text = text.strip()
    
    # Remove markdown code blocks
    if text.startswith("```"):
        lines = text.split("\n")
        lines = [l for l in lines if not l.startswith("```")]
        text = "\n".join(lines)
    
    # Find JSON object
    start = text.find("{")
    end = text.rfind("}") + 1
    
    if start == -1 or end == 0:
        return None
    
    json_str = text[start:end]
    
    try:
        return json.loads(json_str)
    except json.JSONDecodeError:
        # Try fixing common issues
        json_str = re.sub(r',\s*}', '}', json_str)  # Remove trailing commas
        json_str = re.sub(r',\s*]', ']', json_str)
        try:
            return json.loads(json_str)
        except:
            return None


def ensure_list(value: Any) -> List:
    """Ensure value is a list, parsing JSON string if needed."""
    if value is None:
        return []
    if isinstance(value, list):
        return value
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
            if isinstance(parsed, list):
                return parsed
            return [parsed]
        except json.JSONDecodeError:
            return [value] if value.strip() else []
    return [value]


def find_matching_repo(project_name: str, github_repos: List[Dict]) -> Optional[Dict]:
    """Find GitHub repo that matches project name."""
    if not project_name or not github_repos:
        return None
    
    project_lower = project_name.lower().replace(" ", "").replace("-", "").replace("_", "")
    
    for repo in github_repos:
        repo_name = repo.get("repo_name", "").lower().replace(" ", "").replace("-", "").replace("_", "")
        project_field = repo.get("project_name", "").lower().replace(" ", "").replace("-", "").replace("_", "")
        
        # Exact match
        if project_lower == repo_name or project_lower == project_field:
            return repo
        
        # Partial match
        if project_lower in repo_name or repo_name in project_lower:
            return repo
        if project_lower in project_field or project_field in project_lower:
            return repo
    
    return None


def call_llm_safe(system_prompt: str, user_prompt: str) -> Optional[str]:
    """Call LLM with error handling."""
    try:
        response = call_llm(system_prompt=system_prompt, user_prompt=user_prompt)
        
        # Handle different response types
        if hasattr(response, 'content'):
            return response.content
        return str(response)
    except Exception as e:
        logger.error(f"LLM call failed: {e}")
        return None


# ═══════════════════════════════════════════════════════════════════════════════
# NODE 1: HARD FILTER
# ═══════════════════════════════════════════════════════════════════════════════

def run_hard_filter(job: Dict, resume: Dict) -> Dict:
    """
    Node 1: Hard Filter
    Purpose: Pass/Fail on minimum core skill requirements
    """
    core_skills = ensure_list(job.get("core_skills", []))
    
    # No skills to check = auto pass
    if not core_skills:
        return {
            "passed": True,
            "matched_core_skills": [],
            "missing_signals": [],
            "reasoning": [{"claim": "No core skills required", "evidence": "Job has no core skills", "source": "System"}],
            "confidence": 1.0
        }
    
    # Build user prompt
    user_prompt = f"""
JOB CORE SKILLS REQUIRED:
{json.dumps(core_skills, indent=2)}

CANDIDATE RESUME:
- Skills: {resume.get("resume_structured", {}).get("skills", [])}
- Projects: {resume.get("resume_structured", {}).get("projects", [])}
- Summary: {resume.get("resume_summary", "")}
- Full Text (first 2000 chars): {resume.get("resume_text", "")[:2000]}

Evaluate if candidate meets minimum requirements.
"""
    
    response = call_llm_safe(HARD_FILTER_PROMPT, user_prompt)
    
    print("Hard Filter LLM Response:", response)
    
    if not response:
        return {
            "passed": False,
            "matched_core_skills": [],
            "missing_signals": list(core_skills),
            "reasoning": [{"claim": "Evaluation failed", "evidence": "LLM error", "source": "System"}],
            "confidence": 0.0
        }
    
    result = safe_json_parse(response)
    
    if not result:
        return {
            "passed": False,
            "matched_core_skills": [],
            "missing_signals": list(core_skills),
            "reasoning": [{"claim": "Parse failed", "evidence": "Invalid JSON response", "source": "System"}],
            "confidence": 0.0
        }
    
    # Validate and sanitize
    return {
        "passed": bool(result.get("passed", False)),
        "matched_core_skills": result.get("matched_core_skills", [])[:20],
        "missing_signals": result.get("missing_signals", [])[:20],
        "reasoning": result.get("reasoning", [])[:10],
        "confidence": min(1.0, max(0.0, float(result.get("confidence", 0.5))))
    }


# ═══════════════════════════════════════════════════════════════════════════════
# NODE 2: PROJECT INTERPRETER (LLM - What is the project?)
# ═══════════════════════════════════════════════════════════════════════════════

def run_project_interpreter(resume: Dict) -> Dict:
    """
    Node 2: Project Interpreter
    Purpose: Identify domain and tech stack for each project
    Uses LLM intelligence, not rigid rules
    """
    resume_structured = resume.get("resume_structured", {}) or {}
    github_repos = resume.get("github_repos", [])
    projects = resume_structured.get("projects", [])  # Already has name + description
    resume_skills = resume_structured.get("skills", [])
    
    if not projects:
        return {
            "interpreted_projects": [],
            "overall_confidence": 0.0
        }
    
    # Build rich project context for LLM
    enriched_projects = []
    
    for project in projects:
        # ✅ Handle both formats: string or dict with name/description
        if isinstance(project, str):
            project_name = project
            project_desc = ""
        elif isinstance(project, dict):
            project_name = project.get("name", "")
            project_desc = project.get("description", "")
        else:
            continue
        
        if not project_name:
            continue
        
        # Find matching GitHub repo
        repo = find_matching_repo(project_name, github_repos)
        
        github_info = None
        if repo:
            structure = repo.get("structure", {}) or {}
            github_info = {
                "primary_language": repo.get("primary_language"),
                "has_dependencies": structure.get("has_dependencies", False),
                "has_tests": repo.get("has_tests", False),
                "folders": list(structure.get("folder_file_counts", {}).keys()),
                "total_files": structure.get("total_files", 0)
            }
        
        enriched_projects.append({
            "name": project_name,
            "description": project_desc,  # ✅ Use description from structured data
            "github": github_info
        })
    
    if not enriched_projects:
        return {
            "interpreted_projects": [],
            "overall_confidence": 0.0
        }
    
    user_prompt = f"""Analyze these projects:

{json.dumps(enriched_projects, indent=2)}

Candidate's skills for context:
{json.dumps(resume_skills)}

For each project, infer the likely tech stack. Be smart - use description hints, GitHub data, and candidate skills to make reasonable inferences. Don't leave tech_stack empty if you can figure it out."""

    response = call_llm_safe(PROJECT_INTERPRETER_PROMPT, user_prompt)
    
    print("🔍 Project Interpreter Response:", response)
    
    # if not response:
    #     return smart_fallback_interpreter(enriched_projects, resume_skills)
    
    result = safe_json_parse(response)
    
    # if not result or not result.get("interpreted_projects"):
    #     return smart_fallback_interpreter(enriched_projects, resume_skills)
    
    return {
        "interpreted_projects": result.get("interpreted_projects", []),
        "overall_confidence": result.get("overall_confidence", 0.5)
    }


# ═══════════════════════════════════════════════════════════════════════════════
# NODE 3: GITHUB ANALYZER (RULE-BASED - No LLM!)
# ═══════════════════════════════════════════════════════════════════════════════

def calculate_ownership(repo: Dict) -> str:
    """Determine ownership type based on contribution ratio."""
    total_commits = repo.get("commit_count", 0) or 0
    candidate_commits = repo.get("candidate_commit_count", 0) or 0
    
    if total_commits == 0:
        return "unknown"
    
    ratio = candidate_commits / total_commits
    
    if ratio >= 0.9:
        return "original"
    elif ratio >= 0.5:
        return "forked_customized"
    elif ratio >= 0.1:
        return "forked_low_effort"
    else:
        return "minimal_contribution"


def calculate_professionalism_score(repo: Dict, ownership: str) -> Dict:
    """
    Calculate professionalism score (0.0 to 1.0) based on engineering signals.
    
    This is the KEY differentiator for real vs tutorial projects.
    Returns both score and breakdown for transparency.
    """
    breakdown = {}
    score = 0.25  # Base score (slightly lower to allow more differentiation)
    
    # ═══════════════════════════════════════════════════════════════════
    # EXTRACT ALL SIGNALS
    # ═══════════════════════════════════════════════════════════════════
    structure = repo.get("structure", {}) or {}
    churn = repo.get("churn", {}) or {}
    
    commit_count = repo.get("commit_count", 0) or 0
    candidate_commits = repo.get("candidate_commit_count", 0) or 0
    active_days = repo.get("active_days", 0) or 0
    longest_gap = repo.get("longest_gap_days", 0) or 0
    avg_commits_per_day = repo.get("avg_commits_per_day", 0) or 0
    weekend_ratio = repo.get("weekend_commit_ratio", 0) or 0
    
    total_files = structure.get("total_files", 0) or 0
    total_dirs = structure.get("total_dirs", 0) or 0
    has_tests = repo.get("has_tests", False) or structure.get("has_tests", False)
    has_ci = repo.get("has_ci", False)
    has_dependencies = structure.get("has_dependencies", False) or repo.get("has_dependencies", False)
    has_readme = repo.get("has_readme", False) or structure.get("has_readme", False)
    
    # Churn data
    size_bucket = churn.get("core_size_bucket", "tiny")
    
    # Contribution ratio
    contribution_ratio = candidate_commits / max(commit_count, 1)
    
    # Commit density (commits per active day)
    commit_density = commit_count / max(active_days, 1)
    
    # ═══════════════════════════════════════════════════════════════════
    # 1. OWNERSHIP SCORING (context-aware)
    # ═══════════════════════════════════════════════════════════════════
    if ownership == "original":
        # Suspicious "original" detection
        if active_days >= 5 and commit_count >= 10:
            score += 0.20
            breakdown["ownership"] = "+0.20 (verified original)"
        else:
            score += 0.10
            breakdown["ownership"] = "+0.10 (original but shallow)"
    elif ownership == "forked_customized":
        if contribution_ratio >= 0.5:
            score += 0.12
            breakdown["ownership"] = "+0.12 (meaningful fork)"
        else:
            score += 0.06
            breakdown["ownership"] = "+0.06 (light fork customization)"
    elif ownership == "forked_low_effort":
        score += 0.02
        breakdown["ownership"] = "+0.02 (minimal fork contribution)"
    else:
        breakdown["ownership"] = "+0.00 (unknown ownership)"
    
    # ═══════════════════════════════════════════════════════════════════
    # 2. COMMIT BEHAVIOR ANALYSIS
    # ═══════════════════════════════════════════════════════════════════
    commit_behavior_score = 0.0
    commit_notes = []
    
    # A. Tutorial dump detection (high density, few days)
    if commit_density > 8 and active_days <= 2:
        commit_behavior_score -= 0.12
        commit_notes.append("tutorial dump pattern")
    
    # B. Single-session repo penalty
    if active_days == 1 and commit_count >= 10:
        commit_behavior_score -= 0.15
        commit_notes.append("single-session repo")
    elif active_days == 1 and commit_count >= 5:
        commit_behavior_score -= 0.08
        commit_notes.append("likely single-session")
    
    # C. Consistent development bonus
    if active_days >= 7 and commit_density >= 1 and commit_density <= 5:
        commit_behavior_score += 0.10
        commit_notes.append("consistent development")
    elif active_days >= 14:
        commit_behavior_score += 0.08
        commit_notes.append("sustained effort")
    
    # D. Weekend-only pattern (suspicious for tutorials)
    if weekend_ratio > 0.9 and active_days <= 3:
        commit_behavior_score -= 0.08
        commit_notes.append("weekend-only pattern")
    elif 0.2 <= weekend_ratio <= 0.6:
        commit_behavior_score += 0.03
        commit_notes.append("balanced work pattern")
    
    # E. Reasonable gap analysis
    if longest_gap > 60 and active_days < 5:
        commit_behavior_score -= 0.05
        commit_notes.append("abandoned after short burst")
    
    score += commit_behavior_score
    breakdown["commit_behavior"] = f"{commit_behavior_score:+.2f} ({', '.join(commit_notes) if commit_notes else 'neutral'})"
    
    # ═══════════════════════════════════════════════════════════════════
    # 3. CHURN-TIME CONSISTENCY (NEW)
    # ═══════════════════════════════════════════════════════════════════
    
    # Rule 1: Large churn + short time → penalty
    if size_bucket in ["medium", "large"] and active_days <= 2:
        score -= 0.08
        breakdown["churn_time_consistency"] = "-0.08 (large code dump in short time)"
    
    # Rule 2: Large churn + spread days → bonus
    elif size_bucket in ["medium", "large"] and active_days >= 7:
        score += 0.05
        breakdown["churn_time_consistency"] = "+0.05 (large project built over time)"
    
    # Rule 3: Tiny churn + many commits → neutral (AI refactors)
    if size_bucket == "tiny" and commit_count >= 20:
        breakdown["churn_note"] = "many small commits (likely refactors or AI-assisted)"
    
    # ═══════════════════════════════════════════════════════════════════
    # 4. REPOSITORY STRUCTURE
    # ═══════════════════════════════════════════════════════════════════
    structure_score = 0.0
    structure_notes = []
    
    # A. Shallow repo detection
    if total_files < 10 and total_dirs <= 2:
        structure_score -= 0.08
        structure_notes.append("shallow structure")
    elif total_files < 5:
        structure_score -= 0.10
        structure_notes.append("minimal files")
    
    # B. Meaningful structure bonus
    if total_dirs >= 5 and total_files >= 25:
        structure_score += 0.10
        structure_notes.append("well-organized")
    elif total_dirs >= 3 and total_files >= 15:
        structure_score += 0.05
        structure_notes.append("reasonable structure")
    
    score += structure_score
    breakdown["structure"] = f"{structure_score:+.2f} ({', '.join(structure_notes) if structure_notes else 'neutral'})"
    
    # ═══════════════════════════════════════════════════════════════════
    # 5. ENGINEERING MATURITY (size-aware)
    # ═══════════════════════════════════════════════════════════════════
    maturity_score = 0.0
    maturity_notes = []
    
    # A. Dependencies (context-aware)
    if has_dependencies:
        if total_files >= 15:
            maturity_score += 0.06
            maturity_notes.append("meaningful dependencies")
        else:
            maturity_score += 0.02
            maturity_notes.append("has dependencies")
    
    # B. Tests (size-aware - don't punish small projects)
    if has_tests:
        if total_files >= 20:
            maturity_score += 0.12
            maturity_notes.append("has tests (significant)")
        else:
            maturity_score += 0.06
            maturity_notes.append("has tests")
    
    # C. CI/CD
    if has_ci:
        maturity_score += 0.08
        maturity_notes.append("has CI/CD")
    
    # D. README
    if has_readme:
        maturity_score += 0.03
        maturity_notes.append("documented")
    
    score += maturity_score
    breakdown["engineering_maturity"] = f"{maturity_score:+.2f} ({', '.join(maturity_notes) if maturity_notes else 'none'})"
    
    # ═══════════════════════════════════════════════════════════════════
    # 6. CREDIBILITY FLOOR (anti-gaming)
    # ═══════════════════════════════════════════════════════════════════
    if commit_count < 5 or active_days < 2:
        original_score = score
        score = min(score, 0.35)
        if score < original_score:
            breakdown["credibility_cap"] = f"capped at 0.35 (insufficient history)"
    
    # ═══════════════════════════════════════════════════════════════════
    # 7. FINAL BOUNDS
    # ═══════════════════════════════════════════════════════════════════
    final_score = min(0.95, max(0.05, score))
    
    # Determine authenticity label
    if final_score >= 0.7:
        label = "likely_authentic"
    elif final_score >= 0.5:
        label = "moderate_confidence"
    elif final_score >= 0.35:
        label = "low_confidence"
    else:
        label = "likely_tutorial"
    
    return {
        "score": round(final_score, 2),
        "label": label,
        "breakdown": breakdown
    }


def run_github_analyzer(resume: Dict, interpreted_projects: List[Dict]) -> Dict:
    """
    Node 3: GitHub Analyzer
    Purpose: Determine HOW REAL each project is (rule-based, no LLM)
    
    This is your USP - detecting tutorial repos vs real projects!
    
    Returns:
    - Per-project authenticity analysis
    - Professionalism scores with breakdown
    - Overall GitHub credibility score
    """
    github_repos = resume.get("github_repos", [])
    
    if not github_repos:
        return {
            "github_available": False,
            "project_github_analysis": [],
            "overall_github_score": 0.0,
            "summary": {
                "repos_analyzed": 0,
                "authentic_count": 0,
                "tutorial_count": 0,
                "verdict": "no_github_data"
            }
        }
    
    analysis_results = []
    total_score = 0.0
    matched_count = 0
    authentic_count = 0
    tutorial_count = 0
    
    for project in interpreted_projects:
        project_name = project.get("name", "")
        repo = find_matching_repo(project_name, github_repos)
        
        if not repo:
            analysis_results.append({
                "project_name": project_name,
                "repo_name": None,
                "github_matched": False,
                "ownership": "unknown",
                "contribution_ratio": 0.0,
                "engineering_signals": {},
                "professionalism_score": 0.0,
                "authenticity_label": "no_github_match",
                "score_breakdown": {}
            })
            continue
        
        # Calculate ownership
        ownership = calculate_ownership(repo)
        
        # Calculate contribution ratio
        total_commits = repo.get("commit_count", 0) or 1
        candidate_commits = repo.get("candidate_commit_count", 0) or 0
        contribution_ratio = round(candidate_commits / total_commits, 2)
        
        # Get engineering signals
        structure = repo.get("structure", {}) or {}
        engineering_signals = {
            "commit_count": repo.get("commit_count", 0),
            "candidate_commit_count": candidate_commits,
            "active_days": repo.get("active_days", 0),
            "longest_gap_days": repo.get("longest_gap_days", 0),
            "avg_commits_per_day": round(repo.get("avg_commits_per_day", 0) or 0, 2),
            "weekend_commit_ratio": round(repo.get("weekend_commit_ratio", 0) or 0, 2),
            "has_tests": repo.get("has_tests", False),
            "has_ci": repo.get("has_ci", False),
            "has_dependencies": structure.get("has_dependencies", False),
            "has_readme": repo.get("has_readme", False),
            "total_files": structure.get("total_files", 0),
            "total_dirs": structure.get("total_dirs", 0)
        }
        
        # Calculate professionalism score (now returns dict with breakdown)
        prof_result = calculate_professionalism_score(repo, ownership)
        professionalism_score = prof_result["score"]
        
        # Track authenticity
        if prof_result["label"] in ["likely_authentic", "moderate_confidence"]:
            authentic_count += 1
        elif prof_result["label"] == "likely_tutorial":
            tutorial_count += 1
        
        analysis_results.append({
            "project_name": project_name,
            "repo_name": repo.get("repo_name"),
            "repo_url": repo.get("repo_url"),
            "github_matched": True,
            "ownership": ownership,
            "contribution_ratio": contribution_ratio,
            "engineering_signals": engineering_signals,
            "professionalism_score": professionalism_score,
            "authenticity_label": prof_result["label"],
            "score_breakdown": prof_result["breakdown"]
        })
        
        total_score += professionalism_score
        matched_count += 1
    
    # Calculate overall GitHub score
    overall_score = round(total_score / matched_count, 2) if matched_count > 0 else 0.0
    
    # Determine overall verdict
    if matched_count == 0:
        verdict = "no_repos_matched"
    elif authentic_count >= matched_count * 0.7:
        verdict = "mostly_authentic"
    elif tutorial_count >= matched_count * 0.5:
        verdict = "mostly_tutorials"
    else:
        verdict = "mixed_quality"
    
    return {
        "github_available": True,
        "repos_matched": matched_count,
        "repos_total": len(interpreted_projects),
        "project_github_analysis": analysis_results,
        "overall_github_score": overall_score,
        "summary": {
            "repos_analyzed": matched_count,
            "authentic_count": authentic_count,
            "tutorial_count": tutorial_count,
            "low_confidence_count": matched_count - authentic_count - tutorial_count,
            "verdict": verdict
        }
    }


# ═══════════════════════════════════════════════════════════════════════════════
# NODE 4: SKILL CLASSIFIER (LLM - WHERE is evidence?)
# ═══════════════════════════════════════════════════════════════════════════════

def run_skill_classifier(job: Dict, resume: Dict, interpreted_projects: List[Dict]) -> Dict:
    """
    Node 4: Skill Evidence Classifier
    Purpose: Find WHERE each skill appears (project, experience, skills_only, not_found)
    Now includes reasoning for each classification
    """
    core_skills = ensure_list(job.get("core_skills", []))
    optional_skills = ensure_list(job.get("optional_skills", []))
    all_skills = list(set(core_skills + optional_skills))
    
    if not all_skills:
        return {"classified_skills": []}
    
    resume_structured = resume.get("resume_structured", {}) or {}
    
    # Build project tech stacks from interpreter
    project_tech_map = {}
    project_descriptions = {}
    for proj in interpreted_projects:
        proj_name = proj.get("name", "")
        project_tech_map[proj_name] = proj.get("inferred_tech_stack", [])
        project_descriptions[proj_name] = proj.get("evidence", "")
    
    # Get experience/organizations for context
    organizations = resume_structured.get("organizations", [])
    experience_text = ""
    if organizations:
        for org in organizations:
            if isinstance(org, dict):
                experience_text += f"- {org.get('name', '')}: {org.get('role', '')} - {org.get('description', '')}\n"
            elif isinstance(org, str):
                experience_text += f"- {org}\n"
    
    user_prompt = f"""
SKILLS TO CLASSIFY:
{json.dumps(all_skills, indent=2)}

CANDIDATE DATA:

1. LISTED SKILLS:
{json.dumps(resume_structured.get("skills", []), indent=2)}

2. PROJECTS WITH TECH STACKS:
{json.dumps(project_tech_map, indent=2)}

3. EXPERIENCE/ORGANIZATIONS:
{experience_text if experience_text else "No experience listed"}

4. RESUME SUMMARY:
{resume.get("resume_summary", "No summary available")}

For each skill:
1. Check if it appears in any project's tech stack → evidence_tier = "project"
2. Check if it's mentioned in experience/organizations → evidence_tier = "experience"  
3. Check if it's only in the skills list → evidence_tier = "skills_only"
4. If nowhere → evidence_tier = "not_found"

Provide reasoning for each classification.
"""
    
    response = call_llm_safe(SKILL_CLASSIFIER_PROMPT, user_prompt)
    print("🛠️ Skill Classifier Response:", response)
    
    if not response:
        # Fallback: basic classification with reasoning
        return fallback_skill_classifier(all_skills, resume_structured, project_tech_map)
    
    result = safe_json_parse(response)
    
    if not result or not result.get("classified_skills"):
        return fallback_skill_classifier(all_skills, resume_structured, project_tech_map)
    
    return {"classified_skills": result.get("classified_skills", [])}


def fallback_skill_classifier(
    all_skills: List[str],
    resume_structured: Dict,
    project_tech_map: Dict[str, List[str]]
) -> Dict:
    """Fallback classification when LLM fails - includes reasoning."""
    classified = []
    resume_skills = [s.lower() for s in resume_structured.get("skills", [])]
    
    for skill in all_skills:
        skill_lower = skill.lower()
        
        # Check if in projects
        in_project = False
        project_sources = []
        for proj_name, tech_stack in project_tech_map.items():
            tech_lower = [t.lower() for t in tech_stack]
            if any(skill_lower in t or t in skill_lower for t in tech_lower):
                in_project = True
                project_sources.append(proj_name)
        
        # Check if in skills list
        in_skills = any(skill_lower in s or s in skill_lower for s in resume_skills)
        
        # Determine tier and reasoning
        if in_project:
            tier = "project"
            reasoning = f"{skill} found in tech stack of: {', '.join(project_sources)}"
        elif in_skills:
            tier = "skills_only"
            reasoning = f"{skill} is listed in candidate's skills section but not demonstrated in any project"
        else:
            tier = "not_found"
            reasoning = f"No evidence of {skill} in skills list, projects, or experience"
        
        classified.append({
            "skill": skill,
            "skill_type": "technical",
            "evidence_tier": tier,
            "sources": project_sources,
            "reasoning": reasoning
        })
    
    return {"classified_skills": classified}


# ═══════════════════════════════════════════════════════════════════════════════
# NODE 5: SKILL SCORER (PURE PYTHON - No LLM!)
# ═══════════════════════════════════════════════════════════════════════════════

# Evidence tier weights by role level
EVIDENCE_WEIGHTS_BY_LEVEL = {
    # 🟢 INTERN: "They haven't worked yet — projects matter most"
    "intern": {
        "project": 0.8,
        "experience": 0.4,
        "skills_only": 0.6,
        "not_found": 0.0
    },
    
    # 🔵 ENTRY (0–2 years): "Show me projects, some real usage, not just keywords"
    "entry": {
        "project": 0.85,
        "experience": 0.7,
        "skills_only": 0.5,
        "not_found": 0.0
    },
    
    # 🟣 MID (2–5 years): "I expect you've used this professionally"
    "mid": {
        "project": 0.75,
        "experience": 0.9,
        "skills_only": 0.35,
        "not_found": 0.0
    },
    
    # 🔴 SENIOR (5+ years): "If you can't show experience, it doesn't count"
    "senior": {
        "project": 0.65,
        "experience": 1.0,
        "skills_only": 0.2,
        "not_found": 0.0
    }
}

# Default fallback (same as entry level)
EVIDENCE_WEIGHTS_DEFAULT = {
    "project": 0.85,
    "experience": 0.7,
    "skills_only": 0.5,
    "not_found": 0.0
}


def get_evidence_weights(job: Dict) -> Dict[str, float]:
    """
    Get evidence weights based on job's role level.
    
    Looks for 'role_level' in job dict.
    Valid values: intern, entry/junior, mid, senior
    """
    # Use role_level field from job model
    level = job.get("role_level", "") or ""
    level = level.lower().strip()
    
    # Normalize common variations
    level_mapping = {
        "intern": "intern",
        "internship": "intern",
        "fresher": "intern",
        "entry": "entry",
        "entry-level": "entry",
        "entry_level": "entry",
        "junior": "entry",
        "associate": "entry",
        "mid": "mid",
        "mid-level": "mid",
        "mid_level": "mid",
        "intermediate": "mid",
        "senior": "senior",
        "senior-level": "senior",
        "senior_level": "senior",
        "lead": "senior",
        "principal": "senior",
        "staff": "senior"
    }
    
    normalized_level = level_mapping.get(level, "entry")  # Default to entry
    
    return EVIDENCE_WEIGHTS_BY_LEVEL.get(normalized_level, EVIDENCE_WEIGHTS_DEFAULT)


def run_skill_scorer(
    job: Dict,
    classified_skills: List[Dict],
    interpreted_projects: List[Dict],
    github_result: Dict
) -> Dict:
    """
    Node 5: Skill Scorer
    Now uses role-level evidence weights!
    """
    core_skills = job.get("core_skills", [])
    optional_skills = job.get("optional_skills", [])
    
    # ✅ Get evidence weights based on job's role_level
    evidence_weights = get_evidence_weights(job)
    role_level = job.get("role_level", "entry") or "entry"
    
    # Normalize core skills to lowercase for matching
    core_skills_lower = [s.lower() for s in core_skills]
    optional_skills_lower = [s.lower() for s in optional_skills]
    
    # Build project confidence map
    project_confidence = {}
    for proj in interpreted_projects:
        name = proj.get("name", "").lower()
        project_confidence[name] = proj.get("confidence", 0.7)
    
    # Build project professionalism map from GitHub analysis
    project_professionalism = {}
    github_available = github_result.get("github_available", False)
    
    for analysis in github_result.get("project_github_analysis", []):
        name = analysis.get("project_name", "").lower()
        project_professionalism[name] = analysis.get("professionalism_score", 0.5)
    
    # ═══════════════════════════════════════════════════════════════════
    # TRACK WHICH CORE SKILLS WERE FOUND
    # ═══════════════════════════════════════════════════════════════════
    core_skills_found = set()
    
    # Score each skill
    scored_skills = []
    
    for skill_data in classified_skills:
        skill = skill_data.get("skill", "")
        skill_lower = skill.lower()
        skill_type = skill_data.get("skill_type", "technical")
        evidence_tier = skill_data.get("evidence_tier", "not_found")
        sources = skill_data.get("sources", [])
        
        # Check if this is a core skill
        is_core = skill_lower in core_skills_lower
        is_optional = skill_lower in optional_skills_lower
        
        # Track if core skill was found (has evidence)
        if is_core and evidence_tier != "not_found":
            core_skills_found.add(skill_lower)
        
        # ✅ Use role-level evidence weights for base score
        base_score = evidence_weights.get(evidence_tier, 0.0)
        
        # Calculate adjusted score based on tier
        adjusted_score = base_score
        score_notes = [f"level={role_level}"]
        
        if evidence_tier == "project" and sources:
            confidences = []
            professionalisms = []
            
            for source in sources:
                source_lower = source.lower()
                conf = project_confidence.get(source_lower, 0.7)
                prof = project_professionalism.get(source_lower, 0.5)
                confidences.append(conf)
                professionalisms.append(prof)
            
            avg_confidence = sum(confidences) / len(confidences) if confidences else 0.7
            avg_professionalism = sum(professionalisms) / len(professionalisms) if professionalisms else 0.5
            
            # Floor professionalism at 0.5 for project evidence
            avg_professionalism = max(avg_professionalism, 0.5)
            
            adjusted_score = base_score * avg_confidence * avg_professionalism
            score_notes.append(f"conf={avg_confidence:.2f}")
            score_notes.append(f"prof={avg_professionalism:.2f}")
            
        elif evidence_tier == "experience":
            # Experience tier: apply small consistency multiplier
            experience_multiplier = 0.95
            adjusted_score = base_score * experience_multiplier
            score_notes.append(f"exp_mult={experience_multiplier}")
            
        elif evidence_tier == "skills_only":
            # Skills-only: apply penalty multiplier
            skills_only_multiplier = 0.8
            adjusted_score = base_score * skills_only_multiplier
            score_notes.append(f"skills_mult={skills_only_multiplier}")
        
        scored_skills.append({
            "skill": skill,
            "skill_type": skill_type,
            "evidence_tier": evidence_tier,
            "sources": sources,
            "base_score": round(base_score, 2),
            "adjusted_score": round(adjusted_score, 2),
            "score_notes": score_notes,
            "is_core": is_core,
            "is_optional": is_optional
        })
    
    # ═══════════════════════════════════════════════════════════════════
    # CORRECT CORE SKILL MATCH RATIO
    # ═══════════════════════════════════════════════════════════════════
    total_core_skills = len(core_skills)
    found_core_count = len(core_skills_found)
    
    core_match_ratio = found_core_count / total_core_skills if total_core_skills > 0 else 0
    
    # Calculate avg score ONLY for core skills that were scored
    core_scored = [s for s in scored_skills if s["is_core"]]
    avg_core_score = sum(s["adjusted_score"] for s in core_scored) / len(core_scored) if core_scored else 0
    
    # GitHub effective score (floor at 0.5)
    github_raw = github_result.get("overall_github_score", 0.5)
    github_effective = max(0.5, github_raw) if github_available else 0.5
    
    # Final eligibility score
    final_score = (0.7 * avg_core_score) + (0.3 * github_effective)
    
    return {
        "scored_skills": scored_skills,
        
        # Role level info
        "role_level": role_level,
        "evidence_weights_used": evidence_weights,
        
        # Core skill metrics
        "total_core_skills_required": total_core_skills,
        "core_skills_found": found_core_count,
        "core_skills_found_list": list(core_skills_found),
        "core_skills_missing": [s for s in core_skills_lower if s not in core_skills_found],
        "core_skill_match_ratio": round(core_match_ratio, 2),
        
        "avg_core_skill_score": round(avg_core_score, 2),
        "github_raw_score": round(github_raw, 2),
        "github_effective_score": round(github_effective, 2),
        "final_eligibility_score": round(final_score, 2),
        "score_formula": "final = (0.7 × avg_core_score) + (0.3 × github_effective)"
    }


# ═══════════════════════════════════════════════════════════════════════════════
# NODE 6: FINAL DECISION
# ═══════════════════════════════════════════════════════════════════════════════

def make_final_decision(
    final_score: float,
    core_match_ratio: float,
    github_result: Dict
) -> Dict:
    """
    Node 6: Final Decision
    Purpose: Make hiring decision based on scores
    """
    
    # Decision thresholds
    if final_score >= 0.55:
        decision = "ai_interview"
        decision_reason = f"Score {final_score:.2f} meets AI interview threshold (≥0.55)"
    elif final_score >= 0.30:
        decision = "manual_review"
        decision_reason = f"Score {final_score:.2f} requires manual review (0.30-0.54)"
    else:
        decision = "reject"
        decision_reason = f"Score {final_score:.2f} below minimum threshold (<0.30)"
    
    # Add context to decision reason
    if core_match_ratio < 0.5:
        decision_reason += f" | Low core skill match ({core_match_ratio:.0%})"
    
    github_verdict = github_result.get("summary", {}).get("verdict", "no_github_data")
    if github_verdict == "mostly_tutorials":
        decision_reason += " | GitHub shows mostly tutorial projects"
    elif github_verdict == "mostly_authentic":
        decision_reason += " | GitHub shows authentic projects"
    
    return {
        "decision": decision,
        "decision_reason": decision_reason,
        "final_score": round(final_score, 2),
        "passed": decision in ["ai_interview", "manual_review"],
        "thresholds": {
            "ai_interview": "≥ 0.55",
            "manual_review": "0.30 - 0.54",
            "reject": "< 0.30"
        }
    }


# ═══════════════════════════════════════════════════════════════════════════════
# NODE 7: DECISION EXPLAINER (LLM - Read-only summarization)
# ═══════════════════════════════════════════════════════════════════════════════

DECISION_EXPLAINER_PROMPT = """You are a professional HR assistant explaining hiring decisions to recruiters.

Your job is to provide a clear, human-readable explanation of why a candidate was shortlisted, sent for manual review, or rejected.

RULES:
- Be professional and neutral
- Focus on observable evidence (skills, projects, experience)
- Do NOT mention internal scoring formulas, penalties, or AI mechanics
- Do NOT use technical jargon like "professionalism score" or "evidence tier"
- Use clear, recruiter-friendly language
- Be constructive, even for rejections

OUTPUT FORMAT (JSON only, no markdown):
{
  "decision_summary": {
    "decision": "reject | manual_review | ai_interview",
    "headline": "One-sentence summary of the decision",
    "confidence": 0.0-1.0
  },
  "score_snapshot": {
    "final_score": number,
    "core_skill_match_ratio": number,
    "avg_core_skill_score": number,
    "github_professionalism": number
  },
  "strengths": ["strength1", "strength2", "strength3"],
  "weaknesses": ["weakness1", "weakness2"],
  "recommendations": ["recommendation1", "recommendation2"]
}

GUIDELINES:
- strengths: What the candidate does well (max 4 items)
- weaknesses: Gaps or concerns (max 3 items)
- recommendations: Next steps for recruiter (max 3 items)
- headline: Should be clear and actionable (e.g., "Strong frontend candidate with verified project experience")
"""


def run_decision_explainer(final_result: Dict) -> Dict:
    """
    Node 7: Decision Explainer
    Purpose: Generate human-readable explanation of the final decision
    
    This is READ-ONLY - does not affect scoring or decision.
    Uses LLM for natural language summarization.
    """
    
    # ═══════════════════════════════════════════════════════════════════
    # EXTRACT DATA FROM PIPELINE RESULT
    # ═══════════════════════════════════════════════════════════════════
    decision = final_result.get("decision", "unknown")
    decision_reason = final_result.get("decision_reason", "")
    final_score = final_result.get("final_score", 0.0)
    
    stages = final_result.get("stages", {})
    
    # Skill Scorer data
    skill_scorer = stages.get("skill_scorer", {})
    core_match_ratio = skill_scorer.get("core_skill_match_ratio", 0.0)
    avg_core_score = skill_scorer.get("avg_core_skill_score", 0.0)
    core_skills_found = skill_scorer.get("core_skills_found_list", [])
    core_skills_missing = skill_scorer.get("core_skills_missing", [])
    scored_skills = skill_scorer.get("scored_skills", [])
    
    # GitHub Analyzer data
    github_analyzer = stages.get("github_analyzer", {})
    github_score = github_analyzer.get("overall_github_score", 0.0)
    github_verdict = github_analyzer.get("summary", {}).get("verdict", "unknown")
    project_analysis = github_analyzer.get("project_github_analysis", [])
    
    # Get top 3 skills by adjusted_score
    top_skills = sorted(
        [s for s in scored_skills if s.get("adjusted_score", 0) > 0],
        key=lambda x: x.get("adjusted_score", 0),
        reverse=True
    )[:3]
    top_skill_names = [s.get("skill", "") for s in top_skills]
    
    # Get projects with low confidence
    low_confidence_projects = [
        p.get("project_name", "")
        for p in project_analysis
        if p.get("authenticity_label") in ["low_confidence", "likely_tutorial"]
    ]
    
    # Get verified/authentic projects
    authentic_projects = [
        p.get("project_name", "")
        for p in project_analysis
        if p.get("authenticity_label") in ["likely_authentic", "moderate_confidence"]
    ]
    
    # ═══════════════════════════════════════════════════════════════════
    # BUILD LLM PROMPT
    # ═══════════════════════════════════════════════════════════════════
    user_prompt = f"""
CANDIDATE EVALUATION SUMMARY:

DECISION: {decision.upper().replace("_", " ")}
DECISION REASON: {decision_reason}

SCORES:
- Final Score: {final_score:.2f} (threshold: ≥0.55 for AI interview, ≥0.30 for manual review)
- Core Skill Match: {core_match_ratio:.0%} of required skills found
- Average Core Skill Score: {avg_core_score:.2f}
- GitHub Project Quality: {github_score:.2f}

SKILLS ANALYSIS:
- Core Skills Found: {', '.join(core_skills_found) if core_skills_found else 'None'}
- Core Skills Missing: {', '.join(core_skills_missing) if core_skills_missing else 'None'}
- Top Performing Skills: {', '.join(top_skill_names) if top_skill_names else 'None identified'}

PROJECT ANALYSIS:
- GitHub Verdict: {github_verdict.replace("_", " ").title()}
- Verified Projects: {', '.join(authentic_projects) if authentic_projects else 'None verified'}
- Projects Needing Review: {', '.join(low_confidence_projects) if low_confidence_projects else 'None flagged'}

Generate a professional explanation for this hiring decision. Focus on what the recruiter needs to know.
"""
    
    # ═══════════════════════════════════════════════════════════════════
    # CALL LLM
    # ═══════════════════════════════════════════════════════════════════
    response = call_llm_safe(DECISION_EXPLAINER_PROMPT, user_prompt)
    
    if response:
        result = safe_json_parse(response)
        if result and result.get("decision_summary"):
            # Validate and return LLM result
            return {
                "decision_summary": {
                    "decision": result.get("decision_summary", {}).get("decision", decision),
                    "headline": result.get("decision_summary", {}).get("headline", ""),
                    "confidence": min(1.0, max(0.0, float(result.get("decision_summary", {}).get("confidence", 0.7))))
                },
                "score_snapshot": {
                    "final_score": round(final_score, 2),
                    "core_skill_match_ratio": round(core_match_ratio, 2),
                    "avg_core_skill_score": round(avg_core_score, 2),
                    "github_professionalism": round(github_score, 2)
                },
                "strengths": result.get("strengths", [])[:4],
                "weaknesses": result.get("weaknesses", [])[:3],
                "recommendations": result.get("recommendations", [])[:3],
                "generated_by": "llm"
            }
    
    # ═══════════════════════════════════════════════════════════════════
    # FALLBACK: Rule-based explanation
    # ═══════════════════════════════════════════════════════════════════
    logger.warning("Decision Explainer LLM failed, using fallback")
    return _fallback_decision_explanation(
        decision=decision,
        final_score=final_score,
        core_match_ratio=core_match_ratio,
        avg_core_score=avg_core_score,
        github_score=github_score,
        github_verdict=github_verdict,
        core_skills_found=core_skills_found,
        core_skills_missing=core_skills_missing,
        top_skill_names=top_skill_names,
        authentic_projects=authentic_projects,
        low_confidence_projects=low_confidence_projects
    )


def _fallback_decision_explanation(
    decision: str,
    final_score: float,
    core_match_ratio: float,
    avg_core_score: float,
    github_score: float,
    github_verdict: str,
    core_skills_found: List[str],
    core_skills_missing: List[str],
    top_skill_names: List[str],
    authentic_projects: List[str],
    low_confidence_projects: List[str]
) -> Dict:
    """Fallback rule-based explanation when LLM fails."""
    
    # Generate headline based on decision
    if decision == "ai_interview":
        headline = "Strong candidate recommended for AI interview"
        confidence = 0.8
    elif decision == "manual_review":
        headline = "Candidate requires manual review before proceeding"
        confidence = 0.6
    else:
        headline = "Candidate does not meet minimum requirements"
        confidence = 0.7
    
    # Build strengths
    strengths = []
    if core_match_ratio >= 0.7:
        strengths.append(f"Demonstrates {core_match_ratio:.0%} of required core skills")
    if top_skill_names:
        strengths.append(f"Strong in: {', '.join(top_skill_names[:3])}")
    if authentic_projects:
        strengths.append(f"Verified project work: {', '.join(authentic_projects[:2])}")
    if github_verdict == "mostly_authentic":
        strengths.append("GitHub profile shows authentic, self-driven projects")
    
    if not strengths:
        strengths.append("Candidate has applied for the position")
    
    # Build weaknesses
    weaknesses = []
    if core_skills_missing:
        weaknesses.append(f"Missing core skills: {', '.join(core_skills_missing[:3])}")
    if core_match_ratio < 0.5:
        weaknesses.append(f"Only {core_match_ratio:.0%} of required skills demonstrated")
    if low_confidence_projects:
        weaknesses.append(f"Some projects need verification: {', '.join(low_confidence_projects[:2])}")
    if github_verdict == "mostly_tutorials":
        weaknesses.append("GitHub projects appear to be mostly tutorials or coursework")
    if github_verdict == "no_github_data":
        weaknesses.append("No GitHub data available for project verification")
    
    # Build recommendations
    recommendations = []
    if decision == "ai_interview":
        recommendations.append("Proceed with AI-powered technical interview")
        if core_skills_missing:
            recommendations.append(f"Probe depth in: {', '.join(core_skills_missing[:2])}")
    elif decision == "manual_review":
        recommendations.append("Recruiter should review candidate profile manually")
        if low_confidence_projects:
            recommendations.append("Verify authenticity of listed projects")
        if core_skills_missing:
            recommendations.append(f"Assess if missing skills ({', '.join(core_skills_missing[:2])}) are critical")
    else:
        recommendations.append("Consider for other roles matching their skill set")
        if core_skills_found:
            recommendations.append(f"Candidate may be suitable for roles requiring: {', '.join(core_skills_found[:3])}")
    
    return {
        "decision_summary": {
            "decision": decision,
            "headline": headline,
            "confidence": confidence
        },
        "score_snapshot": {
            "final_score": round(final_score, 2),
            "core_skill_match_ratio": round(core_match_ratio, 2),
            "avg_core_skill_score": round(avg_core_score, 2),
            "github_professionalism": round(github_score, 2)
        },
        "strengths": strengths[:4],
        "weaknesses": weaknesses[:3],
        "recommendations": recommendations[:3],
        "generated_by": "fallback"
    }


# ═══════════════════════════════════════════════════════════════════════════════
# MAIN ORCHESTRATOR
# ═══════════════════════════════════════════════════════════════════════════════

def run_full_shortlist(job: Dict, resume: Dict) -> Dict:
    """
    Run the complete shortlisting pipeline.
    
    Returns comprehensive analysis for recruiter review.
    """
    logger.info(f"Starting shortlist for resume_id={resume.get('resume_id')}")
    
    # ✅ Parse core_skills at the start
    parsed_job = {
        **job,
        "core_skills": ensure_list(job.get("core_skills", [])),
        "optional_skills": ensure_list(job.get("optional_skills", []))
    }
    
    result = {
        "resume_id": resume.get("resume_id"),
        "candidate_id": resume.get("candidate_id"),
        "job_id": parsed_job.get("job_id"),
        "pipeline_completed": False,
        "stages": {}
    }
    
    try:
        # ═══════════════════════════════════════════════════════════════════
        # STAGE 1: Hard Filter
        # ═══════════════════════════════════════════════════════════════════
        logger.info("Running Stage 1: Hard Filter")
        hard_filter_result = run_hard_filter(parsed_job, resume)
        result["stages"]["hard_filter"] = hard_filter_result
        
        if not hard_filter_result.get("passed", False):
            logger.info("Candidate failed hard filter")
            result["passed"] = False
            result["decision"] = "reject"
            result["decision_reason"] = "Failed core skill requirements"
            result["final_score"] = 0.0
            result["pipeline_completed"] = True
            
            # ═══════════════════════════════════════════════════════════════════
            # STAGE 7: Decision Explainer (even for early rejection)
            # ═══════════════════════════════════════════════════════════════════
            logger.info("Running Stage 7: Decision Explainer")
            try:
                explanation = run_decision_explainer(result)
                result["decision_explanation"] = explanation
            except Exception as e:
                logger.error(f"Decision Explainer failed: {e}")
                result["decision_explanation"] = {
                    "decision_summary": {
                        "decision": "reject",
                        "headline": "Candidate does not meet minimum skill requirements",
                        "confidence": 0.8
                    },
                    "strengths": [],
                    "weaknesses": ["Did not pass initial skill screening"],
                    "recommendations": ["Consider for other roles"],
                    "generated_by": "error_fallback"
                }
            
            return result
        
        # ═══════════════════════════════════════════════════════════════════
        # STAGE 2: Project Interpreter
        # ═══════════════════════════════════════════════════════════════════
        logger.info("Running Stage 2: Project Interpreter")
        project_result = run_project_interpreter(resume)
        result["stages"]["project_interpreter"] = project_result
        
        interpreted_projects = project_result.get("interpreted_projects", [])
        
        # ═══════════════════════════════════════════════════════════════════
        # STAGE 3: GitHub Analyzer
        # ═══════════════════════════════════════════════════════════════════
        logger.info("Running Stage 3: GitHub Analyzer")
        github_result = run_github_analyzer(resume, interpreted_projects)
        result["stages"]["github_analyzer"] = github_result
        
        # ═══════════════════════════════════════════════════════════════════
        # STAGE 4: Skill Classifier
        # ═══════════════════════════════════════════════════════════════════
        logger.info("Running Stage 4: Skill Classifier")
        classifier_result = run_skill_classifier(parsed_job, resume, interpreted_projects)
        result["stages"]["skill_classifier"] = classifier_result
        
        classified_skills = classifier_result.get("classified_skills", [])
        
        # ═══════════════════════════════════════════════════════════════════
        # STAGE 5: Skill Scorer
        # ═══════════════════════════════════════════════════════════════════
        logger.info("Running Stage 5: Skill Scorer")
        scorer_result = run_skill_scorer(parsed_job, classified_skills, interpreted_projects, github_result)
        result["stages"]["skill_scorer"] = scorer_result
        
        # ═══════════════════════════════════════════════════════════════════
        # STAGE 6: FINAL DECISION (3-Outcome Matrix)
        # ═══════════════════════════════════════════════════════════════════
        final_score = scorer_result.get("final_eligibility_score", 0.0)
        core_match_ratio = scorer_result.get("core_skill_match_ratio", 0.0)
        
        decision_result = make_final_decision(final_score, core_match_ratio, github_result)
        result["passed"] = decision_result.get("passed", False)
        result["decision"] = decision_result.get("decision", "reject")
        result["decision_reason"] = decision_result.get("decision_reason", "")
        result["final_score"] = decision_result.get("final_score", 0.0)
        result["pipeline_completed"] = True
        
        # ═══════════════════════════════════════════════════════════════════
        # STAGE 7: Decision Explainer
        # ═══════════════════════════════════════════════════════════════════
        logger.info("Running Stage 7: Decision Explainer")
        try:
            explanation = run_decision_explainer(result)
            result["decision_explanation"] = explanation
        except Exception as e:
            logger.error(f"Decision Explainer failed: {e}")
            result["decision_explanation"] = {
                "decision_summary": {
                    "decision": result.get("decision", "unknown"),
                    "headline": "Decision explanation unavailable",
                    "confidence": 0.5
                },
                "score_snapshot": {
                    "final_score": final_score,
                    "core_skill_match_ratio": core_match_ratio,
                    "avg_core_skill_score": scorer_result.get("avg_core_skill_score", 0.0),
                    "github_professionalism": github_result.get("overall_github_score", 0.0)
                },
                "strengths": [],
                "weaknesses": [],
                "recommendations": ["Manual review recommended"],
                "generated_by": "error_fallback"
            }
        
        # Summary for quick view
        result["summary"] = {
            "core_skills_matched": len(hard_filter_result.get("matched_core_skills", [])),
            "core_skills_required": len(parsed_job.get("core_skills", [])),
            "github_repos_verified": github_result.get("repos_matched", 0),
            "github_professionalism": github_result.get("overall_github_score", 0.0),
            "github_verdict": github_result.get("summary", {}).get("verdict", "unknown"),
            "decision": result.get("decision", "reject"),
            "decision_display": f"{'✅' if result.get('decision') == 'ai_interview' else '⚠️' if result.get('decision') == 'manual_review' else '❌'} {result.get('decision', 'reject').upper().replace('_', ' ')}"
        }
        
        # Decision matrix reference (for frontend/debugging)
        result["decision_matrix"] = {
            "thresholds": {
                "ai_interview": "≥ 0.55",
                "manual_review": "0.3 - 0.54",
                "reject": "< 0.3"
            },
            "candidate_score": final_score,
            "outcome": result.get("decision", "reject")
        }
        
        logger.info(f"Shortlist complete: score={final_score}, decision={result.get('decision', 'reject')}")
        
    except Exception as e:
        logger.error(f"Pipeline error: {e}", exc_info=True)
        result["error"] = str(e)
        result["passed"] = False
        result["decision"] = "error"
        result["decision_reason"] = f"Pipeline failed: {str(e)}"
        result["pipeline_completed"] = False
    
    return result