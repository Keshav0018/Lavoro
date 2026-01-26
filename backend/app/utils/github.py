import re
from typing import Optional

def normalize_github_url(url: Optional[str]) -> Optional[str]:
    if not url:
        return None

    url = url.strip()

    # If user entered only username
    if re.fullmatch(r"[A-Za-z0-9-]+", url):
        return f"https://github.com/{url}"

    # Add scheme if missing
    if url.startswith("github.com"):
        url = "https://" + url

    # Extract username
    match = re.search(r"github\.com/([A-Za-z0-9-]+)", url)
    if not match:
        return None

    username = match.group(1)
    return f"https://github.com/{username}"
