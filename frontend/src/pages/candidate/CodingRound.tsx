import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Editor from "@monaco-editor/react";
import { Play, Send, CheckCircle, XCircle, Loader2, ArrowRight, Mic, MicOff, Volume2 } from "lucide-react";
import {
  startCodingSession,
  getCodingSession,
  executeCode,
  submitCode,
  startCodeReviewInterview,
  submitCodeReviewAnswer,
  textToSpeech,
  CodingSession,
  CodingQuestion,
  CodeExecutionResult,
  CodeSubmissionResult,
  CodeReviewStartResponse,
  CodeReviewAnswerResponse,
} from "@/api";
import { useToast } from "@/hooks/use-toast";

type AIInterviewPhase = "idle" | "starting" | "listening" | "processing" | "speaking" | "complete";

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

  // AI Code Review Interview State
  const [aiInterviewPhase, setAIInterviewPhase] = useState<AIInterviewPhase>("idle");
  const [currentSubmissionId, setCurrentSubmissionId] = useState<number | null>(null);
  const [aiTranscript, setAITranscript] = useState<Array<{speaker: "ai" | "candidate", text: string}>>([]);
  const [isListening, setIsListening] = useState(false);
  const [currentTranscript, setCurrentTranscript] = useState("");
  
  // Refs for STT
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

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

  // STT: Start listening via Deepgram
  const startListening = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const socket = new WebSocket(
        `wss://api.deepgram.com/v1/listen?encoding=linear16&sample_rate=16000&channels=1`,
        ["token", import.meta.env.VITE_DEEPGRAM_API_KEY || ""]
      );

      socketRef.current = socket;

      socket.onopen = () => {
        const mediaRecorder = new MediaRecorder(stream, {
          mimeType: "audio/webm",
        });
        mediaRecorderRef.current = mediaRecorder;

        mediaRecorder.addEventListener("dataavailable", (event) => {
          if (event.data.size > 0 && socket.readyState === WebSocket.OPEN) {
            socket.send(event.data);
          }
        });

        mediaRecorder.start(250);
        setIsListening(true);
      };

      socket.onmessage = (message) => {
        const received = JSON.parse(message.data);
        const transcript = received.channel?.alternatives?.[0]?.transcript;
        if (transcript) {
          setCurrentTranscript(prev => prev + " " + transcript);
        }
      };

      socket.onerror = (error) => {
        console.error("WebSocket error:", error);
        stopListening();
      };
    } catch (error) {
      console.error("Failed to start listening:", error);
      toast({
        title: "Microphone Error",
        description: "Could not access microphone",
        variant: "destructive",
      });
    }
  }, [toast]);

  const stopListening = useCallback(() => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsListening(false);
  }, []);

  const handleSubmitAnswer = useCallback(async () => {
    if (!currentSubmissionId || !currentTranscript.trim()) return;

    stopListening();
    setAIInterviewPhase("processing");

    // Add candidate's answer to transcript
    setAITranscript(prev => [...prev, { speaker: "candidate", text: currentTranscript }]);

    try {
      const response = await submitCodeReviewAnswer(currentSubmissionId, currentTranscript);
      
      // Add AI's response to transcript
      setAITranscript(prev => [...prev, { speaker: "ai", text: response.speech_text }]);
      
      // Play AI's speech
      setAIInterviewPhase("speaking");
      const audioBlob = await textToSpeech(response.speech_text);
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      audioRef.current = audio;
      
      audio.onended = () => {
        if (response.interview_complete) {
          setAIInterviewPhase("complete");
          // Move to next question after a delay
          setTimeout(() => {
            handleNextQuestion();
          }, 2000);
        } else {
          setAIInterviewPhase("idle");
        }
      };
      
      audio.play();
      setCurrentTranscript("");
    } catch (error: any) {
      console.error("Failed to submit answer:", error);
      setAIInterviewPhase("idle");
      toast({
        title: "Failed to submit answer",
        description: error.response?.data?.detail || "Please try again",
        variant: "destructive",
      });
    }
  }, [currentSubmissionId, currentTranscript, stopListening, toast]);

  const handleNextQuestion = () => {
    if (!session) return;
    
    const nextIndex = session.current_question_index;
    if (nextIndex >= session.questions.length) {
      toast({
        title: "Coding round completed!",
        description: "You've submitted all questions.",
      });
      navigate("/candidate");
      return;
    }

    const nextQuestion = session.questions[nextIndex];
    setCurrentQuestion(nextQuestion);
    setSession({ ...session, current_question_index: nextIndex });
    
    const template = getCodeTemplate(language, nextQuestion.function_name);
    setCode(template);
    setExecutionResult(null);
    setTestResults(null);
    setAIInterviewPhase("idle");
    setCurrentSubmissionId(null);
    setAITranscript([]);
  };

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
      const result: any = await submitCode(
        session.session_id,
        session.current_question_index,
        code,
        language
      );

      setTestResults(result.test_results);
      setCurrentSubmissionId(result.submission_id);

      toast({
        title: "Code submitted successfully!",
        description: `Passed ${result.test_results.passed}/${result.test_results.total} test cases`,
        variant: result.test_results.passed === result.test_results.total ? "default" : "destructive",
      });

      // Start AI code review interview
      setAIInterviewPhase("starting");
      
      try {
        const aiResponse = await startCodeReviewInterview(result.submission_id);
        
        // Add AI's first question to transcript
        setAITranscript([{ speaker: "ai", text: aiResponse.speech_text }]);
        
        // Play AI's speech
        setAIInterviewPhase("speaking");
        const audioBlob = await textToSpeech(aiResponse.speech_text);
        const audioUrl = URL.createObjectURL(audioBlob);
        const audio = new Audio(audioUrl);
        audioRef.current = audio;
        
        audio.onended = () => {
          setAIInterviewPhase("idle");
        };
        
        audio.play();
      } catch (aiError: any) {
        console.error("Failed to start AI interview:", aiError);
        toast({
          title: "AI Interview Error",
          description: "Proceeding to next question",
          variant: "destructive",
        });
        handleNextQuestion();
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

        {/* AI Code Review Interview Modal */}
        {(aiInterviewPhase === "starting" || aiInterviewPhase === "speaking" || aiInterviewPhase === "listening" || aiInterviewPhase === "processing" || aiInterviewPhase === "complete") && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="glass-card p-8 max-w-2xl w-full mx-4">
              <div className="text-center mb-6">
                <div className="w-24 h-24 mx-auto mb-4 relative">
                  <img
                    src="/ai_orb.png"
                    alt="AI Interviewer"
                    className={`w-full h-full object-contain ${
                      aiInterviewPhase === "speaking" ? "animate-pulse" : ""
                    }`}
                  />
                  {aiInterviewPhase === "speaking" && (
                    <div className="absolute inset-0 bg-emerald-400/20 rounded-full animate-ping" />
                  )}
                </div>
                <h2 className="text-2xl font-bold text-card-foreground mb-2">
                  AI Code Review
                </h2>
                <p className="text-sm text-muted-foreground">
                  {aiInterviewPhase === "starting" && "Analyzing your code..."}
                  {aiInterviewPhase === "speaking" && "AI is speaking..."}
                  {aiInterviewPhase === "listening" && "Listening to your answer..."}
                  {aiInterviewPhase === "processing" && "Processing your response..."}
                  {aiInterviewPhase === "complete" && "Interview complete! Moving to next question..."}
                  {!["starting", "speaking", "listening", "processing", "complete"].includes(aiInterviewPhase) && "Ready for your answer"}
                </p>
              </div>

              {/* Transcript */}
              <div className="bg-gray-50 rounded-lg p-4 mb-6 max-h-64 overflow-y-auto space-y-3">
                {aiTranscript.map((entry, idx) => (
                  <div
                    key={idx}
                    className={`flex ${entry.speaker === "ai" ? "justify-start" : "justify-end"}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-lg px-4 py-2 ${
                        entry.speaker === "ai"
                          ? "bg-blue-100 text-blue-900"
                          : "bg-emerald-100 text-emerald-900"
                      }`}
                    >
                      <p className="text-xs font-semibold mb-1">
                        {entry.speaker === "ai" ? "AI Interviewer" : "You"}
                      </p>
                      <p className="text-sm">{entry.text}</p>
                    </div>
                  </div>
                ))}
                {isListening && currentTranscript && (
                  <div className="flex justify-end">
                    <div className="max-w-[80%] rounded-lg px-4 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <p className="text-xs font-semibold mb-1">You (speaking...)</p>
                      <p className="text-sm italic">{currentTranscript}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Controls */}
              {!["starting", "speaking", "listening", "processing", "complete"].includes(aiInterviewPhase) && (
                <div className="flex gap-4 justify-center">
                  <button
                    onClick={isListening ? stopListening : startListening}
                    disabled={aiInterviewPhase === "speaking" || aiInterviewPhase === "processing"}
                    className={`flex items-center gap-2 px-6 py-3 rounded-lg font-medium transition-all ${
                      isListening
                        ? "bg-red-600 hover:bg-red-700 text-white"
                        : "bg-emerald-600 hover:bg-emerald-700 text-white"
                    } disabled:opacity-50`}
                  >
                    {isListening ? (
                      <>
                        <MicOff className="w-5 h-5" />
                        Stop Speaking
                      </>
                    ) : (
                      <>
                        <Mic className="w-5 h-5" />
                        Start Speaking
                      </>
                    )}
                  </button>
                  {isListening && currentTranscript && (
                    <button
                      onClick={handleSubmitAnswer}
                      className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
                    >
                      <Send className="w-5 h-5" />
                      Submit Answer
                    </button>
                  )}
                </div>
              )}

              {aiInterviewPhase === "complete" && (
                <div className="text-center">
                  <CheckCircle className="w-12 h-12 text-emerald-600 mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">Great job! Moving to the next question...</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
