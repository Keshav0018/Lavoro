# Human-like interviewer phrases - Enhanced for natural conversation

INTRO_WARMUP = (
    "Alright, let's ease into this. "
    "First of all, Introduce yourself."
)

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

# More natural question transitions
QUESTION_LEADIN_INITIAL = "Alright, so let's dive in. {question}"
QUESTION_LEADIN_NEXT = "{ack} Let's shift gears a bit. {question}"

# Alternative question lead-ins for variety
QUESTION_TRANSITIONS = [
    "{ack} Here's another one for you: {question}",
    "{ack} Moving on—{question}",
    "{ack} Let me ask you this: {question}",
    "{ack} Okay, next question. {question}",
    "{ack} Alright, so {question}",
    "{ack} I'm curious about this: {question}",
]

# More conversational hints
HINT_TEXTS = [
    "Hmm, let me give you a nudge here. Think about the fundamental concept at play—"
    "how would this work in a real-world scenario you might encounter?",
    
    "Here's a hint: try breaking it down into smaller pieces. "
    "What's the core principle, and how does it apply practically?",
    
    "Let me help you out a bit. Consider what happens under the hood—"
    "what's the mechanism that makes this work?",
    
    "I'll give you a little direction: think about the trade-offs involved. "
    "Why might you choose one approach over another?",
]

# More empathetic clarification prompts
CLARIFICATION_TEXTS = [
    "Okay, I'm with you so far. Could you elaborate a bit more on that? "
    "I'd love to hear your reasoning in a bit more detail.",
    
    "Interesting. Can you walk me through your thinking there? "
    "I want to make sure I'm understanding your approach correctly.",
    
    "That's a start. Could you dig a little deeper into that? "
    "Maybe explain the 'why' behind your answer?",
    
    "Right, I follow the basics. Can you expand on that a bit? "
    "What's the thought process that led you there?",
    
    "Okay, I see where you're going. Help me understand the details—"
    "can you flesh that out a little more?",
]

# Round transition phrases
ROUND_TRANSITIONS = {
    "technical_to_behavioral": [
        "Alright, great work on the technical stuff. Let's switch gears and talk about some real-world scenarios you've faced.",
        "Nice job with those technical questions. Now I'd like to hear about how you handle different situations at work.",
        "Okay, we've covered the technical side pretty well. Let's move into some behavioral questions—I want to learn more about how you work.",
    ],
    "behavioral_to_wrapup": [
        "Excellent. I think we've covered a lot of ground here.",
        "Great, I really appreciate all your insights today.",
        "Wonderful. I think that gives me a good sense of your experience and approach.",
    ]
}

# Empathetic responses when candidate struggles
ENCOURAGEMENT_PHRASES = [
    "No worries, these can be tricky. Let's think through it together.",
    "That's okay, take your time. There's no rush.",
    "Don't stress about it. Let me rephrase that a bit.",
    "Totally fine. Let me give you a different angle on this.",
]
