import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Editor from "@monaco-editor/react";
import { Play, Send, CheckCircle, XCircle, Loader2, ArrowRight, Mic, MicOff, Volume2, Video, VideoOff, AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import {
  startCodingSession,
  getCodingSession,
  executeCode,
  submitCode,
  startCodeReviewInterview,
  submitCodeReviewAnswer,
  textToSpeech,
  endCodingSession,
  CodingSession,
  CodingQuestion,
  CodeExecutionResult,
  CodeSubmissionResult,
  CodeReviewStartResponse,
  CodeReviewAnswerResponse,
  API_BASE_URL,
} from "@/api";
import { useToast } from "@/hooks/use-toast";
import { FaceDetector, FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

type CodingPhase = "device-test" | "coding";
type AIInterviewPhase = "idle" | "starting" | "listening" | "processing" | "speaking" | "complete";

// ═══════════════════════════════════════════════════════════════════════════════
// DEVICE TEST COMPONENT (Mic + Camera)
// ═══════════════════════════════════════════════════════════════════════════════

interface DeviceTestProps {
  onComplete: () => void;
}

function DeviceTest({ onComplete }: DeviceTestProps) {
  const [micPermission, setMicPermission] = useState<"pending" | "granted" | "denied">("pending");
  const [videoPermission, setVideoPermission] = useState<"pending" | "granted" | "denied">("pending");
  const [micLevel, setMicLevel] = useState(0);
  const [isTestingMic, setIsTestingMic] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationRef = useRef<number | null>(null);

  const requestPermissions = async () => {
    try {
      // Request video
      const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
      setVideoPermission("granted");
      if (videoRef.current) {
        videoRef.current.srcObject = videoStream;
        videoRef.current.play().catch(console.error);
      }
      streamRef.current = videoStream;

      // Request audio
      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicPermission("granted");

      // Setup audio analyzer for mic level
      audioContextRef.current = new AudioContext();
      const source = audioContextRef.current.createMediaStreamSource(audioStream);
      analyserRef.current = audioContextRef.current.createAnalyser();
      analyserRef.current.fftSize = 256;
      source.connect(analyserRef.current);

      // Combine streams
      audioStream.getAudioTracks().forEach(track => {
        streamRef.current?.addTrack(track);
      });

    } catch (err) {
      console.error("Permission error:", err);
      if ((err as Error).name === "NotAllowedError") {
        setMicPermission("denied");
        setVideoPermission("denied");
      }
    }
  };

  const testMicrophone = () => {
    if (isTestingMic) {
      setIsTestingMic(false);
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      setMicLevel(0);
      return;
    }
    setIsTestingMic(true);
  };

  useEffect(() => {
    if (isTestingMic && analyserRef.current) {
      const checkLevel = () => {
        if (analyserRef.current) {
          const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
          analyserRef.current.getByteFrequencyData(dataArray);
          const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
          setMicLevel(Math.min(100, average * 2));
        }
        if (isTestingMic) {
          animationRef.current = requestAnimationFrame(checkLevel);
        }
      };
      checkLevel();
    }

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [isTestingMic]);

  useEffect(() => {
    requestPermissions();

    return () => {
      streamRef.current?.getTracks().forEach(track => track.stop());
      audioContextRef.current?.close();
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, []);

  const canProceed = micPermission === "granted" && videoPermission === "granted";

  return (
    <div className="min-h-screen bg-gradient-main flex items-center justify-center p-6">
      <div className="glass-card max-w-2xl w-full p-8">
        <h1 className="text-2xl font-bold text-card-foreground mb-2 text-center">
          Device Setup - Coding Round
        </h1>
        <p className="text-muted-foreground text-center mb-8">
          Let's make sure your camera and microphone are working properly for the code review interview
        </p>

        <div className="grid md:grid-cols-2 gap-6 mb-8">
          {/* Video Preview */}
          <div className="space-y-4">
            <div className="aspect-video bg-black/20 rounded-xl overflow-hidden relative">
              {videoPermission === "granted" ? (
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover mirror"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center">
                  <VideoOff className="w-12 h-12 text-muted-foreground" />
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              {videoPermission === "granted" ? (
                <CheckCircle2 className="w-5 h-5 text-teal-500" />
              ) : videoPermission === "denied" ? (
                <AlertCircle className="w-5 h-5 text-red-500" />
              ) : (
                <Loader2 className="w-5 h-5 text-muted-foreground animate-spin" />
              )}
              <span className="text-sm text-card-foreground">
                {videoPermission === "granted" ? "Camera connected" :
                  videoPermission === "denied" ? "Camera access denied" : "Checking camera..."}
              </span>
            </div>
          </div>

          {/* Microphone Test */}
          <div className="space-y-4">
            <div className="aspect-video bg-black/10 rounded-xl flex flex-col items-center justify-center p-6">
              <div className={`w-20 h-20 rounded-full flex items-center justify-center mb-4 transition-all ${isTestingMic ? "bg-teal-500/20 animate-pulse" : "bg-muted/50"
                }`}>
                {micPermission === "granted" ? (
                  <Mic className={`w-10 h-10 ${isTestingMic ? "text-teal-500" : "text-muted-foreground"}`} />
                ) : (
                  <MicOff className="w-10 h-10 text-muted-foreground" />
                )}
              </div>

              <div className="w-full h-3 bg-muted/30 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-teal-400 to-teal-600 rounded-full transition-all duration-100"
                  style={{ width: `${micLevel}%` }}
                />
              </div>

              {micPermission === "granted" && (
                <button
                  onClick={testMicrophone}
                  className={`mt-4 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${isTestingMic
                    ? "bg-red-500/10 text-red-600 hover:bg-red-500/20"
                    : "bg-teal-500/10 text-teal-600 hover:bg-teal-500/20"
                    }`}
                >
                  {isTestingMic ? "Stop Test" : "Test Microphone"}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {micPermission === "granted" ? (
                <CheckCircle2 className="w-5 h-5 text-teal-500" />
              ) : micPermission === "denied" ? (
                <AlertCircle className="w-5 h-5 text-red-500" />
              ) : (
                <Loader2 className="w-5 h-5 text-muted-foreground animate-spin" />
              )}
              <span className="text-sm text-card-foreground">
                {micPermission === "granted" ? "Microphone connected" :
                  micPermission === "denied" ? "Microphone access denied" : "Checking microphone..."}
              </span>
            </div>
          </div>
        </div>

        {(micPermission === "denied" || videoPermission === "denied") && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 mb-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-red-600 font-medium">Permission Required</p>
                <p className="text-red-500/80 text-sm mt-1">
                  Please allow access to your camera and microphone in your browser settings, then refresh this page.
                </p>
              </div>
            </div>
          </div>
        )}

        <button
          onClick={onComplete}
          disabled={!canProceed}
          className={`w-full py-4 rounded-xl font-semibold text-lg flex items-center justify-center gap-2 transition-all ${canProceed
            ? "bg-teal-500 text-white hover:bg-teal-600 shadow-lg shadow-teal-500/25"
            : "bg-muted text-muted-foreground cursor-not-allowed"
            }`}
        >
          Start Coding Round
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

export default function CodingRound() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  // Phase: device-test -> coding
  const [codingPhase, setCodingPhase] = useState<CodingPhase>("device-test");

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
  const [aiTranscript, setAITranscript] = useState<Array<{ speaker: "ai" | "candidate", text: string }>>([]);
  const [isListening, setIsListening] = useState(false);
  const [currentTranscript, setCurrentTranscript] = useState("");

  // Refs for STT
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const codingVideoRef = useRef<HTMLVideoElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // ═══════════════════════════════════════════════════════════════════════════════
  // PROCTORING REFS
  // ═══════════════════════════════════════════════════════════════════════════════

  // Auto-scroll transcript to bottom
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [aiTranscript, currentTranscript]);

  // Tab/Window visibility refs
  const tabHiddenStartRef = useRef<number | null>(null);
  const tabSwitchCountRef = useRef(0);
  const totalHiddenTimeRef = useRef(0);
  const windowBlurCountRef = useRef(0);
  const lastBlurTimeRef = useRef<number | null>(null);
  const wasFullscreenRef = useRef(false);

  // Face detection refs
  const faceDetectorRef = useRef<FaceDetector | null>(null);
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const faceDetectionIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastEventSentRef = useRef<number>(0);
  const lookingAwayStartRef = useRef<number | null>(null);
  const isLookingAwayActiveRef = useRef(false);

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

  // Initialize camera for video preview (only in coding phase)
  useEffect(() => {
    // Only initialize camera when we're in the coding phase
    if (codingPhase !== "coding") return;

    const initCamera = async () => {
      try {
        console.log("🎥 Initializing camera for coding round...");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false // Audio handled separately by STT
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(console.error);
          console.log("🎥 Camera stream attached to video element");
        }
        streamRef.current = stream;
      } catch (error) {
        console.error("Failed to access camera:", error);
      }
    };

    initCamera();

    return () => {
      // Clean up camera stream on phase change or unmount
      if (streamRef.current) {
        const tracks = streamRef.current.getTracks();
        tracks.forEach(track => track.stop());
        streamRef.current = null;
        console.log("🎥 Camera stream cleaned up");
      }
    };
  }, [codingPhase]);

  // ═══════════════════════════════════════════════════════════════════════════════
  // PROCTORING: Initialize Face Detection (MediaPipe)
  // ═══════════════════════════════════════════════════════════════════════════════
  useEffect(() => {
    if (!session) return;

    const initFaceDetection = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        );

        faceDetectorRef.current = await FaceDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          minDetectionConfidence: 0.6,
        });

        faceLandmarkerRef.current = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numFaces: 1,
        });

        console.log("🔍 Face detection initialized for coding round");
      } catch (err) {
        console.error("Failed to initialize face detection:", err);
      }
    };

    initFaceDetection();

    return () => {
      if (faceDetectionIntervalRef.current) {
        clearInterval(faceDetectionIntervalRef.current);
      }
      faceDetectorRef.current?.close();
      faceLandmarkerRef.current?.close();
    };
  }, [session]);

  // ═══════════════════════════════════════════════════════════════════════════════
  // PROCTORING EVENTS: Tab Switch, Window Blur/Focus, Fullscreen Exit
  // ═══════════════════════════════════════════════════════════════════════════════
  useEffect(() => {
    if (!session) return;

    const TAB_HIDDEN_THRESHOLD_MS = 2000;

    const sendProctoringEvent = async (
      eventType: string,
      riskLevel: "high" | "medium" | "low" | "none",
      metadata: Record<string, unknown>,
      imageBlob?: Blob | null
    ) => {
      const riskMap = { high: "0.15", medium: "0.08", low: "0.05", none: "0" };

      try {
        const formData = new FormData();
        formData.append("interview_id", session.session_id);
        formData.append("event_type", eventType);
        formData.append("timestamp", (Date.now() / 1000).toString());
        formData.append("risk_added", riskMap[riskLevel]);
        formData.append("metadata", JSON.stringify(metadata));

        if (imageBlob) {
          formData.append("image", imageBlob, `${eventType}_${Date.now()}.jpg`);
        }

        const response = await fetch(`${API_BASE_URL}/interview/event`, {
          method: "POST",
          body: formData,
          headers: {
            "Authorization": `Bearer ${localStorage.getItem("token")}`,
          },
        });

        if (!response.ok) {
          console.error(`Failed to send ${eventType} event:`, await response.text());
        } else {
          console.log(`📤 [CODING] Proctoring event sent: ${eventType}`);
        }
      } catch (err) {
        console.error(`Error sending ${eventType} event:`, err);
      }
    };

    let tabHiddenCheckInterval: NodeJS.Timeout | null = null;

    const handleVisibilityChange = () => {
      const now = Date.now();

      if (document.hidden) {
        tabHiddenStartRef.current = now;

        tabHiddenCheckInterval = setInterval(() => {
          if (document.hidden && tabHiddenStartRef.current) {
            const hiddenDuration = Date.now() - tabHiddenStartRef.current;

            if (hiddenDuration >= TAB_HIDDEN_THRESHOLD_MS) {
              tabSwitchCountRef.current += 1;
              console.log(`🚨 [CODING] TAB_SWITCH detected!`);

              sendProctoringEvent("tab_switch", "high", {
                switch_count: tabSwitchCountRef.current,
                hidden_duration_ms: hiddenDuration,
              });

              if (tabHiddenCheckInterval) {
                clearInterval(tabHiddenCheckInterval);
                tabHiddenCheckInterval = null;
              }
            }
          }
        }, 500);
      } else {
        if (tabHiddenStartRef.current) {
          const hiddenDuration = now - tabHiddenStartRef.current;
          totalHiddenTimeRef.current += hiddenDuration;
          tabHiddenStartRef.current = null;
        }

        if (tabHiddenCheckInterval) {
          clearInterval(tabHiddenCheckInterval);
          tabHiddenCheckInterval = null;
        }
      }
    };

    const handleWindowBlur = () => {
      windowBlurCountRef.current += 1;
      lastBlurTimeRef.current = Date.now();
      console.log(`⚠️ [CODING] WINDOW_BLUR detected!`);

      sendProctoringEvent("window_blur", "medium", {
        blur_count: windowBlurCountRef.current,
      });
    };

    const handleFullscreenChange = () => {
      const isCurrentlyFullscreen = !!document.fullscreenElement;

      if (wasFullscreenRef.current && !isCurrentlyFullscreen) {
        console.log(`🚨 [CODING] FULLSCREEN_EXIT detected!`);
        sendProctoringEvent("fullscreen_exit", "high", {});
      }

      wasFullscreenRef.current = isCurrentlyFullscreen;
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("fullscreenchange", handleFullscreenChange);

    wasFullscreenRef.current = !!document.fullscreenElement;

    console.log("🔒 [CODING] Proctoring event listeners initialized");

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);

      if (tabHiddenCheckInterval) {
        clearInterval(tabHiddenCheckInterval);
      }
    };
  }, [session]);

  // ═══════════════════════════════════════════════════════════════════════════════
  // PROCTORING: Face Detection (No Face, Multiple Faces, Looking Away)
  // ═══════════════════════════════════════════════════════════════════════════════
  useEffect(() => {
    if (!session || !faceDetectorRef.current) return;

    const COOLDOWN_MS = 10000;
    const MULTI_FACE_DURATION_MS = 1500;
    const MIN_CONFIDENCE = 0.6;
    const MIN_FACE_AREA_RATIO = 0.15;
    const LOOKING_AWAY_TIME_MS = 3500;
    const YAW_THRESHOLD = 15;

    let multiFaceStartTime: number | null = null;
    let noFaceStartTime: number | null = null;

    const calculateHeadYaw = (landmarks: { x: number; y: number; z: number }[]): number => {
      if (landmarks.length < 468) return 0;

      const noseTip = landmarks[1];
      const leftEyeOuter = landmarks[33];
      const rightEyeOuter = landmarks[263];

      const eyesMidpointX = (leftEyeOuter.x + rightEyeOuter.x) / 2;
      const noseOffset = noseTip.x - eyesMidpointX;
      const eyeDistance = Math.abs(rightEyeOuter.x - leftEyeOuter.x);
      const normalizedOffset = noseOffset / (eyeDistance || 0.1);

      return normalizedOffset * 112.5;
    };

    const captureFrame = async (): Promise<Blob | null> => {
      if (!videoRef.current) return null;

      const canvas = document.createElement("canvas");
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;

      ctx.drawImage(videoRef.current, 0, 0);

      return new Promise((resolve) => {
        canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.8);
      });
    };

    const sendFaceEvent = async (eventType: string, faceCount: number, extraData?: { yaw?: number }) => {
      const now = Date.now();

      if (now - lastEventSentRef.current < COOLDOWN_MS) {
        return;
      }

      try {
        const imageBlob = await captureFrame();
        if (!imageBlob) return;

        let riskAdded = "0.05";
        if (eventType === "multiple_faces") riskAdded = "0.1";
        else if (eventType === "looking_away") riskAdded = "0.08";
        else if (eventType === "no_face") riskAdded = "0.05";

        const formData = new FormData();
        formData.append("interview_id", session.session_id);
        formData.append("event_type", eventType);
        formData.append("timestamp", (now / 1000).toString());
        formData.append("risk_added", riskAdded);
        formData.append("image", imageBlob, `${eventType}_${now}.jpg`);

        if (extraData?.yaw !== undefined) {
          formData.append("metadata", JSON.stringify({ head_yaw: extraData.yaw.toFixed(1) }));
        }

        const response = await fetch(`${API_BASE_URL}/interview/event`, {
          method: "POST",
          body: formData,
          headers: {
            "Authorization": `Bearer ${localStorage.getItem("token")}`,
          },
        });

        if (response.ok) {
          console.log(`📤 [CODING] Face event sent: ${eventType}`);
          lastEventSentRef.current = now;
        }
      } catch (err) {
        console.error("Error sending face event:", err);
      }
    };

    const runFaceDetection = () => {
      if (!faceDetectorRef.current || !videoRef.current) return;
      if (videoRef.current.readyState < 2) return;

      const now = Date.now();
      const timestamp = performance.now();

      try {
        const detections = faceDetectorRef.current.detectForVideo(
          videoRef.current,
          timestamp
        );

        const confidentDetections = detections.detections.filter((detection) => {
          const confidence = detection.categories?.[0]?.score ?? 0;
          return confidence >= MIN_CONFIDENCE;
        });

        let validFaces = confidentDetections;

        if (confidentDetections.length > 0) {
          const facesWithArea = confidentDetections.map((detection) => {
            const box = detection.boundingBox;
            const area = (box?.width ?? 0) * (box?.height ?? 0);
            return { detection, area };
          });

          const largestFaceArea = Math.max(...facesWithArea.map(f => f.area));

          validFaces = facesWithArea
            .filter(f => f.area >= largestFaceArea * MIN_FACE_AREA_RATIO)
            .map(f => f.detection);
        }

        const validFaceCount = validFaces.length;

        if (validFaceCount === 0) {
          multiFaceStartTime = null;
          lookingAwayStartRef.current = null;
          isLookingAwayActiveRef.current = false;

          if (noFaceStartTime === null) {
            noFaceStartTime = now;
          } else if (now - noFaceStartTime >= MULTI_FACE_DURATION_MS) {
            console.warn("⚠️ [CODING] NO FACE DETECTED");
            sendFaceEvent("no_face", 0);
            noFaceStartTime = now;
          }
        } else if (validFaceCount > 1) {
          noFaceStartTime = null;
          lookingAwayStartRef.current = null;
          isLookingAwayActiveRef.current = false;

          if (multiFaceStartTime === null) {
            multiFaceStartTime = now;
          } else if (now - multiFaceStartTime >= MULTI_FACE_DURATION_MS) {
            console.warn(`⚠️ [CODING] MULTIPLE FACES DETECTED (${validFaceCount})`);
            sendFaceEvent("multiple_faces", validFaceCount);
            multiFaceStartTime = now;
          }
        } else {
          multiFaceStartTime = null;
          noFaceStartTime = null;

          // Looking away detection
          if (faceLandmarkerRef.current) {
            try {
              const landmarkResult = faceLandmarkerRef.current.detectForVideo(
                videoRef.current!,
                timestamp
              );

              if (landmarkResult.faceLandmarks && landmarkResult.faceLandmarks.length > 0) {
                const landmarks = landmarkResult.faceLandmarks[0];
                const headYaw = calculateHeadYaw(landmarks);

                const lookingAwayNow = Math.abs(headYaw) > YAW_THRESHOLD;

                if (lookingAwayNow) {
                  if (lookingAwayStartRef.current === null) {
                    lookingAwayStartRef.current = now;
                  }

                  if (
                    now - lookingAwayStartRef.current > LOOKING_AWAY_TIME_MS &&
                    !isLookingAwayActiveRef.current
                  ) {
                    console.warn(`⚠️ [CODING] LOOKING_AWAY detected (yaw: ${headYaw.toFixed(1)}°)`);
                    sendFaceEvent("looking_away", 1, { yaw: headYaw });
                    isLookingAwayActiveRef.current = true;
                  }
                } else {
                  lookingAwayStartRef.current = null;
                  isLookingAwayActiveRef.current = false;
                }
              }
            } catch {
              // Silently ignore landmark detection errors
            }
          }
        }
      } catch {
        // Silently ignore detection errors
      }
    };

    faceDetectionIntervalRef.current = setInterval(runFaceDetection, 500);

    return () => {
      if (faceDetectionIntervalRef.current) {
        clearInterval(faceDetectionIntervalRef.current);
        faceDetectionIntervalRef.current = null;
      }
    };
  }, [session, faceDetectorRef.current]);

  // ═══════════════════════════════════════════════════════════════════════════════
  // PROCTORING: Block Copy/Paste in Editor
  // ═══════════════════════════════════════════════════════════════════════════════
  useEffect(() => {
    if (!session) return;

    const sendCopyPasteEvent = async (eventType: "copy_attempt" | "paste_attempt") => {
      try {
        const formData = new FormData();
        formData.append("interview_id", session.session_id);
        formData.append("event_type", eventType);
        formData.append("timestamp", (Date.now() / 1000).toString());
        formData.append("risk_added", "0.05");
        formData.append("metadata", JSON.stringify({ blocked: false }));

        await fetch(`${API_BASE_URL}/interview/event`, {
          method: "POST",
          body: formData,
          headers: {
            "Authorization": `Bearer ${localStorage.getItem("token")}`,
          },
        });
        console.log(`📤 [CODING] ${eventType} logged (not blocked)`);
      } catch (err) {
        console.error(`Error sending ${eventType} event:`, err);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // Track Ctrl+C, Ctrl+V, Ctrl+X (and Cmd on Mac) without blocking
      if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'v' || e.key === 'x')) {
        if (e.key === 'c' || e.key === 'x') {
          sendCopyPasteEvent("copy_attempt");
        } else if (e.key === 'v') {
          sendCopyPasteEvent("paste_attempt");
        }
      }
    };

    const handleCopy = (e: ClipboardEvent) => {
      // Track copy event without blocking
      sendCopyPasteEvent("copy_attempt");
    };

    const handlePaste = (e: ClipboardEvent) => {
      // Track paste event without blocking
      sendCopyPasteEvent("paste_attempt");
    };

    const handleCut = (e: ClipboardEvent) => {
      // Track cut event without blocking
      sendCopyPasteEvent("copy_attempt");
    };

    document.addEventListener("keydown", handleKeyDown, true);
    document.addEventListener("copy", handleCopy, true);
    document.addEventListener("paste", handlePaste, true);
    document.addEventListener("cut", handleCut, true);

    console.log("🔒 [CODING] Copy/Paste blocking enabled");

    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      document.removeEventListener("copy", handleCopy, true);
      document.removeEventListener("paste", handlePaste, true);
      document.removeEventListener("cut", handleCut, true);
    };
  }, [session, toast]);

  // STT: Start listening via Deepgram
  const startListening = useCallback(async () => {
    console.log("startListening called");
    try {
      console.log("Requesting microphone access...");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      console.log("Microphone access granted");
      streamRef.current = stream;

      const apiKey = import.meta.env.VITE_DEEPGRAM_API_KEY || "";
      console.log("Deepgram API key available:", !!apiKey);

      // Use same URL pattern as CandidateInterview.tsx - this works!
      const socket = new WebSocket(
        'wss://api.deepgram.com/v1/listen?model=nova-3&punctuate=true&interim_results=true&smart_format=true',
        ["token", apiKey]
      );

      socketRef.current = socket;

      socket.onopen = () => {
        console.log("WebSocket connected to Deepgram");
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
        console.log("MediaRecorder started, setting isListening=true");
        setIsListening(true);
        setCurrentTranscript(""); // Reset transcript when starting
        setAIInterviewPhase("listening");
      };

      socket.onmessage = (message) => {
        const received = JSON.parse(message.data);
        const transcript = received.channel?.alternatives?.[0]?.transcript;

        if (!transcript) return;

        // Only use final results for the transcript
        if (received.is_final) {
          console.log("Received FINAL transcript:", transcript);
          setCurrentTranscript(prev => {
            const updated = (prev + " " + transcript).trim();
            console.log("Updated transcript:", updated);
            return updated;
          });
        } else {
          console.log("Received interim transcript:", transcript);
        }
      };

      socket.onerror = (error) => {
        console.error("WebSocket error:", error);
        stopListening();
      };

      socket.onclose = (event) => {
        console.log("WebSocket closed:", event.code, event.reason);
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
    if (!currentSubmissionId || !currentTranscript.trim()) {
      console.log("Cannot submit:", { currentSubmissionId, currentTranscript });
      return;
    }

    console.log("Submitting answer:", currentTranscript);

    // Capture transcript before stopping
    const answerText = currentTranscript.trim();

    // Stop listening first
    stopListening();
    setAIInterviewPhase("processing");

    // Add candidate's answer to transcript
    setAITranscript(prev => [...prev, { speaker: "candidate", text: answerText }]);

    try {
      console.log("Calling submitCodeReviewAnswer with:", { currentSubmissionId, answerText });
      const response = await submitCodeReviewAnswer(currentSubmissionId, answerText);
      console.log("AI Response:", response);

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
          console.log("AI review complete");
          setAIInterviewPhase("complete");

          // Check if coding round is complete (last question done)
          if (response.coding_round_complete) {
            console.log("Coding round complete! Navigating to candidate page.");
            toast({
              title: "Coding Round Completed!",
              description: "Great job! You've completed all coding questions.",
            });
            // End session to trigger report generation
            if (session) {
              console.log("🔴 CALLING endCodingSession with session_id:", session.session_id);
              endCodingSession(session.session_id)
                .then((res) => console.log("🔴 endCodingSession SUCCESS:", res))
                .catch(err => console.error("🔴 Failed to end coding session:", err));
            }
            setTimeout(() => {
              navigate("/candidate");
            }, 2000);
          } else {
            // Move to next question without reload
            console.log("Moving to next question:", response.next_question_index);
            setTimeout(() => {
              handleNextQuestionAuto(response.next_question_index);
            }, 2000);
          }
        } else {
          console.log("Interview continuing, waiting for next answer");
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
  }, [currentSubmissionId, currentTranscript, stopListening, toast, navigate]);

  // Auto-progression to next question using response data (no reload needed)
  const handleNextQuestionAuto = (nextIndex: number) => {
    if (!session) return;

    if (nextIndex >= session.questions.length) {
      toast({
        title: "Coding round completed!",
        description: "You've submitted all questions.",
      });
      // End session to trigger report generation
      console.log("🔴 CALLING endCodingSession (handleNextQuestionAuto) with session_id:", session.session_id);
      endCodingSession(session.session_id)
        .then((res) => console.log("🔴 endCodingSession SUCCESS:", res))
        .catch(err => console.error("🔴 Failed to end coding session:", err));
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

  // Legacy handler (kept for compatibility)
  const handleNextQuestion = () => {
    if (!session) return;
    handleNextQuestionAuto(session.current_question_index);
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
          // Check if interview is complete (e.g., template code or no solution)
          if (aiResponse.interview_complete) {
            console.log("AI interview complete (template/no code), moving on...");
            setAIInterviewPhase("complete");

            // Check if coding round is complete
            if (aiResponse.coding_round_complete) {
              console.log("Coding round complete! Navigating to candidate page.");
              toast({
                title: "Coding Round Completed!",
                description: "Great job! You've completed all coding questions.",
              });
              // End session to trigger report generation
              if (session) {
                console.log("🔴 CALLING endCodingSession (handleSubmit) with session_id:", session.session_id);
                endCodingSession(session.session_id)
                  .then((res) => console.log("🔴 endCodingSession SUCCESS:", res))
                  .catch(err => console.error("🔴 Failed to end coding session:", err));
              }
              setTimeout(() => {
                navigate("/candidate");
              }, 2000);
            } else {
              // Move to next question
              console.log("Moving to next question:", aiResponse.next_question_index);
              setTimeout(() => {
                handleNextQuestionAuto(aiResponse.next_question_index ?? (session!.current_question_index + 1));
              }, 2000);
            }
          } else {
            // Interview continues, wait for candidate's answer
            setAIInterviewPhase("idle");
          }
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

  // Show device test first
  if (codingPhase === "device-test") {
    return <DeviceTest onComplete={() => setCodingPhase("coding")} />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-main flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-teal-400 animate-spin" />
      </div>
    );
  }

  if (!session || !currentQuestion) {
    return (
      <div className="min-h-screen bg-gradient-main flex items-center justify-center">
        <p className="text-black">No coding session found.</p>
      </div>
    );
  }

  const visibleTestcases = typeof currentQuestion.visible_testcases === "string"
    ? JSON.parse(currentQuestion.visible_testcases)
    : currentQuestion.visible_testcases;

  return (
    <div className="min-h-screen bg-gradient-main">
      {/* Header */}

      <header className="bg-white/90 backdrop-blur-xl border-b border-gray-200 shadow-sm px-6 py-4 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <h1 className="text-2xl font-bold text-black">DSA Coding Round</h1>
          <div className="flex items-center gap-4">
            {/* Camera Preview */}
            <div className="relative w-32 h-24 bg-black/30 rounded-lg overflow-hidden border border-white/20">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover mirror"
              />
              <div className="absolute top-1 right-1 bg-red-500 rounded-full p-1">
                <Video className="w-3 h-3 text-white" />
              </div>
            </div>

            <span className="text-black/70">
              Question {session.current_question_index + 1} / {session.questions.length}
            </span>
            <span className={`px-3 py-1 rounded-full text-sm font-medium ${currentQuestion.difficulty === "Easy"
              ? "bg-teal-100 text-teal-700"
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
                    className="flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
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
                    className="flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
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
                  Execution Results {executionResult.all_passed && <span className="text-teal-600">✓ All Passed</span>}
                </h3>
                <div className="space-y-2">
                  {executionResult.test_results.map((result: any, idx: number) => (
                    <div
                      key={idx}
                      className={`border rounded-lg p-3 ${result.passed ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"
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
                      className={`border rounded-lg p-3 ${result.passed ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"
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

        {/* AI Code Review Assistant - Floating Widget (Always Visible) */}
        <div className="fixed bottom-6 right-6 z-50">
          <div className="glass-card p-6 w-96 shadow-2xl">
            {/* AI Orb */}
            <div className="flex items-center gap-4 mb-4">
              <div className="relative w-16 h-16 flex-shrink-0">
                <img
                  src="/ai_orb.png"
                  alt="AI Interviewer"
                  className={`w-full h-full object-contain ${aiInterviewPhase === "speaking" ? "animate-pulse" : ""
                    }`}
                />
                {aiInterviewPhase === "speaking" && (
                  <div className="absolute inset-0 bg-teal-400/20 rounded-full animate-ping" />
                )}
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-card-foreground">AI Code Reviewer</h3>
                <p className="text-xs text-muted-foreground">
                  {aiInterviewPhase === "idle" && currentSubmissionId && "Ready for your answer"}
                  {aiInterviewPhase === "starting" && "Analyzing your code..."}
                  {aiInterviewPhase === "speaking" && "AI is speaking..."}
                  {aiInterviewPhase === "listening" && "Listening to your answer..."}
                  {aiInterviewPhase === "processing" && "Processing your response..."}
                  {aiInterviewPhase === "complete" && "Review complete!"}
                  {!currentSubmissionId && aiInterviewPhase === "idle" && "Submit code to start review"}
                </p>
              </div>
            </div>

            {/* Transcript */}
            {aiTranscript.length > 0 && (
              <div className="bg-gradient-to-b from-gray-50 to-gray-100/80 rounded-xl p-3 mb-4 max-h-56 overflow-y-auto space-y-3 scroll-smooth border border-gray-200/60">
                {aiTranscript.map((entry, idx) => (
                  <div
                    key={idx}
                    className={`flex items-end gap-2 ${entry.speaker === "ai" ? "justify-start" : "justify-end"}`}
                  >
                    {entry.speaker === "ai" && (
                      <div className="w-6 h-6 rounded-full bg-gradient-to-br from-teal-400 to-teal-600 flex items-center justify-center flex-shrink-0 shadow-sm">
                        <Volume2 className="w-3 h-3 text-white" />
                      </div>
                    )}
                    <div
                      className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                        entry.speaker === "ai"
                          ? "bg-white text-gray-800 border border-gray-200/80 rounded-bl-md"
                          : "bg-gradient-to-br from-teal-500 to-teal-600 text-white rounded-br-md"
                      }`}
                    >
                      <p className={`font-semibold text-[10px] uppercase tracking-wider mb-1 ${
                        entry.speaker === "ai" ? "text-teal-600" : "text-teal-100"
                      }`}>
                        {entry.speaker === "ai" ? "AI Reviewer" : "You"}
                      </p>
                      <p>{entry.text}</p>
                    </div>
                    {entry.speaker === "candidate" && (
                      <div className="w-6 h-6 rounded-full bg-gradient-to-br from-gray-600 to-gray-800 flex items-center justify-center flex-shrink-0 shadow-sm">
                        <Mic className="w-3 h-3 text-white" />
                      </div>
                    )}
                  </div>
                ))}
                {isListening && currentTranscript && (
                  <div className="flex items-end gap-2 justify-end">
                    <div className="max-w-[80%] rounded-2xl rounded-br-md px-3.5 py-2.5 bg-teal-50 text-teal-800 border border-teal-200 text-xs leading-relaxed shadow-sm">
                      <p className="font-semibold text-[10px] uppercase tracking-wider mb-1 text-teal-500 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                        Speaking...
                      </p>
                      <p className="italic">{currentTranscript}</p>
                    </div>
                    <div className="w-6 h-6 rounded-full bg-gradient-to-br from-red-400 to-red-600 flex items-center justify-center flex-shrink-0 shadow-sm animate-pulse">
                      <Mic className="w-3 h-3 text-white" />
                    </div>
                  </div>
                )}
                <div ref={transcriptEndRef} />
              </div>
            )}

            {/* Voice Controls */}
            {currentSubmissionId && aiInterviewPhase !== "complete" && aiInterviewPhase !== "starting" && (
              <div className="space-y-2">
                {!isListening ? (
                  <button
                    onClick={() => {
                      console.log("Start Speaking button clicked");
                      console.log("Current state:", { currentSubmissionId, aiInterviewPhase, isListening });
                      startListening();
                    }}
                    disabled={aiInterviewPhase === "speaking" || aiInterviewPhase === "processing"}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Mic className="w-5 h-5" />
                    Start Speaking
                  </button>
                ) : (
                  <div className="space-y-2">
                    <button
                      onClick={() => {
                        console.log("Stop & Submit button clicked");
                        handleSubmitAnswer();
                      }}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-all"
                    >
                      <Send className="w-5 h-5" />
                      Stop & Submit Answer
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Completion Message */}
            {aiInterviewPhase === "complete" && (
              <div className="text-center py-2">
                <CheckCircle className="w-10 h-10 text-teal-600 mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">Moving to next question...</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
