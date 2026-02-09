"""
Central LLM interface using Groq with sequential API key fallback.
Supports up to 5 API keys (GROQ_API_KEY_1 through GROQ_API_KEY_5).
If one key hits a rate limit or fails, it automatically tries the next key.
"""

import time
from typing import Optional
from langchain_groq import ChatGroq
from langchain_core.messages import SystemMessage, HumanMessage
from app.core.config import settings


# -------------------------------------------------
# Key rotation state
# -------------------------------------------------
_current_key_index = 0


def _get_llm(api_key: str, high_tokens: bool = False) -> ChatGroq:
    """Create a ChatGroq instance with the given API key."""
    return ChatGroq(
        api_key=api_key,
        model="llama-3.3-70b-versatile",
        temperature=0.3,
        max_tokens=8192 if high_tokens else 4096,
    )


def call_llm(
    *,
    user_prompt: str,
    system_prompt: Optional[str] = None,
    high_tokens: bool = False,
) -> str:
    """
    Central LLM call with sequential API key fallback.
    Tries each key in order. If a key fails due to rate limiting or
    auth errors, moves to the next key automatically.
    """
    global _current_key_index

    keys = settings.GROQ_API_KEYS
    if not keys:
        raise RuntimeError("No GROQ API keys configured")

    messages = []
    if system_prompt:
        messages.append(SystemMessage(content=system_prompt))
    messages.append(HumanMessage(content=user_prompt))

    last_error = None
    attempts = len(keys)

    for attempt in range(attempts):
        key_index = (_current_key_index + attempt) % len(keys)
        key = keys[key_index]
        key_label = f"GROQ_API_KEY_{key_index + 1}"

        try:
            selected_llm = _get_llm(api_key=key, high_tokens=high_tokens)
            response = selected_llm.invoke(messages)

            # Success — update current index so next call starts with this working key
            _current_key_index = key_index
            print(f"[LLM] ✅ Success using {key_label}")
            return response.content.strip()

        except Exception as e:
            last_error = e
            error_msg = str(e).lower()

            # Check if it's a rate limit or auth error worth retrying with next key
            is_rate_limit = any(
                keyword in error_msg
                for keyword in ["rate_limit", "rate limit", "429", "too many requests", "quota"]
            )
            is_auth_error = any(
                keyword in error_msg
                for keyword in ["401", "403", "invalid api key", "authentication", "unauthorized"]
            )

            if is_rate_limit or is_auth_error:
                reason = "rate limited" if is_rate_limit else "auth error"
                print(f"[LLM] ⚠️ {key_label} {reason}, trying next key... (attempt {attempt + 1}/{attempts})")
                print(f"[LLM]    Error: {str(e)[:150]}")

                # Move to next key for future calls
                _current_key_index = (key_index + 1) % len(keys)

                # Brief pause before retrying on rate limit
                if is_rate_limit:
                    time.sleep(1)

                continue
            else:
                # Non-retryable error (e.g., bad request, model error) — raise immediately
                print(f"[LLM] ❌ Non-retryable error on {key_label}: {str(e)[:200]}")
                raise

    # All keys exhausted
    print(f"[LLM] ❌ All {len(keys)} API keys exhausted. Last error: {last_error}")
    raise RuntimeError(
        f"All {len(keys)} GROQ API keys failed. Last error: {last_error}"
    )


