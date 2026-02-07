from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
import json
import uuid
from sqlalchemy.orm import Session

from app.services.piston_service import execute_code
from app.services.coding_question_service import generate_coding_question_by_difficulty
from app.core.deps import get_db
from app.core.auth import create_access_token, get_current_user
from app.models.coding_session_model import CodingSession
from app.models.code_submission_model import CodeSubmission
from app.models.job_application_model import JobApplication

router = APIRouter(prefix="/coding", tags=["Coding"])


# ========== REQUEST/RESPONSE MODELS ==========

class StartSessionRequest(BaseModel):
    job_id: int


class StartSessionResponse(BaseModel):
    session_id: str
    questions: list
    current_question_index: int
    status: str


class ExecuteCodeRequest(BaseModel):
    session_id: str
    code: str
    language: str = "python"
    stdin: str = ""


class SubmitCodeRequest(BaseModel):
    session_id: str
    question_index: int
    code: str
    language: str = "python"


# ========== ENDPOINTS ==========

@router.post("/session/start", response_model=StartSessionResponse)
def start_coding_session(
    request: StartSessionRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Start a new coding session for a candidate.
    Generates 2 questions: 1 Easy and 1 Medium.
    """
    candidate = current_user["user"]
    
    # Find the application
    application = db.query(JobApplication).filter(
        JobApplication.job_id == request.job_id,
        JobApplication.candidate_id == candidate.id
    ).first()
    
    if not application:
        raise HTTPException(status_code=404, detail="Application not found")
    
    # Check if session already exists for this application
    existing_session = db.query(CodingSession).filter(
        CodingSession.application_id == application.id
    ).first()
    
    if existing_session:
        # Return existing session
        questions = json.loads(existing_session.questions) if isinstance(existing_session.questions, str) else existing_session.questions
        return {
            "session_id": existing_session.session_id,
            "questions": questions,
            "current_question_index": existing_session.current_question_index,
            "status": existing_session.status
        }
    
    # Generate 2 questions: 1 Easy, 1 Medium
    try:
        easy_question = generate_coding_question_by_difficulty("Easy")
        medium_question = generate_coding_question_by_difficulty("Medium")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to generate questions: {str(e)}")
    
    # Create session
    session_id = str(uuid.uuid4())
    questions_data = [easy_question, medium_question]
    
    coding_session = CodingSession(
        session_id=session_id,
        job_id=request.job_id,
        candidate_id=candidate.id,
        application_id=application.id,
        questions=json.dumps(questions_data),
        current_question_index=0,
        status="in_progress"
    )
    
    db.add(coding_session)
    db.commit()
    db.refresh(coding_session)
    
    return {
        "session_id": session_id,
        "questions": questions_data,
        "current_question_index": 0,
        "status": "in_progress"
    }


@router.get("/session/{session_id}")
def get_coding_session(
    session_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Get coding session details.
    """
    candidate = current_user["user"]
    
    session = db.query(CodingSession).filter(
        CodingSession.session_id == session_id,
        CodingSession.candidate_id == candidate.id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Parse questions if stored as string
    questions = json.loads(session.questions) if isinstance(session.questions, str) else session.questions
    
    # Get existing submissions
    submissions = db.query(CodeSubmission).filter(
        CodeSubmission.coding_session_id == session.id
    ).all()
    
    submission_data = [
        {
            "question_index": sub.question_index,
            "code": sub.candidate_code,
            "test_results": json.loads(sub.test_results) if isinstance(sub.test_results, str) else sub.test_results,
            "submitted_at": sub.submitted_at.isoformat() if sub.submitted_at else None
        }
        for sub in submissions
    ]
    
    return {
        "session_id": session.session_id,
        "questions": questions,
        "current_question_index": session.current_question_index,
        "status": session.status,
        "submissions": submission_data,
        "created_at": session.created_at.isoformat() if session.created_at else None
    }


@router.post("/execute")
def execute_code_endpoint(
    request: ExecuteCodeRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Execute code against visible test cases (unlimited runs).
    """
    candidate = current_user["user"]
    
    # Verify session belongs to candidate
    session = db.query(CodingSession).filter(
        CodingSession.session_id == request.session_id,
        CodingSession.candidate_id == candidate.id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Execute code with provided stdin
    result = execute_code(
        source_code=request.code,
        language=request.language,
        stdin=request.stdin
    )
    
    return result


@router.post("/submit")
def submit_code_endpoint(
    request: SubmitCodeRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Submit code for a question (once per question).
    Runs against all test cases and stores submission.
    """
    candidate = current_user["user"]
    
    # Verify session
    session = db.query(CodingSession).filter(
        CodingSession.session_id == request.session_id,
        CodingSession.candidate_id == candidate.id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Check if already submitted for this question
    existing_submission = db.query(CodeSubmission).filter(
        CodeSubmission.coding_session_id == session.id,
        CodeSubmission.question_index == request.question_index
    ).first()
    
    if existing_submission:
        raise HTTPException(status_code=400, detail="Already submitted for this question")
    
    # Parse questions
    questions = json.loads(session.questions) if isinstance(session.questions, str) else session.questions
    
    if request.question_index >= len(questions):
        raise HTTPException(status_code=400, detail="Invalid question index")
    
    question = questions[request.question_index]
    
    # Parse test cases
    visible_testcases = json.loads(question["visible_testcases"]) if isinstance(question["visible_testcases"], str) else question["visible_testcases"]
    hidden_testcases = json.loads(question["hidden_testcases"]) if isinstance(question["hidden_testcases"], str) else question["hidden_testcases"]
    
    # Run against all test cases
    visible_results = []
    hidden_results = []
    passed = 0
    failed = 0
    
    for i, test in enumerate(visible_testcases):
        result = execute_code(
            source_code=request.code,
            language=request.language,
            stdin=test["input"]
        )
        
        expected = test["expected_output"].strip()
        actual = (result.get("stdout") or "").strip()
        is_passed = actual == expected and not result.get("stderr")
        
        if is_passed:
            passed += 1
        else:
            failed += 1
        
        visible_results.append({
            "test_number": i + 1,
            "input": test["input"],
            "expected_output": expected,
            "actual_output": actual,
            "stderr": result.get("stderr"),
            "passed": is_passed
        })
    
    for i, test in enumerate(hidden_testcases):
        result = execute_code(
            source_code=request.code,
            language=request.language,
            stdin=test["input"]
        )
        
        expected = test["expected_output"].strip()
        actual = (result.get("stdout") or "").strip()
        is_passed = actual == expected and not result.get("stderr")
        
        if is_passed:
            passed += 1
        else:
            failed += 1
        
        hidden_results.append({
            "test_number": i + 1,
            "passed": is_passed
        })
    
    # Store submission
    test_results_data = {
        "visible": visible_results,
        "hidden": hidden_results,
        "passed": passed,
        "failed": failed,
        "total": passed + failed
    }
    
    submission = CodeSubmission(
        coding_session_id=session.id,
        question_id=question["id"],
        question_index=request.question_index,
        candidate_code=request.code,
        language=request.language,
        test_results=json.dumps(test_results_data),
        passed_count=passed,
        failed_count=failed
    )
    
    db.add(submission)
    
    # Update session progress
    if request.question_index == session.current_question_index:
        session.current_question_index += 1
        
        # Mark as completed if all questions done
        if session.current_question_index >= len(questions):
            session.status = "completed"
            from sqlalchemy.sql import func
            session.completed_at = func.now()
    
    db.commit()
    
    return {
        "success": True,
        "test_results": test_results_data,
        "next_question_index": session.current_question_index,
        "session_status": session.status
    }
