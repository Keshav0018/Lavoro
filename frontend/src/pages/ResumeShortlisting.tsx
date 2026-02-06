import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { GlassCard } from "@/components/ui/GlassCard";
import { useState, useEffect } from "react";
import { 
  Play, 
  Eye, 
  Loader2, 
  FileText, 
  Github, 
  CheckCircle, 
  XCircle,
  ChevronDown,
  Briefcase,
  Users,
  AlertTriangle,
  Award,
  Code,
  GitBranch,
  ExternalLink,
  Sparkles,
  ThumbsUp,
  ThumbsDown,
  Lightbulb,
  Target,
  AlertCircle,
  Zap
} from "lucide-react";
import { 
  getAllRecruiterJobs,
  runShortlisting, 
  ApplicationStageJob, 
  ShortlistedResume,
  ShortlistingResponse,
  reviewCandidate
} from "@/api";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";

const ResumeShortlisting = () => {
  useAuth(true, true); // Require recruiter auth

  const { toast } = useToast();
  
  // Job selection state
  const [jobs, setJobs] = useState<ApplicationStageJob[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [selectedJobId, setSelectedJobId] = useState<number | "">("");

  // Shortlisting state
  const [isShortlisting, setIsShortlisting] = useState(false);
  const [shortlistingResult, setShortlistingResult] = useState<ShortlistingResponse | null>(null);
  
  // Modal state
  const [selectedCandidate, setSelectedCandidate] = useState<ShortlistedResume | null>(null);
  const [reviewingCandidateId, setReviewingCandidateId] = useState<number | null>(null);

  // Fetch jobs on mount
  useEffect(() => {
    const fetchJobs = async () => {
      try {
        // Fetch ALL jobs instead of just application stage
        const allJobs = await getAllRecruiterJobs();
        setJobs(allJobs);
      } catch (error) {
        toast({
          title: "Failed to load jobs",
          description: "Please try again later.",
          variant: "destructive",
        });
      } finally {
        setLoadingJobs(false);
      }
    };

    fetchJobs();
  }, [toast]);

  // Get selected job object
  const selectedJob = jobs.find(job => job.id === selectedJobId) || null;

  // Handle shortlisting
  const handleStartShortlisting = async () => {
    if (!selectedJobId) {
      toast({
        title: "No job selected",
        description: "Please select a job first.",
        variant: "destructive",
      });
      return;
    }

    setIsShortlisting(true);
    setShortlistingResult(null);

    try {
      const result = await runShortlisting(selectedJobId as number);
      setShortlistingResult(result);
      
      if (result.total_resumes === 0) {
        toast({
          title: "No resumes found",
          description: "There are no applications for this job yet.",
        });
      } else {
        toast({
          title: "Shortlisting complete",
          description: `Analyzed ${result.total_resumes} resume(s).`,
        });
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { detail?: string } } };
      toast({
        title: "Shortlisting failed",
        description: err.response?.data?.detail || "An error occurred.",
        variant: "destructive",
      });
    } finally {
      setIsShortlisting(false);
    }
  };

  const handleManualReview = async (decision: "proceed" | "reject") => {
    if (!selectedCandidate) return;

    setReviewingCandidateId(selectedCandidate.resume_id);
    try {
      await reviewCandidate(selectedCandidate.resume_id, { 
        decision, 
        job_id: selectedJobId ? Number(selectedJobId) : undefined 
      });
      
      toast({
        title: decision === "proceed" ? "Candidate Shortlisted" : "Candidate Rejected",
        description: `Successfully updated status for ${selectedCandidate.candidate_name}`,
        variant: decision === "proceed" ? "default" : "destructive",
      });

      // Update local state to reflect change
      if (shortlistingResult) {
        const updatedResumes = shortlistingResult.resumes.map(r => {
          if (r.resume_id === selectedCandidate.resume_id) {
             const newDecision = decision === "proceed" ? "ai_interview" : "reject";
             return {
               ...r,
               shortlist_evaluation: {
                 ...r.shortlist_evaluation,
                 decision: newDecision, // Update decision for badge
                 summary: {
                    ...r.shortlist_evaluation?.summary,
                    decision: newDecision
                 }
               }
             };
          }
          return r;
        });
        setShortlistingResult({
          ...shortlistingResult,
          resumes: updatedResumes
        });
        
        // Update selected candidate to reflect new status immediately in modal
        const updatedSelected = updatedResumes.find(r => r.resume_id === selectedCandidate.resume_id);
        if (updatedSelected) {
            setSelectedCandidate(updatedSelected);
        }
      }

    } catch (error) {
       toast({
        title: "Update Failed",
        description: "Could not update candidate status.",
        variant: "destructive",
      });
    } finally {
      setReviewingCandidateId(null);
    }
  };
  // Helper to convert decimal to percentage
  const toPercent = (value: number | undefined | null): number => {
    if (value === undefined || value === null) return 0;
    // If already > 1, assume it's already a percentage
    if (value > 1) return Math.round(value);
    return Math.round(value * 100);
  };

  // Get score label and context for better recruiter understanding
  const getScoreLabel = (score: number): { label: string; description: string; color: string } => {
    if (score >= 70) return { label: "Excellent", description: "Top candidate", color: "text-emerald-600" };
    if (score >= 55) return { label: "Strong", description: "Recommended", color: "text-emerald-600" };
    if (score >= 45) return { label: "Good", description: "Worth reviewing", color: "text-teal-600" };
    if (score >= 35) return { label: "Fair", description: "Some gaps", color: "text-amber-600" };
    if (score >= 25) return { label: "Below Avg", description: "Significant gaps", color: "text-orange-500" };
    return { label: "Low", description: "Does not meet requirements", color: "text-red-500" };
  };

  const getScoreClass = (score: number) => {
    if (score >= 55) return "text-emerald-600";
    if (score >= 35) return "text-amber-600";
    return "text-red-500";
  };

  const getScoreBgClass = (score: number) => {
    if (score >= 55) return "bg-emerald-50 border-emerald-200";
    if (score >= 35) return "bg-amber-50 border-amber-200";
    return "bg-red-50 border-red-200";
  };

  // Score bar component for visual representation
  const ScoreBar = ({ score, showScale = true }: { score: number; showScale?: boolean }) => {
    const scoreInfo = getScoreLabel(score);
    return (
      <div className="w-full">
        {/* Score Bar */}
        <div className="relative h-3 bg-gray-100 rounded-full overflow-hidden">
          {/* Background gradient showing thresholds */}
          <div className="absolute inset-0 flex">
            <div className="w-[30%] bg-red-100" />
            <div className="w-[25%] bg-amber-100" />
            <div className="w-[45%] bg-emerald-100" />
          </div>
          {/* Actual score bar */}
          <div 
            className={`absolute h-full rounded-full transition-all duration-500 ${
              score >= 55 ? 'bg-emerald-500' : score >= 35 ? 'bg-amber-500' : 'bg-red-500'
            }`}
            style={{ width: `${Math.min(score, 100)}%` }}
          />
          {/* Threshold markers */}
          <div className="absolute top-0 bottom-0 w-0.5 bg-gray-300" style={{ left: '30%' }} />
          <div className="absolute top-0 bottom-0 w-0.5 bg-gray-300" style={{ left: '55%' }} />
        </div>
        {/* Scale labels */}
        {showScale && (
          <div className="flex justify-between mt-1 text-[10px] text-gray-400">
            <span>0</span>
            <span className="text-red-400">Reject</span>
            <span className="text-amber-400">Review</span>
            <span className="text-emerald-400">Interview</span>
            <span>100</span>
          </div>
        )}
      </div>
    );
  };

  const getDecisionBadge = (decision: string) => {
    const lower = decision.toLowerCase();
    if (lower.includes("ai_interview") || lower.includes("interview")) {
      return { class: "bg-emerald-100 text-emerald-700 border-emerald-300", label: "AI Interview" };
    }
    if (lower.includes("manual") || lower.includes("review")) {
      return { class: "bg-amber-100 text-amber-700 border-amber-300", label: "Manual Review" };
    }
    if (lower.includes("reject")) {
      return { class: "bg-red-100 text-red-700 border-red-300", label: "Rejected" };
    }
    return { class: "bg-gray-100 text-gray-700 border-gray-300", label: decision };
  };

  // Extract scores from the evaluation
  const getScores = (resume: ShortlistedResume) => {
    const eval_ = resume.shortlist_evaluation;
    if (!eval_) return { resume: 0, github: 0, final: 0, decision: "N/A" };
    
    const skillScorer = eval_.stages?.skill_scorer;
    const githubAnalyzer = eval_.stages?.github_analyzer;
    
    return {
      resume: toPercent(skillScorer?.avg_core_skill_score),
      github: toPercent(githubAnalyzer?.overall_github_score || skillScorer?.github_raw_score),
      final: toPercent(eval_.final_score),
      decision: eval_.decision || "N/A",
      coreMatched: eval_.summary?.core_skills_matched || skillScorer?.core_skills_found || 0,
      coreRequired: eval_.summary?.core_skills_required || skillScorer?.total_core_skills_required || 0,
    };
  };

  // Custom header for this page
  const customHeader = (
    <div className="flex items-center justify-between">
      <h1 className="text-2xl font-semibold text-white">Resume Shortlisting</h1>
      
      <div className="flex items-center gap-3">
        <div className="relative">
          <select
            value={selectedJobId}
            onChange={(e) => {
              setSelectedJobId(e.target.value ? Number(e.target.value) : "");
              setShortlistingResult(null);
            }}
            disabled={loadingJobs}
            className="w-56 pl-3 pr-8 py-2 text-sm bg-white/10 backdrop-blur border border-white/20 rounded-md text-white font-medium appearance-none cursor-pointer hover:bg-white/15 hover:border-white/30 focus:outline-none focus:ring-1 focus:ring-white/40 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <option value="" className="text-gray-800">
              {loadingJobs ? "Loading..." : "Select a job..."}
            </option>
            {jobs.map((job) => (
              <option key={job.id} value={job.id} className="text-gray-800">
                {job.title} ({job.applicants})
              </option>
            ))}
          </select>
          <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/60 pointer-events-none" />
        </div>

        <button
          onClick={handleStartShortlisting}
          disabled={!selectedJobId || isShortlisting}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition-all ${
            selectedJobId && !isShortlisting
              ? 'bg-white text-emerald-700 hover:bg-white/90'
              : 'bg-white/20 text-white/50 cursor-not-allowed'
          }`}
        >
          {isShortlisting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Analyzing
            </>
          ) : (
            <>
              <Play className="w-4 h-4" />
              Start Shortlisting
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <DashboardLayout customHeader={customHeader}>
      <div>
        {jobs.length === 0 && !loadingJobs && (
          <p className="text-sm text-amber-400 mb-4">No jobs available yet.</p>
        )}

        {/* Loading State with AI Orb Animation */}
        {isShortlisting && (
          <div className="flex flex-col items-center justify-center py-16">
            {/* Animated Orb Container */}
            <div className="relative w-56 h-56 mb-8">
              {/* Outer pulsing glow */}
              <div className="absolute inset-0 bg-gradient-radial from-emerald-500/40 via-teal-400/20 to-transparent rounded-full blur-3xl animate-pulse" />
              
              {/* Energy waves expanding outward */}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-40 h-40 border border-emerald-400/40 rounded-full animate-ping" style={{ animationDuration: '2s' }} />
              </div>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-48 h-48 border border-teal-300/30 rounded-full animate-ping" style={{ animationDuration: '2.5s', animationDelay: '0.5s' }} />
              </div>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-56 h-56 border border-cyan-300/20 rounded-full animate-ping" style={{ animationDuration: '3s', animationDelay: '1s' }} />
              </div>
              
              {/* Orbiting rings */}
              <div className="absolute inset-0 flex items-center justify-center">
                <div 
                  className="w-52 h-52 border-2 border-dashed border-emerald-400/30 rounded-full"
                  style={{ animation: 'spin 12s linear infinite' }}
                />
              </div>
              <div className="absolute inset-0 flex items-center justify-center">
                <div 
                  className="w-44 h-44 border border-teal-500/40 rounded-full"
                  style={{ animation: 'spin 8s linear infinite reverse' }}
                />
              </div>
              <div className="absolute inset-0 flex items-center justify-center">
                <div 
                  className="w-36 h-36 border-2 border-emerald-300/50 rounded-full"
                  style={{ animation: 'spin 5s linear infinite' }}
                />
              </div>
              
              {/* Orbiting particles */}
              <div className="absolute inset-0 flex items-center justify-center" style={{ animation: 'spin 4s linear infinite' }}>
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-3 h-3 bg-emerald-400 rounded-full shadow-lg shadow-emerald-400/50" />
              </div>
              <div className="absolute inset-0 flex items-center justify-center" style={{ animation: 'spin 6s linear infinite reverse' }}>
                <div className="absolute top-1/2 -right-1 -translate-y-1/2 w-2 h-2 bg-teal-300 rounded-full shadow-lg shadow-teal-300/50" />
              </div>
              <div className="absolute inset-0 flex items-center justify-center" style={{ animation: 'spin 5s linear infinite' }}>
                <div className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-cyan-400 rounded-full shadow-lg shadow-cyan-400/50" />
              </div>
              <div className="absolute inset-0 flex items-center justify-center" style={{ animation: 'spin 7s linear infinite reverse' }}>
                <div className="absolute top-1/2 -left-0.5 -translate-y-1/2 w-1.5 h-1.5 bg-white rounded-full shadow-lg shadow-white/50" />
              </div>
              
              {/* Center orb with glow */}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="relative">
                  {/* Inner glow */}
                  <div className="absolute inset-0 w-32 h-32 bg-emerald-400/30 rounded-full blur-xl animate-pulse" />
                  
                  {/* The Orb Image */}
                  <img 
                    src="/ai_orb.png" 
                    alt="AI Processing" 
                    className="relative w-32 h-32 object-contain"
                    style={{
                      animation: 'float 3s ease-in-out infinite, orbGlow 2s ease-in-out infinite alternate',
                      filter: 'drop-shadow(0 0 30px rgba(16, 185, 129, 0.6)) drop-shadow(0 0 60px rgba(20, 184, 166, 0.3))'
                    }}
                  />
                </div>
              </div>
              
              {/* Sparkle particles floating around */}
              <div className="absolute top-4 right-8 w-1.5 h-1.5 bg-white rounded-full animate-ping" style={{ animationDuration: '1.5s' }} />
              <div className="absolute bottom-8 left-4 w-1 h-1 bg-emerald-300 rounded-full animate-ping" style={{ animationDuration: '2s', animationDelay: '0.3s' }} />
              <div className="absolute top-12 left-6 w-1 h-1 bg-teal-200 rounded-full animate-ping" style={{ animationDuration: '1.8s', animationDelay: '0.7s' }} />
              <div className="absolute bottom-12 right-6 w-0.5 h-0.5 bg-cyan-300 rounded-full animate-ping" style={{ animationDuration: '2.2s', animationDelay: '1s' }} />
              <div className="absolute top-1/3 right-4 w-1 h-1 bg-white/80 rounded-full animate-ping" style={{ animationDuration: '1.6s', animationDelay: '0.5s' }} />
            </div>
            
            {/* Text */}
            <div className="text-center">
              <h2 className="text-2xl font-bold mb-3">
                <span className="bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 bg-clip-text text-transparent animate-pulse">
                  AI is analyzing resumes
                </span>
              </h2>
              <p className="text-gray-400 max-w-md text-sm">
                Evaluating skills, analyzing GitHub repositories, and matching candidates with job requirements
              </p>
              
              {/* Animated progress bar */}
              <div className="mt-6 w-64 mx-auto">
                <div className="h-1 bg-gray-700/50 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 rounded-full"
                    style={{
                      width: '100%',
                      backgroundSize: '200% 100%',
                      animation: 'shimmer 1.5s ease-in-out infinite'
                    }}
                  />
                </div>
              </div>
              
              {/* Status indicators */}
              <div className="flex items-center justify-center gap-6 mt-5 text-xs text-gray-500">
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                  Parsing
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 bg-teal-500 rounded-full animate-pulse" style={{ animationDelay: '0.2s' }} />
                  Analyzing
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 bg-cyan-500 rounded-full animate-pulse" style={{ animationDelay: '0.4s' }} />
                  Scoring
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Results Table */}
        {!isShortlisting && shortlistingResult && (
          <GlassCard className="animate-fade-in p-0 overflow-hidden">
            {/* Results Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-emerald-50 to-white border-b border-gray-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center">
                    <Users className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-gray-900">Shortlisting Results</h2>
                    <p className="text-sm text-gray-500">
                      {shortlistingResult.total_resumes} resume{shortlistingResult.total_resumes !== 1 ? 's' : ''} analyzed
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {shortlistingResult.total_resumes === 0 ? (
              <div className="py-16 text-center">
                <FileText className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-700 mb-2">No Applications Yet</h3>
                <p className="text-gray-500">There are no resumes submitted for this job.</p>
              </div>
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50/50">
                    <th className="text-left py-4 px-6 text-gray-600 font-semibold text-sm">Candidate</th>
                    <th className="text-center py-4 px-6 text-gray-600 font-semibold text-sm">Skills Match</th>
                    <th className="text-center py-4 px-6 text-gray-600 font-semibold text-sm">GitHub</th>
                    <th className="text-center py-4 px-6 text-gray-600 font-semibold text-sm">Final Score</th>
                    <th className="text-center py-4 px-6 text-gray-600 font-semibold text-sm">Decision</th>
                    <th className="text-center py-4 px-6 text-gray-600 font-semibold text-sm">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {shortlistingResult.resumes
                    .sort((a, b) => (b.shortlist_evaluation?.final_score || 0) - (a.shortlist_evaluation?.final_score || 0))
                    .map((resume, index) => {
                      const scores = getScores(resume);
                      const decisionBadge = getDecisionBadge(scores.decision);
                      return (
                        <tr 
                          key={resume.resume_id}
                          className="border-b border-gray-100 last:border-0 hover:bg-gray-50/50 transition-colors animate-fade-in"
                          style={{ animationDelay: `${index * 0.05}s` }}
                        >
                          <td className="py-4 px-6">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 font-medium">
                                {resume.candidate_name?.split(' ').map(n => n[0]).join('') || '?'}
                              </div>
                              <div>
                                <p className="font-medium text-gray-900">{resume.candidate_name || 'Unknown'}</p>
                                <p className="text-sm text-gray-500">{resume.candidate_email || 'No email'}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <div className="flex flex-col items-center">
                              <span className={`text-lg font-bold ${getScoreClass(scores.resume)}`}>
                                {scores.resume}%
                              </span>
                              <span className="text-xs text-gray-500">
                                {scores.coreMatched}/{scores.coreRequired} skills
                              </span>
                            </div>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <div className="flex flex-col items-center">
                              <span className={`text-lg font-bold ${getScoreClass(scores.github)}`}>
                                {scores.github}%
                              </span>
                              <span className="text-xs text-gray-500">
                                {resume.total_repos} repo{resume.total_repos !== 1 ? 's' : ''}
                              </span>
                            </div>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <span className={`text-2xl font-bold ${getScoreClass(scores.final)}`}>
                              {scores.final}%
                            </span>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <span className={`inline-flex px-3 py-1.5 rounded-full text-sm font-medium border ${decisionBadge.class}`}>
                              {decisionBadge.label}
                            </span>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <button
                              onClick={() => setSelectedCandidate(resume)}
                              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-50 text-emerald-700 text-sm font-medium hover:bg-emerald-100 transition-colors"
                            >
                              <Eye className="w-4 h-4" />
                              Details
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            )}
          </GlassCard>
        )}

        {/* Empty State - No job selected */}
        {!isShortlisting && !shortlistingResult && (
          <div className="text-center py-16 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
            <Briefcase className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-700 mb-2">Select a Job to Begin</h3>
            <p className="text-gray-500 max-w-md mx-auto">
              Choose a job from the dropdown above and click "Start Shortlisting" to run AI-powered resume analysis.
            </p>
          </div>
        )}
      </div>

      {/* Candidate Detail Modal */}
      {selectedCandidate && (() => {
        const eval_ = selectedCandidate.shortlist_evaluation;
        const scores = getScores(selectedCandidate);
        const decisionBadge = getDecisionBadge(scores.decision);
        const hardFilter = eval_?.stages?.hard_filter;
        const skillScorer = eval_?.stages?.skill_scorer;
        const githubAnalyzer = eval_?.stages?.github_analyzer;
        const projectInterpreter = eval_?.stages?.project_interpreter;
        const aiReview = eval_?.ai_review || eval_?.stages?.ai_reviewer;
        
        return (
        <div className="fixed inset-0 z-50 flex justify-end" onClick={() => setSelectedCandidate(null)}>
          {/* Backdrop with blur */}
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-900/30 via-black/40 to-teal-900/30 backdrop-blur-md" />
          
          {/* Modal Panel */}
          <div 
            className="relative w-full max-w-2xl h-full glass-modal shadow-2xl overflow-y-auto animate-slide-in-right"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header - Glassmorphic */}
            <div className="sticky top-0 z-10 backdrop-blur-xl bg-white/80 border-b border-emerald-100/50">
              <div className="p-6">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-4">
                    {/* Avatar with glow */}
                    <div className="relative">
                      <div className="absolute inset-0 bg-emerald-400/20 rounded-full blur-md" />
                      <div className="relative w-14 h-14 rounded-full bg-gradient-to-br from-emerald-100 to-teal-100 flex items-center justify-center text-emerald-700 text-xl font-bold border-2 border-emerald-200/50">
                        {selectedCandidate.candidate_name?.split(' ').map(n => n[0]).join('') || '?'}
                      </div>
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-gray-900">{selectedCandidate.candidate_name || 'Unknown'}</h2>
                      <p className="text-sm text-gray-500">{selectedCandidate.candidate_email || 'No email'}</p>
                      {selectedCandidate.github_url && (
                        <a href={selectedCandidate.github_url} target="_blank" rel="noopener noreferrer" 
                           className="text-sm text-emerald-600 hover:text-emerald-700 flex items-center gap-1 mt-1 transition-colors">
                          <Github className="w-3 h-3" /> {selectedCandidate.github_url.replace('https://github.com/', '')}
                        </a>
                      )}
                    </div>
                  </div>
                  <button 
                    onClick={() => setSelectedCandidate(null)}
                    className="w-9 h-9 rounded-full bg-gray-100/80 backdrop-blur flex items-center justify-center hover:bg-gray-200/80 transition-all hover:scale-105"
                  >
                    <XCircle className="w-5 h-5 text-gray-500" />
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-5">
              {/* Final Score with Visual Scale - Glassmorphic */}
              <section className="glass-section-dark rounded-md p-5 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-12 h-12 rounded-md flex items-center justify-center backdrop-blur ${
                      scores.final >= 55 ? 'bg-emerald-100/80' : scores.final >= 35 ? 'bg-amber-100/80' : 'bg-red-100/80'
                    }`}>
                      <Award className={`w-6 h-6 ${
                        scores.final >= 55 ? 'text-emerald-600' : scores.final >= 35 ? 'text-amber-600' : 'text-red-500'
                      }`} />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 uppercase tracking-wide">Overall Score</p>
                      <div className="flex items-baseline gap-2">
                        <span className={`text-3xl font-bold ${getScoreLabel(scores.final).color}`}>
                          {scores.final}%
                        </span>
                        <span className={`text-sm font-semibold ${getScoreLabel(scores.final).color}`}>
                          {getScoreLabel(scores.final).label}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className={`px-4 py-2 rounded-md border-2 backdrop-blur-sm ${decisionBadge.class}`}>
                    <p className="font-semibold text-sm">{decisionBadge.label}</p>
                  </div>
                </div>
                {/* Score Bar with Scale */}
                <ScoreBar score={scores.final} />
                <p className="text-xs text-gray-500 mt-3 text-center">{getScoreLabel(scores.final).description}</p>
              </section>

              {/* Manual Review Actions - Only show for manual_review decision */}
              {scores.decision.toLowerCase().includes("manual") || scores.decision.toLowerCase().includes("review") ? (
                <section className="glass-section rounded-md p-5 shadow-sm bg-white/50 border border-emerald-100/50">
                    <h3 className="text-sm font-semibold text-gray-700 mb-3">Manual Review Required</h3>
                    <div className="flex gap-3">
                        <button
                            onClick={() => handleManualReview("proceed")}
                            disabled={reviewingCandidateId === selectedCandidate.resume_id}
                            className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2.5 px-4 rounded-lg transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-200 disabled:opacity-70 disabled:cursor-wait"
                        >
                            {reviewingCandidateId === selectedCandidate.resume_id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <CheckCircle className="w-5 h-5" />
                            )}
                            Shortlist for AI Interview
                        </button>
                        <button
                            onClick={() => handleManualReview("reject")}
                            disabled={reviewingCandidateId === selectedCandidate.resume_id}
                            className="flex-1 bg-white border border-red-200 text-red-600 hover:bg-red-50 font-medium py-2.5 px-4 rounded-lg transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-wait"
                        >
                            {reviewingCandidateId === selectedCandidate.resume_id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <XCircle className="w-5 h-5" />
                            )}
                            Reject Candidate
                        </button>
                    </div>
                </section>
              ) : (
                <section className="glass-section rounded-md p-5 shadow-sm bg-white/50 border border-gray-100/50">
                    <h3 className="text-sm font-semibold text-gray-700 mb-2">Decision Status</h3>
                    <div className={`flex items-center gap-2 px-4 py-3 rounded-lg border-2 ${
                      scores.decision.toLowerCase().includes("ai_interview") || scores.decision.toLowerCase().includes("interview")
                        ? "bg-emerald-50 border-emerald-200"
                        : "bg-red-50 border-red-200"
                    }`}>
                      {scores.decision.toLowerCase().includes("ai_interview") || scores.decision.toLowerCase().includes("interview") ? (
                        <>
                          <CheckCircle className="w-5 h-5 text-emerald-600" />
                          <p className="text-sm font-medium text-emerald-700">
                            Automatically shortlisted for AI Interview
                          </p>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-5 h-5 text-red-600" />
                          <p className="text-sm font-medium text-red-700">
                            Automatically rejected - Does not meet requirements
                          </p>
                        </>
                      )}
                    </div>
                </section>
              )}

              {/* Score Breakdown Cards - Glassmorphic */}
              <section>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Score Breakdown</h3>
                <div className="grid grid-cols-2 gap-4">
                  {/* Skills Match Card */}
                  <div className="glass-section rounded-md p-4 shadow-sm">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100/80 flex items-center justify-center">
                        <FileText className="w-4 h-4 text-emerald-600" />
                      </div>
                      <span className="font-medium text-gray-700 text-sm">Skills Match</span>
                    </div>
                    <div className="flex items-baseline gap-2 mb-2">
                      <span className={`text-2xl font-bold ${getScoreLabel(scores.resume).color}`}>
                        {scores.resume}%
                      </span>
                      <span className={`text-xs ${getScoreLabel(scores.resume).color}`}>
                        {getScoreLabel(scores.resume).label}
                      </span>
                    </div>
                    <ScoreBar score={scores.resume} showScale={false} />
                    <p className="text-xs text-gray-500 mt-2">
                      {scores.coreMatched} of {scores.coreRequired} core skills matched
                    </p>
                  </div>

                  {/* GitHub Quality Card */}
                  <div className="glass-section rounded-md p-4 shadow-sm">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100/80 flex items-center justify-center">
                        <Github className="w-4 h-4 text-emerald-600" />
                      </div>
                      <span className="font-medium text-gray-700 text-sm">GitHub Quality</span>
                    </div>
                    <div className="flex items-baseline gap-2 mb-2">
                      <span className={`text-2xl font-bold ${getScoreLabel(scores.github).color}`}>
                        {scores.github}%
                      </span>
                      <span className={`text-xs ${getScoreLabel(scores.github).color}`}>
                        {getScoreLabel(scores.github).label}
                      </span>
                    </div>
                    <ScoreBar score={scores.github} showScale={false} />
                    <p className="text-xs text-gray-500 mt-2">
                      {githubAnalyzer?.summary?.repos_analyzed || 0} repos • {githubAnalyzer?.summary?.verdict?.replace(/_/g, ' ') || 'N/A'}
                    </p>
                  </div>
                </div>
              </section>

              {/* AI Review Section - Glassmorphic */}
              {aiReview && (
                <section className="glass-section rounded-md overflow-hidden shadow-lg">
                  {/* Header with gradient */}
                  <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 px-5 py-4 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-white/20 backdrop-blur flex items-center justify-center">
                      <Sparkles className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="text-white font-bold">AI Review & Analysis</h3>
                      <p className="text-emerald-100 text-xs">Comprehensive candidate evaluation</p>
                    </div>
                  </div>
                  
                  <div className="p-5 space-y-4 bg-gradient-to-b from-emerald-50/50 to-transparent">
                    {/* Overall Assessment */}
                    {aiReview.overall_assessment && (
                      <div className="glass-section rounded-md p-4">
                        <p className="text-gray-700 text-sm leading-relaxed">{aiReview.overall_assessment}</p>
                      </div>
                    )}

                    {/* Strengths & Weaknesses Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Strengths */}
                      {aiReview.strengths && aiReview.strengths.length > 0 && (
                        <div className="glass-section rounded-md p-4">
                          <div className="flex items-center gap-2 mb-3">
                            <div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center">
                              <ThumbsUp className="w-3.5 h-3.5 text-emerald-600" />
                            </div>
                            <span className="font-semibold text-emerald-700 text-sm">Strengths</span>
                          </div>
                          <ul className="space-y-2">
                            {aiReview.strengths.map((s, idx) => (
                              <li key={idx} className="text-sm">
                                <span className="font-medium text-gray-800">{s.point}</span>
                                {s.detail && (
                                  <p className="text-gray-500 text-xs mt-0.5">{s.detail}</p>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Weaknesses */}
                      {aiReview.weaknesses && aiReview.weaknesses.length > 0 && (
                        <div className="glass-section rounded-md p-4 border-amber-100/50">
                          <div className="flex items-center gap-2 mb-3">
                            <div className="w-6 h-6 rounded-full bg-amber-100 flex items-center justify-center">
                              <ThumbsDown className="w-3.5 h-3.5 text-amber-600" />
                            </div>
                            <span className="font-semibold text-amber-700 text-sm">Areas to Probe</span>
                          </div>
                          <ul className="space-y-2">
                            {aiReview.weaknesses.map((w, idx) => (
                              <li key={idx} className="text-sm">
                                <span className="font-medium text-gray-800">{w.point}</span>
                                {w.detail && (
                                  <p className="text-gray-500 text-xs mt-0.5">{w.detail}</p>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* Green Flags & Red Flags */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {aiReview.green_flags && aiReview.green_flags.length > 0 && (
                        <div className="glass-section rounded-md p-3">
                          <div className="flex items-center gap-2 mb-2">
                            <Zap className="w-4 h-4 text-emerald-500" />
                            <span className="text-xs font-semibold text-emerald-600 uppercase tracking-wide">Green Flags</span>
                          </div>
                          <ul className="space-y-1">
                            {aiReview.green_flags.map((flag, idx) => (
                              <li key={idx} className="text-xs text-gray-600 flex items-start gap-1.5">
                                <span className="text-emerald-400 mt-0.5">✓</span> {flag}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {aiReview.red_flags && aiReview.red_flags.length > 0 && (
                        <div className="glass-section rounded-md p-3 border-red-100/50">
                          <div className="flex items-center gap-2 mb-2">
                            <AlertCircle className="w-4 h-4 text-red-500" />
                            <span className="text-xs font-semibold text-red-600 uppercase tracking-wide">Watch Out For</span>
                          </div>
                          <ul className="space-y-1">
                            {aiReview.red_flags.map((flag, idx) => (
                              <li key={idx} className="text-xs text-gray-600 flex items-start gap-1.5">
                                <span className="text-red-400 mt-0.5">!</span> {flag}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* Notable Observations */}
                    {aiReview.notable_observations && aiReview.notable_observations.length > 0 && (
                      <div className="glass-section rounded-md p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="w-6 h-6 rounded-full bg-teal-100 flex items-center justify-center">
                            <Lightbulb className="w-3.5 h-3.5 text-teal-600" />
                          </div>
                          <span className="font-semibold text-teal-700 text-sm">Notable Observations</span>
                        </div>
                        <ul className="space-y-1.5">
                          {aiReview.notable_observations.map((obs, idx) => (
                            <li key={idx} className="text-xs text-gray-600 flex items-start gap-1.5">
                              <span className="text-teal-400 mt-0.5">→</span> {obs}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Interview Focus Areas */}
                    {aiReview.interview_focus_areas && aiReview.interview_focus_areas.length > 0 && (
                      <div className="glass-section rounded-md p-4">
                        <div className="flex items-center gap-2 mb-3">
                          <div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center">
                            <Target className="w-3.5 h-3.5 text-emerald-600" />
                          </div>
                          <span className="font-semibold text-emerald-700 text-sm">Interview Focus Areas</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {aiReview.interview_focus_areas.map((area, idx) => (
                            <span key={idx} className="text-xs px-3 py-1.5 bg-emerald-50/80 text-emerald-700 rounded-full border border-emerald-200/50 backdrop-blur">
                              {area}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Recommendation Reasoning */}
                    {aiReview.recommendation_reasoning && (
                      <div className="glass-section-dark rounded-md p-4">
                        <p className="text-xs text-emerald-600 font-semibold mb-1.5 uppercase tracking-wide">AI Reasoning</p>
                        <p className="text-sm text-gray-700 leading-relaxed">{aiReview.recommendation_reasoning}</p>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Resume Summary */}
              {selectedCandidate.resume_summary && (
                <section>
                  <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Resume Summary</h3>
                  <div className="glass-section rounded-md p-4 shadow-sm">
                    <p className="text-gray-700 text-sm leading-relaxed">{selectedCandidate.resume_summary}</p>
                  </div>
                </section>
              )}

              {/* Matched Skills */}
              {hardFilter?.matched_core_skills && hardFilter.matched_core_skills.length > 0 && (
                <section>
                  <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-500" />
                    Matched Core Skills ({hardFilter.matched_core_skills.length})
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {hardFilter.matched_core_skills.map((skill, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 rounded-full border border-emerald-200 text-sm text-emerald-700">
                        <CheckCircle className="w-3 h-3" />
                        {skill}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {/* Missing Skills */}
              {(hardFilter?.missing_signals && hardFilter.missing_signals.length > 0) || 
               (skillScorer?.core_skills_missing && skillScorer.core_skills_missing.length > 0) ? (
                <section>
                  <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                    Skills to Verify
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {(skillScorer?.core_skills_missing || hardFilter?.missing_signals || []).map((skill, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 rounded-full border border-amber-200 text-sm text-amber-700">
                        <AlertTriangle className="w-3 h-3" />
                        {skill}
                      </span>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Skill Scores Detail */}
              {skillScorer?.scored_skills && skillScorer.scored_skills.length > 0 && (
                <section>
                  <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <Code className="w-4 h-4 text-emerald-600" />
                    Skill Assessment
                  </h3>
                  <div className="bg-white/80 backdrop-blur-sm rounded-md border border-gray-200/50 shadow-sm overflow-hidden">
                    {skillScorer.scored_skills.map((skill, idx) => {
                      const skillScore = toPercent(skill.adjusted_score);
                      const skillLabel = getScoreLabel(skillScore);
                      return (
                        <div key={idx} className={`p-3 flex items-center justify-between ${idx > 0 ? 'border-t border-gray-100' : ''}`}>
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <span className="font-medium text-gray-800 text-sm truncate">{skill.skill}</span>
                            <span className={`text-xs px-2 py-0.5 rounded-full flex-shrink-0 ${
                              skill.evidence_tier === 'project' ? 'bg-emerald-100 text-emerald-700' :
                              skill.evidence_tier === 'experience' ? 'bg-blue-100 text-blue-700' :
                              skill.evidence_tier === 'skills_only' ? 'bg-amber-100 text-amber-700' :
                              'bg-red-100 text-red-700'
                            }`}>
                              {skill.evidence_tier.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <div className="w-16 h-2 bg-gray-100 rounded-full overflow-hidden">
                              <div 
                                className={`h-full rounded-full ${
                                  skillScore >= 55 ? 'bg-emerald-500' : skillScore >= 35 ? 'bg-amber-500' : 'bg-red-400'
                                }`}
                                style={{ width: `${skillScore}%` }}
                              />
                            </div>
                            <span className={`font-semibold text-sm w-10 text-right ${skillLabel.color}`}>
                              {skillScore}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Projects */}
              {projectInterpreter?.interpreted_projects && projectInterpreter.interpreted_projects.length > 0 && (
                <section>
                  <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-emerald-600" />
                    Projects ({projectInterpreter.interpreted_projects.length})
                  </h3>
                  <div className="bg-white/80 backdrop-blur-sm rounded-md border border-gray-200/50 shadow-sm overflow-hidden">
                    {projectInterpreter.interpreted_projects.map((project, idx) => (
                      <div key={idx} className={`p-3 ${idx > 0 ? 'border-t border-gray-100' : ''}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-medium text-gray-800">{project.name}</span>
                          <span className="text-xs px-2 py-0.5 bg-emerald-50 rounded-full text-emerald-600 border border-emerald-200">
                            {project.domain.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {project.inferred_tech_stack?.slice(0, 6).map((tech, i) => (
                            <span key={i} className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded">
                              {tech}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* GitHub Repos */}
              {selectedCandidate.github_repos && selectedCandidate.github_repos.length > 0 && (
                <section>
                  <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-emerald-600" />
                    GitHub Repositories ({selectedCandidate.total_repos})
                  </h3>
                  <div className="bg-white/80 backdrop-blur-sm rounded-md border border-gray-200/50 shadow-sm overflow-hidden">
                    {selectedCandidate.github_repos.map((repo, idx) => {
                      // Find matching analysis
                      const analysis = githubAnalyzer?.project_github_analysis?.find(
                        a => a.repo_name === repo.repo_name
                      );
                      const repoScore = analysis ? toPercent(analysis.professionalism_score) : 0;
                      const repoLabel = getScoreLabel(repoScore);
                      return (
                        <a
                          key={repo.id}
                          href={repo.repo_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`block p-3 hover:bg-emerald-50/50 transition-colors ${idx > 0 ? 'border-t border-gray-100' : ''}`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <Github className="w-4 h-4 text-gray-400" />
                              <span className="font-medium text-gray-900">{repo.repo_name}</span>
                              <ExternalLink className="w-3 h-3 text-gray-300" />
                            </div>
                            <div className="flex items-center gap-2">
                              {repo.primary_language && (
                                <span className="text-xs px-2 py-0.5 bg-gray-100 rounded-full text-gray-600">
                                  {repo.primary_language}
                                </span>
                              )}
                              {analysis && (
                                <div className="flex items-center gap-1">
                                  <div className="w-12 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                    <div 
                                      className={`h-full rounded-full ${
                                        repoScore >= 55 ? 'bg-emerald-500' : repoScore >= 35 ? 'bg-amber-500' : 'bg-red-400'
                                      }`}
                                      style={{ width: `${repoScore}%` }}
                                    />
                                  </div>
                                  <span className={`text-xs font-medium ${repoLabel.color}`}>
                                    {repoScore}%
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-gray-500">
                            <span>{repo.candidate_commit_count} commits</span>
                            <span>{repo.active_days} active days</span>
                            {repo.has_readme && <span className="text-emerald-600">✓ README</span>}
                            {repo.has_tests && <span className="text-emerald-600">✓ Tests</span>}
                            {repo.has_ci && <span className="text-emerald-600">✓ CI</span>}
                          </div>
                        </a>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Score Legend */}
              <section>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Score Guide</h3>
                <div className="bg-white/80 backdrop-blur-sm rounded-md p-4 border border-gray-200/50 shadow-sm">
                  <div className="flex items-center gap-4 mb-3">
                    <div className="flex-1">
                      <div className="flex justify-between text-xs text-gray-400 mb-1">
                        <span>0%</span>
                        <span>100%</span>
                      </div>
                      <div className="h-2.5 rounded-full overflow-hidden flex">
                        <div className="w-[30%] bg-red-200" />
                        <div className="w-[25%] bg-amber-200" />
                        <div className="w-[45%] bg-emerald-200" />
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="py-2 px-2 bg-red-50 rounded-lg border border-red-100">
                      <p className="text-red-600 font-semibold">Reject</p>
                      <p className="text-gray-500">Below 30%</p>
                    </div>
                    <div className="py-2 px-2 bg-amber-50 rounded-lg border border-amber-100">
                      <p className="text-amber-600 font-semibold">Manual Review</p>
                      <p className="text-gray-500">30% - 54%</p>
                    </div>
                    <div className="py-2 px-2 bg-emerald-50 rounded-lg border border-emerald-100">
                      <p className="text-emerald-600 font-semibold">AI Interview</p>
                      <p className="text-gray-500">55%+</p>
                    </div>
                  </div>
                </div>
              </section>

              {/* Resume Link */}
              {selectedCandidate.resume_url && (
                <section className="pb-4">
                  <a
                    href={`http://127.0.0.1:8000/${selectedCandidate.resume_url}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full py-3.5 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-md font-medium hover:from-emerald-700 hover:to-teal-700 transition-all shadow-lg shadow-emerald-500/20"
                  >
                    <FileText className="w-5 h-5" />
                    View Full Resume
                  </a>
                </section>
              )}
            </div>
          </div>
        </div>
        );
      })()}
    </DashboardLayout>
  );
};

export default ResumeShortlisting;
