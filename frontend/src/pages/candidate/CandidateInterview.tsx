import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { 
  Mic, MicOff, Video, VideoOff, AlertCircle, CheckCircle2, Loader2,
  ArrowRight, RefreshCw, Square, LogOut, Volume2
} from "lucide-react";
import { startAIInterview, submitInterviewAnswer, textToSpeech, exitInterview, InterviewStartResponse, InterviewAnswerResponse, API_BASE_URL } from "@/api";
import { FaceDetector, FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

// ═══════════════════════════════════════════════════════════════════════════════
// TYPE DECLARATIONS FOR SPEECH RECOGNITION
// ═══════════════════════════════════════════════════════════════════════════════

interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message: string;
}

interface ISpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

declare global {
  interface Window {
    SpeechRecognition: new () => ISpeechRecognition;
    webkitSpeechRecognition: new () => ISpeechRecognition;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

type InterviewPhase = "device-test" | "connecting" | "interview" | "completed";

interface TranscriptEntry {
  id: string;
  speaker: "ai" | "candidate";
  text: string;
  timestamp: Date;
}

// ═══════════════════════════════════════════════════════════════════════════════
// AUDIO RECORDING HOOK (Records audio, sends to backend for STT)
// ═══════════════════════════════════════════════════════════════════════════════



const useSpeechRecognition = () => {
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const transcriptRef = useRef("");
  const interimTranscriptRef = useRef("");

  const startListening = useCallback(async () => {
    console.log("🎤 startListening called");
    
    // Force cleanup if refs exist (fix for stuck state)
    if (socketRef.current) {
        console.warn("⚠️ Closing stuck socket connection");
        socketRef.current.close();
        socketRef.current = null;
    }
    if (mediaRecorderRef.current) {
        console.warn("⚠️ Stopping stuck media recorder");
        if (mediaRecorderRef.current.state !== "inactive") {
            mediaRecorderRef.current.stop();
        }
        mediaRecorderRef.current = null;
    }

    try {
      const apiKey = import.meta.env.VITE_DEEPGRAM_API_KEY;
      if (!apiKey) {
        console.error("❌ Missing Deepgram API Key");
        return;
      }
      console.log("🔑 API Key found");

      // Get microphone access
      console.log("🎤 Requesting mic access...");
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16000,
        } 
      });
      console.log("✅ Mic access granted");
      streamRef.current = stream;
      
      // Open WebSocket to Deepgram
      console.log("🔌 Connecting to Deepgram...");
      const socket = new WebSocket(
        'wss://api.deepgram.com/v1/listen?model=nova-3&punctuate=true&interim_results=true&smart_format=true', 
        ['token', apiKey]
      );
      socketRef.current = socket;

      socket.onopen = () => {
        console.log("🟢 [Deepgram] WebSocket Connected");
        
        // Start MediaRecorder once socket is open
        const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
        mediaRecorderRef.current = mediaRecorder;
        
        mediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0 && socket.readyState === WebSocket.OPEN) {
            socket.send(e.data);
          }
        };
        
        // Send data every 250ms for low latency
        mediaRecorder.start(250);
        setIsListening(true);
        setTranscript("");
        transcriptRef.current = "";
        setInterimTranscript("");
        interimTranscriptRef.current = "";
        setIsTranscribing(true);
      };

      socket.onmessage = (message) => {
        const received = JSON.parse(message.data);
        const transcriptResult = received.channel?.alternatives?.[0]?.transcript;

        if (!transcriptResult) return;

        // INTERIM RESULT
        if (!received.is_final) {
          interimTranscriptRef.current = transcriptResult;
          setInterimTranscript(transcriptResult);
          return;
        }

        // FINAL RESULT
        const currentFinal = transcriptRef.current.trim();
        const newText = transcriptResult.trim();
        
        if (!newText) return;

        // Smart deduplication using word overlap
        // This fixes cases like "I am using" + "using Git" -> "I am using Git"
        const currentWords = currentFinal.split(' ');
        const newWords = newText.split(' ');
        
        let overlapIndex = -1;
        
        // Check for overlap of up to 5 words
        for (let i = 1; i <= Math.min(5, newWords.length, currentWords.length); i++) {
          const currentSuffix = currentWords.slice(-i).join(' ').toLowerCase().replace(/[.,!?]/g, '');
          const newPrefix = newWords.slice(0, i).join(' ').toLowerCase().replace(/[.,!?]/g, '');
          
          if (currentSuffix === newPrefix) {
            overlapIndex = i;
          }
        }

        let updated = "";
        if (overlapIndex > 0) {
          // Found overlap, append only the non-overlapping part
          updated = currentFinal + " " + newWords.slice(overlapIndex).join(' ');
        } else {
          // No clear word overlap, just append
          // But first check if the new text is contained in the old text (full repeat)
          if (currentFinal.toLowerCase().endsWith(newText.toLowerCase().replace(/[.,!?]/g, ''))) {
             return; // Fully redundant
          }
           updated = (currentFinal ? currentFinal + " " : "") + newText;
        }

        transcriptRef.current = updated;
        setTranscript(updated);
        
        interimTranscriptRef.current = "";
        setInterimTranscript("");
      };


      socket.onclose = () => {
        console.log("🔴 [Deepgram] WebSocket Closed");
        setIsListening(false);
        setIsTranscribing(false);
      };

      socket.onerror = (error) => {
        console.error("❌ [Deepgram] WebSocket Error:", error);
      };

      console.log("🎤 Recording started");
    } catch (err) {
      console.error("Failed to start recording:", err);
    }
  }, []);

  const stopListening = useCallback(async (): Promise<string> => {
    if (!mediaRecorderRef.current || !socketRef.current) return "";
    
    setIsListening(false);
    
    // Stop recorder
    if (mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    
    // Stop stream tracks
    streamRef.current?.getTracks().forEach(track => track.stop());

    // Allow a moment for final messages to arrive
    if (socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(new Uint8Array(0)); 
    }

    // Wait short delay for final processing
    await new Promise(resolve => setTimeout(resolve, 500));

    // Close socket
    if (socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.close();
    }

    // Return final transcript from refs
    const finalText = (transcriptRef.current + " " + interimTranscriptRef.current).trim();
    
    // Clear refs
    transcriptRef.current = "";
    interimTranscriptRef.current = "";
    
    return finalText;
  }, []);

  const resetTranscript = useCallback(() => {
    setTranscript("");
    setInterimTranscript("");
  }, []);

  const getFullTranscript = useCallback(() => {
    return (transcript + " " + interimTranscript).trim();
  }, [transcript, interimTranscript]);

  return {
    isListening,
    isTranscribing,
    transcript: transcript.trim(),
    interimTranscript,
    startListening,
    stopListening,
    resetTranscript,
    getFullTranscript,
    isSupported: true,
  };
};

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
          Device Setup
        </h1>
        <p className="text-muted-foreground text-center mb-8">
          Let's make sure your camera and microphone are working properly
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
              <div className={`w-20 h-20 rounded-full flex items-center justify-center mb-4 transition-all ${
                isTestingMic ? "bg-teal-500/20 animate-pulse" : "bg-muted/50"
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
                  className={`mt-4 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isTestingMic 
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
          className={`w-full py-4 rounded-xl font-semibold text-lg flex items-center justify-center gap-2 transition-all ${
            canProceed 
              ? "bg-teal-500 text-white hover:bg-teal-600 shadow-lg shadow-teal-500/25" 
              : "bg-muted text-muted-foreground cursor-not-allowed"
          }`}
        >
          Continue to Interview
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONNECTING ANIMATION
// ═══════════════════════════════════════════════════════════════════════════════

function ConnectingScreen() {
  const [status, setStatus] = useState("Initializing AI interviewer...");
  const statuses = [
    "Initializing AI interviewer...",
    "Preparing interview questions...",
    "Setting up interview room...",
    "Almost ready..."
  ];

  useEffect(() => {
    let index = 0;
    const interval = setInterval(() => {
      index = (index + 1) % statuses.length;
      setStatus(statuses[index]);
    }, 1500);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-gradient-main flex items-center justify-center p-6">
      <div className="text-center">
        <div className="relative w-48 h-48 mx-auto mb-8">
          <div className="absolute inset-0 rounded-full bg-teal-500/20 animate-ping" />
          <div className="absolute inset-4 rounded-full bg-teal-500/30 animate-pulse" />
          <div className="absolute inset-8 rounded-full bg-teal-500/40 animate-pulse animation-delay-200" />
          
          <div className="absolute inset-0 flex items-center justify-center">
            <img 
              src="/ai_orb.png" 
              alt="AI Interviewer" 
              className="w-32 h-32 object-contain animate-float"
            />
          </div>
        </div>

        <h2 className="text-2xl font-bold text-black mb-2">{status}</h2>
        <p className="text-black/70">Please wait while we set up your interview</p>
        
        <div className="flex justify-center gap-2 mt-6">
          <div className="w-3 h-3 bg-teal-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
          <div className="w-3 h-3 bg-teal-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
          <div className="w-3 h-3 bg-teal-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// INTERVIEW ROOM COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════

interface InterviewRoomProps {
  interviewData: InterviewStartResponse;
  onComplete: (report: InterviewAnswerResponse["final_report"] | null | { interview_complete: boolean }) => void;
  onEnd: () => void;
}

function InterviewRoom({ interviewData, onComplete, onEnd }: InterviewRoomProps) {
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<string>(interviewData.speech_text);
  const [isAISpeaking, setIsAISpeaking] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [interviewId] = useState(interviewData.interview_id);
  const [questionIndex, setQuestionIndex] = useState(interviewData.current_question_index);
  const [totalQuestions] = useState(interviewData.total_questions);
  const [currentRound, setCurrentRound] = useState(interviewData.current_round);
  const [awaitingAnswer, setAwaitingAnswer] = useState(false);
  const [hasPlayedIntro, setHasPlayedIntro] = useState(false);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const transcriptContainerRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const faceDetectorRef = useRef<FaceDetector | null>(null);
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const faceDetectionIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastEventSentRef = useRef<number>(0); // For 10-second cooldown
  
  // Looking Away Detection State
  const lookingAwayStartRef = useRef<number | null>(null);
  const isLookingAwayActiveRef = useRef<boolean>(false);
  
  // Tab Switch / Visibility Detection State
  const tabHiddenStartRef = useRef<number | null>(null);
  const tabSwitchCountRef = useRef<number>(0);
  const totalHiddenTimeRef = useRef<number>(0);
  
  // Window Blur/Focus Detection State
  const windowBlurCountRef = useRef<number>(0);
  const lastBlurTimeRef = useRef<number | null>(null);
  
  // Fullscreen Detection State
  const wasFullscreenRef = useRef<boolean>(false);

  const {
    isListening,
    isTranscribing,
    transcript,
    interimTranscript,
    startListening,
    stopListening,
    resetTranscript,
    getFullTranscript,
    isSupported: speechSupported,
  } = useSpeechRecognition();

  // Initialize video stream
  useEffect(() => {
    const initVideo = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        console.error("Failed to get media stream:", err);
      }
    };
    initVideo();

    return () => {
      streamRef.current?.getTracks().forEach(track => track.stop());
    };
  }, []);

  // Initialize MediaPipe Face Detector and Face Landmarker
  useEffect(() => {
    const initFaceModels = async () => {
      try {
        console.log("🔍 Initializing MediaPipe Face Detector & Landmarker...");
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        );
        
        // Initialize Face Detector (for face count detection)
        const detector = await FaceDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
            delegate: "GPU"
          },
          runningMode: "VIDEO"
        });
        faceDetectorRef.current = detector;
        console.log("✅ Face Detector initialized successfully");
        
        // Initialize Face Landmarker (for head pose / looking away detection)
        const landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: false
        });
        faceLandmarkerRef.current = landmarker;
        console.log("✅ Face Landmarker initialized successfully");
        
      } catch (err) {
        console.error("❌ Failed to initialize Face Models:", err);
      }
    };

    initFaceModels();

    return () => {
      if (faceDetectorRef.current) {
        faceDetectorRef.current.close();
        faceDetectorRef.current = null;
      }
      if (faceLandmarkerRef.current) {
        faceLandmarkerRef.current.close();
        faceLandmarkerRef.current = null;
      }
    };
  }, []);

  // ═══════════════════════════════════════════════════════════════════════════════
  // PROCTORING EVENTS: Tab Switch, Window Blur/Focus, Fullscreen Exit
  // ═══════════════════════════════════════════════════════════════════════════════
  useEffect(() => {
    const TAB_HIDDEN_THRESHOLD_MS = 2000; // 2 seconds before triggering TAB_SWITCH
    
    // Helper to send proctoring event to backend
    const sendProctoringEvent = async (
      eventType: string, 
      riskLevel: "high" | "medium" | "low" | "none",
      metadata: Record<string, unknown>
    ) => {
      const riskMap = { high: "0.15", medium: "0.08", low: "0.05", none: "0" };
      
      try {
        const formData = new FormData();
        formData.append("interview_id", interviewId);
        formData.append("event_type", eventType);
        formData.append("timestamp", (Date.now() / 1000).toString());
        formData.append("risk_added", riskMap[riskLevel]);
        formData.append("metadata", JSON.stringify(metadata));
        
        const response = await fetch(`${API_BASE_URL}/interview/event`, {
          method: "POST",
          body: formData,
          headers: {
            "Authorization": `Bearer ${localStorage.getItem("token")}`,
          },
        });
        
        if (!response.ok) {
          console.error(`Failed to send ${eventType} event:`, await response.text());
        }
      } catch (err) {
        console.error(`Error sending ${eventType} event:`, err);
      }
    };
    
    // ═══════════════════════════════════════════════════════════════════════════
    // A) TAB_SWITCH Detection (document.hidden === true for > 2 seconds)
    // ═══════════════════════════════════════════════════════════════════════════
    let tabHiddenCheckInterval: NodeJS.Timeout | null = null;
    
    const handleVisibilityChange = () => {
      const now = Date.now();
      
      if (document.hidden) {
        // Tab became hidden - start tracking
        tabHiddenStartRef.current = now;
        console.log("👁️ [VISIBILITY] Tab hidden - starting timer...");
        
        // Check every 500ms if still hidden
        tabHiddenCheckInterval = setInterval(() => {
          if (document.hidden && tabHiddenStartRef.current) {
            const hiddenDuration = Date.now() - tabHiddenStartRef.current;
            
            if (hiddenDuration >= TAB_HIDDEN_THRESHOLD_MS) {
              tabSwitchCountRef.current += 1;
              
              console.log(`🚨 [TAB_SWITCH] Event #${tabSwitchCountRef.current} detected!`);
              console.log(`   └─ Hidden duration: ${(hiddenDuration / 1000).toFixed(1)}s`);
              console.log(`   └─ Total switches: ${tabSwitchCountRef.current}`);
              console.log(`   └─ Risk: HIGH`);
              
              sendProctoringEvent("tab_switch", "high", {
                switch_count: tabSwitchCountRef.current,
                hidden_duration_ms: hiddenDuration,
                total_hidden_time_ms: totalHiddenTimeRef.current + hiddenDuration
              });
              
              // Clear interval to avoid duplicate events
              if (tabHiddenCheckInterval) {
                clearInterval(tabHiddenCheckInterval);
                tabHiddenCheckInterval = null;
              }
            }
          }
        }, 500);
        
      } else {
        // Tab became visible again
        if (tabHiddenStartRef.current) {
          const hiddenDuration = now - tabHiddenStartRef.current;
          totalHiddenTimeRef.current += hiddenDuration;
          
          console.log("👁️ [VISIBILITY] Tab visible again");
          console.log(`   └─ Was hidden for: ${(hiddenDuration / 1000).toFixed(1)}s`);
          console.log(`   └─ Total hidden time: ${(totalHiddenTimeRef.current / 1000).toFixed(1)}s`);
          
          tabHiddenStartRef.current = null;
        }
        
        // Clear interval
        if (tabHiddenCheckInterval) {
          clearInterval(tabHiddenCheckInterval);
          tabHiddenCheckInterval = null;
        }
      }
    };
    
    // ═══════════════════════════════════════════════════════════════════════════
    // B) WINDOW_BLUR Detection
    // ═══════════════════════════════════════════════════════════════════════════
    const handleWindowBlur = () => {
      const now = Date.now();
      windowBlurCountRef.current += 1;
      lastBlurTimeRef.current = now;
      
      console.log(`⚠️ [WINDOW_BLUR] Event #${windowBlurCountRef.current} detected!`);
      console.log(`   └─ Timestamp: ${new Date(now).toLocaleTimeString()}`);
      console.log(`   └─ Total blur count: ${windowBlurCountRef.current}`);
      console.log(`   └─ Risk: MEDIUM`);
      
      sendProctoringEvent("window_blur", "medium", {
        blur_count: windowBlurCountRef.current,
        timestamp: now
      });
    };
    
    // ═══════════════════════════════════════════════════════════════════════════
    // C) WINDOW_FOCUS Detection (for timing reset)
    // ═══════════════════════════════════════════════════════════════════════════
    const handleWindowFocus = () => {
      const now = Date.now();
      let returnTime = 0;
      
      if (lastBlurTimeRef.current) {
        returnTime = now - lastBlurTimeRef.current;
      }
      
      console.log(`✅ [WINDOW_FOCUS] Window focused again`);
      console.log(`   └─ Timestamp: ${new Date(now).toLocaleTimeString()}`);
      if (returnTime > 0) {
        console.log(`   └─ Return time: ${(returnTime / 1000).toFixed(1)}s`);
      }
      console.log(`   └─ Risk: NONE (timing reset)`);
      
      // Send event for analytics (no risk added)
      sendProctoringEvent("window_focus", "none", {
        return_time_ms: returnTime,
        timestamp: now
      });
      
      // Reset blur time
      lastBlurTimeRef.current = null;
    };
    
    // ═══════════════════════════════════════════════════════════════════════════
    // D) FULLSCREEN_EXIT Detection
    // ═══════════════════════════════════════════════════════════════════════════
    const handleFullscreenChange = () => {
      const now = Date.now();
      const isCurrentlyFullscreen = !!document.fullscreenElement;
      
      if (wasFullscreenRef.current && !isCurrentlyFullscreen) {
        // Was fullscreen, now exited
        console.log(`🚨 [FULLSCREEN_EXIT] Exited fullscreen mode!`);
        console.log(`   └─ Timestamp: ${new Date(now).toLocaleTimeString()}`);
        console.log(`   └─ Risk: HIGH`);
        
        sendProctoringEvent("fullscreen_exit", "high", {
          timestamp: now,
          previous_state: "fullscreen",
          current_state: "windowed"
        });
      } else if (!wasFullscreenRef.current && isCurrentlyFullscreen) {
        // Entered fullscreen
        console.log(`✅ [FULLSCREEN] Entered fullscreen mode`);
        console.log(`   └─ Timestamp: ${new Date(now).toLocaleTimeString()}`);
      }
      
      wasFullscreenRef.current = isCurrentlyFullscreen;
    };
    
    // Register event listeners
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    
    // Initialize fullscreen state
    wasFullscreenRef.current = !!document.fullscreenElement;
    
    console.log("🔒 [PROCTORING] Event listeners initialized:");
    console.log("   └─ TAB_SWITCH (document.hidden > 2s) → HIGH risk");
    console.log("   └─ WINDOW_BLUR → MEDIUM risk");
    console.log("   └─ WINDOW_FOCUS → NONE (timing reset)");
    console.log("   └─ FULLSCREEN_EXIT → HIGH risk");
    
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      
      if (tabHiddenCheckInterval) {
        clearInterval(tabHiddenCheckInterval);
      }
    };
  }, [interviewId]);

  // Run face detection and looking away detection periodically
  useEffect(() => {
    const COOLDOWN_MS = 10000; // 10 seconds cooldown
    const MULTI_FACE_DURATION_MS = 1500; // 1.5 seconds stability required
    const MIN_CONFIDENCE = 0.6; // Minimum detection confidence
    const MIN_FACE_AREA_RATIO = 0.15; // Face must be at least 15% of largest face
    
    // Looking Away Detection Constants
    const LOOKING_AWAY_TIME_MS = 3500; // 3.5 seconds sustained before triggering event
    const YAW_THRESHOLD = 15; // degrees - tolerance zone is -15° to +15°
    
    let multiFaceStartTime: number | null = null;
    let noFaceStartTime: number | null = null;
    
    // Helper function to calculate head yaw (left/right rotation) from face landmarks
    const calculateHeadYaw = (landmarks: { x: number; y: number; z: number }[]): number => {
      // Key landmarks for yaw estimation:
      // Nose tip: index 1
      // Left eye outer: index 33
      // Right eye outer: index 263
      // Face center: index 168 (bridge of nose)
      
      if (landmarks.length < 468) return 0; // Not enough landmarks
      
      const noseTip = landmarks[1];
      const leftEyeOuter = landmarks[33];
      const rightEyeOuter = landmarks[263];
      
      // Calculate midpoint between eyes
      const eyesMidpointX = (leftEyeOuter.x + rightEyeOuter.x) / 2;
      
      // Nose offset from eyes midpoint indicates yaw
      // Positive = looking left, Negative = looking right (from camera's perspective)
      const noseOffset = noseTip.x - eyesMidpointX;
      
      // Eye distance for normalization
      const eyeDistance = Math.abs(rightEyeOuter.x - leftEyeOuter.x);
      
      // Convert to approximate degrees (empirical conversion factor)
      // When nose offset equals ~40% of eye distance, head is roughly at 45 degrees
      const normalizedOffset = noseOffset / (eyeDistance || 0.1);
      const yawDegrees = normalizedOffset * 112.5; // Scale factor: 0.4 offset = 45 degrees
      
      return yawDegrees;
    };
    
    // Helper to capture frame from video as blob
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
    
    // Send event to backend
    const sendFaceEvent = async (eventType: string, faceCount: number, extraData?: { yaw?: number }) => {
      const now = Date.now();
      
      // Check cooldown
      if (now - lastEventSentRef.current < COOLDOWN_MS) {
        console.log(`⏳ Cooldown active, skipping event (${Math.ceil((COOLDOWN_MS - (now - lastEventSentRef.current)) / 1000)}s remaining)`);
        return;
      }
      
      try {
        const imageBlob = await captureFrame();
        if (!imageBlob) {
          console.warn("Failed to capture frame");
          return;
        }
        
        // Determine risk based on event type
        let riskAdded = "0.05"; // Default
        if (eventType === "multiple_faces") riskAdded = "0.1";
        else if (eventType === "looking_away") riskAdded = "0.08";
        else if (eventType === "no_face") riskAdded = "0.05";
        
        const formData = new FormData();
        formData.append("interview_id", interviewId);
        formData.append("event_type", eventType);
        formData.append("timestamp", (now / 1000).toString());
        formData.append("risk_added", riskAdded);
        formData.append("image", imageBlob, `${eventType}_${now}.jpg`);
        
        // Add extra metadata if available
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
          console.log(`📤 Event sent: ${eventType}${extraData?.yaw ? ` (yaw: ${extraData.yaw.toFixed(1)}°)` : ` (${faceCount} faces)`}`);
          lastEventSentRef.current = now;
        } else {
          console.error("Failed to send event:", await response.text());
        }
      } catch (err) {
        console.error("Error sending face event:", err);
      }
    };
    
    const runFaceDetection = () => {
      if (!faceDetectorRef.current || !videoRef.current) return;
      if (videoRef.current.readyState < 2) return; // Video not ready yet

      const now = Date.now();
      const timestamp = performance.now();

      try {
        const detections = faceDetectorRef.current.detectForVideo(
          videoRef.current,
          timestamp
        );
        
        // ═══════════════════════════════════════════════════════════════════
        // FILTER 1: Confidence Threshold (ignore weak detections like hands)
        // ═══════════════════════════════════════════════════════════════════
        const confidentDetections = detections.detections.filter((detection) => {
          // MediaPipe uses categories[0].score for confidence
          const confidence = detection.categories?.[0]?.score ?? 0;
          return confidence >= MIN_CONFIDENCE;
        });
        
        // ═══════════════════════════════════════════════════════════════════
        // FILTER 2: Minimum Face Size (ignore small faces in background)
        // ═══════════════════════════════════════════════════════════════════
        let validFaces = confidentDetections;
        
        if (confidentDetections.length > 0) {
          // Calculate area for each face
          const facesWithArea = confidentDetections.map((detection) => {
            const box = detection.boundingBox;
            const area = (box?.width ?? 0) * (box?.height ?? 0);
            return { detection, area };
          });
          
          // Find largest face
          const largestFaceArea = Math.max(...facesWithArea.map(f => f.area));
          
          // Filter: keep only faces >= 15% of largest face area
          validFaces = facesWithArea
            .filter(f => f.area >= largestFaceArea * MIN_FACE_AREA_RATIO)
            .map(f => f.detection);
        }
        
        const validFaceCount = validFaces.length;
        
        // ═══════════════════════════════════════════════════════════════════
        // FILTER 3: Time Stability (require sustained detection)
        // ═══════════════════════════════════════════════════════════════════
        
        if (validFaceCount === 0) {
          // No face detected - use time stability
          multiFaceStartTime = null; // Reset multi-face timer
          // Reset looking away detection when no face
          lookingAwayStartRef.current = null;
          isLookingAwayActiveRef.current = false;
          
          if (noFaceStartTime === null) {
            noFaceStartTime = now;
          } else if (now - noFaceStartTime >= MULTI_FACE_DURATION_MS) {
            console.warn("⚠️ NO FACE DETECTED - Candidate may have left the frame");
            sendFaceEvent("no_face", 0);
            noFaceStartTime = now; // Reset to avoid spamming (cooldown will also help)
          }
        } else if (validFaceCount > 1) {
          // Multiple faces - use time stability
          noFaceStartTime = null; // Reset no-face timer
          // Reset looking away detection when multiple faces
          lookingAwayStartRef.current = null;
          isLookingAwayActiveRef.current = false;
          
          if (multiFaceStartTime === null) {
            multiFaceStartTime = now;
            console.log(`👀 Multiple faces detected (${validFaceCount}), waiting for stability...`);
          } else if (now - multiFaceStartTime >= MULTI_FACE_DURATION_MS) {
            console.warn(`⚠️ MULTIPLE FACES CONFIRMED (${validFaceCount}) - Sustained for ${MULTI_FACE_DURATION_MS}ms`);
            sendFaceEvent("multiple_faces", validFaceCount);
            multiFaceStartTime = now; // Reset to avoid spamming
          }
        } else {
          // Single face (normal) - reset both timers
          multiFaceStartTime = null;
          noFaceStartTime = null;
          
          // ═══════════════════════════════════════════════════════════════════
          // LOOKING AWAY DETECTION (only when single face detected)
          // ═══════════════════════════════════════════════════════════════════
          if (faceLandmarkerRef.current) {
            try {
              const landmarkResult = faceLandmarkerRef.current.detectForVideo(
                videoRef.current!,
                timestamp
              );
              
              if (landmarkResult.faceLandmarks && landmarkResult.faceLandmarks.length > 0) {
                const landmarks = landmarkResult.faceLandmarks[0];
                const headYaw = calculateHeadYaw(landmarks);
                
                // Check if head is turned beyond threshold (outside center tolerance zone)
                const lookingAwayNow = Math.abs(headYaw) > YAW_THRESHOLD;
                
                if (lookingAwayNow) {
                  // Start tracking if not already
                  if (lookingAwayStartRef.current === null) {
                    lookingAwayStartRef.current = now;
                  }
                  
                  // Check if sustained for required duration AND not already active
                  if (
                    now - lookingAwayStartRef.current > LOOKING_AWAY_TIME_MS &&
                    !isLookingAwayActiveRef.current
                  ) {
                    console.warn(`⚠️ LOOKING_AWAY detected (yaw: ${headYaw.toFixed(1)}°) - Sustained for ${LOOKING_AWAY_TIME_MS}ms`);
                    sendFaceEvent("looking_away", 1, { yaw: headYaw });
                    isLookingAwayActiveRef.current = true;
                  }
                } else {
                  // Looking forward again - reset tracking
                  lookingAwayStartRef.current = null;
                  isLookingAwayActiveRef.current = false;
                }
              }
            } catch (landmarkErr) {
              // Silently ignore landmark detection errors
            }
          }
        }
      } catch (err) {
        // Silently ignore detection errors (can happen during video state changes)
      }
    };

    // Run detection every 500ms for better stability detection
    faceDetectionIntervalRef.current = setInterval(runFaceDetection, 500);

    return () => {
      if (faceDetectionIntervalRef.current) {
        clearInterval(faceDetectionIntervalRef.current);
        faceDetectionIntervalRef.current = null;
      }
    };
  }, [interviewId]);

  // Streaming text state
  const [streamingText, setStreamingText] = useState<string>("");
  const streamingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const addTranscript = useCallback((speaker: "ai" | "candidate", text: string) => {
    const entry: TranscriptEntry = {
      id: Date.now().toString(),
      speaker,
      text,
      timestamp: new Date(),
    };
    setTranscripts(prev => [...prev, entry]);
  }, []);

  useEffect(() => {
    if (transcriptContainerRef.current) {
      transcriptContainerRef.current.scrollTop = transcriptContainerRef.current.scrollHeight;
    }
  }, [transcripts, streamingText]);

  // Streaming text effect - shows words one by one synced with audio
  const streamText = (text: string, durationMs: number): void => {
    const words = text.split(' ');
    const wordDelay = Math.max(durationMs / words.length, 80); // minimum 80ms per word
    let currentIndex = 0;
    
    setStreamingText("");
    
    streamingIntervalRef.current = setInterval(() => {
      if (currentIndex < words.length) {
        setStreamingText(prev => prev + (prev ? ' ' : '') + words[currentIndex]);
        currentIndex++;
      } else {
        if (streamingIntervalRef.current) {
          clearInterval(streamingIntervalRef.current);
          streamingIntervalRef.current = null;
        }
      }
    }, wordDelay);
  };

  const stopStreamingText = () => {
    if (streamingIntervalRef.current) {
      clearInterval(streamingIntervalRef.current);
      streamingIntervalRef.current = null;
    }
    setStreamingText("");
  };

  const playAudio = async (text: string): Promise<void> => {
    setIsAISpeaking(true);
    try {
      const audioBlob = await textToSpeech(text);
      const audioUrl = URL.createObjectURL(audioBlob);
      
      if (audioRef.current) {
        audioRef.current.src = audioUrl;
        
        // Get audio duration and start streaming text
        audioRef.current.onloadedmetadata = () => {
          const duration = audioRef.current?.duration || 5;
          streamText(text, duration * 1000);
        };
        
        await audioRef.current.play();
        
        await new Promise<void>((resolve) => {
          if (audioRef.current) {
            audioRef.current.onended = () => {
              URL.revokeObjectURL(audioUrl);
              stopStreamingText();
              addTranscript("ai", text); // Add full text to transcript history
              resolve();
            };
          }
        });
      }
    } catch (err) {
      console.error("TTS Error:", err);
      // Fallback to browser TTS with streaming
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.9;
      
      // Estimate duration (average 150 words per minute at 0.9 rate)
      const estimatedDuration = (text.split(' ').length / 2.25) * 1000;
      streamText(text, estimatedDuration);
      
      window.speechSynthesis.speak(utterance);
      await new Promise<void>((resolve) => {
        utterance.onend = () => {
          stopStreamingText();
          addTranscript("ai", text);
          resolve();
        };
      });
    }
    setIsAISpeaking(false);
  };

  useEffect(() => {
    if (hasPlayedIntro) return;
    
    const startInterview = async () => {
      await playAudio(interviewData.speech_text);
      setAwaitingAnswer(true);
      setHasPlayedIntro(true);
    };
    startInterview();
  }, [hasPlayedIntro, interviewData.speech_text]);

  const handleStartSpeaking = () => {
    console.log("👆 'Start Speaking' clicked!");
    if (!awaitingAnswer || isAISpeaking || isProcessing) {
      console.warn("🚫 Start blocked:", { awaitingAnswer, isAISpeaking, isProcessing });
      return;
    }
    resetTranscript();
    startListening();
  };

  const handleStopSpeaking = async () => {
    if (!isListening) return;
    
    // stopListening now returns the transcript directly
    const answer = await stopListening();
    
    if (!answer || !answer.trim()) return;

    setIsProcessing(true);
    setAwaitingAnswer(false);
    addTranscript("candidate", answer);
    resetTranscript();

    // Small delay to ensure user sees their transcript
    await new Promise(resolve => setTimeout(resolve, 500));

    try {
      const response = await submitInterviewAnswer(interviewId, answer);
      
      setQuestionIndex(response.current_question_index);
      setCurrentRound(response.current_round);
      setCurrentQuestion(response.speech_text);
      
      await playAudio(response.speech_text);
      
      if (response.interview_complete || response.next_action === "end_interview") {
        // Interview is complete - show completion without report (results hidden from candidates)
        onComplete(response.final_report || { interview_complete: true });
      } else {
        // Continue interview - wait for next answer
        setAwaitingAnswer(true);
      }
    } catch (err) {
      console.error("Submit answer error:", err);
      const errorMsg = "I apologize, there was an error processing your response. Please try again.";
      await playAudio(errorMsg);
      setAwaitingAnswer(true);
    }
    
    setIsProcessing(false);
  };

  const handleEndInterview = async () => {
    // Confirm before exiting
    const confirmed = window.confirm(
      'Are you sure you want to exit the interview?\n\n' +
      'This will mark the interview as complete and fill all remaining questions with empty answers. ' +
      'This action cannot be undone.'
    );
    
    if (!confirmed) {
      return;
    }

    try {
      setIsProcessing(true);
      
      // Stop any active listening/recording
      if (isListening) {
        await stopListening();
      }
      streamRef.current?.getTracks().forEach(track => track.stop());
      
      // Call the exit interview endpoint
      console.log('Exiting interview:', interviewId);
      const result = await exitInterview(interviewId);
      console.log('Interview exited successfully:', result);
      
      // Mark as complete with the exit result
      onComplete({ interview_complete: true });
    } catch (error) {
      console.error('Failed to exit interview:', error);
      // Show error but still navigate away
      alert('There was an issue exiting the interview, but you will be redirected.');
      onEnd();
    } finally {
      setIsProcessing(false);
    }
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="h-screen bg-gradient-main flex flex-col overflow-hidden">
      {/* Header */}
      <header className="bg-white/90 backdrop-blur-xl border-b border-gray-200 shadow-sm px-6 py-3 flex-shrink-0">
        <div className="max-w-full mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse" />
              <span className="text-gray-900 font-medium text-sm">LIVE</span>
            </div>
            <div className="h-4 w-px bg-gray-300" />
            <span className="text-gray-500 text-sm">AI Interview Session</span>
          </div>
          
          <div className="flex items-center gap-2 bg-gray-100 px-3 py-1.5 rounded-lg border border-gray-200">
            <span className="text-teal-600 font-semibold text-sm">Q{questionIndex + 1}</span>
            <span className="text-gray-400 text-sm">/</span>
            <span className="text-gray-600 text-sm">{totalQuestions}</span>
            <div className="h-3 w-px bg-gray-300 mx-1" />
            <span className="text-gray-500 text-xs capitalize">{currentRound}</span>
          </div>
          
          <button
            onClick={handleEndInterview}
            disabled={isProcessing}
            className={`flex items-center gap-2 px-4 py-2 bg-red-500/10 border border-red-500/30 text-red-400 rounded-lg transition-all ${
              isProcessing 
                ? 'opacity-50 cursor-not-allowed' 
                : 'hover:bg-red-500/20'
            }`}
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-sm font-medium">Exiting...</span>
              </>
            ) : (
              <>
                <LogOut className="w-4 h-4" />
                <span className="text-sm font-medium">End Interview</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Content - Video + Sidebar Layout */}
      <main className="flex-1 flex gap-4 p-4 overflow-hidden">
        {/* Left Side - Video Frames & Controls */}
        <div className="flex-1 flex flex-col gap-4 min-w-0">
          {/* Video Frames Row */}
          <div className="flex-1 grid grid-cols-2 gap-4 min-h-0">

            {/* AI Interviewer Frame */}
            <div className="relative bg-gradient-to-br from-teal-50 to-white rounded-2xl overflow-hidden border border-teal-100 shadow-sm">
              <div className="absolute inset-0 flex items-center justify-center">
                <div className={`relative ${isAISpeaking ? "" : ""}`}>
                  {isAISpeaking && (
                    <>
                      <div className="absolute inset-0 bg-teal-400/30 rounded-full blur-2xl animate-pulse scale-150" />
                      <div className="absolute inset-0 bg-teal-500/20 rounded-full blur-3xl animate-ping opacity-75" />
                      <div className="absolute -inset-4 bg-teal-400/10 rounded-full animate-pulse delay-75 duration-1000" />
                      <div className="absolute -inset-8 bg-teal-300/10 rounded-full animate-pulse delay-150 duration-2000" />
                    </>
                  )}
                  <img 
                    src="/ai_orb.png" 
                    alt="AI Interviewer"
                    className={`w-48 h-48 object-contain relative z-10 transition-transform duration-500 ${
                      isAISpeaking ? "scale-110 drop-shadow-[0_0_15px_rgba(45,212,191,0.5)]" : "scale-100"
                    }`}
                  />
                </div>
              </div>
              
              {/* AI Label */}
              <div className="absolute bottom-4 left-4 flex items-center gap-2">
                <div className="bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-lg flex items-center gap-2 shadow-sm">
                  {isAISpeaking && (
                    <div className="flex items-center gap-0.5">
                      <div className="w-1 h-3 bg-teal-500 rounded-full animate-sound-wave" />
                      <div className="w-1 h-4 bg-teal-500 rounded-full animate-sound-wave animation-delay-100" />
                      <div className="w-1 h-3 bg-teal-500 rounded-full animate-sound-wave animation-delay-200" />
                    </div>
                  )}
                  <span className="text-gray-900 text-sm font-medium">AI Interviewer</span>
                </div>
              </div>
            </div>

            {/* Candidate Video Frame */}
            <div className="relative bg-slate-900 rounded-2xl overflow-hidden border border-white/10">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover mirror"
              />
              
              {/* Candidate Label */}
              <div className="absolute bottom-4 left-4 flex items-center gap-2">
                <div className="bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-lg flex items-center gap-2 shadow-sm">
                  {isListening && (
                    <div className="flex items-center gap-0.5">
                      <div className="w-1 h-3 bg-teal-500 rounded-full animate-sound-wave" />
                      <div className="w-1 h-4 bg-teal-500 rounded-full animate-sound-wave animation-delay-100" />
                      <div className="w-1 h-3 bg-teal-500 rounded-full animate-sound-wave animation-delay-200" />
                    </div>
                  )}
                  <span className="text-gray-900 text-sm font-medium">{interviewData.candidate_name}</span>
                </div>
              </div>

              {/* Recording indicator when speaking */}
              {isListening && (
                <div className="absolute top-4 right-4 flex items-center gap-2 bg-red-500/90 px-3 py-1.5 rounded-lg">
                  <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
                  <span className="text-black text-xs font-medium">REC</span>
                </div>
              )}
            </div>
          </div>

          {/* Controls */}
          <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-gray-200 shadow-md p-4 flex-shrink-0">
            <div className="flex items-center justify-center gap-4">
              {/* Start/Stop Speaking Buttons */}
              {/* Debug log for button state */}
              {(() => {
                // console.log("Controls State:", { awaitingAnswer, isAISpeaking, isProcessing, speechSupported });
                return null;
              })()}
              {!isListening ? (
                <button
                  onClick={handleStartSpeaking}
                  disabled={!awaitingAnswer || isAISpeaking || isProcessing || !speechSupported}
                  title={`Waiting: ${!awaitingAnswer}, AI Speaking: ${isAISpeaking}, Processing: ${isProcessing}`}
                  className={`flex items-center gap-3 px-8 py-3 rounded-xl font-semibold transition-all ${
                    awaitingAnswer && !isAISpeaking && !isProcessing && speechSupported
                      ? "bg-teal-600 text-white hover:bg-teal-700 shadow-lg shadow-teal-500/30"
                      : "bg-gray-200 text-gray-400 cursor-not-allowed"
                  }`}
                >
                  <Mic className="w-5 h-5" />
                  Start Speaking
                </button>
              ) : (
                <button
                  onClick={handleStopSpeaking}
                  className="flex items-center gap-3 px-8 py-3 rounded-xl font-semibold bg-red-600 text-white hover:bg-red-700 shadow-lg shadow-red-500/30 transition-all"
                >
                  <Square className="w-5 h-5" />
                  Stop & Submit
                </button>
              )}
              
              {/* Status indicator */}
              <div className="text-gray-600 text-sm">
                {isProcessing && (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processing...
                  </span>
                )}
                {isAISpeaking && (
                  <span className="flex items-center gap-2 text-teal-600">
                    <Volume2 className="w-4 h-4" />
                    AI Speaking...
                  </span>
                )}
                {awaitingAnswer && !isAISpeaking && !isProcessing && !isListening && (
                  <span>Ready for your answer</span>
                )}
              </div>
            </div>
            
            {/* Live transcript while speaking */}
            {(isListening || isTranscribing) && (transcript || interimTranscript) && (
              <div className="mt-4 bg-teal-50 border border-teal-100 rounded-xl p-4 shadow-inner">
                <p className="text-gray-900 text-sm font-semibold">
                  {transcript} <span className="text-gray-500">{interimTranscript}</span>
                  <span className="animate-pulse text-teal-600">|</span>
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar - Transcript */}
        <div className="w-80 bg-white/90 backdrop-blur-xl rounded-2xl border border-gray-200 shadow-sm flex flex-col flex-shrink-0 overflow-hidden">
          {/* Sidebar Header */}
          <div className="px-4 py-3 border-b border-gray-200 flex-shrink-0 bg-gray-50/50">
            <h3 className="text-gray-900 font-semibold text-base">Transcript</h3>
            <p className="text-gray-500 text-xs mt-0.5">Real-time conversation</p>
          </div>

          {/* Transcript Content */}
          <div 
            ref={transcriptContainerRef}
            className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar"
          >
            {transcripts.length === 0 && !streamingText && (
              <div className="text-center py-8">
                <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center mx-auto mb-3">
                  <Volume2 className="w-6 h-6 text-black/30" />
                </div>
                <p className="text-black/40 text-sm">Conversation will appear here...</p>
              </div>
            )}
            
            {/* Past Transcripts */}
            {transcripts.map((entry) => (
              <div key={entry.id} className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${
                    entry.speaker === "ai" 
                      ? "bg-teal-100" 
                      : "bg-gray-100"
                  }`}>
                    {entry.speaker === "ai" ? (
                      <img src="/ai_orb.png" alt="" className="w-3 h-3" />
                    ) : (
                      <span className="text-[8px] text-gray-700 font-bold">
                        {interviewData.candidate_name.split(' ').map(n => n[0]).join('')}
                      </span>
                    )}
                  </div>
                  <span className={`text-xs font-semibold ${
                    entry.speaker === "ai" ? "text-teal-700" : "text-gray-700"
                  }`}>
                    {entry.speaker === "ai" ? "AI Interviewer" : interviewData.candidate_name}
                  </span>
                  <span className="text-gray-400 text-[10px]">{formatTime(entry.timestamp)}</span>
                </div>
                <p className={`text-sm leading-relaxed pl-7 ${
                  entry.speaker === "ai" ? "text-gray-700" : "text-gray-600"
                }`}>
                  {entry.text}
                </p>
              </div>
            ))}

            {/* Streaming AI Text */}
            {(isAISpeaking && streamingText) && (
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded-full bg-teal-100 flex items-center justify-center flex-shrink-0">
                    <img src="/ai_orb.png" alt="" className="w-3 h-3" />
                  </div>
                  <span className="text-xs font-semibold text-teal-700">AI Interviewer</span>
                  <div className="flex items-center gap-0.5">
                    <div className="w-1 h-2 bg-teal-500 rounded-full animate-sound-wave" />
                    <div className="w-1 h-3 bg-teal-500 rounded-full animate-sound-wave animation-delay-100" />
                    <div className="w-1 h-2 bg-teal-500 rounded-full animate-sound-wave animation-delay-200" />
                  </div>
                </div>
                <p className="text-sm leading-relaxed pl-7 text-gray-700">
                  {streamingText}
                  <span className="animate-pulse text-teal-600 ml-0.5">|</span>
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      <audio ref={audioRef} className="hidden" />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// COMPLETED SCREEN
// ═══════════════════════════════════════════════════════════════════════════════

interface CompletedScreenProps {
  report: InterviewAnswerResponse["final_report"] | null;
  candidateName: string;
  wasEnded?: boolean;
}

function CompletedScreen({ report, candidateName, wasEnded }: CompletedScreenProps) {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-gradient-main flex items-center justify-center p-6">
      <div className="glass-card max-w-2xl w-full p-8 text-center">
        <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 ${
          wasEnded ? "bg-yellow-500/20" : "bg-teal-500/20"
        }`}>
          {wasEnded ? (
            <LogOut className="w-10 h-10 text-yellow-500" />
          ) : (
            <CheckCircle2 className="w-10 h-10 text-teal-500" />
          )}
        </div>

        <h1 className="text-3xl font-bold text-card-foreground mb-2">
          {wasEnded ? "Interview Ended" : "Interview Completed!"}
        </h1>
        <p className="text-muted-foreground mb-8">
          {wasEnded 
            ? `You have ended the interview early, ${candidateName}.`
            : `Thank you for completing your AI interview, ${candidateName}.`
          }
        </p>

        {/* Success message - no scores shown to candidates */}
        <div className="bg-teal-500/10 rounded-xl p-6 mb-8 text-left">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-teal-500/20 rounded-full flex items-center justify-center flex-shrink-0">
              <CheckCircle2 className="w-6 h-6 text-teal-500" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-card-foreground mb-2">
                {wasEnded ? "Interview Recorded" : "Successfully Submitted"}
              </h3>
              <p className="text-muted-foreground">
                {wasEnded 
                  ? "Your responses have been recorded. The recruiter will review your partial interview."
                  : "Your interview has been recorded successfully. The recruiter will review your responses and contact you with the next steps."
                }
              </p>
            </div>
          </div>
        </div>

        <p className="text-muted-foreground mb-6">
          {wasEnded 
            ? "You may be contacted for a follow-up based on your responses."
            : "We appreciate your time and effort. Good luck!"
          }
        </p>

        <button
          onClick={() => navigate("/candidate")}
          className="w-full py-4 rounded-xl bg-teal-500 text-white font-semibold hover:bg-teal-600 transition-colors"
        >
          Return to Dashboard
        </button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════

export default function CandidateInterview() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  
  const [phase, setPhase] = useState<InterviewPhase>("device-test");
  const [interviewData, setInterviewData] = useState<InterviewStartResponse | null>(null);
  const [finalReport, setFinalReport] = useState<InterviewAnswerResponse["final_report"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wasEnded, setWasEnded] = useState(false);

  const handleDeviceTestComplete = async () => {
    setPhase("connecting");
    
    try {
      const data = await startAIInterview(Number(jobId));
      setInterviewData(data);
      
      setTimeout(() => {
        setPhase("interview");
      }, 3000);
    } catch (err: any) {
      console.error("Failed to start interview:", err);
      setError(err.response?.data?.detail || "Failed to start interview. Please try again.");
      setPhase("device-test");
    }
  };

  const handleInterviewComplete = (report: InterviewAnswerResponse["final_report"] | null | { interview_complete: boolean }) => {
    setFinalReport(report as InterviewAnswerResponse["final_report"] | null);
    setWasEnded(false);
    setPhase("completed");
  };

  const handleInterviewEnd = () => {
    setWasEnded(true);
    setPhase("completed");
  };

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-main flex items-center justify-center p-6">
        <div className="glass-card max-w-md w-full p-8 text-center">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-card-foreground mb-2">Something went wrong</h2>
          <p className="text-muted-foreground mb-6">{error}</p>
          <div className="flex gap-4">
            <button
              onClick={() => setError(null)}
              className="flex-1 py-3 rounded-xl bg-teal-500/10 text-teal-600 font-medium hover:bg-teal-500/20 transition-colors flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Try Again
            </button>
            <button
              onClick={() => navigate("/candidate")}
              className="flex-1 py-3 rounded-xl bg-muted text-muted-foreground font-medium hover:bg-muted/80 transition-colors"
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  switch (phase) {
    case "device-test":
      return <DeviceTest onComplete={handleDeviceTestComplete} />;
    case "connecting":
      return <ConnectingScreen />;
    case "interview":
      return interviewData ? (
        <InterviewRoom 
          interviewData={interviewData} 
          onComplete={handleInterviewComplete}
          onEnd={handleInterviewEnd}
        />
      ) : null;
    case "completed":
      return (
        <CompletedScreen 
          report={finalReport} 
          candidateName={interviewData?.candidate_name || "Candidate"}
          wasEnded={wasEnded}
        />
      );
    default:
      return null;
  }
}
