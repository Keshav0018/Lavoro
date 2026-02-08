"""
Prompts Module
==============
Contains all system prompts and prompt templates for the AI Interviewer.
"""

from .system_prompts import get_interviewer_system_prompt
from .question_prompts import get_question_generation_prompt

__all__ = [
    "get_interviewer_system_prompt",
    "get_question_generation_prompt",
    "get_evaluation_prompt",
    "get_follow_up_decision_prompt",
]
"""
Prompts Module
==============
Contains all system prompts and prompt templates for the AI Interviewer.
"""

from .system_prompts import get_interviewer_system_prompt
from .question_prompts import get_question_generation_prompt

__all__ = [
    "get_interviewer_system_prompt",
    "get_question_generation_prompt",
    "get_evaluation_prompt",
    "get_follow_up_decision_prompt",
]