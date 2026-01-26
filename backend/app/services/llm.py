"""
Central LLM interface using Groq.
No default system prompt.
System message is optional and passed explicitly.
"""

from typing import Optional
from langchain_groq import ChatGroq
from langchain_core.messages import SystemMessage, HumanMessage
from app.core.config import settings

# -------------------------------------------------
# Initialize Groq LLM
# -------------------------------------------------
llm = ChatGroq(
    api_key=settings.GROQ_API_KEY,
    model="llama-3.1-8b-instant",  # ✅ FIXED MODEL
    temperature=0.3,
    max_tokens=700,
)


def call_llm(
    *,
    user_prompt: str,
    system_prompt: Optional[str] = None,
) -> str:
    """
    Central LLM call.
    System prompt is optional and passed by caller.
    """

    messages = []

    if system_prompt:
        messages.append(SystemMessage(content=system_prompt))

    messages.append(HumanMessage(content=user_prompt))

    response = llm.invoke(messages)

    return response.content.strip()
