import axios from 'axios';

// Base URL from environment variable
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://cocode-kpe8.onrender.com';

// Base API configuration
const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor (add auth token if needed)
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor (handle errors globally)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Handle unauthorized
      localStorage.removeItem('token');
      // window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;

// Health check
export const healthCheck = async () => {
  const response = await api.get('/');
  return response.data;
};

// Recruiter Signup
export interface RecruiterSignupData {
  name: string;
  email: string;
  password: string;
  company_name: string;
}

export interface SignupResponse {
  access_token: string;
  token_type: string;
  role: string;
}

export const recruiterSignup = async (data: RecruiterSignupData): Promise<SignupResponse> => {
  const response = await api.post<SignupResponse>('/recruiters/signup', data);

  // Store token and role in localStorage
  if (response.data.access_token) {
    localStorage.setItem('token', response.data.access_token);
    localStorage.setItem('role', response.data.role);
  }

  return response.data;
};

// Candidate Signup
export interface CandidateSignupData {
  name: string;
  email: string;
  password: string;
}

export interface CandidateSignupResponse {
  message: string;
  access_token: string;
  token_type: string;
}

export const candidateSignup = async (data: CandidateSignupData): Promise<CandidateSignupResponse> => {
  const response = await api.post<CandidateSignupResponse>('/candidates/signup', data);

  // Store token and role in localStorage
  if (response.data.access_token) {
    localStorage.setItem('token', response.data.access_token);
    localStorage.setItem('role', 'candidate');
    localStorage.setItem('userName', data.name || '');
  }

  return response.data;
};

// Login (Recruiter or Candidate)
export interface LoginData {
  username: string; // email
  password: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  role: string;
  user_name: string;
}

export const login = async (data: LoginData): Promise<LoginResponse> => {
  // OAuth2PasswordRequestForm expects form data, not JSON
  const formData = new URLSearchParams();
  formData.append('username', data.username);
  formData.append('password', data.password);

  const response = await api.post<LoginResponse>('/auth/login', formData, {
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  });

  // Store token, role, and user name in localStorage
  if (response.data.access_token) {
    localStorage.setItem('token', response.data.access_token);
    localStorage.setItem('role', response.data.role);
    localStorage.setItem('userName', response.data.user_name || '');
  }

  return response.data;
};

// Candidate APIs
export interface CandidateJob {
  id: number;
  title: string;
  description: string;
  role_level: string;
  difficulty: string;
  experience_min: number;
  experience_max: number;
  core_skills: string; // JSON string
  optional_skills: string; // JSON string
  interview_domains: string; // JSON string
  status: string;
  recruiter_id: number;
  shortlist_top_n: number | null;
  shortlist_after_days: number | null;
  created_at: string;
  updated_at: string;
}

export const getCandidateJobs = async (): Promise<CandidateJob[]> => {
  const response = await api.get<CandidateJob[]>('/candidates/jobs');
  return response.data;
};

// Job Management APIs
export interface JobCreateData {
  title: string;
  role_level?: string;
  experience_min?: number;
  experience_max?: number;
  difficulty?: string;
  dsa_round?: boolean;
}

export interface JobCreateResponse {
  job_id: number;
  status: string;
}

export interface JobUpdateData {
  title?: string;
  role_level?: string;
  experience_min?: number;
  experience_max?: number;
  difficulty?: string;
  description?: string;
}

export interface AIDescriptionResponse {
  description: string;
  generated_by: string;
}

export interface AISetupResponse {
  domains: string[];
  core_skills: string[];
  optional_skills: string[];
  generated_by: string;
}

export interface JobInterviewSetupData {
  domains: string[];
  core_skills: string[];
  optional_skills?: string[];
}

// 1. Create Job (Draft)
export const createJob = async (data: JobCreateData): Promise<JobCreateResponse> => {
  const response = await api.post<JobCreateResponse>('/jobs', data);
  return response.data;
};

// 2. Get All Jobs
export interface JobListItem {
  id: number;
  title: string;
  role_level?: string;
  experience_min?: number;
  experience_max?: number;
  difficulty?: string;
  status: string;
  stage?: string;
  description?: string;
  domains: string[];
  core_skills: string[];
  optional_skills: string[];
  applicants: number;
  created_at?: string;
}

export const getAllJobs = async (): Promise<JobListItem[]> => {
  const response = await api.get<JobListItem[]>('/jobs');
  return response.data;
};

// 3. Get Job Details
export const getJob = async (jobId: number) => {
  const response = await api.get(`/jobs/${jobId}`);
  return response.data;
};

