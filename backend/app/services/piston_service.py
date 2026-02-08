import requests

PISTON_URL = "https://emkc.org/api/v2/piston/execute"


def execute_code(source_code: str, language: str, stdin: str = ""):
    """
    Sends code to Piston API and returns execution result.
    """

    payload = {
        "language": language,
        "version": "*",
        "stdin": stdin,
        "files": [
            {
                "content": source_code
            }
        ]
    }

    response = requests.post(PISTON_URL, json=payload, timeout=10)

    if response.status_code != 200:
        return {
            "error": "Execution failed",
            "details": response.text
        }

    data = response.json()

    return {
        "stdout": data.get("run", {}).get("stdout"),
        "stderr": data.get("run", {}).get("stderr"),
        "code": data.get("run", {}).get("code")
    }
