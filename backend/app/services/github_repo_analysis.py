import requests
from datetime import datetime
from typing import Dict, List, Any, Optional

GITHUB_API = "https://api.github.com"


def parse_github_time(ts: str | None):
    if not ts:
        return None
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def fetch_limited_tree(token: str, full_name: str, path: str = "", depth: int = 0, max_depth: int = 3) -> List[Dict]:
    """
    Recursively fetch file tree up to max_depth.
    """
    if depth > max_depth:
        return []

    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
    }

    url = f"{GITHUB_API}/repos/{full_name}/contents/{path}"
    
    try:
        res = requests.get(url, headers=headers, timeout=10)
        if res.status_code != 200:
            return []

        items = res.json()
        collected = []

        for item in items:
            collected.append(item)

            if item["type"] == "dir" and depth < max_depth:
                collected.extend(
                    fetch_limited_tree(
                        token,
                        full_name,
                        item["path"],
                        depth + 1,
                        max_depth,
                    )
                )

        return collected
    except Exception as e:
        return []


def analyze_code_churn(token: str, full_name: str) -> Dict:
    """
    Analyze recent code churn for a GitHub repository to estimate project size.
    
    Rules:
    - Use the most recent N commits, where N = min(30, total_commits_in_repo)
    - For each commit, sum additions + deletions
    - Convert total_churn into size bucket
    
    Returns:
    - churn_window: e.g. "last_12_commits"
    - total_churn: sum of all additions + deletions
    - core_size_bucket: tiny | small | medium | large
    """
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
    }
    
    try:
        # Get last 30 commit SHAs (or fewer if repo has less)
        commits_res = requests.get(
            f"{GITHUB_API}/repos/{full_name}/commits",
            headers=headers,
            params={"per_page": 30},
            timeout=10,
        )
        
        if commits_res.status_code != 200:
            return get_empty_churn()
        
        commits = commits_res.json()
        
        if not commits:
            return get_empty_churn()
        
        # N = min(30, total_commits_in_repo)
        num_commits = len(commits)
        total_churn = 0
        
        for commit in commits:
            sha = commit.get("sha")
            if not sha:
                continue
            
            # Fetch individual commit for stats
            commit_res = requests.get(
                f"{GITHUB_API}/repos/{full_name}/commits/{sha}",
                headers=headers,
                timeout=10,
            )
            
            if commit_res.status_code != 200:
                continue
            
            commit_data = commit_res.json()
            stats = commit_data.get("stats", {})
            
            additions = stats.get("additions", 0)
            deletions = stats.get("deletions", 0)
            
            total_churn += additions + deletions
        
        # Determine size bucket
        if total_churn < 300:
            core_size_bucket = "tiny"
        elif total_churn < 2000:
            core_size_bucket = "small"
        elif total_churn < 10000:
            core_size_bucket = "medium"
        else:
            core_size_bucket = "large"
        
        return {
            "churn_window": f"last_{num_commits}_commits",
            "total_churn": total_churn,
            "core_size_bucket": core_size_bucket
        }
        
    except Exception as e:
        print(f"Error analyzing churn: {e}")
        return get_empty_churn()


def get_empty_churn() -> Dict:
    """Return empty churn data structure."""
    return {
        "churn_window": "last_0_commits",
        "total_churn": 0,
        "core_size_bucket": "tiny"
    }


def analyze_structure(token: str, full_name: str, max_depth: int = 3) -> Dict:
    """
    Analyze file structure and return:
    1. Presence signals (README, tests, CI, dependencies, Docker)
    2. Folder mapping (folder_name: file_count)
    3. Basic stats
    """
    tree = fetch_limited_tree(token, full_name, max_depth=max_depth)
    
    if not tree:
        return get_empty_structure()
    
    files = [i for i in tree if i.get("type") == "file"]
    dirs = [i for i in tree if i.get("type") == "dir"]
    
    filenames_lower = [f["name"].lower() for f in files]
    paths_lower = [f.get("path", "").lower() for f in files]
    dirnames_lower = [d["name"].lower() for d in dirs]
    
    # ===== Presence Signals =====
    has_readme = any("readme" in name for name in filenames_lower)
    
    has_tests = (
        any(name in dirnames_lower for name in ["test", "tests", "__tests__", "spec"]) or
        any("test" in name or "spec" in name for name in filenames_lower)
    )
    
    has_ci = (
        ".github" in dirnames_lower or
        any(ci in filenames_lower for ci in [".gitlab-ci.yml", ".travis.yml", "jenkinsfile"]) or
        any(".github/workflows" in path for path in paths_lower)
    )
    
    has_dependencies = any(dep in filenames_lower for dep in [
        "package.json", "requirements.txt", "pyproject.toml", "go.mod", 
        "cargo.toml", "pom.xml", "build.gradle", "composer.json", "gemfile"
    ])
    
    has_docker = any("dockerfile" in name for name in filenames_lower)
    
    # ===== Folder Mapping =====
    folder_counts = {}
    
    for f in files:
        path = f.get("path", "")
        
        if "/" in path:
            # Get top-level folder
            folder = path.split("/")[0]
            folder_counts[folder] = folder_counts.get(folder, 0) + 1
        else:
            # Root level files
            folder_counts["root"] = folder_counts.get("root", 0) + 1
    
    return {
        # Presence signals
        "has_readme": has_readme,
        "has_tests": has_tests,
        "has_ci": has_ci,
        "has_dependencies": has_dependencies,
        "has_docker": has_docker,
        
        # Folder mapping
        "folder_file_counts": folder_counts,
        
        # Basic stats
        "total_files": len(files),
        "total_dirs": len(dirs),
        "scan_depth": max_depth,
    }


