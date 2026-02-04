# AI Interview Question Generation Flow

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     AI INTERVIEW QUESTION GENERATION                     │
└─────────────────────────────────────────────────────────────────────────┘

                                START
                                  │
                                  ▼
                    ┌─────────────────────────────┐
                    │   Candidate Applies to Job  │
                    └─────────────────────────────┘
                                  │
                                  ▼
                    ┌─────────────────────────────┐
                    │   Resume Shortlisting       │
                    │   Pipeline Runs             │
                    │   (6 stages)                │
                    └─────────────────────────────┘
                                  │
                                  ▼
                    ┌─────────────────────────────┐
                    │   Evaluation Result         │
                    │   - Final Score             │
                    │   - Decision                │
                    │   - Scored Skills           │
                    │   - Project Analysis        │
                    │   - AI Review               │
                    └─────────────────────────────┘
                                  │
                                  ▼
                    ┌─────────────────────────────┐
                    │   Decision =                │
                    │   "ai_interview"?           │
                    └─────────────────────────────┘
                          │              │
                          NO             YES
                          │              │
                          ▼              ▼
                    ┌─────────┐    ┌─────────────────────────────┐
                    │  STOP   │    │  Candidate Eligible         │
                    └─────────┘    │  for AI Interview           │
                                   └─────────────────────────────┘
                                                │
                                                ▼
                                   ┌─────────────────────────────┐
                                   │  POST /ai-interview/        │
                                   │       start/{job_id}        │
                                   └─────────────────────────────┘
                                                │
                                                ▼
                                   ┌─────────────────────────────┐
                                   │  Extract Data:              │
                                   │  • Job (title, skills, etc) │
                                   │  • Resume (structured, text)│
                                   │  • Evaluation Result        │
                                   └─────────────────────────────┘
                                                │
                                                ▼
                                   ┌─────────────────────────────┐
                                   │  Call Question Generator    │
                                   │  generate_interview_        │
                                   │  questions()                │
                                   └─────────────────────────────┘
                                                │
                                                ▼
                                   ┌─────────────────────────────┐
                                   │  Analyze Candidate:         │
                                   │  • Top 8 skills with scores │
                                   │  • Project names            │
                                   │  • Strengths/weaknesses     │
                                   │  • Interview focus areas    │
                                   └─────────────────────────────┘
                                                │
                                                ▼
                                   ┌─────────────────────────────┐
                                   │  Build LLM Prompt:          │
                                   │  • Job requirements         │
                                   │  • Candidate profile        │
                                   │  • Evaluation insights      │
                                   │  • Question guidelines      │
                                   └─────────────────────────────┘
                                                │
                                                ▼
                                   ┌─────────────────────────────┐
                                   │  Call Groq LLM              │
                                   │  (Sonnet 4.5)               │
                                   └─────────────────────────────┘
                                      │              │
                                   Success         Fail
                                      │              │
                                      ▼              ▼
                        ┌────────────────────┐  ┌──────────────┐
                        │  Parse JSON        │  │  Fallback    │
                        │  Response          │  │  Generator   │
                        └────────────────────┘  └──────────────┘
                                      │              │
                                      └──────┬───────┘
                                             ▼
                                   ┌─────────────────────────────┐
                                   │  Validate Questions:        │
                                   │  • 4 technical              │
                                   │  • 2 behavioral             │
                                   │  • Proper format            │
                                   └─────────────────────────────┘
                                                │
                                            Valid?
                                      YES ──────┴────── NO
                                       │                │
                                       ▼                ▼
                            ┌──────────────┐  ┌──────────────┐
                            │  Return      │  │  Use         │
                            │  Questions   │  │  Fallback    │
                            └──────────────┘  └──────────────┘
                                       │                │
                                       └────────┬───────┘
                                                ▼
                                   ┌─────────────────────────────┐
                                   │  API Response:              │
                                   │  {                          │
                                   │    "questions": {...},      │
                                   │    "total_questions": 6,    │
                                   │    "technical": 4,          │
                                   │    "behavioral": 2          │
                                   │  }                          │
                                   └─────────────────────────────┘
                                                │
                                                ▼
                                   ┌─────────────────────────────┐
                                   │  Frontend Displays          │
                                   │  Questions to Candidate     │
                                   └─────────────────────────────┘
                                                │
                                                ▼
                                   ┌─────────────────────────────┐
                                   │  AI Interview Begins        │
                                   │  (Voice/Text Q&A)           │
                                   └─────────────────────────────┘


═══════════════════════════════════════════════════════════════════════════

QUESTION FORMAT

Technical Question:
{
  "What is the difference between X and Y?": {
    "type": "technical",
    "reference_answers": ["Answer 1", "Answer 2"],
    "keywords": ["keyword1", "keyword2", ...],
    "max_marks": 10
  }
}

Behavioral Question:
{
  "Tell me about a time when...": {
    "type": "behavioral",
    "max_marks": 10
  }
}

═══════════════════════════════════════════════════════════════════════════

KEY COMPONENTS

1. interview_question_generator.py
   - Main generation logic
   - LLM prompt engineering
   - Fallback mechanism
   - Validation

2. ai_interview_api.py
   - /ai-interview/start/{job_id} endpoint
   - Data extraction
   - Question generator call
   - Response formatting

3. main.py
   - Router registration
   - API initialization

4. llm.py
   - Groq LLM interface
   - Message handling

═══════════════════════════════════════════════════════════════════════════
