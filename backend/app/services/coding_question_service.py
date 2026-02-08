import uuid
import json
import re
from typing import Dict, Any, List
from sqlalchemy.orm import Session
from app.services.llm import call_llm

SYSTEM_PROMPT = """You are generating LeetCode-style coding interview questions for a DSA (Data Structures and Algorithms) round.

CRITICAL: You must return ONLY a valid JSON object. No other text before or after.

Rules:
- Start your response with { and end with }
- No explanation text before or after the JSON
- No markdown code blocks or ```json formatting
- No comments in the JSON
- Use proper JSON syntax with double quotes for strings
- Ensure all brackets and braces are properly closed

**Question Guidelines:**

For "Easy" difficulty:
- Focus on: Arrays, Strings, Hash Maps, Two Pointers, Basic Math, Sliding Window
- Examples: Two Sum, Valid Palindrome, Reverse String, Contains Duplicate, Best Time to Buy/Sell Stock
- Should require 1-2 data structures or simple algorithms
- Avoid trivial problems like "add two numbers" or "print hello world"

For "Medium" difficulty:
- Focus on: Binary Search, Trees, Graphs, Dynamic Programming (basic), Backtracking, Stack/Queue
- Examples: Longest Palindromic Substring, Binary Tree Level Order Traversal, Coin Change
- Should require algorithmic thinking and multiple data structures

For "Hard" difficulty:
- Focus on: Advanced DP, Complex Graph Algorithms, Tries, Advanced Tree Problems
- Examples: Merge K Sorted Lists, Word Ladder, Trapping Rain Water

Create a clear, well-structured coding problem with:
- A descriptive title (similar to LeetCode naming)
- Clear problem description with real-world context
- Explicit constraints (array size, value ranges, etc.)
- Example test cases with step-by-step explanations
- Hidden edge case test cases

Required JSON format:
{
  "title": "Problem Title (e.g., Two Sum, Valid Anagram)",
  "description": "Clear problem description with context.\\n\\nConstraints:\\n- 1 <= array.length <= 10^4\\n- -10^9 <= array[i] <= 10^9\\n\\nExample 1:\\nInput: [2,7,11,15], target = 9\\nOutput: [0,1]\\nExplanation: Because nums[0] + nums[1] == 9, we return [0, 1]",
  "function_name": "snake_case_function_name",
  "difficulty": "Easy|Medium|Hard",
  "visible_testcases": [
    {
      "input": "test input (one per line if multiple values)",
      "expected_output": "exact expected output"
    }
  ],
  "hidden_testcases": [
    {
      "input": "edge case input",
      "expected_output": "exact expected output"
    }
  ]
}

Important:
- Make 3 visible test cases: simple example, medium complexity, boundary case
- Make 3 hidden test cases: edge cases (empty input, single element, large values, special chars)
- All inputs should be in stdin format (one value per line, arrays as space-separated values)
- Expected outputs should be exact strings to match
- For array inputs, use format: "5\\n1 2 3 4 5" (first line is size, second line is elements)
- For string inputs, use format: "hello world"

Remember: Return ONLY the JSON object, nothing else."""


def _clean_and_extract_json(text: str) -> dict:
    """
    Robustly extract JSON from text that might contain markdown or other noise.
    
    Args:
        text: Raw text response from LLM
        
    Returns:
        Parsed JSON dictionary
        
    Raises:
        ValueError: If JSON cannot be extracted or parsed
    """
    if not text or not text.strip():
        raise ValueError("Empty response from LLM")
    
    text = text.strip()
    
    # Strategy 1: Remove markdown code blocks
    if "```" in text:
        # Try to extract from code block
        match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", text, re.IGNORECASE)
        if match:
            text = match.group(1).strip()
    
    # Strategy 2: Find JSON object boundaries
    # Look for the first { and last } to extract just the JSON
    first_brace = text.find("{")
    last_brace = text.rfind("}")
    
    if first_brace == -1 or last_brace == -1:
        raise ValueError(f"No JSON object found in response. Response starts with: {text[:100]}")
    
    if first_brace > last_brace:
        raise ValueError("Invalid JSON structure: opening brace after closing brace")
    
    json_text = text[first_brace : last_brace + 1]
    
    # Strategy 3: Clean common issues
    # Remove any trailing commas before closing braces/brackets
    json_text = re.sub(r',(\s*[}\]])', r'\1', json_text)
    
    # Try to parse
    try:
        parsed = json.loads(json_text)
        return parsed
    except json.JSONDecodeError as e:
        # Provide detailed error information
        error_line = json_text.split('\n')[e.lineno - 1] if e.lineno <= len(json_text.split('\n')) else ""
        raise ValueError(
            f"JSON parsing failed at line {e.lineno}, column {e.colno}: {e.msg}\n"
            f"Error context: {error_line}\n"
            f"First 200 chars of JSON: {json_text[:200]}"
        )


