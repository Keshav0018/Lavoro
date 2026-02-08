from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
import json
import uuid
from sqlalchemy.orm import Session

from app.services.piston_service import execute_code
from app.services.coding_question_service import generate_coding_question_by_difficulty
from app.services.ai_interview.coding_interview_agent import create_code_review_state, process_code_review_event
from app.core.deps import get_db
from app.core.auth import create_access_token, get_current_user
from app.models.coding_session_model import CodingSession
from app.models.code_submission_model import CodeSubmission
from app.models.job_application_model import JobApplication
from app.models.interview_events_model import InterviewEvent
from app.models.interview_security_report_model import InterviewSecurityReport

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


class CodeReviewAnswerRequest(BaseModel):
    submission_id: int
    answer: str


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
        "submission_id": submission.id,
        "test_results": test_results_data,
        "next_question_index": session.current_question_index,
        "session_status": session.status
    }


# ========== AI CODE REVIEW INTERVIEW==========

@router.post("/interview/start")
def start_code_review_interview(
    submission_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Start AI code review interview after submission.
    Returns first question from conversational agent.
    """
    candidate = current_user["user"]
    
    # Get submission
    submission = db.query(CodeSubmission).join(CodingSession).filter(
        CodeSubmission.id == submission_id,
        CodingSession.candidate_id == candidate.id
    ).first()
    
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")
    
    if submission.ai_interview_status == "completed":
        raise HTTPException(status_code=400, detail="Interview already completed")
    
    # Get session and question details
    session = db.query(CodingSession).filter(
        CodingSession.id == submission.coding_session_id
    ).first()
    
    questions = json.loads(session.questions) if isinstance(session.questions, str) else session.questions
    question = questions[submission.question_index]
    test_results = json.loads(submission.test_results) if isinstance(submission.test_results, str) else submission.test_results
    
    # Determine if this is the last question
    is_last_question = submission.question_index >= len(questions) - 1
    
    # Create initial state
    state = create_code_review_state(
        submission_id=submission.id,
        candidate_id=candidate.id,
        question_title=question.get("title", "Coding Problem"),
        question_description=question.get("description", ""),
        submitted_code=submission.candidate_code,
        language=submission.language,
        test_results=test_results,
        is_last_question=is_last_question,
    )
    
    # Process first event (analyze code)
    result = process_code_review_event(state, answer=None)
    
    # Check if interview is complete on first call (template/no code case)
    interview_complete = result.get("interview_complete", False)
    coding_round_complete = False
    next_question_index = submission.question_index + 1
    
    if interview_complete:
        # Mark submission as completed immediately
        submission.ai_interview_status = "completed"
        submission.ai_evaluation = result.get("evaluation")
        
        # Check if this was the last question
        if is_last_question:
            coding_round_complete = True
            session.status = "completed"
            from sqlalchemy.sql import func
            session.completed_at = func.now()
            
            # Update JobApplication coding_round_status
            application = db.query(JobApplication).filter(
                JobApplication.id == session.application_id
            ).first()
            if application:
                application.coding_round_status = "completed"
        else:
            # Move session to next question
            session.current_question_index = submission.question_index + 1
            next_question_index = session.current_question_index
    
    # Update submission with initial state
    submission.ai_interview_state = result["state"]
    if not interview_complete:
        submission.ai_interview_status = "in_progress"
    submission.ai_responses = []
    
    db.commit()
    
    return {
        "submission_id": submission.id,
        "interview_id": result["state"]["interview_id"],
        "speech_text": result["speech_text"],
        "next_action": result["next_action"],
        # Fields for auto-progression (template/no code case)
        "interview_complete": interview_complete,
        "next_question_index": next_question_index,
        "coding_round_complete": coding_round_complete,
    }


@router.post("/interview/answer")
def submit_code_review_answer(
    request: CodeReviewAnswerRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Submit voice answer to AI code review question.
    Returns AI's response (next question, clarification, or completion).
    """
    candidate = current_user["user"]
    
    # Get submission with session
    submission = db.query(CodeSubmission).join(CodingSession).filter(
        CodeSubmission.id == request.submission_id,
        CodingSession.candidate_id == candidate.id
    ).first()
    
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")
    
    if submission.ai_interview_status == "completed":
        raise HTTPException(status_code=400, detail="Interview already completed")
    
    if not submission.ai_interview_state:
        raise HTTPException(status_code=400, detail="Interview not started")
    
    # Get the coding session
    session = db.query(CodingSession).filter(
        CodingSession.id == submission.coding_session_id
    ).first()
    
    # Restore state
    state = submission.ai_interview_state
    
    # Process answer
    result = process_code_review_event(state, answer=request.answer)
    
    # Store response if evaluation exists
    if result.get("evaluation"):
        responses = submission.ai_responses or []
        responses.append({
            "question": state.get("current_question"),
            "answer": request.answer,
            "evaluation": result["evaluation"],
            "timestamp": str(json.loads(json.dumps({"time": str(uuid.uuid4())})))
        })
        submission.ai_responses = responses
        print(submission.ai_responses)
    
    # Update state
    submission.ai_interview_state = result["state"]
    
    # Initialize response fields
    coding_round_complete = False
    next_question_index = session.current_question_index
    session_status = session.status
    
    # Mark completed if done
    if result["interview_complete"]:
        submission.ai_interview_status = "completed"
        submission.ai_evaluation = result["evaluation"]
        
        # Parse questions to check if this was the last one
        questions = json.loads(session.questions) if isinstance(session.questions, str) else session.questions
        
        # Check if this is the last question (index 1 for 2-question session)
        if submission.question_index >= len(questions) - 1:
            # This was the last question - coding round is complete
            coding_round_complete = True
            session.status = "completed"
            session_status = "completed"
            from sqlalchemy.sql import func
            session.completed_at = func.now()
            
            # Update JobApplication coding_round_status
            application = db.query(JobApplication).filter(
                JobApplication.id == session.application_id
            ).first()
            if application:
                application.coding_round_status = "completed"
        else:
            # Move to next question
            session.current_question_index = submission.question_index + 1
            next_question_index = session.current_question_index
    
    db.commit()
    
    return {
        "submission_id": submission.id,
        "speech_text": result["speech_text"],
        "next_action": result["next_action"],
        "interview_complete": result["interview_complete"],
        "evaluation": result["evaluation"] if result["interview_complete"] else None,
        # New fields for auto-progression
        "next_question_index": next_question_index,
        "session_status": session_status,
        "coding_round_complete": coding_round_complete,
    }


@router.get("/interview/status/{submission_id}")
def get_code_review_status(
    submission_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Get current AI code review interview status and transcript.
    """
    candidate = current_user["user"]
    
    submission = db.query(CodeSubmission).join(CodingSession).filter(
        CodeSubmission.id == submission_id,
        CodingSession.candidate_id == candidate.id
    ).first()
    
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")
    
    return {
        "submission_id": submission.id,
        "status": submission.ai_interview_status,
        "responses": submission.ai_responses or [],
        "evaluation": submission.ai_evaluation,
        "interview_id": submission.ai_interview_state.get("interview_id") if submission.ai_interview_state else None,
    }


@router.post("/session/{session_id}/end")
def end_coding_session(
    session_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Explicitly end a coding session.
    Updates session and application status.
    Generates a coding report for recruiter review.
    """
    print(f"END_CODING_SESSION CALLED - session_id: {session_id}")
    candidate = current_user["user"]
    print(f"Candidate: {candidate.name} (ID: {candidate.id})")
    
    session = db.query(CodingSession).filter(
        CodingSession.session_id == session_id,
        CodingSession.candidate_id == candidate.id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # if session.status == "completed":
    #     return {
    #         "message": "Session already completed",
    #         "session_id": session_id,
    #         "status": session.status,
    #     }
    
    # Mark session as completed
    session.status = "completed"
    from sqlalchemy.sql import func
    session.completed_at = func.now()
    
    # Update JobApplication coding_round_status
    application = db.query(JobApplication).filter(
        JobApplication.id == session.application_id
    ).first()
    if application:
        application.coding_round_status = "completed"
    
    # Get submissions
    submissions = db.query(CodeSubmission).filter(
        CodeSubmission.coding_session_id == session.id
    ).all()
    
    questions = json.loads(session.questions) if isinstance(session.questions, str) else session.questions
    
    db.commit()
    
    # ── Generate security report ───────────────────────────────────────────
    try:
        duration_ms = 0
        if session.started_at and session.completed_at:
            duration_ms = (session.completed_at - session.started_at).total_seconds() * 1000
        analyze_coding_security(db, session_id, duration_ms)
    except Exception as e:
        import logging
        logging.getLogger(__name__).error(f"Failed to generate security report: {e}")
    
    # ── Generate coding report ─────────────────────────────────────────────
    try:
        from app.services.coding_report_generator import generate_coding_report
        from app.models.coding_result_model import CodingResult
        from app.models.job_model import Job
        
        # Get job details
        job = db.query(Job).filter(Job.id == session.job_id).first()
        
        # Prepare submissions data
        submissions_data = []
        for sub in submissions:
            submissions_data.append({
                "question_index": sub.question_index,
                "candidate_code": sub.candidate_code,
                "language": sub.language,
                "test_results": json.loads(sub.test_results) if isinstance(sub.test_results, str) else sub.test_results,
                "ai_interview_status": sub.ai_interview_status,
                "ai_evaluation": sub.ai_evaluation,
                "ai_responses": sub.ai_responses,
            })
        
        # Generate report
        report = generate_coding_report(
            session_id=session.session_id,
            candidate_name=candidate.name,
            candidate_email=candidate.email,
            job_title=job.title if job else "Unknown",
            submissions=submissions_data,
            questions=questions,
            session_started_at=session.started_at,
        )
        print(report)
        # Save report to database
        coding_result = CodingResult(
            session_id=session.session_id,
            candidate_id=candidate.id,
            job_id=session.job_id,
            application_id=session.application_id,
            candidate_name=candidate.name,
            candidate_email=candidate.email,
            job_title=job.title if job else "Unknown",
            total_score=report["total_score"],
            max_score=report["max_score"],
            percentage=report["percentage"],
            performance_level=report["performance_level"],
            easy_score=report["easy_score"],
            easy_passed=report["easy_passed"],
            easy_total=report["easy_total"],
            medium_score=report["medium_score"],
            medium_passed=report["medium_passed"],
            medium_total=report["medium_total"],
            question_evaluations=report["question_evaluations"],
            overall_strengths=report["overall_strengths"],
            areas_for_improvement=report["areas_for_improvement"],
            technical_skills_demonstrated=report["technical_skills_demonstrated"],
            code_quality_assessment=report["code_quality_assessment"],
            hiring_recommendation=report["hiring_recommendation"],
            executive_summary=report["executive_summary"],
            session_started_at=session.started_at,
        )
        
        db.add(coding_result)
        db.commit()
        
    except Exception as e:
        # Log error but don't fail the endpoint
        import logging
        logging.getLogger(__name__).error(f"Failed to generate coding report: {e}")
    
    return {
        "message": "Coding session completed successfully",
        "session_id": session_id,
        "status": "completed",
        "questions_answered": len(submissions),
        "total_questions": len(questions),
    }


# ═══════════════════════════════════════════════════════════════════════════════
# CODING ROUND SECURITY ANALYSIS
# ═══════════════════════════════════════════════════════════════════════════════

def analyze_coding_security(db, session_id: str, coding_duration_ms: float):
    """
    Analyze security/proctoring events for a coding session.
    Processes copy/paste, tab switches, face detection, and other events.
    Saves to InterviewSecurityReport using session_id as interview_id.
    """
    if coding_duration_ms <= 0:
        coding_duration_ms = 1  # Avoid division by zero

    # Query events for this coding session (using session_id as interview_id)
    events = db.query(InterviewEvent).filter(
        InterviewEvent.interview_id == session_id
    ).order_by(InterviewEvent.timestamp).all()

    # ─────────────────────────────────────────────────────────────────────────
    # METRICS INITIALIZATION
    # ─────────────────────────────────────────────────────────────────────────
    looking_away_ms = 0
    no_face_ms = 0
    tab_hidden_ms = 0

    tab_switch_count = 0
    multiple_faces_count = 0
    fullscreen_exit_count = 0
    
    # Copy/paste tracking (new for coding rounds)
    copy_count = 0
    paste_count = 0
    cut_count = 0

    timeline = []

    # ─────────────────────────────────────────────────────────────────────────
    # EVENT PROCESSING
    # ─────────────────────────────────────────────────────────────────────────
    for event in events:
        timeline.append({
            "timestamp": event.timestamp,
            "event_type": event.event_type,
            "risk_added": event.risk_added,
            "image_url": event.image_path or ""
        })

        if event.event_type == "looking_away":
            looking_away_ms += 3500

        elif event.event_type == "no_face":
            no_face_ms += 1500

        elif event.event_type == "tab_switch":
            tab_switch_count += 1
            tab_hidden_ms += 2000

        elif event.event_type == "multiple_faces":
            multiple_faces_count += 1

        elif event.event_type == "fullscreen_exit":
            fullscreen_exit_count += 1
            
        # Copy/paste events for coding round
        elif event.event_type == "copy_attempt":
            copy_count += 1
            
        elif event.event_type == "paste_attempt":
            paste_count += 1
            
        elif event.event_type == "cut_attempt":
            cut_count += 1

    # ─────────────────────────────────────────────────────────────────────────
    # NORMALIZED RATIOS
    # ─────────────────────────────────────────────────────────────────────────
    looking_away_ratio = looking_away_ms / coding_duration_ms
    no_face_ratio = no_face_ms / coding_duration_ms
    tab_hidden_ratio = tab_hidden_ms / coding_duration_ms

    # Saturation
    looking_away_ratio = min(looking_away_ratio, 0.25)

    # ─────────────────────────────────────────────────────────────────────────
    # VISUAL RISK
    # ─────────────────────────────────────────────────────────────────────────
    visual_risk = (
        looking_away_ratio * 0.4 +
        no_face_ratio * 0.3 +
        multiple_faces_count * 0.1
    )
    visual_risk = min(visual_risk, 0.35)

    # ─────────────────────────────────────────────────────────────────────────
    # BROWSER RISK
    # ─────────────────────────────────────────────────────────────────────────
    browser_risk = (
        tab_hidden_ratio * 0.6 +
        tab_switch_count * 0.05 +
        fullscreen_exit_count * 0.08
    )

    # Pattern amplification
    if tab_switch_count >= 5:
        browser_risk *= 1.4
    elif tab_switch_count >= 3:
        browser_risk *= 1.25

    # Time-based escalation
    if tab_hidden_ratio > 0.05:
        browser_risk *= 1.2

    browser_risk = min(browser_risk, 0.50)

    # ─────────────────────────────────────────────────────────────────────────
    # COPY/PASTE RISK (specific to coding rounds)
    # ─────────────────────────────────────────────────────────────────────────
    copy_paste_risk = (
        copy_count * 0.02 +
        paste_count * 0.03 +
        cut_count * 0.01
    )
    
    # Pattern amplification for frequent paste
    if paste_count >= 5:
        copy_paste_risk *= 1.4
    elif paste_count >= 3:
        copy_paste_risk *= 1.2
    
    copy_paste_risk = min(copy_paste_risk, 0.30)

    # ─────────────────────────────────────────────────────────────────────────
    # TOTAL RISK
    # ─────────────────────────────────────────────────────────────────────────
    total_risk = (visual_risk * 0.35) + (browser_risk * 0.40) + (copy_paste_risk * 0.25)
    total_risk = min(total_risk, 1)

    security_score = round((1 - total_risk) * 100, 2)

    # ─────────────────────────────────────────────────────────────────────────
    # RISK LEVEL
    # ─────────────────────────────────────────────────────────────────────────
    if security_score < 40:
        risk_level = "HIGH_RISK"
    elif security_score < 60:
        risk_level = "SUSPICIOUS"
    elif security_score < 80:
        risk_level = "MILD"
    else:
        risk_level = "SECURE"

    # ─────────────────────────────────────────────────────────────────────────
    # STORE RESULT
    # ─────────────────────────────────────────────────────────────────────────
    report = InterviewSecurityReport(
        interview_id=session_id,  # Using session_id as interview_id
        security_score=security_score,
        risk_level=risk_level,

        looking_away_percent=round(looking_away_ratio * 100, 2),
        no_face_percent=round(no_face_ratio * 100, 2),
        tab_hidden_percent=round(tab_hidden_ratio * 100, 2),

        tab_switch_count=tab_switch_count,
        multiple_faces_count=multiple_faces_count,
        fullscreen_exit_count=fullscreen_exit_count,

        timeline=timeline
    )

    db.add(report)
    db.commit()

    return report
