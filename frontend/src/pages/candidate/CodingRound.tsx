import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Editor from "@monaco-editor/react";
import { Play, Send, CheckCircle, XCircle, Loader2, ArrowRight } from "lucide-react";
import {
  startCodingSession,
  getCodingSession,
  executeCode,
  submitCode,
  CodingSession,
  CodingQuestion,
  CodeExecutionResult,
  CodeSubmissionResult,
} from "@/api";
import { useToast } from "@/hooks/use-toast";

export default function CodingRound() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [session, setSession] = useState<CodingSession | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<CodingQuestion | null>(null);
  const [code, setCode] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [executing, setExecuting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [executionResult, setExecutionResult] = useState<any>(null);
  const [testResults, setTestResults] = useState<any>(null);
  const [language, setLanguage] = useState<string>("python");

  // Supported languages by Piston API
  const supportedLanguages = [
    { value: "python", label: "Python", extension: "py" },
    { value: "javascript", label: "JavaScript", extension: "js" },
    { value: "java", label: "Java", extension: "java" },
    { value: "cpp", label: "C++", extension: "cpp" },
    { value: "c", label: "C", extension: "c" },
    { value: "typescript", label: "TypeScript", extension: "ts" },
    { value: "go", label: "Go", extension: "go" },
    { value: "rust", label: "Rust", extension: "rs" },
  ];

  // Generate language-specific code template
  const getCodeTemplate = (lang: string, functionName: string) => {
    const templates: Record<string, string> = {
      python: `# Write your solution here
def ${functionName}():
    # TODO: Implement your solution
    pass

# Read input from stdin
# Process the input
# Print the output
`,
      javascript: `// Write your solution here
function ${functionName}() {
    // TODO: Implement your solution
}

// Read input from stdin
const readline = require('readline');
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

// Process the input
// Print the output using console.log()
`,
      java: `import java.util.*;

public class Solution {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        
        // Read input from stdin
        // TODO: Implement your solution
        
        // Print the output
        scanner.close();
    }
}
`,
      cpp: `#include <iostream>
#include <vector>
#include <string>
using namespace std;

int main() {
    // Read input from stdin
    // TODO: Implement your solution
    
    // Print the output
    return 0;
}
`,
      c: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main() {
    // Read input from stdin
    // TODO: Implement your solution
    
    // Print the output
    return 0;
}
`,
      typescript: `// Write your solution here
function ${functionName}(): void {
    // TODO: Implement your solution
}

// Read input from stdin
const readline = require('readline');
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

// Process the input
// Print the output using console.log()
`,
      go: `package main

import (
    "fmt"
    "bufio"
    "os"
)

func main() {
    scanner := bufio.NewScanner(os.Stdin)
    
    // Read input from stdin
    // TODO: Implement your solution
    
    // Print the output
}
`,
      rust: `use std::io;

fn main() {
    // Read input from stdin
    let mut input = String::new();
    io::stdin().read_line(&mut input).unwrap();
    
    // TODO: Implement your solution
    
    // Print the output
    println!("{}", result);
}
`
    };

    return templates[lang] || templates.python;
  };

  useEffect(() => {
    const initSession = async () => {
      try {
        const sessionData = await startCodingSession(Number(jobId));
        setSession(sessionData);
        
        // Set current question
        const question = sessionData.questions[sessionData.current_question_index];
        setCurrentQuestion(question);
        
        // Set initial code template based on language
        const template = getCodeTemplate(language, question.function_name);
        setCode(template);
      } catch (error: any) {
        toast({
          title: "Failed to start coding session",
          description: error.response?.data?.detail || "Please try again later.",
          variant: "destructive",
        });
        navigate("/candidate");
      } finally {
        setLoading(false);
      }
    };

    initSession();
  }, [jobId, navigate, toast]);

  // Update code template when language changes
  useEffect(() => {
    if (currentQuestion) {
      const template = getCodeTemplate(language, currentQuestion.function_name);
      setCode(template);
    }
  }, [language]);

  const handleRunCode = async () => {
    if (!currentQuestion || !session) return;

    setExecuting(true);
    setExecutionResult(null);

    try {
      // Parse visible test cases
      const visibleTestcases = typeof currentQuestion.visible_testcases === "string"
        ? JSON.parse(currentQuestion.visible_testcases)
        : currentQuestion.visible_testcases;

      // Run against ALL visible test cases
      const results = [];
      for (let i = 0; i < visibleTestcases.length; i++) {
        const testCase = visibleTestcases[i];
        const result = await executeCode(session.session_id, code, language, testCase.input);
        
        results.push({
          test_number: i + 1,
          input: testCase.input,
          expected_output: testCase.expected_output,
          actual_output: result.stdout?.trim() || "",
          stderr: result.stderr,
          passed: result.stdout?.trim() === testCase.expected_output.trim() && !result.stderr,
        });
      }
      
      // Set combined results
      setExecutionResult({
        test_results: results,
        all_passed: results.every(r => r.passed),
      } as any);
    } catch (error: any) {
      toast({
        title: "Execution failed",
        description: error.response?.data?.detail || "An error occurred",
        variant: "destructive",
      });
    } finally {
      setExecuting(false);
    }
  };

  const handleSubmit = async () => {
    if (!session || currentQuestion === null) return;

    setSubmitting(true);

    try {
      const result: CodeSubmissionResult = await submitCode(
        session.session_id,
        session.current_question_index,
        code,
        language
      );

      setTestResults(result.test_results);

      toast({
        title: "Code submitted successfully!",
        description: `Passed ${result.test_results.passed}/${result.test_results.total} test cases`,
        variant: result.test_results.passed === result.test_results.total ? "default" : "destructive",
      });

      // Move to next question or complete session
      if (result.session_status === "completed") {
        setTimeout(() => {
          toast({
            title: "Coding round completed!",
            description: "You've submitted all questions.",
          });
          navigate("/candidate");
        }, 2000);
      } else {
        // Load next question
        setTimeout(() => {
          const nextQuestion = session.questions[result.next_question_index];
          setCurrentQuestion(nextQuestion);
          setSession({ ...session, current_question_index: result.next_question_index });
          
          const template = getCodeTemplate(language, nextQuestion.function_name);
          setCode(template);
          setExecutionResult(null);
          setTestResults(null);
        }, 2000);
      }
    } catch (error: any) {
      toast({
        title: "Submission failed",
        description: error.response?.data?.detail || "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-main flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
      </div>
    );
  }

  if (!session || !currentQuestion) {
    return (
      <div className="min-h-screen bg-gradient-main flex items-center justify-center">
        <p className="text-white">No coding session found.</p>
      </div>
    );
  }

  const visibleTestcases = typeof currentQuestion.visible_testcases === "string"
    ? JSON.parse(currentQuestion.visible_testcases)
    : currentQuestion.visible_testcases;

  return (
    <div className="min-h-screen bg-gradient-main">
      {/* Header */}
      <header className="bg-black/20 backdrop-blur-xl border-b border-white/20 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <h1 className="text-2xl font-bold text-white">DSA Coding Round</h1>
          <div className="flex items-center gap-4">
            <span className="text-white/70">
              Question {session.current_question_index + 1} / {session.questions.length}
            </span>
            <span className={`px-3 py-1 rounded-full text-sm font-medium ${
              currentQuestion.difficulty === "Easy" 
                ? "bg-emerald-100 text-emerald-700"
                : "bg-yellow-100 text-yellow-700"
            }`}>
              {currentQuestion.difficulty}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-2 gap-6">
          {/* Left: Question */}
          <div className="glass-card p-6 overflow-y-auto" style={{ maxHeight: "calc(100vh - 200px)" }}>
            <h2 className="text-2xl font-bold text-card-foreground mb-4">{currentQuestion.title}</h2>
            <div className="prose prose-sm text-muted-foreground whitespace-pre-wrap mb-6">
              {currentQuestion.description}
            </div>

            <h3 className="text-lg font-semibold text-card-foreground mb-3">Visible Test Cases</h3>
            {visibleTestcases.map((test: any, idx: number) => (
              <div key={idx} className="bg-gray-50 rounded-lg p-4 mb-3 border border-gray-200">
                <p className="text-sm font-medium text-gray-700 mb-1">Test Case {idx + 1}</p>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="font-medium text-gray-600">Input:</p>
                    <pre className="bg-white p-2 rounded border mt-1 text-gray-800">{test.input}</pre>
                  </div>
                  <div>
                    <p className="font-medium text-gray-600">Expected Output:</p>
                    <pre className="bg-white p-2 rounded border mt-1 text-gray-800">{test.expected_output}</pre>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Right: Editor */}
          <div className="flex flex-col gap-4">
            <div className="glass-card p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-4">
                  <h3 className="text-lg font-semibold text-card-foreground">Code Editor</h3>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="px-3 py-1 bg-gray-100 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-200 transition-colors"
                  >
                    {supportedLanguages.map((lang) => (
                      <option key={lang.value} value={lang.value}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handleRunCode}
                    disabled={executing}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
                  >
                    {executing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                    Run Code
                  </button>
                  <button
                    onClick={handleSubmit}
                    disabled={submitting || testResults !== null}
                    className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : testResults !== null ? (
                      <CheckCircle className="w-4 h-4" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    {testResults !== null ? "Submitted" : "Submit"}
                  </button>
                </div>
              </div>
              
              <Editor
                height="400px"
                defaultLanguage={language}
                language={language}
                value={code}
                onChange={(value) => setCode(value || "")}
                theme="vs-dark"
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  lineNumbers: "on",
                  scrollBeyondLastLine: false,
                }}
              />
            </div>

            {/* Execution Result */}
            {executionResult && executionResult.test_results && (
              <div className="glass-card p-4">
                <h3 className="text-lg font-semibold text-card-foreground mb-3">
                  Execution Results {executionResult.all_passed && <span className="text-emerald-600">✓ All Passed</span>}
                </h3>
                <div className="space-y-2">
                  {executionResult.test_results.map((result: any, idx: number) => (
                    <div
                      key={idx}
                      className={`border rounded-lg p-3 ${
                        result.passed ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        {result.passed ? (
                          <CheckCircle className="w-4 h-4 text-green-600" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-600" />
                        )}
                        <span className={`font-medium ${result.passed ? "text-green-700" : "text-red-700"}`}>
                          Test Case {result.test_number}
                        </span>
                      </div>
                      <div className="text-sm space-y-1">
                        <p className="text-gray-700">Input: <code className="bg-white px-1 rounded">{result.input}</code></p>
                        <p className="text-gray-700">Expected: <code className="bg-white px-1 rounded">{result.expected_output}</code></p>
                        <p className="text-gray-700">Got: <code className="bg-white px-1 rounded">{result.actual_output}</code></p>
                        {result.stderr && (
                          <p className="text-red-600">Error: {result.stderr}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Test Results */}
            {testResults && (
              <div className="glass-card p-4">
                <h3 className="text-lg font-semibold text-card-foreground mb-3">Test Results</h3>
                <div className="mb-3">
                  <p className="text-lg font-bold text-card-foreground">
                    Passed: {testResults.passed} / {testResults.total}
                  </p>
                </div>
                <div className="space-y-2">
                  {testResults.visible.map((result: any, idx: number) => (
                    <div
                      key={idx}
                      className={`border rounded-lg p-3 ${
                        result.passed ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        {result.passed ? (
                          <CheckCircle className="w-4 h-4 text-green-600" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-600" />
                        )}
                        <span className={`font-medium ${result.passed ? "text-green-700" : "text-red-700"}`}>
                          Test Case {result.test_number}
                        </span>
                      </div>
                      {!result.passed && (
                        <div className="text-sm space-y-1">
                          <p className="text-gray-700">Expected: {result.expected_output}</p>
                          <p className="text-gray-700">Got: {result.actual_output}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
