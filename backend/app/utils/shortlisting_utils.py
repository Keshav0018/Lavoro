import json
import re
from typing import Any, Dict, List, Optional
from app.services.llm import call_llm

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