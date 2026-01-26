import json
import re


def extract_json(text: str) -> dict:
    """
    Extracts the first JSON object found in a string.
    Raises ValueError if no valid JSON is found.
    """

    # Remove markdown code fences
    cleaned = re.sub(r"```(?:json)?", "", text).strip()

    # Try direct parse first
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    # Fallback: extract JSON block
    match = re.search(r"\{[\s\S]*\}", cleaned)
    if not match:
        raise ValueError("No JSON object found in LLM response")

    try:
        return json.loads(match.group())
    except json.JSONDecodeError:
        raise ValueError("Extracted JSON is invalid")