# AI Interview Question Generator

## Overview

The AI Interview Question Generator creates personalized technical and behavioral interview questions based on:
- Job requirements (skills, role level, interview domains)
- Candidate's resume and demonstrated skills
- Resume evaluation results from the shortlisting pipeline

## Features

- **4 Technical Questions**: Tailored to candidate's skill level and demonstrated abilities
- **2 Behavioral Questions**: Focus on problem-solving, teamwork, and work experience
- **Smart Question Selection**: 
  - Strong skills → deeper, application-level questions
  - Weak/unproven skills → foundational verification questions
  - References candidate's actual projects when possible
- **Fallback Mechanism**: Generates basic questions if LLM fails
- **Validation**: Ensures proper question format and counts

## Question Format

### Technical Questions
```json
{
  "QUESTION_TEXT": {
    "type": "technical",
    "reference_answers": [
      "First valid answer approach",
      "Second valid answer approach"
    ],
    "keywords": ["keyword1", "keyword2", "keyword3", ...],
    "max_marks": 10
  }
}
```

### Behavioral Questions
```json
{
  "QUESTION_TEXT": {
    "type": "behavioral",
    "max_marks": 10
  }
}
```

## Usage

### In Code

```python
from app.services.interview_question_generator import generate_interview_questions

# Prepare data
job_data = {
    "title": "Junior Python Developer",
    "role_level": "entry",
    "core_skills": ["Python", "JavaScript", "Git"],
    "optional_skills": ["React", "Docker"],
    "interview_domains": ["backend", "API design"],
}

resume_data = {
    "resume_structured": {...},
    "resume_summary": "...",
    "resume_text": "...",
}

evaluation_result = {
    "final_score": 0.65,
    "decision": "ai_interview",
    "stages": {...}
}

# Generate questions
questions = generate_interview_questions(
    job=job_data,
    resume=resume_data,
    evaluation_result=evaluation_result
)
```

### API Endpoint

**POST** `/ai-interview/start/{job_id}`

Generates interview questions for a candidate who has been selected for AI interview.

**Response:**
```json
{
  "message": "Interview questions generated successfully",
  "candidate_id": 123,
  "job_id": 456,
  "candidate_name": "John Doe",
  "candidate_email": "john@example.com",
  "questions": {
    "What is the difference between...": {
      "type": "technical",
      "reference_answers": [...],
      "keywords": [...],
      "max_marks": 10
    },
    "Tell me about a time when...": {
      "type": "behavioral",
      "max_marks": 10
    }
  },
  "total_questions": 6,
  "technical_questions": 4,
  "behavioral_questions": 2
}
```

## Files

- **`app/services/interview_question_generator.py`**: Main question generator service
- **`app/api/ai_interview_api.py`**: API endpoints for AI interview
- **`app/main.py`**: Router registration
- **`test_question_generator.py`**: Test suite

## Testing

Run the test suite:

```bash
cd backend
python test_question_generator.py
```

The test suite includes:
1. **Fallback Question Generator Test**: Tests basic question generation without LLM
2. **Question Validation Test**: Validates question format and structure
3. **Full Generation Test**: Tests LLM-based question generation (requires `GROQ_API_KEY`)

## Question Generation Strategy

### Role-Level Adaptation

The generator adapts question difficulty based on role level:

- **Intern/Entry**: Focus on demonstrating understanding and project applications
- **Mid-Level**: Expect professional experience and deeper technical knowledge
- **Senior**: Probe architecture, design decisions, and leadership experience

### Skill-Based Customization

- **High-Scored Skills** (0.7+): Ask advanced application questions
- **Medium-Scored Skills** (0.4-0.7): Ask practical usage questions  
- **Low-Scored/Unproven Skills**: Ask foundational verification questions
- **Missing Core Skills**: Create questions to probe if they have basic awareness

### Project Integration

Questions reference candidate's actual projects:
- "In your Todo App project, how did you handle state management?"
- "Your Weather API uses REST - can you explain your authentication approach?"

## Validation Rules

Questions are validated to ensure:
1. Exactly 4 technical + 2 behavioral = 6 total questions
2. Technical questions have `reference_answers` and `keywords`
3. Behavioral questions do NOT have `reference_answers` or `keywords`
4. All questions have `type` and `max_marks` fields
5. All questions have `max_marks: 10`

## Error Handling

1. **LLM Failure**: Falls back to generating basic skill-based questions
2. **Invalid Response**: Falls back if LLM returns malformed JSON
3. **Wrong Counts**: Falls back if question counts are incorrect (< 3 technical or < 1 behavioral)

## Dependencies

- `app.services.llm`: LLM interface using Groq
- Job, Resume, and Evaluation models from shortlisting pipeline

## Example Output

```json
{
  "Can you explain how you implemented the REST API in your Weather API project?": {
    "type": "technical",
    "reference_answers": [
      "I used Flask to create RESTful endpoints with proper HTTP methods (GET, POST, PUT, DELETE)",
      "I implemented REST principles with stateless communication and resource-based URLs"
    ],
    "keywords": ["REST", "API", "HTTP", "endpoints", "Flask", "stateless", "resources", "methods"],
    "max_marks": 10
  },
  "What is the difference between a list and a tuple in Python?": {
    "type": "technical",
    "reference_answers": [
      "Lists are mutable and can be modified, while tuples are immutable",
      "Lists use square brackets [], tuples use parentheses ()"
    ],
    "keywords": ["mutable", "immutable", "list", "tuple", "brackets", "modify", "change"],
    "max_marks": 10
  },
  "Tell me about a challenging technical problem you faced in one of your projects.": {
    "type": "behavioral",
    "max_marks": 10
  },
  "How do you approach learning a new technology or framework?": {
    "type": "behavioral",
    "max_marks": 10
  }
}
```

## Future Enhancements

- [ ] Support for multiple difficulty levels per skill
- [ ] Dynamic question count based on interview length
- [ ] Question pool caching to avoid regeneration
- [ ] Multi-language support for international candidates
- [ ] Domain-specific question templates (web dev, data science, mobile, etc.)