def _validate_llm_output(data: dict) -> None:
    """
    Validate that the LLM output contains all required fields with correct types.
    
    Args:
        data: Parsed JSON dictionary from LLM
        
    Raises:
        ValueError: If validation fails
    """
    # Check required fields exist
    required_fields = [
        "title",
        "description",
        "function_name",
        "visible_testcases",
        "hidden_testcases",
    ]
    
    missing_fields = [field for field in required_fields if field not in data]
    if missing_fields:
        raise ValueError(f"Missing required fields: {', '.join(missing_fields)}")
    
    # Validate field types
    if not isinstance(data["title"], str) or not data["title"].strip():
        raise ValueError("'title' must be a non-empty string")
    
    if not isinstance(data["description"], str) or not data["description"].strip():
        raise ValueError("'description' must be a non-empty string")
    
    if not isinstance(data["function_name"], str) or not data["function_name"].strip():
        raise ValueError("'function_name' must be a non-empty string")
    
    # Validate difficulty if present
    if "difficulty" in data:
        valid_difficulties = ["Easy", "Medium", "Hard"]
        if data["difficulty"] not in valid_difficulties:
            raise ValueError(f"'difficulty' must be one of: {', '.join(valid_difficulties)}")
    
    # Validate test cases
    if not isinstance(data["visible_testcases"], list):
        raise ValueError("'visible_testcases' must be a list")
    
    if not isinstance(data["hidden_testcases"], list):
        raise ValueError("'hidden_testcases' must be a list")
    
    if len(data["visible_testcases"]) == 0:
        raise ValueError("'visible_testcases' must contain at least one test case")
    
    if len(data["hidden_testcases"]) == 0:
        raise ValueError("'hidden_testcases' must contain at least one test case")
    
    # Validate test case structure
    for i, testcase in enumerate(data["visible_testcases"]):
        _validate_testcase(testcase, f"visible_testcases[{i}]")
    
    for i, testcase in enumerate(data["hidden_testcases"]):
        _validate_testcase(testcase, f"hidden_testcases[{i}]")


def _validate_testcase(testcase: Any, location: str) -> None:
    """
    Validate a single test case has correct structure.
    
    Args:
        testcase: Test case to validate
        location: String describing location for error messages
        
    Raises:
        ValueError: If test case is invalid
    """
    if not isinstance(testcase, dict):
        raise ValueError(f"{location} must be a dictionary")
    
    required_keys = ["input", "expected_output"]
    missing_keys = [key for key in required_keys if key not in testcase]
    
    if missing_keys:
        raise ValueError(f"{location} missing keys: {', '.join(missing_keys)}")
    
    if not isinstance(testcase["input"], str):
        raise ValueError(f"{location}['input'] must be a string")
    
    if not isinstance(testcase["expected_output"], str):
        raise ValueError(f"{location}['expected_output'] must be a string")


def generate_coding_question(max_retries: int = 3) -> Dict[str, Any]:
    """
    Generate a coding interview question using LLM.
    
    This function:
    1. Calls the LLM with a structured prompt
    2. Extracts and validates the JSON response
    3. Retries on failure (up to max_retries times)
    4. Returns a validated question dictionary
    
    Args:
        max_retries: Maximum number of retry attempts if LLM fails
        
    Returns:
        Dictionary containing the generated question with all required fields
        
    Raises:
        ValueError: If all retry attempts fail or validation fails
    """
    last_error = None
    
    for attempt in range(max_retries):
        try:
            # ---------- CALL LLM ----------
            llm_response = call_llm(
                system_prompt=SYSTEM_PROMPT,
                user_prompt="Generate a coding interview question. Return only valid JSON.",
                high_tokens=True
            )
            
            if not llm_response:
                raise ValueError("LLM returned empty response")
            
            # ---------- EXTRACT JSON ----------
            try:
                data = _clean_and_extract_json(llm_response)
            except ValueError as e:
                raise ValueError(f"Failed to extract valid JSON from LLM response: {str(e)}")
            
            # ---------- VALIDATE ----------
            _validate_llm_output(data)
            
            # ---------- PREPARE QUESTION ----------
            question = {
                "id": str(uuid.uuid4()),
                "title": data["title"].strip(),
                "description": data["description"].strip(),
                "function_name": data["function_name"].strip(),
                "difficulty": data.get("difficulty", "Medium"),
                "visible_testcases": json.dumps(data["visible_testcases"], ensure_ascii=False),
                "hidden_testcases": json.dumps(data["hidden_testcases"], ensure_ascii=False),
            }
            
            # Validate that the stringified JSON is valid
            json.loads(question["visible_testcases"])
            json.loads(question["hidden_testcases"])
            
            return question
            
        except Exception as e:
            last_error = e
            print(f"Attempt {attempt + 1}/{max_retries} failed: {str(e)}")
            
            if attempt < max_retries - 1:
                print("Retrying...")
                continue
            else:
                print("All retry attempts exhausted")
    
    # If we get here, all retries failed
    raise ValueError(
        f"Failed to generate valid coding question after {max_retries} attempts. "
        f"Last error: {str(last_error)}"
    )