def get_empty_structure() -> Dict:
    return {
        "has_readme": False,
        "has_tests": False,
        "has_ci": False,
        "has_dependencies": False,
        "has_docker": False,
        "folder_file_counts": {},
        "total_files": 0,
        "total_dirs": 0,
        "scan_depth": 0,
    }


def get_github_username(token: str) -> str | None:
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
    }

    try:
        r = requests.get(f"{GITHUB_API}/user", headers=headers, timeout=10)
        if r.status_code != 200:
            return None
        return r.json().get("login")
    except:
        return None


def count_commits_by_author(token: str, full_name: str, username: str) -> int:
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
    }

    total = 0
    page = 1

    while True:
        try:
            r = requests.get(
                f"{GITHUB_API}/repos/{full_name}/commits",
                headers=headers,
                params={"author": username, "per_page": 100, "page": page},
                timeout=10,
            )

            if r.status_code != 200:
                break

            data = r.json()
            if not data:
                break

            total += len(data)
            page += 1
            
            if len(data) < 100:
                break
                
        except:
            break

    return total


def analyze_repo(token: str, full_name: str):
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
    }

    # 1️⃣ Repo info
    try:
        repo_res = requests.get(
            f"{GITHUB_API}/repos/{full_name}",
            headers=headers,
            timeout=10,
        )
        if repo_res.status_code != 200:
            return None
        repo = repo_res.json()
    except:
        return None

    # 2️⃣ Contributors
    total_commits = 0
    total_contributors = 0

    try:
        contrib_res = requests.get(
            f"{GITHUB_API}/repos/{full_name}/contributors",
            headers=headers,
            params={"per_page": 100},
            timeout=10,
        )

        if contrib_res.status_code == 200:
            contributors = contrib_res.json()
            total_contributors = len(contributors)
            total_commits = sum(c.get("contributions", 0) for c in contributors)
    except:
        pass

    # 3️⃣ Commit timeline
    first_commit_at = None
    last_commit_at = None
    commit_dates = []
    weekend_commits = 0

    try:
        page = 1
        all_commits = []
        
        while True:
            commits_res = requests.get(
                f"{GITHUB_API}/repos/{full_name}/commits",
                headers=headers,
                params={"per_page": 100, "page": page},
                timeout=10,
            )

            if commits_res.status_code != 200:
                break

            commits = commits_res.json()
            if not commits:
                break

            all_commits.extend(commits)
            
            if len(commits) < 100:
                break
            
            page += 1

        if all_commits:
            for commit in all_commits:
                date_str = commit["commit"]["author"]["date"]
                commit_date = parse_github_time(date_str)
                if commit_date:
                    commit_dates.append(commit_date)
                    
                    if commit_date.weekday() in [5, 6]:
                        weekend_commits += 1

            if commit_dates:
                commit_dates.sort()
                first_commit_at = commit_dates[0]
                last_commit_at = commit_dates[-1]
    except:
        pass

    # 4️⃣ Activity metrics
    avg_commits_per_day = None
    active_days = None
    longest_gap_days = None
    commit_burst_score = None
    weekend_commit_ratio = None

    if commit_dates and len(commit_dates) > 1:
        unique_dates = set(d.date() for d in commit_dates)
        active_days = len(unique_dates)

        time_span = (last_commit_at - first_commit_at).days + 1
        if time_span > 0:
            avg_commits_per_day = round(len(commit_dates) / time_span, 2)

        gaps = []
        for i in range(1, len(commit_dates)):
            gap = (commit_dates[i] - commit_dates[i-1]).days
            gaps.append(gap)
        
        longest_gap_days = max(gaps) if gaps else 0

        if active_days > 0:
            commit_burst_score = round(len(commit_dates) / active_days, 2)

        if len(commit_dates) > 0:
            weekend_commit_ratio = round(weekend_commits / len(commit_dates), 2)

    # 5️⃣ Candidate ownership
    username = get_github_username(token)
    
    candidate_commit_count = 0
    if username:
        candidate_commit_count = count_commits_by_author(token, full_name, username)

    # 6️⃣ File structure analysis
    structure = analyze_structure(token, full_name, max_depth=3)

    # 7️⃣ Code churn analysis (NEW)
    churn = analyze_code_churn(token, full_name)

    # 8️⃣ Return complete data
    return {
        "name": repo["name"],
        "html_url": repo["html_url"],
        "private": repo["private"],
        "language": repo["language"],

        "commit_count": total_commits or repo.get("size", 0),
        "total_contributors": total_contributors,
        "candidate_commit_count": candidate_commit_count,

        "first_commit_at": first_commit_at,
        "last_commit_at": last_commit_at,

        "avg_commits_per_day": avg_commits_per_day,
        "active_days": active_days,
        "longest_gap_days": longest_gap_days,
        "commit_burst_score": commit_burst_score,
        "weekend_commit_ratio": weekend_commit_ratio,

        "structure": structure,
        "churn": churn,  # ✅ NEW: Code churn data

        "has_readme": structure.get("has_readme", False),
        "has_ci": structure.get("has_ci", False),
        "has_docker": structure.get("has_docker", False),
    }