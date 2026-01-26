import requests
from datetime import datetime

GITHUB_API = "https://api.github.com"


def parse_github_time(ts: str | None):
    if not ts:
        return None
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def get_github_username(token: str) -> str | None:
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
    }

    r = requests.get(f"{GITHUB_API}/user", headers=headers, timeout=10)
    if r.status_code != 200:
        return None

    return r.json().get("login")


def count_commits_by_author(token: str, full_name: str, username: str) -> int:
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
    }

    total = 0
    page = 1

    while True:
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

    return total


def analyze_repo(token: str, full_name: str):
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
    }

    # 1️⃣ Repo info
    repo = requests.get(
        f"{GITHUB_API}/repos/{full_name}",
        headers=headers,
        timeout=10,
    ).json()

    # 2️⃣ Contributors (total commits)
    total_commits = 0
    total_contributors = 0

    contrib_res = requests.get(
        f"{GITHUB_API}/repos/{full_name}/contributors",
        headers=headers,
        timeout=10,
    )

    if contrib_res.status_code == 200:
        contributors = contrib_res.json()
        total_contributors = len(contributors)
        total_commits = sum(c.get("contributions", 0) for c in contributors)

    # 3️⃣ Commit dates
    commits_res = requests.get(
        f"{GITHUB_API}/repos/{full_name}/commits",
        headers=headers,
        params={"per_page": 100},
        timeout=10,
    )

    first_commit_at = None
    last_commit_at = None

    if commits_res.status_code == 200:
        commits = commits_res.json()
        if commits:
            last_commit_at = parse_github_time(
                commits[0]["commit"]["author"]["date"]
            )
            first_commit_at = parse_github_time(
                commits[-1]["commit"]["author"]["date"]
            )

    # 4️⃣ Candidate ownership
    username = get_github_username(token)
    candidate_commit_count = (
        count_commits_by_author(token, full_name, username)
        if username
        else None
    )

    # 5️⃣ Repo contents
    contents = requests.get(
        f"{GITHUB_API}/repos/{full_name}/contents",
        headers=headers,
        timeout=10,
    ).json()

    filenames = [
        c["name"].lower()
        for c in contents
        if isinstance(c, dict) and "name" in c
    ]

    return {
        "name": repo["name"],
        "html_url": repo["html_url"],
        "private": repo["private"],
        "language": repo["language"],

        "commit_count": total_commits,
        "total_contributors": total_contributors,
        "candidate_commit_count": candidate_commit_count,

        "first_commit_at": first_commit_at,
        "last_commit_at": parse_github_time(repo["pushed_at"]),

        "has_readme": any("readme" in f for f in filenames),
        "has_ci": ".github" in filenames,
        "has_docker": "dockerfile" in filenames,
    }
