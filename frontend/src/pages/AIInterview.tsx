import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { GlassCard } from "@/components/ui/GlassCard";
import { useState, useEffect } from "react";
import { 
  ChevronDown,
  Users,
  CheckCircle,
  Clock,
  Eye,
  Award,
  Target,
  ThumbsUp,
  ThumbsDown,
  Minus,
  Star,
  Brain,
  MessageSquare,
  Loader2,
  AlertCircle,
  ChevronRight,
  X,
  Code,
  UserCheck,
  FileText,
  Sparkles,
  TrendingDown,
  Shield,
  ShieldAlert,
  EyeOff,
  MonitorOff,
  Maximize,
  Users2,
  AlertTriangle,
} from "lucide-react";
import { 
  getAllRecruiterJobs,
  ApplicationStageJob,
  getInterviewResults,
  getInterviewResultDetail,
  updateRecruiterNotes,
  InterviewResultsListResponse,
  InterviewResultDetail,
  getSecurityReportDetail,
  SecurityReportDetail,
  API_BASE_URL,
} from "@/api";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";

const AIInterview = () => {
  useAuth(true, true); // Require recruiter auth

  const { toast } = useToast();
  
  // Job selection state
  const [jobs, setJobs] = useState<ApplicationStageJob[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [selectedJobId, setSelectedJobId] = useState<number | "">("");

  // Results state
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<InterviewResultsListResponse | null>(null);
  
  // Detail modal state
  const [selectedResult, setSelectedResult] = useState<InterviewResultDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [recruiterNotes, setRecruiterNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  // Security modal state
  const [securityReport, setSecurityReport] = useState<SecurityReportDetail | null>(null);
  const [loadingSecurity, setLoadingSecurity] = useState(false);

  // Fetch jobs on mount
  useEffect(() => {
    const fetchJobs = async () => {
      try {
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

  // Fetch results when job is selected
  useEffect(() => {
    if (selectedJobId) {
      fetchResults();
    }
  }, [selectedJobId]);

  const fetchResults = async () => {
    if (!selectedJobId) return;
    setIsLoading(true);
    try {
      const data = await getInterviewResults(selectedJobId as number);
      setResults(data);
    } catch (error) {
      toast({
        title: "Failed to load results",
        description: "Please try again later.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleViewDetails = async (interviewId: string) => {
    setLoadingDetail(true);
    try {
      const detail = await getInterviewResultDetail(interviewId);
      setSelectedResult(detail);
      setRecruiterNotes(detail.metadata.recruiter_notes || "");
    } catch (error) {
      toast({
        title: "Failed to load details",
        description: "Please try again later.",
        variant: "destructive",
      });
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleViewSecurity = async (interviewId: string) => {
    setLoadingSecurity(true);
    try {
      const report = await getSecurityReportDetail(interviewId);
      setSecurityReport(report);
    } catch (error) {
      toast({
        title: "Failed to load security report",
        description: "Please try again later.",
        variant: "destructive",
      });
    } finally {
      setLoadingSecurity(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedResult) return;
    setSavingNotes(true);
    try {
      await updateRecruiterNotes(selectedResult.interview_id, recruiterNotes);
      toast({
        title: "Notes saved",
        description: "Your notes have been saved successfully.",
      });
    } catch (error) {
      toast({
        title: "Failed to save notes",
        description: "Please try again later.",
        variant: "destructive",
      });
    } finally {
      setSavingNotes(false);
    }
  };

  // Helper functions
  const getPerformanceBadge = (level: string) => {
    const lower = level.toLowerCase();
    if (lower === "excellent") return { class: "bg-teal-100 text-teal-700 border-teal-300", icon: Star };
    if (lower === "good") return { class: "bg-teal-100 text-teal-700 border-teal-300", icon: ThumbsUp };
    if (lower === "average") return { class: "bg-amber-100 text-amber-700 border-amber-300", icon: Minus };
    if (lower === "needs_improvement") return { class: "bg-orange-100 text-orange-700 border-orange-300", icon: TrendingDown };
    return { class: "bg-red-100 text-red-700 border-red-300", icon: ThumbsDown };
  };

  const getRecommendationBadge = (rec: string) => {
    const lower = rec.toLowerCase();
    if (lower === "strong_yes") return { class: "bg-teal-100 text-teal-700", label: "Strong Yes", icon: ThumbsUp };
    if (lower === "yes") return { class: "bg-teal-100 text-teal-700", label: "Yes", icon: ThumbsUp };
    if (lower === "maybe") return { class: "bg-amber-100 text-amber-700", label: "Maybe", icon: Minus };
    if (lower === "no") return { class: "bg-orange-100 text-orange-700", label: "No", icon: ThumbsDown };
    return { class: "bg-red-100 text-red-700", label: "Strong No", icon: ThumbsDown };
  };

  const getScoreColor = (percentage: number) => {
    if (percentage >= 70) return "text-teal-600";
    if (percentage >= 50) return "text-amber-600";
    return "text-red-500";
  };

  const getScoreBgColor = (percentage: number) => {
    if (percentage >= 70) return "bg-teal-500";
    if (percentage >= 50) return "bg-amber-500";
    return "bg-red-500";
  };

  const getSecurityBadge = (riskLevel: string | null, score: number | null) => {
    if (!riskLevel) return { class: "bg-gray-100 text-gray-500", label: "N/A", icon: Shield };
    const lower = riskLevel.toLowerCase();
    if (lower === "secure") return { class: "bg-teal-100 text-teal-700", label: `${score?.toFixed(0)}%`, icon: Shield };
    if (lower === "mild") return { class: "bg-teal-100 text-teal-700", label: `${score?.toFixed(0)}%`, icon: Shield };
    if (lower === "suspicious") return { class: "bg-amber-100 text-amber-700", label: `${score?.toFixed(0)}%`, icon: ShieldAlert };
    return { class: "bg-red-100 text-red-700", label: `${score?.toFixed(0)}%`, icon: ShieldAlert };
  };

  const formatTimestamp = (ts: number) => {
    return new Date(ts * 1000).toLocaleTimeString();
  };

  const getEventIcon = (eventType: string) => {
    switch (eventType) {
      case "looking_away": return EyeOff;
      case "no_face": return MonitorOff;
      case "multiple_faces": return Users2;
      case "tab_switch": return MonitorOff;
      case "window_blur": return Maximize;
      case "fullscreen_exit": return Maximize;
      default: return AlertTriangle;
    }
  };

  const getEventColor = (eventType: string) => {
    switch (eventType) {
      case "looking_away": return "bg-amber-100 text-amber-700";
      case "no_face": return "bg-orange-100 text-orange-700";
      case "multiple_faces": return "bg-red-100 text-red-700";
      case "tab_switch": return "bg-red-100 text-red-700";
      case "window_blur": return "bg-amber-100 text-amber-700";
      case "fullscreen_exit": return "bg-red-100 text-red-700";
      default: return "bg-gray-100 text-gray-700";
    }
  };

  // Custom header
  const customHeader = (
    <div className="flex items-center justify-between">
      <h1 className="text-2xl font-semibold text-black">AI Interview</h1>
      
      <div className="flex items-center gap-3">
        <div className="relative">
          <select
            value={selectedJobId}
            onChange={(e) => {
              setSelectedJobId(e.target.value ? Number(e.target.value) : "");
              setResults(null);
            }}
            disabled={loadingJobs}
            className="w-56 pl-3 pr-8 py-2 text-sm bg-white border border-gray-200 rounded-md text-gray-900 font-medium appearance-none cursor-pointer hover:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
          <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-black/60 pointer-events-none" />
        </div>
      </div>
    </div>
  );

  return (
    <DashboardLayout customHeader={customHeader}>
      <div>
        {/* Empty State */}
        {!selectedJobId && !isLoading && (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-20 h-20 bg-gradient-to-br from-teal-100 to-teal-100 rounded-2xl flex items-center justify-center mb-6">
              <Brain className="w-10 h-10 text-teal-600" />
            </div>
            <h2 className="text-xl font-semibold text-gray-800 mb-2">View AI Interview Results</h2>
            <p className="text-gray-500 text-center max-w-md">
              Select a job from the dropdown above to view completed AI interview results and candidate evaluations.
            </p>
          </div>
        )}

        {/* Loading State */}
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="w-12 h-12 text-teal-500 animate-spin mb-4" />
            <p className="text-gray-500">Loading interview results...</p>
          </div>
        )}

        {/* Results */}
        {!isLoading && results && (
          <div className="space-y-6">
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <GlassCard className="p-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-teal-100 rounded-xl flex items-center justify-center">
                    <CheckCircle className="w-6 h-6 text-teal-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Completed</p>
                    <p className="text-2xl font-bold text-gray-800">{results.total_completed}</p>
                  </div>
                </div>
              </GlassCard>
              
              <GlassCard className="p-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center">
                    <Clock className="w-6 h-6 text-amber-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">In Progress</p>
                    <p className="text-2xl font-bold text-gray-800">{results.total_pending}</p>
                  </div>
                </div>
              </GlassCard>
              
              <GlassCard className="p-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-teal-100 rounded-xl flex items-center justify-center">
                    <Users className="w-6 h-6 text-teal-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Total Candidates</p>
                    <p className="text-2xl font-bold text-gray-800">{results.total_completed + results.total_pending}</p>
                  </div>
                </div>
              </GlassCard>
            </div>

            {/* Completed Interviews Table */}
            {results.completed_interviews.length > 0 && (
              <GlassCard className="p-0 overflow-hidden">
                <div className="px-6 py-4 bg-gradient-to-r from-teal-50 to-white border-b border-gray-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-teal-100 rounded-xl flex items-center justify-center">
                      <Award className="w-5 h-5 text-teal-600" />
                    </div>
                    <div>
                      <h2 className="font-semibold text-gray-900">Completed Interviews</h2>
                      <p className="text-sm text-gray-500">{results.total_completed} candidate{results.total_completed !== 1 ? 's' : ''} evaluated</p>
                    </div>
                  </div>
                </div>

                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-100 bg-gray-50/50">
                      <th className="text-left py-4 px-6 text-gray-600 font-semibold text-sm">Candidate</th>
                      <th className="text-center py-4 px-6 text-gray-600 font-semibold text-sm">Technical</th>
                      <th className="text-center py-4 px-6 text-gray-600 font-semibold text-sm">Behavioral</th>
                      <th className="text-center py-4 px-6 text-gray-600 font-semibold text-sm">Overall</th>
                      <th className="text-center py-4 px-6 text-gray-600 font-semibold text-sm">Recommendation</th>
                      <th className="text-center py-4 px-6 text-gray-600 font-semibold text-sm">Security</th>
                      <th className="text-center py-4 px-6 text-gray-600 font-semibold text-sm">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.completed_interviews.map((interview) => {
                      const perfBadge = getPerformanceBadge(interview.performance_level);
                      const recBadge = getRecommendationBadge(interview.hiring_recommendation);
                      const secBadge = getSecurityBadge(interview.security_risk_level, interview.security_score);
                      const PerfIcon = perfBadge.icon;
                      const RecIcon = recBadge.icon;
                      const SecIcon = secBadge.icon;
                      
                      return (
                        <tr key={interview.interview_id} className="border-b border-gray-50 hover:bg-gray-50/50 transition-colors">
                          <td className="py-4 px-6">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 bg-gradient-to-br from-teal-400 to-teal-500 rounded-full flex items-center justify-center text-black font-medium">
                                {interview.candidate_name.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <p className="font-medium text-gray-900">{interview.candidate_name}</p>
                                <p className="text-sm text-gray-500">{interview.candidate_email}</p>
                              </div>
                              {!interview.reviewed_by_recruiter && (
                                <span className="px-2 py-0.5 bg-teal-100 text-teal-700 text-xs rounded-full">New</span>
                              )}
                            </div>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <div className="flex flex-col items-center">
                              <span className={`text-lg font-bold ${getScoreColor(interview.technical_percentage)}`}>
                                {interview.technical_percentage}%
                              </span>
                              <span className="text-xs text-gray-400">4 questions</span>
                            </div>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <div className="flex flex-col items-center">
                              <span className={`text-lg font-bold ${getScoreColor(interview.behavioral_percentage)}`}>
                                {interview.behavioral_percentage}%
                              </span>
                              <span className="text-xs text-gray-400">2 questions</span>
                            </div>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <div className="flex flex-col items-center gap-1">
                              <span className={`text-xl font-bold ${getScoreColor(interview.percentage)}`}>
                                {interview.percentage}%
                              </span>
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border ${perfBadge.class}`}>
                                <PerfIcon className="w-3 h-3" />
                                {interview.performance_level.replace('_', ' ')}
                              </span>
                            </div>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium ${recBadge.class}`}>
                              <RecIcon className="w-4 h-4" />
                              {recBadge.label}
                            </span>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <button
                              onClick={() => handleViewSecurity(interview.interview_id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors"
                              title="View Security Report"
                            >
                              <SecIcon className={`w-4 h-4 ${secBadge.class.split(' ')[1]}`} />
                              Security
                            </button>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <button
                              onClick={() => handleViewDetails(interview.interview_id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition-colors text-sm font-medium shadow-sm"
                            >
                              <Eye className="w-4 h-4" />
                              View Details
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </GlassCard>
            )}

            {/* Pending Interviews */}
            {results.pending_interviews.length > 0 && (
              <GlassCard className="p-0 overflow-hidden">
                <div className="px-6 py-4 bg-gradient-to-r from-amber-50 to-white border-b border-gray-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center">
                      <Clock className="w-5 h-5 text-amber-600" />
                    </div>
                    <div>
                      <h2 className="font-semibold text-gray-900">In Progress</h2>
                      <p className="text-sm text-gray-500">{results.total_pending} interview{results.total_pending !== 1 ? 's' : ''} in progress</p>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-gray-100">
                  {results.pending_interviews.map((interview) => (
                    <div key={interview.interview_id} className="px-6 py-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-amber-400 to-orange-500 rounded-full flex items-center justify-center text-black font-medium">
                          {interview.candidate_name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">{interview.candidate_name}</p>
                          <p className="text-sm text-gray-500">{interview.candidate_email}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="text-sm text-gray-600">
                            Round: <span className="font-medium capitalize">{interview.current_round}</span>
                          </p>
                          <p className="text-xs text-gray-400">
                            Question {interview.current_question_index + 1} / 6
                          </p>
                        </div>
                        <span className="px-3 py-1 bg-amber-100 text-amber-700 rounded-full text-sm font-medium">
                          {interview.status === 'in_progress' ? 'In Progress' : 'Pending'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </GlassCard>
            )}

            {/* No Results */}
            {results.completed_interviews.length === 0 && results.pending_interviews.length === 0 && (
              <div className="text-center py-16">
                <AlertCircle className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-700 mb-2">No Interview Results Yet</h3>
                <p className="text-gray-500">No candidates have been interviewed for this position yet.</p>
              </div>
            )}
          </div>
        )}

        {/* Detail Modal */}
        {selectedResult && (
          <div className="modal-backdrop flex items-center justify-center p-4" onClick={() => setSelectedResult(null)}>
            <div 
              className="glass-modal max-w-4xl w-full max-h-[90vh] overflow-hidden animate-scale-in"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-teal-100 flex items-center justify-between bg-white/80 backdrop-blur-md sticky top-0 z-10">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-teal-50 rounded-xl flex items-center justify-center">
                    <UserCheck className="w-6 h-6 text-teal-600" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-teal-950">{selectedResult.candidate.name}</h2>
                    <p className="text-teal-600/80 text-sm">{selectedResult.job.title}</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedResult(null)}
                  className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center hover:bg-gray-100 transition-colors"
                >
                  <X className="w-5 h-5 text-gray-500" />
                </button>
              </div>

              {/* Modal Content */}
              <div className="p-6 overflow-y-auto max-h-[calc(90vh-80px)]">
                {/* Executive Summary */}
                <div className="mb-6 p-5 glass-section rounded-xl">
                  <div className="flex items-start gap-4">
                    <div className="p-2 bg-teal-100 rounded-lg">
                      <Sparkles className="w-5 h-5 text-teal-600" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900 mb-1">Executive Summary</h3>
                      <p className="text-gray-600 leading-relaxed">{selectedResult.recommendation.executive_summary}</p>
                    </div>
                  </div>
                </div>

                {/* Scores Overview */}
                <div className="grid grid-cols-3 gap-4 mb-6">
                  <div className="p-4 glass-section text-center">
                    <p className="text-sm text-gray-500 mb-1">Overall Score</p>
                    <p className={`text-3xl font-bold ${getScoreColor(selectedResult.scores.percentage)}`}>
                      {selectedResult.scores.percentage}%
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      {selectedResult.scores.total_score}/{selectedResult.scores.max_score} points
                    </p>
                  </div>
                  <div className="p-4 bg-teal-50 rounded-md text-center">
                    <p className="text-sm text-gray-500 mb-1">Technical Round</p>
                    <p className={`text-3xl font-bold ${getScoreColor(selectedResult.technical_round.percentage)}`}>
                      {selectedResult.technical_round.percentage}%
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      {selectedResult.technical_round.questions_count} questions
                    </p>
                  </div>
                  <div className="p-4 bg-purple-50 rounded-md text-center">
                    <p className="text-sm text-gray-500 mb-1">Behavioral Round</p>
                    <p className={`text-3xl font-bold ${getScoreColor(selectedResult.behavioral_round.percentage)}`}>
                      {selectedResult.behavioral_round.percentage}%
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      {selectedResult.behavioral_round.questions_count} questions
                    </p>
                  </div>
                </div>

                {/* Hiring Recommendation */}
                <div className="mb-6 p-5 glass-section rounded-xl">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-gray-900 mb-1">Hiring Recommendation</h3>
                      <p className="text-sm text-gray-500">Based on overall performance</p>
                    </div>
                    {(() => {
                      const recBadge = getRecommendationBadge(selectedResult.recommendation.hiring_recommendation);
                      const RecIcon = recBadge.icon;
                      return (
                        <span className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-lg font-semibold ${recBadge.class}`}>
                          <RecIcon className="w-5 h-5" />
                          {recBadge.label}
                        </span>
                      );
                    })()}
                  </div>
                </div>

                {/* Strengths & Improvements */}
                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="p-4 bg-teal-50 rounded-md">
                    <h3 className="font-semibold text-teal-800 mb-3 flex items-center gap-2">
                      <ThumbsUp className="w-4 h-4" />
                      Strengths
                    </h3>
                    <ul className="space-y-2">
                      {selectedResult.analysis.overall_strengths.map((strength, idx) => (
                        <li key={idx} className="text-sm text-teal-700 flex items-start gap-2">
                          <CheckCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                          {strength}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-4 bg-amber-50 rounded-md">
                    <h3 className="font-semibold text-amber-800 mb-3 flex items-center gap-2">
                      <Target className="w-4 h-4" />
                      Areas for Improvement
                    </h3>
                    <ul className="space-y-2">
                      {selectedResult.analysis.areas_for_improvement.map((area, idx) => (
                        <li key={idx} className="text-sm text-amber-700 flex items-start gap-2">
                          <ChevronRight className="w-4 h-4 mt-0.5 flex-shrink-0" />
                          {area}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Technical Skills */}
                {selectedResult.analysis.technical_skills_demonstrated.length > 0 && (
                  <div className="mb-6">
                    <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                      <Code className="w-4 h-4" />
                      Technical Skills Demonstrated
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {selectedResult.analysis.technical_skills_demonstrated.map((skill, idx) => (
                        <span key={idx} className="px-3 py-1 bg-teal-100 text-teal-700 rounded-full text-sm">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Soft Skills */}
                <div className="mb-6">
                  <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <MessageSquare className="w-4 h-4" />
                    Soft Skills Assessment
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    {Object.entries(selectedResult.analysis.soft_skills_assessment).map(([skill, assessment]) => (
                      <div key={skill} className="p-4 glass-section rounded-xl hover:shadow-md transition-shadow">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium text-gray-700 capitalize">{skill.replace('_', ' ')}</span>
                          <span className={`text-sm font-bold ${getScoreColor(assessment.score * 10)}`}>
                            {assessment.score}/10
                          </span>
                        </div>
                        <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                          <div 
                            className={`h-full ${getScoreBgColor(assessment.score * 10)} transition-all`}
                            style={{ width: `${assessment.score * 10}%` }}
                          />
                        </div>
                        <p className="text-xs text-gray-500 mt-1">{assessment.note}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Question-by-Question Breakdown */}
                <div className="mb-6">
                  <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <FileText className="w-4 h-4" />
                    Question-by-Question Evaluation
                  </h3>
                  <div className="space-y-4">
                    {selectedResult.question_evaluations.map((qe) => (
                      <div key={qe.question_number} className="p-4 glass-section rounded-xl">
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <span className={`w-8 h-8 flex items-center justify-center rounded-lg text-sm font-bold ${
                              qe.round === 'technical' ? 'bg-teal-100 text-teal-700' : 'bg-purple-100 text-purple-700'
                            }`}>
                              Q{qe.question_number}
                            </span>
                            <span className="text-xs px-2 py-0.5 bg-gray-200 text-gray-600 rounded-full capitalize">
                              {qe.round}
                            </span>
                          </div>
                          <span className={`text-lg font-bold ${getScoreColor(qe.score * 10)}`}>
                            {qe.score}/{qe.max_score}
                          </span>
                        </div>
                        <p className="font-medium text-gray-800 mb-2">{qe.question}</p>
                        <div className="mb-2 p-3 bg-white rounded-lg border border-gray-200">
                          <p className="text-sm text-gray-500 mb-1">Candidate's Answer:</p>
                          <p className="text-sm text-gray-700">{qe.answer}</p>
                        </div>
                        <div className="p-3 bg-teal-50 rounded-lg">
                          <p className="text-sm text-gray-500 mb-1">Feedback:</p>
                          <p className="text-sm text-gray-700">{qe.feedback}</p>
                        </div>
                        {qe.keywords_matched && qe.keywords_matched.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {qe.keywords_matched.map((kw, idx) => (
                              <span key={idx} className="px-2 py-0.5 bg-teal-100 text-teal-700 rounded text-xs">
                                {kw}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recruiter Notes */}
                <div className="p-4 glass-section rounded-xl">
                  <h3 className="font-semibold text-gray-900 mb-3">Your Notes</h3>
                  <textarea
                    value={recruiterNotes}
                    onChange={(e) => setRecruiterNotes(e.target.value)}
                    placeholder="Add your notes about this candidate..."
                    className="w-full h-24 p-3 border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    onClick={handleSaveNotes}
                    disabled={savingNotes}
                    className="mt-2 px-4 py-2 bg-teal-600 text-white rounded-md hover:bg-teal-700 transition-colors disabled:opacity-50 flex items-center gap-2"
                  >
                    {savingNotes ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                    Save Notes
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Loading Detail Modal */}
        {loadingDetail && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center">
            <div className="bg-white rounded-xl p-8 flex flex-col items-center">
              <Loader2 className="w-10 h-10 text-teal-500 animate-spin mb-4" />
              <p className="text-gray-600">Loading interview details...</p>
            </div>
          </div>
        )}

        {/* Loading Security Modal */}
        {loadingSecurity && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center">
            <div className="bg-white rounded-xl p-8 flex flex-col items-center">
              <Loader2 className="w-10 h-10 text-teal-500 animate-spin mb-4" />
              <p className="text-gray-600">Loading security report...</p>
            </div>
          </div>
        )}

        {/* Security Report Modal */}
        {securityReport && (
          <div className="modal-backdrop flex items-center justify-center p-4" onClick={() => setSecurityReport(null)}>
            <div 
              className="glass-modal max-w-4xl w-full max-h-[90vh] overflow-hidden animate-scale-in rounded-lg"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-teal-100 flex items-center justify-between bg-white/80 backdrop-blur-md sticky top-0 z-10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-teal-50 rounded-lg flex items-center justify-center">
                    <Shield className="w-5 h-5 text-teal-600" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-teal-950">Security Report</h2>
                    <p className="text-teal-600/80 text-sm">{securityReport.candidate.name} • {securityReport.job.title}</p>
                  </div>
                </div>
                <button
                  onClick={() => setSecurityReport(null)}
                  className="w-8 h-8 rounded-lg bg-gray-50 flex items-center justify-center hover:bg-gray-100 transition-colors"
                >
                  <X className="w-4 h-4 text-gray-500" />
                </button>
              </div>

              {/* Modal Content */}
              <div className="p-6 overflow-y-auto max-h-[calc(90vh-80px)]">
                {/* Security Score Overview */}
                <div className="mb-6 p-6 glass-section rounded-lg border-l-4 border-l-teal-500">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-1">Overall Security Score</h3>
                      <p className="text-sm text-gray-500">Based on proctoring analysis during the interview</p>
                    </div>
                    <div className="text-right">
                      <span className={`text-4xl font-bold ${
                        securityReport.security_score >= 80 ? "text-teal-600" :
                        securityReport.security_score >= 60 ? "text-teal-600" :
                        securityReport.security_score >= 40 ? "text-amber-600" :
                        "text-red-600"
                      }`}>
                        {securityReport.security_score.toFixed(0)}%
                      </span>
                      <span className={`block mt-1 px-3 py-1 rounded-md text-xs font-medium uppercase tracking-wide ${
                        securityReport.risk_level === "SECURE" ? "bg-teal-50 text-teal-700 border border-teal-100" :
                        securityReport.risk_level === "MILD" ? "bg-teal-50 text-teal-700 border border-teal-100" :
                        securityReport.risk_level === "SUSPICIOUS" ? "bg-amber-50 text-amber-700 border border-amber-100" :
                        "bg-red-50 text-red-700 border border-red-100"
                      }`}>
                        {securityReport.risk_level}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Metrics Cards - Cleaned up (no bg colors) */}
                <div className="grid grid-cols-3 gap-4 mb-6">
                  <div className="p-4 glass-section rounded-lg hover:shadow-md transition-shadow">
                    <div className="flex items-center gap-2 mb-2">
                      <EyeOff className="w-5 h-5 text-amber-600" />
                      <span className="font-semibold text-gray-700 text-sm">Looking Away</span>
                    </div>
                    <p className={`text-2xl font-bold ${
                      securityReport.metrics.looking_away_percent > 10 ? "text-red-600" :
                      securityReport.metrics.looking_away_percent > 5 ? "text-amber-600" :
                      "text-teal-600"
                    }`}>
                      {securityReport.metrics.looking_away_percent.toFixed(1)}%
                    </p>
                    <p className="text-xs text-gray-400 mt-1">of interview time</p>
                  </div>
                  <div className="p-4 glass-section rounded-lg hover:shadow-md transition-shadow">
                    <div className="flex items-center gap-2 mb-2">
                      <MonitorOff className="w-5 h-5 text-orange-600" />
                      <span className="font-semibold text-gray-700 text-sm">No Face</span>
                    </div>
                    <p className={`text-2xl font-bold ${
                      securityReport.metrics.no_face_percent > 10 ? "text-red-600" :
                      securityReport.metrics.no_face_percent > 5 ? "text-amber-600" :
                      "text-teal-600"
                    }`}>
                      {securityReport.metrics.no_face_percent.toFixed(1)}%
                    </p>
                    <p className="text-xs text-gray-400 mt-1">of interview time</p>
                  </div>
                  <div className="p-4 glass-section rounded-lg hover:shadow-md transition-shadow">
                    <div className="flex items-center gap-2 mb-2">
                      <MonitorOff className="w-5 h-5 text-red-600" />
                      <span className="font-semibold text-gray-700 text-sm">Tab Hidden</span>
                    </div>
                    <p className={`text-2xl font-bold ${
                      securityReport.metrics.tab_hidden_percent > 10 ? "text-red-600" :
                      securityReport.metrics.tab_hidden_percent > 5 ? "text-amber-600" :
                      "text-teal-600"
                    }`}>
                      {securityReport.metrics.tab_hidden_percent.toFixed(1)}%
                    </p>
                    <p className="text-xs text-gray-400 mt-1">of interview time</p>
                  </div>
                </div>

                {/* Event Counts - Cleaned up */}
                <div className="mb-6">
                  <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2 text-sm uppercase tracking-wide">
                    <AlertTriangle className="w-4 h-4 text-gray-400" />
                    Proctoring Events Detected
                  </h3>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="p-4 glass-section rounded-lg flex items-center gap-3">
                      <div className="w-10 h-10 bg-red-50 rounded-lg flex items-center justify-center border border-red-100">
                        <MonitorOff className="w-5 h-5 text-red-600" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-gray-900">{securityReport.event_counts.tab_switch_count}</p>
                        <p className="text-xs text-gray-500">Tab Switches</p>
                      </div>
                    </div>
                    <div className="p-4 glass-section rounded-lg flex items-center gap-3">
                      <div className="w-10 h-10 bg-red-50 rounded-lg flex items-center justify-center border border-red-100">
                        <Users2 className="w-5 h-5 text-red-600" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-gray-900">{securityReport.event_counts.multiple_faces_count}</p>
                        <p className="text-xs text-gray-500">Multiple Faces</p>
                      </div>
                    </div>
                    <div className="p-4 glass-section rounded-lg flex items-center gap-3">
                      <div className="w-10 h-10 bg-red-50 rounded-lg flex items-center justify-center border border-red-100">
                        <Maximize className="w-5 h-5 text-red-600" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-gray-900">{securityReport.event_counts.fullscreen_exit_count}</p>
                        <p className="text-xs text-gray-500">Fullscreen Exits</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Event Timeline */}
                {securityReport.timeline.length > 0 && (
                  <div>
                    <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                      <Clock className="w-4 h-4" />
                      Event Timeline ({securityReport.timeline.length} events)
                    </h3>
                    <div className="space-y-3 max-h-80 overflow-y-auto">
                      {securityReport.timeline.map((event) => {
                        const EventIcon = getEventIcon(event.event_type);
                        const eventColor = getEventColor(event.event_type);
                        
                        return (
                          <div key={event.id} className={`p-3 rounded-lg border-l-2 bg-white border-y border-r border-gray-100 flex items-center gap-4 ${
                             event.event_type.includes('tab') || event.event_type.includes('face') ? 'border-l-red-500' : 'border-l-amber-500'
                          }`}>
                            <div className="flex-shrink-0">
                              <EventIcon className={`w-5 h-5 ${
                                event.event_type.includes('tab') || event.event_type.includes('face') ? 'text-red-500' : 'text-amber-500'
                              }`} />
                            </div>
                            <div className="flex-grow">
                              <div className="flex items-center justify-between">
                                <span className="font-medium capitalize">
                                  {event.event_type.replace(/_/g, ' ')}
                                </span>
                                <span className="text-sm opacity-75">
                                  {formatTimestamp(event.timestamp)}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="text-xs opacity-75">
                                  Risk: +{(event.risk_added * 100).toFixed(0)}%
                                </span>
                              </div>
                            </div>
                            {event.image_url && (
                              <a 
                                href={`${API_BASE_URL}${event.image_url}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-shrink-0 w-16 h-12 bg-white rounded overflow-hidden border border-gray-200 hover:border-teal-400 transition-colors"
                              >
                                <img 
                                  src={`${API_BASE_URL}${event.image_url}`}
                                  alt={`${event.event_type} capture`}
                                  className="w-full h-full object-cover"
                                />
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* No Events */}
                {securityReport.timeline.length === 0 && (
                  <div className="text-center py-8">
                    <Shield className="w-12 h-12 text-teal-500 mx-auto mb-3" />
                    <h4 className="font-semibold text-gray-900">No Proctoring Events</h4>
                    <p className="text-gray-500">No suspicious activity was detected during this interview.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default AIInterview;
