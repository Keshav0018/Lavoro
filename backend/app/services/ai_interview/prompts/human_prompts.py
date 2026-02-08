# Expanded acknowledgements with more warmth and variety
ACKNOWLEDGEMENTS = [
    "Interesting, thanks for sharing that.",
    "I appreciate that perspective.",
    "That's a good point.",
    "Makes sense to me.",
    "Okay, I'm following you.",
    "Right, I see what you mean.",
    "Fair enough.",
    "That's helpful context.",
    "Got it, thanks.",
    "Mm-hmm, that tracks.",
    "I like how you approached that.",
    "Interesting take on that.",
    "Yeah, I can see that.",
    "That's a solid way to think about it.",
    "Alright, cool.",
]

# Validation phrases - used BEFORE giving hints (human principle #1)
VALIDATION_BEFORE_HINT = [
    "Yeah, that's a good starting point.",
    "I see what you're getting at.",
    "You're on the right track.",
    "That's a reasonable approach.",
    "I can see where you're going with that.",
]


# More natural question transitions (for GOOD answers)
QUESTION_TRANSITIONS = [
    "{ack} Here's another one for you: {question}",
    "{ack} Moving on—{question}",
    "{ack} Let me ask you this: {question}",
    "{ack} Okay, next question. {question}",
    "{ack} Alright, so {question}",
    "{ack} I'm curious about this: {question}",
]

# Minimal transitions for SKIPPED questions (no positive acknowledgement)
# These should flow naturally after a graceful skip phrase
SKIP_QUESTION_TRANSITIONS = [
    "Let's try this one instead: {question}",
    "Here's something different: {question}",
    "Let me ask you about something else: {question}",
    "How about this: {question}",
]


# Round transition phrases - more casual and conversational
ROUND_TRANSITIONS = {
    "technical_to_behavioral": [
        "Okay cool, let's shift gears a bit. I want to hear about some real situations you've been in.",
        "Nice, that covers the technical stuff. Now let's talk about how you actually work day-to-day.",
        "Alright, switching things up — tell me about some experiences you've had.",
    ],
    "behavioral_to_wrapup": [
        "Awesome, I think we've covered a lot of ground here.",
        "Great chatting with you — I've got a good sense of your background now.",
        "Nice, I think that gives me a solid picture of how you work.",
    ]
}

# Empathetic responses when candidate struggles
ENCOURAGEMENT_PHRASES = [
    "No worries, these can be tricky. Let's think through it together.",
    "That's okay, take your time. There's no rush.",
    "Don't stress about it. Let me rephrase that a bit.",
    "Totally fine. Let me give you a different angle on this.",
]

# Graceful skip phrases - when candidate is stuck (human principle #4)
# These should acknowledge their struggle without any judgment
GRACEFUL_SKIP_PHRASES = [
    "No worries at all, that's a tricky one.",
    "Totally fine — not everyone's worked with that.",
    "That's okay, let's not dwell on it.",
    "All good — these can be tough to recall on the spot.",
    "Fair enough, no stress.",
]

# Keywords that indicate the candidate is clearly stuck (triggers graceful skip)
STUCK_INDICATORS = [
    # Explicit "I don't know" variants
    "not sure",
    "don't know",
    "do not know",
    "don't remember",
    "no idea",
    "can't recall",
    "cannot recall",
    "not familiar",
    "haven't worked with",
    "have not worked with",
    "never used",
    "never worked",
    "no experience",
    "no clue",
    "not aware",
    "not familiar with",
    "sorry",
    "dont know",
    "not have",
    "dont have",
    "don't not"
    "have not",
    "did not",
    "am not",
    "can't recollect",
    "forgot",
    "have forgotten"
    

    # Skip/move on requests
    "next question",
    "skip this",
    "move on",
    "pass on this",
    "can we skip",
    "let's skip",
    "skip please",
    
    # Negative/dismissive responses
    "no answer",
    "no approach",
    "no challenges",
    "nothing comes to mind",
    "can't think of",
    "cannot think of",
    "don't have an example",
    "no example",
    
    # Very short dismissive answers
    "bullshit",
    "whatever",
    "i give up",
    "no comment",
]

# Even shorter responses that indicate giving up (check if answer is ONLY this)
MINIMAL_STUCK_RESPONSES = [
    "no",
    "nope",
    "nah",
    "idk",
    "dunno",
    "pass",
    "skip",
    "next",
]

# Confidence-boosting closures for good answers (score >= 7 AND NOT skipping)
CONFIDENCE_CLOSURES = [
    "That's enough to show you understand how it works.",
    "Yeah, that's the key insight right there.",
    "That's exactly what matters in practice.",
    "That's the main thing — you've got it.",
    "That's solid — that's what I was looking for.",
]

# Neutral acknowledgements for low-score or vague answers (never praises weak attempts)
NEUTRAL_ACKNOWLEDGEMENTS = [
    "Okay, noted.",
    "Alright, let's move on.",
    "Got it.",
    "Okay, thanks.",
    "Alright.",
    "Okay, understood.",
]