# Optional: Add a validation function that can be called separately
def validate_question_structure(question: Dict[str, Any]) -> bool:
    """
    Validate that a question dictionary has the correct structure.
    
    Args:
        question: Question dictionary to validate
        
    Returns:
        True if valid
        
    Raises:
        ValueError: If validation fails with details about what's wrong
    """
    required_keys = [
        "id",
        "title", 
        "description",
        "function_name",
        "difficulty",
        "visible_testcases",
        "hidden_testcases"
    ]
    
    missing = [k for k in required_keys if k not in question]
    if missing:
        raise ValueError(f"Question missing required keys: {', '.join(missing)}")
    
    # Validate that test cases are valid JSON strings
    try:
        visible = json.loads(question["visible_testcases"])
        if not isinstance(visible, list):
            raise ValueError("visible_testcases must be a JSON array")
    except json.JSONDecodeError as e:
        raise ValueError(f"visible_testcases is not valid JSON: {e}")
    
    try:
        hidden = json.loads(question["hidden_testcases"])
        if not isinstance(hidden, list):
            raise ValueError("hidden_testcases must be a JSON array")
    except json.JSONDecodeError as e:
        raise ValueError(f"hidden_testcases is not valid JSON: {e}")
    
    return True


def generate_coding_question_by_difficulty(difficulty: str, max_retries: int = 3) -> Dict[str, Any]:
    """
    Generate a coding interview question with a specific difficulty level.
    
    Args:
        difficulty: "Easy", "Medium", or "Hard"
        max_retries: Maximum number of retry attempts if LLM fails
        
    Returns:
        Dictionary containing the generated question with all required fields
        
    Raises:
        ValueError: If difficulty is invalid or generation fails
    """
    valid_difficulties = ["Easy", "Medium", "Hard"]
    if difficulty not in valid_difficulties:
        raise ValueError(f"difficulty must be one of: {', '.join(valid_difficulties)}")
    
    last_error = None
    
    for attempt in range(max_retries):
        try:
            # Call LLM with difficulty-specific prompt
            llm_response = call_llm(
                system_prompt=SYSTEM_PROMPT,
                user_prompt=f"Generate a {difficulty} difficulty coding interview question. Return only valid JSON.",
                high_tokens=True
            )
            
            if not llm_response:
                raise ValueError("LLM returned empty response")
            
            # Extract and validate JSON
            try:
                data = _clean_and_extract_json(llm_response)
            except ValueError as e:
                raise ValueError(f"Failed to extract valid JSON from LLM response: {str(e)}")
            
            # Validate the output
            _validate_llm_output(data)
            
            # Override difficulty to ensure it matches requested
            data["difficulty"] = difficulty
            
            # Prepare question
            question = {
                "id": str(uuid.uuid4()),
                "title": data["title"].strip(),
                "description": data["description"].strip(),
                "function_name": data["function_name"].strip(),
                "difficulty": difficulty,
                "visible_testcases": json.dumps(data["visible_testcases"], ensure_ascii=False),
                "hidden_testcases": json.dumps(data["hidden_testcases"], ensure_ascii=False),
            }
            
            # Validate that the stringified JSON is valid
            json.loads(question["visible_testcases"])
            json.loads(question["hidden_testcases"])
            
            return question
            
        except Exception as e:
            last_error = e
            print(f"Attempt {attempt + 1}/{max_retries} failed for {difficulty} question: {str(e)}")
            
            if attempt < max_retries - 1:
                print("Retrying...")
                continue
            else:
                print("All retry attempts exhausted")
    
    # If we get here, all retries failed
    raise ValueError(
        f"Failed to generate {difficulty} coding question after {max_retries} attempts. "
        f"Last error: {str(last_error)}"
    )