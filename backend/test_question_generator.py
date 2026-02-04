"""
Test script for interview question generator

This script tests the question generation functionality with sample data.
"""

import sys
import os
import json

# Add backend to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))

from app.services.interview_question_generator import (
    generate_interview_questions,
    validate_questions,
    generate_fallback_questions
)


# Sample test data
sample_job = {
    "title": "Junior Python Developer",
    "role_level": "entry",
    "core_skills": ["Python", "JavaScript", "Git", "REST APIs"],
    "optional_skills": ["React", "Docker", "PostgreSQL"],
    "interview_domains": ["backend development", "API design", "problem solving"],
    "description": "Junior developer position requiring Python and web development skills"
}

sample_resume = {
    "resume_structured": {
        "name": "John Doe",
        "skills": ["Python", "JavaScript", "React", "Git", "HTML", "CSS"],
        "projects": [
            {"name": "Todo App", "description": "Full-stack todo application with React and Flask"},
            {"name": "Weather API", "description": "RESTful API for weather data"},
        ]
    },
    "resume_summary": "Entry-level developer with experience in Python, JavaScript, and React. Built several web applications including a todo app and weather API.",
    "resume_text": "John Doe - Software Developer...",
}

sample_evaluation = {
    "final_score": 0.65,
    "decision": "ai_interview",
    "stages": {
        "skill_scorer": {
            "scored_skills": [
                {"skill": "Python", "adjusted_score": 0.85, "evidence_tier": "project", "is_core": True},
                {"skill": "JavaScript", "adjusted_score": 0.75, "evidence_tier": "project", "is_core": True},
                {"skill": "Git", "adjusted_score": 0.50, "evidence_tier": "skills_only", "is_core": True},
                {"skill": "REST APIs", "adjusted_score": 0.70, "evidence_tier": "project", "is_core": True},
                {"skill": "React", "adjusted_score": 0.80, "evidence_tier": "project", "is_core": False},
            ],
            "core_skills_found": 4,
            "total_core_skills_required": 4,
            "core_skills_missing": []
        },
        "project_interpreter": {
            "interpreted_projects": [
                {
                    "name": "Todo App",
                    "domain": "web_fullstack",
                    "inferred_tech_stack": ["Python", "Flask", "React", "JavaScript"],
                    "confidence": 0.85
                },
                {
                    "name": "Weather API",
                    "domain": "web_backend",
                    "inferred_tech_stack": ["Python", "REST API"],
                    "confidence": 0.80
                }
            ]
        },
        "ai_reviewer": {
            "strengths": [
                {"point": "Strong Python skills", "detail": "Demonstrated through multiple projects"},
                {"point": "Full-stack experience", "detail": "Built projects with both frontend and backend"}
            ],
            "weaknesses": [
                {"point": "Limited Git evidence", "detail": "Git is listed but not demonstrated in projects"}
            ],
            "interview_focus_areas": ["API design patterns", "Git workflow", "React state management"]
        }
    }
}


def test_fallback_questions():
    """Test the fallback question generator."""
    print("\n" + "="*80)
    print("TEST 1: Fallback Question Generator")
    print("="*80)
    
    top_skills = [
        {"skill": "Python", "score": 0.85, "tier": "project", "is_core": True},
        {"skill": "JavaScript", "score": 0.75, "tier": "project", "is_core": True},
    ]
    projects = ["Todo App", "Weather API"]
    
    questions = generate_fallback_questions(sample_job, top_skills, projects)
    
    print(f"\nGenerated {len(questions)} questions")
    print(json.dumps(questions, indent=2))
    
    # Validate
    is_valid = validate_questions(questions)
    print(f"\n✓ Questions are valid: {is_valid}")
    
    return questions


def test_full_generation():
    """Test the full question generation with LLM."""
    print("\n" + "="*80)
    print("TEST 2: Full Question Generation (with LLM)")
    print("="*80)
    
    print("\nGenerating questions (this may take a moment)...")
    
    try:
        questions = generate_interview_questions(
            job=sample_job,
            resume=sample_resume,
            evaluation_result=sample_evaluation
        )
        
        print(f"\n✓ Generated {len(questions)} questions")
        
        # Count types
        technical = sum(1 for q in questions.values() if q.get("type") == "technical")
        behavioral = sum(1 for q in questions.values() if q.get("type") == "behavioral")
        
        print(f"  - Technical: {technical}")
        print(f"  - Behavioral: {behavioral}")
        
        # Validate
        is_valid = validate_questions(questions)
        print(f"\n✓ Questions are valid: {is_valid}")
        
        # Print questions
        print("\n" + "-"*80)
        print("GENERATED QUESTIONS:")
        print("-"*80)
        
        for i, (question_text, data) in enumerate(questions.items(), 1):
            print(f"\n{i}. {question_text}")
            print(f"   Type: {data.get('type')}")
            print(f"   Max Marks: {data.get('max_marks')}")
            
            if data.get('type') == 'technical':
                print(f"   Reference Answers: {len(data.get('reference_answers', []))}")
                print(f"   Keywords: {', '.join(data.get('keywords', [])[:5])}...")
        
        return questions
        
    except Exception as e:
        print(f"\n✗ Error: {e}")
        import traceback
        traceback.print_exc()
        return None


def test_validation():
    """Test question validation."""
    print("\n" + "="*80)
    print("TEST 3: Question Validation")
    print("="*80)
    
    # Valid question set
    valid_questions = {
        "What is Python?": {
            "type": "technical",
            "reference_answers": ["Python is a programming language"],
            "keywords": ["python", "language", "programming"],
            "max_marks": 10
        },
        "What is JavaScript?": {
            "type": "technical",
            "reference_answers": ["JavaScript is a scripting language"],
            "keywords": ["javascript", "scripting"],
            "max_marks": 10
        },
        "Tell me about a challenge": {
            "type": "behavioral",
            "max_marks": 10
        }
    }
    
    print("\nTesting valid questions...")
    is_valid = validate_questions(valid_questions)
    print(f"✓ Valid questions passed: {is_valid}")
    
    # Invalid question set (missing keywords)
    invalid_questions = {
        "What is Python?": {
            "type": "technical",
            "reference_answers": ["Python is a programming language"],
            # Missing keywords
            "max_marks": 10
        }
    }
    
    print("\nTesting invalid questions (missing keywords)...")
    is_valid = validate_questions(invalid_questions)
    print(f"✓ Invalid questions rejected: {not is_valid}")
    
    # Invalid question set (wrong counts)
    invalid_questions2 = {
        "Tell me about a challenge": {
            "type": "behavioral",
            "max_marks": 10
        }
    }
    
    print("\nTesting invalid questions (only 1 behavioral, no technical)...")
    is_valid = validate_questions(invalid_questions2)
    print(f"✓ Invalid questions rejected: {not is_valid}")


if __name__ == "__main__":
    print("="*80)
    print("INTERVIEW QUESTION GENERATOR - TEST SUITE")
    print("="*80)
    
    # Test 1: Fallback
    test_fallback_questions()
    
    # Test 2: Validation
    test_validation()
    
    # Test 3: Full generation (requires GROQ_API_KEY)
    print("\n" + "="*80)
    print("NOTE: Full generation test requires GROQ_API_KEY environment variable")
    print("="*80)
    
    if os.getenv("GROQ_API_KEY"):
        test_full_generation()
    else:
        print("\n⚠ Skipping full generation test (no GROQ_API_KEY found)")
    
    print("\n" + "="*80)
    print("TESTS COMPLETE")
    print("="*80)
