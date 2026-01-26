import requests

GITHUB_API = "https://api.github.com"


def fetch_user_repos_oauth(access_token: str):
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }

    repos = []
    page = 1

    while True:
        r = requests.get(
            f"{GITHUB_API}/user/repos",
            headers=headers,
            params={
                "per_page": 100,
                "page": page,
                "visibility": "all",  # 🔥 public + private
            },
            timeout=15,
        )

        if r.status_code != 200:
            raise RuntimeError(r.text)

        data = r.json()
        if not data:
            break

        repos.extend(data)
        page += 1

    return [
        {
            "name": r["name"],
            "full_name": r["full_name"],
            "url": r["html_url"],
            "private": r["private"],
            "language": r["language"],
            "created_at": r["created_at"],
            "updated_at": r["updated_at"],
            "pushed_at": r["pushed_at"],
        }
        for r in repos
    ]
