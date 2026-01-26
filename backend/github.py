import os
import requests
from dotenv import load_dotenv

# ----------------------------
# ENV
# ----------------------------
load_dotenv()
GITHUB_TOKEN = os.getenv("GITHUB_TOKEN")

if not GITHUB_TOKEN:
    raise RuntimeError("GITHUB_TOKEN missing")

HEADERS = {
    "Authorization": f"Bearer {GITHUB_TOKEN}",
    "Accept": "application/vnd.github+json",
}

API = "https://api.github.com"

OWNER = "Atharva-AA"   # GitHub username


# ----------------------------
# Get all repos of user
# ----------------------------
def get_all_repos(owner: str):
    repos = []
    page = 1
    per_page = 100

    while True:
        url = f"{API}/users/{owner}/repos"
        params = {
            "per_page": per_page,
            "page": page,
        }

        r = requests.get(url, headers=HEADERS, params=params)

        if r.status_code != 200:
            raise RuntimeError(f"Repo fetch failed: {r.text}")

        data = r.json()
        if not data:
            break

        repos.extend(data)
        page += 1

    return repos


# ----------------------------
# Get all commits of a repo
# ----------------------------
def get_all_commits(owner: str, repo: str):
    commits = []
    page = 1
    per_page = 100

    while True:
        url = f"{API}/repos/{owner}/{repo}/commits"
        params = {
            "per_page": per_page,
            "page": page,
        }

        r = requests.get(url, headers=HEADERS, params=params)

        if r.status_code == 409:
            # repo exists but has no commits
            break

        if r.status_code != 200:
            print(f"⚠️ Skipping {repo}: {r.status_code}")
            break

        data = r.json()
        if not data:
            break

        commits.extend(data)
        page += 1

    return commits


# ----------------------------
# Run
# ----------------------------
if __name__ == "__main__":
    repos = get_all_repos(OWNER)

    print(f"\nTotal repos found: {len(repos)}\n")

    for repo in repos:
        repo_name = repo["name"]
        print(f"\n==============================")
        print(f"Repo: {repo_name}")

        commits = get_all_commits(OWNER, repo_name)
        print(f"Total commits: {len(commits)}")

        for c in commits:
            print({
                "repo": repo_name,
                "sha": c["sha"],
                "author": c["commit"]["author"]["name"],
                "date": c["commit"]["author"]["date"],
                "message": c["commit"]["message"],
            })
