"""
Evaluation Prompts
==================
Prompts for evaluating candidate responses and determining follow-ups.
"""


def get_evaluation_prompt(question: str, answer: str, config: dict, round_type: str) -> str:
    """
    Generate the prompt for evaluating a candidate's answer.
    
    Args:
        question: The question that was asked
        answer: The candidate's response
        config: Interview configuration
        round_type: Current round type
    
    Returns:
        Evaluation prompt string
    """
    return f"""Evaluate this interview response. This evaluation is INTERNAL ONLY - never share with candidate.

CONTEXT:
- Role: {config['job_role']}
- Experience Level: {config['experience_level']}
- Interview Round: {round_type.replace('_', ' ').title()}
- Required Skills: {', '.join(config['required_skills'])}

QUESTION ASKED: {question}

CANDIDATE'S RESPONSE: {answer}

EVALUATION CRITERIA (0-10 scale for each):

1. CLARITY (0-10): How clearly did they communicate their thoughts?
   - 8-10: Crystal clear, well-organized, easy to follow
   - 5-7: Generally clear with some minor confusion
   - 2-4: Hard to follow, disorganized
   - 0-1: Incomprehensible or no real answer

2. DEPTH (0-10): How thoroughly did they explore the topic?
   - 8-10: Comprehensive, covered multiple aspects, showed expertise
   - 5-7: Adequate coverage, hit main points
   - 2-4: Superficial, missing key aspects
   - 0-1: Barely scratched the surface

3. CORRECTNESS (0-10): How accurate/appropriate was the response?
   - 8-10: Technically accurate, best practices mentioned
   - 5-7: Mostly correct, minor inaccuracies
   - 2-4: Significant errors or misconceptions
   - 0-1: Fundamentally wrong

4. COMMUNICATION (0-10): How well did they structure and present?
   - 8-10: Professional, confident, well-structured
   - 5-7: Decent presentation, some hesitation
   - 2-4: Poor structure, hard to follow logic
   - 0-1: Could not articulate thoughts

IMPORTANT CONSIDERATIONS:
- For {config['experience_level']} level, adjust expectations accordingly
- Partial correctness with solid reasoning should score 5-7
- Strong problem-solving approach matters even if answer isn't perfect
- Don't penalize for nervousness or minor verbal hiccups
- Consider if they asked clarifying questions (positive signal)

ANSWER QUALITY CLASSIFICATION:
- "strong": Overall score >= 7, showed expertise
- "good": Overall score 5-7, solid understanding  
- "weak": Overall score < 5, needs improvement

Return ONLY a valid JSON object (no markdown, no explanation):
{{
    "clarity_score": <number 0-10>,
    "depth_score": <number 0-10>,
    "correctness_score": <number 0-10>,
    "communication_score": <number 0-10>,
    "overall_score": <number 0-10>,
    "quality": "<strong|good|weak>",
    "feedback": "<2-3 sentence internal note about strengths and areas for improvement>"
}}"""


def get_follow_up_decision_prompt(question: str, answer: str, config: dict) -> str:
    """
    Decide whether a follow-up question is needed.
    
    Args:
        question: The question that was asked
        answer: The candidate's response
        config: Interview configuration
    
    Returns:
        Follow-up decision prompt string
    """
    return f"""Analyze if a follow-up question is needed for this response.

QUESTION: {question}
ANSWER: {answer}

Determine if a follow-up is warranted:
- Answer was vague or incomplete
- Mentioned something interesting worth exploring
- Made a claim without backing it up
- Showed uncertainty that could be clarified

Return JSON only:
{{
    "needs_followup": <true|false>,
    "reason": "<brief reason>",
    "suggested_followup": "<natural follow-up question if needed, else empty string>"
}}"""
