import axios from 'axios';

// Base API configuration
const api = axios.create({
  baseURL: 'http://127.0.0.1:8000',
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

// Job Management APIs
export interface JobCreateData {
  title: string;
  role_level?: string;
  experience_min?: number;
  experience_max?: number;
  difficulty?: string;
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
