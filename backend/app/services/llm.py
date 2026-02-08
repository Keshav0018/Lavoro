"""
Central LLM interface using Groq.
No default system prompt.
System message is optional and passed explicitly.
"""

from typing import Optional
from langchain_groq import ChatGroq
from langchain_core.messages import SystemMessage, HumanMessage
from dotenv import load_dotenv
import os



load_dotenv()


# -------------------------------------------------
# Initialize Groq LLM
# -------------------------------------------------
llm = ChatGroq(
    api_key=os.getenv("GROQ_API_KEY"),
    model="llama-3.3-70b-versatile",
    temperature=0.3,
    max_tokens=4096,  # Increased for complex JSON responses
)

# High token limit LLM for complex generation tasks
llm_high_tokens = ChatGroq(
    api_key=os.getenv("GROQ_API_KEY"),
    model="llama-3.3-70b-versatile",
    temperature=0.3,
    max_tokens=8192,  # Higher limit for question generation
)


def call_llm(
    *,
    user_prompt: str,
    system_prompt: Optional[str] = None,
    high_tokens: bool = False,
) -> str:
    """
    Central LLM call.
    System prompt is optional and passed by caller.
    Set high_tokens=True for complex generation tasks requiring more output.
    """

    messages = []

    if system_prompt:
        messages.append(SystemMessage(content=system_prompt))

    messages.append(HumanMessage(content=user_prompt))

    selected_llm = llm_high_tokens if high_tokens else llm
    response = selected_llm.invoke(messages)

    return response.content.strip()