// 3. Generate AI Description
export const generateAIDescription = async (jobId: number): Promise<AIDescriptionResponse> => {
  const response = await api.post<AIDescriptionResponse>(`/jobs/${jobId}/ai-description`);
  return response.data;
};

// 4. Update Job
export const updateJob = async (jobId: number, data: JobUpdateData) => {
  const response = await api.put(`/jobs/${jobId}`, data);
  return response.data;
};

// 5. Generate AI Setup
export const generateAISetup = async (jobId: number): Promise<AISetupResponse> => {
  const response = await api.post<AISetupResponse>(`/jobs/${jobId}/ai-setup`);
  return response.data;
};

// 6. Save Interview Setup
export const saveInterviewSetup = async (jobId: number, data: JobInterviewSetupData) => {
  const response = await api.put(`/jobs/${jobId}/setup`, data);
  return response.data;
};

// 7. Finalize Job
export const finalizeJob = async (jobId: number) => {
  const response = await api.post(`/jobs/${jobId}/finalize`);
  return response.data;
};

// =====================================================
// CANDIDATE APPLICATION APIs
// =====================================================

export interface ApplyJobResponse {
  message: string;
  application_id: number;
  resume_id: number;
  github_url: string | null;
  candidate_id: number;
}

export const applyToJob = async (
  jobId: number,
  resume: File,
  githubUrl?: string
): Promise<ApplyJobResponse> => {
  const formData = new FormData();
  formData.append('job_id', jobId.toString());
  formData.append('resume', resume);
  if (githubUrl) {
    formData.append('github_url', githubUrl);
  }

  const response = await api.post<ApplyJobResponse>('/candidates/apply', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

// Get GitHub OAuth URL
export const getGitHubLoginUrl = (userId: number, resumeId?: number): string => {
  const base = `${api.defaults.baseURL}/auth/github/login?user_id=${userId}`;
  return resumeId ? `${base}&resume_id=${resumeId}` : base;
};

// =====================================================
// PROJECT MAPPING APIs
// =====================================================

export interface ResumeProject {
  name: string;
  description: string;
  technologies: string[];
  is_mapped: boolean;
}

export interface ResumeProjectsResponse {
  resume_id: number;
  projects: ResumeProject[];
  total_projects: number;
  mapped_count: number;
}

export const getResumeProjects = async (resumeId: number): Promise<ResumeProjectsResponse> => {
  const response = await api.get<ResumeProjectsResponse>(`/projects/resume/${resumeId}/projects`);
  return response.data;
};

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  updated_at: string;
  private: boolean;
}

export interface GitHubReposResponse {
  total_repos: number;
  repos: GitHubRepo[];
}

export const getGitHubRepos = async (): Promise<GitHubReposResponse> => {
  const response = await api.get<GitHubReposResponse>('/projects/github/repos');
  return response.data;
};

export interface GitHubStatusResponse {
  connected: boolean;
  username?: string;
  avatar_url?: string;
  profile_url?: string;
}

export const checkGitHubStatus = async (): Promise<GitHubStatusResponse> => {
  const response = await api.get<GitHubStatusResponse>('/projects/github/status');
  return response.data;
};

export interface MapRepoResponse {
  message: string;
  mapping_id: number;
  status: string;
}

export const mapProjectToRepo = async (
  resumeId: number,
  projectName: string,
  repoFullName: string
): Promise<MapRepoResponse> => {
  const params = new URLSearchParams({
    resume_id: resumeId.toString(),
    project_name: projectName,
    repo_full_name: repoFullName
  });
  const response = await api.post<MapRepoResponse>(`/projects/map-repo?${params.toString()}`);
  return response.data;
};

// =====================================================
// CANDIDATE MY APPLICATIONS APIs
// =====================================================

export interface MyApplicationJob {
  id: number;
  title: string;
  role_level: string;
  experience_min: number;
  experience_max: number;
  difficulty: string;
  status: string;
  description: string;
  core_skills: string[];
  optional_skills: string[];
  interview_domains: string[];
  dsa_round?: boolean;
  created_at: string | null;
}

export interface MyApplication {
  application_id: number;
  status: string;
  coding_round_status: string;  // "pending" | "in_progress" | "completed"
  applied_at: string | null;
  resume_id: number;
  job: MyApplicationJob;
  company_name: string;
}

export interface MyApplicationsResponse {
  total_applications: number;
  applications: MyApplication[];
}

export const getMyApplications = async (): Promise<MyApplicationsResponse> => {
  const response = await api.get<MyApplicationsResponse>('/candidates/my-applications');
  return response.data;
};

// ==================== SHORTLISTING ====================

// Get jobs with stage "application" for shortlisting
export const getJobsForShortlisting = async (): Promise<JobListItem[]> => {
  const response = await api.get<JobListItem[]>('/jobs');
  // Filter to only return jobs in application stage
  return response.data.filter(job => job.stage === 'application');
};

// Shortlisting result interfaces
export interface ShortlistRepo {
  id: number;
  project_name: string;
  repo_name: string;
  repo_url: string;
  is_private: boolean;
  primary_language: string;
  commit_count: number;
  total_contributors: number;
  candidate_commit_count: number;
  first_commit_at: string | null;
  last_commit_at: string | null;
  avg_commits_per_day: number;
  active_days: number;
  longest_gap_days: number;
  commit_burst_score: number;
  weekend_commit_ratio: number;
  structure: Record<string, unknown>;
  has_readme: boolean;
  has_tests: boolean;
  has_ci: boolean;
  has_docker: boolean;
  created_at: string | null;
}

// Detailed evaluation stages from the pipeline
export interface HardFilterStage {
  passed: boolean;
  matched_core_skills: string[];
  missing_signals: string[];
  reasoning: Array<{
    claim: string;
    evidence: string;
    source: string;
  }>;
  confidence: number;
}

export interface ProjectInterpretation {
  name: string;
  domain: string;
  inferred_tech_stack: string[];
  evidence: string;
  confidence: number;
}

export interface GitHubProjectAnalysis {
  project_name: string;
  repo_name: string | null;
  repo_url: string | null;
  github_matched: boolean;
  ownership: string;
  contribution_ratio: number;
  engineering_signals: Record<string, unknown>;
  professionalism_score: number;
  authenticity_label: string;
  score_breakdown: Record<string, string>;
}

export interface ScoredSkill {
  skill: string;
  skill_type: string;
  evidence_tier: string;
  sources: string[];
  base_score: number;
  adjusted_score: number;
  score_notes: string[];
  is_core: boolean;
  is_optional: boolean;
}

export interface ShortlistEvaluation {
  resume_id: number;
  candidate_id: number;
  job_id: number | null;
  pipeline_completed: boolean;
  stages: {
    hard_filter: HardFilterStage;
    project_interpreter: {
      interpreted_projects: ProjectInterpretation[];
      overall_confidence: number;
    };
    github_analyzer: {
      github_available: boolean;
      repos_matched?: number;
      repos_total?: number;
      project_github_analysis: GitHubProjectAnalysis[];
      overall_github_score: number;
      summary: {
        repos_analyzed: number;
        authentic_count: number;
        tutorial_count: number;
        low_confidence_count?: number;
        verdict: string;
      };
    };
    skill_classifier: {
      classified_skills: Array<{
        skill: string;
        skill_type: string;
        evidence_tier: string;
        sources: string[];
        reasoning: string;
      }>;
    };
    skill_scorer: {
      scored_skills: ScoredSkill[];
      role_level: string;
      total_core_skills_required: number;
      core_skills_found: number;
      core_skills_found_list: string[];
      core_skills_missing: string[];
      core_skill_match_ratio: number;
      avg_core_skill_score: number;
      github_raw_score: number;
      github_effective_score: number;
      final_eligibility_score: number;
      score_formula: string;
    };
    ai_reviewer?: AIReviewResult;
  };
  passed: boolean;
  decision: string;
  decision_reason: string;
  final_score: number;
  ai_review?: AIReviewResult;
  summary: {
    core_skills_matched: number;
    core_skills_required: number;
    github_repos_verified: number;
    github_professionalism: number;
    github_verdict: string;
    decision: string;
    decision_display: string;
  };
  decision_matrix: {
    thresholds: {
      ai_interview: string;
      manual_review: string;
      reject: string;
    };
    candidate_score: number;
    outcome: string;
  };
}

// AI Review types
export interface AIReviewStrength {
  point: string;
  detail: string;
}

export interface AIReviewResult {
  overall_assessment: string;
  strengths: AIReviewStrength[];
  weaknesses: AIReviewStrength[];
  notable_observations: string[];
  recommendation: string;
  recommendation_reasoning: string;
  interview_focus_areas: string[];
  red_flags: string[];
  green_flags: string[];
  review_generated: boolean;
}

export interface ShortlistedResume {
  resume_id: number;
  candidate_id: number;
  candidate_name: string | null;
  candidate_email: string | null;
  job_id: number;
  resume_url: string;
  resume_text: string | null;
  resume_summary: string | null;
  resume_structured: string | null;
  github_url: string | null;
  github_verified: boolean;
  github_score: number | null;
  created_at: string | null;
  github_repos: ShortlistRepo[];
  total_repos: number;
  shortlist_evaluation: ShortlistEvaluation;
}

export interface ShortlistingResponse {
  job_id: number;
  total_resumes: number;
  resumes: ShortlistedResume[];
}

export const runShortlisting = async (jobId: number): Promise<ShortlistingResponse> => {
  const response = await api.get<ShortlistingResponse>(`/shortlist/resumes/${jobId}`);
  return response.data;
};

// Get jobs in application stage (for shortlisting dropdown)
export interface ApplicationStageJob {
  id: number;
  title: string;
  role_level: string;
  applicants: number;
}

export const getJobsInApplicationStage = async (): Promise<ApplicationStageJob[]> => {
  const response = await api.get<ApplicationStageJob[]>('/jobs/application-stage');
  return response.data;
};

// Manual Review
export interface ReviewCandidateRequest {
  decision: "proceed" | "reject";
  job_id?: number;
}

export const reviewCandidate = async (resumeId: number, data: ReviewCandidateRequest) => {
  const response = await api.put(`/shortlist/review/${resumeId}`, data);
  return response.data;
};

// Get all recruiter jobs (for AI Interview Results)
export const getAllRecruiterJobs = async (): Promise<ApplicationStageJob[]> => {
  const response = await api.get<ApplicationStageJob[]>('/jobs/all-jobs');
  return response.data;
};


// =====================================================
// AI INTERVIEW APIs
// =====================================================

export interface InterviewStartResponse {
  message: string;
  interview_id: string;
  candidate_id: number;
  job_id: number;
  candidate_name: string;
  candidate_email: string;
  config: Record<string, unknown>;
  speech_text: string;
  next_question: string | null;
  next_action: "wait_for_acknowledgment" | "wait_for_answer" | "end_interview";
  current_round: string;
  current_question_index: number;
  total_questions: number;
  technical_questions: number;
  behavioral_questions: number;
  status: string;
  started_at: string;
}

export interface InterviewAnswerResponse {
  interview_id: string;
  speech_text: string;
  next_action: "wait_for_acknowledgment" | "wait_for_answer" | "end_interview";
  next_question: string | null;
  current_round: string;
  current_question_index: number;
  interview_complete: boolean;
  final_report: {
    total_score: number;
    max_score: number;
    percentage: number;
    technical_score: number;
    technical_max: number;
    behavioral_score: number;
    behavioral_max: number;
    questions_answered: number;
    total_questions: number;
    responses: Array<{
      question: string;
      answer: string;
      evaluation: {
        score: number;
        feedback: string;
        keywords_matched: string[];
      };
      round: string;
      answered_at: string;
    }>;
    completed_at: string;
  } | null;
}

export interface InterviewSessionResponse {
  interview_id: string;
  candidate_id: number;
  candidate_name: string;
  candidate_email: string;
  job_id: number;
  job_title: string;
  config: Record<string, unknown>;
  interview_plan: Record<string, unknown>;
  current_round: string;
  current_question_index: number;
  responses: Array<{
    question: string;
    answer: string;
    evaluation: Record<string, unknown>;
    round: string;
    answered_at: string;
  }>;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface EligibleInterviewJob {
  job_id: number;
  job_title: string;
  company_name: string;
  selected_for_interview: boolean;
  interview_status: string | null;
  interview_id: string | null;
}

// Start AI Interview
export const startAIInterview = async (jobId: number): Promise<InterviewStartResponse> => {
  const response = await api.post<InterviewStartResponse>(`/ai-interview/start/${jobId}`);
  return response.data;
};

// Submit Answer
export const submitInterviewAnswer = async (
  interviewId: string,
  answer: string
): Promise<InterviewAnswerResponse> => {
  const response = await api.post<InterviewAnswerResponse>(
    `/ai-interview/session/${interviewId}/answer`,
    { answer }
  );
  return response.data;
};

// Get Interview Session
export const getInterviewSession = async (interviewId: string): Promise<InterviewSessionResponse> => {
  const response = await api.get<InterviewSessionResponse>(`/ai-interview/session/${interviewId}`);
  return response.data;
};

// Get eligible jobs for AI interview (candidate)
export const getEligibleInterviewJobs = async (): Promise<EligibleInterviewJob[]> => {
  const response = await api.get<{ jobs: EligibleInterviewJob[] }>('/candidates/eligible-interviews');
  return response.data.jobs;
};

// Exit Interview Early
export interface ExitInterviewResponse {
  message: string;
  interview_id: string;
  status: string;
  completed_at: string;
  questions_answered: number;
  total_questions: number;
  questions_skipped: number;
}

export const exitInterview = async (interviewId: string): Promise<ExitInterviewResponse> => {
  const response = await api.post<ExitInterviewResponse>(
    `/ai-interview/session/${interviewId}/exit`
  );
  return response.data;
};

// Text to Speech - returns audio blob
export const textToSpeech = async (text: string): Promise<Blob> => {
  const response = await api.post(
    '/ai-interview/tts',
    { text },
    { responseType: 'blob' }
  );
  return response.data;
};

// Speech to Text - Direct call to Deepgram
export const speechToText = async (audioBlob: Blob): Promise<string> => {
  const apiKey = import.meta.env.VITE_DEEPGRAM_API_KEY;

  if (!apiKey) {
    console.error("Missing Deepgram API Key");
    // Fallback or throw
    throw new Error("STT Configuration Error: Missing API Key");
  }

  const response = await fetch("https://api.deepgram.com/v1/listen?model=nova-2&punctuate=true&language=en", {
    method: "POST",
    headers: {
      "Authorization": `Token ${apiKey}`,
      "Content-Type": "audio/webm",
    },
    body: audioBlob,
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("Deepgram API Error:", errorText);
    throw new Error(`Deepgram API Error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  const transcript = data.results?.channels?.[0]?.alternatives?.[0]?.transcript || "";
  return transcript.trim();
};

// =====================================================
// AI INTERVIEW RESULTS APIs (Recruiter)
// =====================================================

export interface InterviewResultSummary {
  interview_id: string;
  candidate_id: number;
  candidate_name: string;
  candidate_email: string;
  percentage: number;
  performance_level: string;
  hiring_recommendation: string;
  technical_percentage: number;
  behavioral_percentage: number;
  interview_completed_at: string;
  reviewed_by_recruiter: boolean;
  // Security data
  security_score: number | null;
  security_risk_level: string | null;
}

export interface PendingInterview {
  interview_id: string;
  candidate_id: number;
  candidate_name: string;
  candidate_email: string;
  status: string;
  current_round: string;
  current_question_index: number;
  started_at: string | null;
}

export interface InterviewResultsListResponse {
  job_id: number;
  job_title: string;
  total_completed: number;
  total_pending: number;
  completed_interviews: InterviewResultSummary[];
  pending_interviews: PendingInterview[];
}

export interface QuestionEvaluation {
  question_number: number;
  question: string;
  answer: string;
  round: string;
  score: number;
  max_score: number;
  feedback: string;
  strengths: string[];
  improvements: string[];
  correctness?: { score: number; feedback: string };
  depth?: { score: number; feedback: string };
  keywords_matched?: string[];
  star_analysis?: Record<string, unknown>;
}

export interface SoftSkillAssessment {
  score: number;
  note: string;
}

export interface InterviewResultDetail {
  interview_id: string;
  candidate: {
    id: number;
    name: string;
    email: string;
    resume_summary: string | null;
  };
  job: {
    id: number;
    title: string;
  };
  scores: {
    total_score: number;
    max_score: number;
    percentage: number;
    average_score: number;
    performance_level: string;
  };
  technical_round: {
    score: number;
    max_score: number;
    percentage: number;
    questions_count: number;
  };
  behavioral_round: {
    score: number;
    max_score: number;
    percentage: number;
    questions_count: number;
  };
  question_evaluations: QuestionEvaluation[];
  analysis: {
    overall_strengths: string[];
    areas_for_improvement: string[];
    technical_skills_demonstrated: string[];
    soft_skills_assessment: {
      communication?: SoftSkillAssessment;
      problem_solving?: SoftSkillAssessment;
      clarity?: SoftSkillAssessment;
      confidence?: SoftSkillAssessment;
    };
  };
  recommendation: {
    hiring_recommendation: string;
    executive_summary: string;
  };
  metadata: {
    interview_started_at: string | null;
    interview_completed_at: string;
    reviewed_by_recruiter: boolean;
    recruiter_notes: string | null;
  };
}

// Get all interview results for a job (recruiter)
export const getInterviewResults = async (jobId: number): Promise<InterviewResultsListResponse> => {
  const response = await api.get<InterviewResultsListResponse>(`/ai-interview/results/${jobId}`);
  return response.data;
};

// Get detailed interview result (recruiter)
export const getInterviewResultDetail = async (interviewId: string): Promise<InterviewResultDetail> => {
  const response = await api.get<InterviewResultDetail>(`/ai-interview/result/${interviewId}`);
  return response.data;
};

// Update recruiter notes
export const updateRecruiterNotes = async (interviewId: string, notes: string): Promise<void> => {
  await api.patch(`/ai-interview/result/${interviewId}/notes`, { notes });
};

// =====================================================
// SECURITY REPORT APIs (Recruiter)
// =====================================================

export interface SecurityTimelineEvent {
  id: number;
  event_type: string;
  timestamp: number;
  risk_added: number;
  image_url: string | null;
}

export interface SecurityReportDetail {
  interview_id: string;
  candidate: {
    id: number | null;
    name: string;
    email: string | null;
  };
  job: {
    id: number;
    title: string;
  };
  security_score: number;
  risk_level: string;
  metrics: {
    looking_away_percent: number;
    no_face_percent: number;
    tab_hidden_percent: number;
  };
  event_counts: {
    tab_switch_count: number;
    multiple_faces_count: number;
    fullscreen_exit_count: number;
  };
  timeline: SecurityTimelineEvent[];
  summary_timeline: Array<{
    timestamp: number;
    event_type: string;
    risk_added: number;
    image_url: string;
  }>;
}

// Get detailed security report (recruiter)
export const getSecurityReportDetail = async (interviewId: string): Promise<SecurityReportDetail> => {
  const response = await api.get<SecurityReportDetail>(`/ai-interview/security/${interviewId}`);
  return response.data;
};

// ========== CODING SESSION API ==========

export interface CodingQuestion {
  id: string;
  title: string;
  description: string;
  function_name: string;
  difficulty: string;
  visible_testcases: string | any[];
  hidden_testcases: string | any[];
}

export interface CodingSession {
  session_id: string;
  questions: CodingQuestion[];
  current_question_index: number;
  status: string;
  submissions?: any[];
  created_at?: string;
}

export interface CodeExecutionResult {
  stdout?: string;
  stderr?: string;
  code?: number;
  error?: string;
}

export interface CodeSubmissionResult {
  success: boolean;
  test_results: {
    visible: any[];
    hidden: any[];
    passed: number;
    failed: number;
    total: number;
  };
  next_question_index: number;
  session_status: string;
}

// Start a new coding session
export const startCodingSession = async (jobId: number): Promise<CodingSession> => {
  const response = await api.post<CodingSession>('/coding/session/start', { job_id: jobId });
  return response.data;
};

// Get coding session details
export const getCodingSession = async (sessionId: string): Promise<CodingSession> => {
  const response = await api.get<CodingSession>(`/coding/session/${sessionId}`);
  return response.data;
};

// Execute code (unlimited runs for test)
export const executeCode = async (
  sessionId: string,
  code: string,
  language: string = 'python',
  stdin: string = ''
): Promise<CodeExecutionResult> => {
  const response = await api.post<CodeExecutionResult>('/coding/execute', {
    session_id: sessionId,
    code,
    language,
    stdin,
  });
  return response.data;
};

// Submit code (once per question)
export const submitCode = async (
  sessionId: string,
  questionIndex: number,
  code: string,
  language: string
): Promise<CodeSubmissionResult> => {
  const response = await api.post<CodeSubmissionResult>('/coding/submit', {
    session_id: sessionId,
    question_index: questionIndex,
    code,
    language,
  });
  return response.data;
};

// ========== AI CODE REVIEW INTERVIEW ==========

export interface CodeReviewStartResponse {
  submission_id: number;
  interview_id: string;
  speech_text: string;
  next_action: string;
  // Fields for immediate completion (template/no code case)
  interview_complete?: boolean;
  next_question_index?: number;
  coding_round_complete?: boolean;
}

export interface CodeReviewAnswerResponse {
  submission_id: number;
  speech_text: string;
  next_action: string;
  interview_complete: boolean;
  evaluation: any | null;
  // New fields for auto-progression
  next_question_index: number;
  session_status: string;
  coding_round_complete: boolean;
}

export interface CodeReviewStatusResponse {
  submission_id: number;
  status: string;
  responses: any[];
  evaluation: any | null;
  interview_id: string | null;
}

export interface EndCodingSessionResponse {
  message: string;
  session_id: string;
  status: string;
  questions_answered?: number;
  total_questions?: number;
}

export const startCodeReviewInterview = async (submissionId: number): Promise<CodeReviewStartResponse> => {
  const response = await api.post<CodeReviewStartResponse>(`/coding/interview/start?submission_id=${submissionId}`);
  return response.data;
};

export const submitCodeReviewAnswer = async (submissionId: number, answer: string): Promise<CodeReviewAnswerResponse> => {
  const response = await api.post<CodeReviewAnswerResponse>('/coding/interview/answer', {
    submission_id: submissionId,
    answer,
  });
  return response.data;
};

export const getCodeReviewStatus = async (submissionId: number): Promise<CodeReviewStatusResponse> => {
  const response = await api.get<CodeReviewStatusResponse>(`/coding/interview/status/${submissionId}`);
  return response.data;
};

export const endCodingSession = async (sessionId: string): Promise<EndCodingSessionResponse> => {
  const response = await api.post<EndCodingSessionResponse>(`/coding/session/${sessionId}/end`);
  return response.data;
};

// =====================================================
// DSA ROUND ANALYSIS APIs (Recruiter)
// =====================================================

export interface DSAJob {
  id: number;
  title: string;
  role_level: string | null;
  applicants: number;
}

export interface CodingResultSummary {
  session_id: string;
  candidate_id: number;
  candidate_name: string;
  candidate_email: string | null;
  percentage: number;
  performance_level: string;
  hiring_recommendation: string;
  easy_passed: number;
  easy_total: number;
  medium_passed: number;
  medium_total: number;
  session_completed_at: string | null;
  reviewed_by_recruiter: boolean;
  // Security data
  security_score: number | null;
  security_risk_level: string | null;
}

export interface PendingCodingSession {
  session_id: string;
  candidate_id: number;
  candidate_name: string;
  candidate_email: string | null;
  status: string;
  current_question_index: number;
  started_at: string | null;
}

export interface CodingResultsListResponse {
  job_id: number;
  job_title: string;
  total_completed: number;
  total_pending: number;
  completed_sessions: CodingResultSummary[];
  pending_sessions: PendingCodingSession[];
}

export interface CodeQualityScore {
  score: number;
  note: string;
}

export interface CodingResultDetail {
  session_id: string;
  candidate: {
    id: number;
    name: string;
    email: string | null;
    resume_summary: string | null;
  };
  job: {
    id: number;
    title: string;
  };
  scores: {
    total_score: number;
    max_score: number;
    percentage: number;
    performance_level: string;
  };
  easy_question: {
    score: number;
    passed: number;
    total: number;
  };
  medium_question: {
    score: number;
    passed: number;
    total: number;
  };
  question_evaluations: Array<{
    question_index: number;
    question_title: string;
    difficulty: string;
    submitted_code: string;
    language: string;
    test_results: {
      passed: number;
      failed: number;
      total: number;
      visible: any[];
      hidden: any[];
    };
    score: number;
    max_score: number;
    code_review: {
      status: string;
      understands_code: boolean;
      can_optimize: boolean;
      evaluation: any;
      responses: any[];
    };
  }>;
  analysis: {
    overall_strengths: string[];
    areas_for_improvement: string[];
    technical_skills_demonstrated: string[];
    code_quality_assessment: {
      readability?: CodeQualityScore;
      efficiency?: CodeQualityScore;
      correctness?: CodeQualityScore;
      edge_cases?: CodeQualityScore;
    };
  };
  recommendation: {
    hiring_recommendation: string;
    executive_summary: string;
  };
  metadata: {
    session_started_at: string | null;
    session_completed_at: string | null;
    reviewed_by_recruiter: boolean;
    recruiter_notes: string | null;
  };
}

// Get jobs with DSA round enabled
export const getJobsWithDSARound = async (): Promise<DSAJob[]> => {
  const response = await api.get<DSAJob[]>('/coding-results/jobs-with-dsa');
  return response.data;
};

// Get coding results for a job
export const getCodingResults = async (jobId: number): Promise<CodingResultsListResponse> => {
  const response = await api.get<CodingResultsListResponse>(`/coding-results/${jobId}`);
  return response.data;
};

// Get detailed coding result
export const getCodingResultDetail = async (sessionId: string): Promise<CodingResultDetail> => {
  const response = await api.get<CodingResultDetail>(`/coding-results/detail/${sessionId}`);
  return response.data;
};

// Update recruiter notes for coding result
export const updateCodingResultNotes = async (sessionId: string, notes: string): Promise<void> => {
  await api.patch(`/coding-results/detail/${sessionId}/notes`, { notes });
};

// =====================================================
// DSA ROUND SECURITY APIs
// =====================================================

export interface CodingSessionSecurity {
  session_id: string;
  candidate: {
    id: number | null;
    name: string;
    email: string | null;
  };
  job: {
    id: number;
    title: string;
  };
  security_score: number;
  risk_level: string;
  metrics: {
    looking_away_percent: number;
    no_face_percent: number;
    tab_hidden_percent: number;
  };
  event_counts: {
    tab_switch_count: number;
    multiple_faces_count: number;
    fullscreen_exit_count: number;
  };
  timeline: Array<{
    id: number;
    event_type: string;
    timestamp: number;
    risk_added: number;
    image_url: string | null;
  }>;
  summary_timeline: unknown[];
}

// Get security report for a coding session
export const getCodingSessionSecurity = async (sessionId: string): Promise<CodingSessionSecurity> => {
  const response = await api.get<CodingSessionSecurity>(`/coding-results/security/${sessionId}`);
  return response.data;
};


// =====================================================================
// FINAL REPORT API
// =====================================================================

export interface FinalReportJob {
  id: number;
  title: string;
  role_level: string | null;
  has_dsa_round: boolean;
  candidates_evaluated: number;
}

export interface AggregateScore {
  aggregate_score: number;
  performance_level: string;
  hiring_recommendation: string;
  weights: {
    resume: number;
    coding: number;
    interview: number;
  };
}

export interface ResumeGitHub {
  available: boolean;
  repos_analyzed: number;
  authentic_count: number;
  tutorial_count: number;
  verdict: string;
  overall_score: number;
}

export interface ResumeProject {
  name: string;
  domain: string;
  tech_stack: string[];
  confidence: number;
}

export interface ResumeScore {
  score: number;
  selected_for_interview: boolean;
  decision: string;
  decision_reason: string;
  passed: boolean;
  core_skills_matched: string[];
  core_skills_missing: string[];
  core_match_ratio: number;
  avg_core_score: number;
  github: ResumeGitHub;
  projects: ResumeProject[];
  strengths: string[];
  weaknesses: string[];
  overall_assessment: string;
  recommendation: string;
  recommendation_reasoning: string;
  interview_focus_areas: string[];
  red_flags: string[];
  green_flags: string[];
  notable_observations: string[];
}

export interface CodingScore {
  score: number;
  total_score: number;
  max_score: number;
  performance_level: string;
  easy_passed: number;
  easy_total: number;
  medium_passed: number;
  medium_total: number;
  hiring_recommendation: string;
  strengths: string[];
  improvements: string[];
  executive_summary: string | null;
}

export interface InterviewScore {
  score: number;
  total_score: number;
  max_score: number;
  average_score: number;
  performance_level: string;
  technical_score: number;
  technical_max: number;
  technical_percentage: number;
  behavioral_score: number;
  behavioral_max: number;
  behavioral_percentage: number;
  hiring_recommendation: string;
  strengths: string[];
  improvements: string[];
  technical_skills: string[];
  soft_skills: Record<string, unknown>;
  executive_summary: string | null;
}

export interface CandidateReport {
  rank: number;
  candidate_id: number;
  candidate_name: string;
  candidate_email: string;
  aggregate: AggregateScore;
  resume: ResumeScore;
  coding: CodingScore | null;
  interview: InterviewScore;
}

export interface FinalReport {
  job_id: number;
  job_title: string;
  has_dsa_round: boolean;
  total_candidates: number;
  weights: {
    resume: number;
    coding: number;
    interview: number;
  };
  candidates: CandidateReport[];
}

// Get all jobs that have final report data
export const getJobsWithFinalReport = async (): Promise<{ jobs: FinalReportJob[] }> => {
  const response = await api.get<{ jobs: FinalReportJob[] }>('/final-report/jobs');
  return response.data;
};

// Get full final report for a specific job
export const getFinalReport = async (jobId: number): Promise<FinalReport> => {
  const response = await api.get<FinalReport>(`/final-report/${jobId}`);
  return response.data;
};

// Send interview invite email to a candidate
export interface InterviewInvitePayload {
  candidate_id: number;
  job_id: number;
  interview_date: string;
  interview_time: string;
  message?: string;
}

export interface InterviewInviteResponse {
  message: string;
  candidate_email: string;
  candidate_name: string;
}

export const sendInterviewInvite = async (
  payload: InterviewInvitePayload
): Promise<InterviewInviteResponse> => {
  const response = await api.post<InterviewInviteResponse>('/email/send-interview-invite', payload);
  return response.data;
};
