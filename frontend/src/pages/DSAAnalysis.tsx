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
    Code,
    Loader2,
    AlertCircle,
    ChevronRight,
    X,
    Shield,
    ShieldAlert,
    EyeOff,
    MonitorOff,
    Users2,
    Maximize,
    AlertTriangle,
    FileCode,
    Sparkles,
    TrendingUp,
    TrendingDown,
} from "lucide-react";
import {
    getJobsWithDSARound,
    getCodingResults,
    getCodingResultDetail,
    updateCodingResultNotes,
    getCodingSessionSecurity,
    DSAJob,
    CodingResultsListResponse,
    CodingResultDetail,
    CodingResultSummary,
    CodingSessionSecurity,
} from "@/api";

// =====================================================
// MAIN COMPONENT
// =====================================================

const DSAAnalysis = () => {
    // State
    const [jobs, setJobs] = useState<DSAJob[]>([]);
    const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
    const [results, setResults] = useState<CodingResultsListResponse | null>(null);
    const [selectedResult, setSelectedResult] = useState<CodingResultDetail | null>(null);
    const [securityReport, setSecurityReport] = useState<CodingSessionSecurity | null>(null);

    const [isLoadingJobs, setIsLoadingJobs] = useState(true);
    const [isLoadingResults, setIsLoadingResults] = useState(false);
    const [isLoadingDetail, setIsLoadingDetail] = useState(false);
    const [isLoadingSecurity, setIsLoadingSecurity] = useState(false);

    const [jobsDropdownOpen, setJobsDropdownOpen] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [recruiterNotes, setRecruiterNotes] = useState("");
    const [isSavingNotes, setIsSavingNotes] = useState(false);

    const [activeTab, setActiveTab] = useState<"report" | "security">("report");

    // ── Load jobs on mount ─────────────────────────────────────────────────
    useEffect(() => {
        const fetchJobs = async () => {
            try {
                setIsLoadingJobs(true);
                const jobsData = await getJobsWithDSARound();
                setJobs(jobsData);
                if (jobsData.length > 0) {
                    setSelectedJobId(jobsData[0].id);
                }
            } catch (err) {
                console.error("Failed to fetch jobs:", err);
                setError("Failed to load jobs");
            } finally {
                setIsLoadingJobs(false);
            }
        };
        fetchJobs();
    }, []);

    // ── Load results when job changes ──────────────────────────────────────
    useEffect(() => {
        if (!selectedJobId) return;

        const fetchResults = async () => {
            try {
                setIsLoadingResults(true);
                setError(null);
                const data = await getCodingResults(selectedJobId);
                setResults(data);
            } catch (err) {
                console.error("Failed to fetch results:", err);
                setError("Failed to load coding results");
            } finally {
                setIsLoadingResults(false);
            }
        };
        fetchResults();
    }, [selectedJobId]);

    // ── View detailed result ───────────────────────────────────────────────
    const viewResultDetail = async (sessionId: string) => {
        try {
            setIsLoadingDetail(true);
            setActiveTab("report");
            const detail = await getCodingResultDetail(sessionId);
            setSelectedResult(detail);
            setRecruiterNotes(detail.metadata.recruiter_notes || "");

            // Also load security report
            setIsLoadingSecurity(true);
            try {
                const security = await getCodingSessionSecurity(sessionId);
                setSecurityReport(security);
            } catch {
                setSecurityReport(null);
            } finally {
                setIsLoadingSecurity(false);
            }
        } catch (err) {
            console.error("Failed to fetch detail:", err);
            setError("Failed to load result details");
        } finally {
            setIsLoadingDetail(false);
        }
    };

    // ── Save recruiter notes ───────────────────────────────────────────────
    const saveNotes = async () => {
        if (!selectedResult) return;

        try {
            setIsSavingNotes(true);
            await updateCodingResultNotes(selectedResult.session_id, recruiterNotes);
        } catch (err) {
            console.error("Failed to save notes:", err);
        } finally {
            setIsSavingNotes(false);
        }
    };

    // ── Get colors for performance level ───────────────────────────────────
    const getPerformanceColor = (level: string) => {
        switch (level.toLowerCase()) {
            case "excellent": return "text-teal-600 bg-teal-100";
            case "good": return "text-teal-600 bg-teal-100";
            case "average": return "text-amber-600 bg-amber-100";
            case "needs_improvement": return "text-orange-600 bg-orange-100";
            case "poor": return "text-red-600 bg-red-100";
            default: return "text-gray-600 bg-gray-100";
        }
    };

    const getRecommendationIcon = (rec: string) => {
        switch (rec.toLowerCase()) {
            case "strong_yes":
            case "yes":
                return <ThumbsUp className="w-5 h-5 text-teal-500" />;
            case "maybe":
                return <Minus className="w-5 h-5 text-amber-500" />;
            case "no":
            case "strong_no":
                return <ThumbsDown className="w-5 h-5 text-red-500" />;
            default:
                return <Minus className="w-5 h-5 text-gray-400" />;
        }
    };

    const getRecommendationBadge = (rec: string) => {
        const colors: Record<string, string> = {
            strong_yes: "bg-teal-100 text-teal-700 border-teal-200",
            yes: "bg-green-100 text-green-700 border-green-200",
            maybe: "bg-amber-100 text-amber-700 border-amber-200",
            no: "bg-orange-100 text-orange-700 border-orange-200",
            strong_no: "bg-red-100 text-red-700 border-red-200",
        };
        return colors[rec.toLowerCase()] || "bg-gray-100 text-gray-700 border-gray-200";
    };

    // ── Security helpers ───────────────────────────────────────────────────
    const getSecurityScoreColor = (score: number) => {
        if (score >= 80) return "text-teal-600";
        if (score >= 50) return "text-amber-600";
        return "text-red-600";
    };

    const getEventIcon = (type: string) => {
        switch (type) {
            case "tab_switch": return MonitorOff;
            case "multiple_faces": return Users2;
            case "fullscreen_exit": return Maximize;
            case "looking_away": return EyeOff;
            case "no_face": return EyeOff;
            default: return AlertTriangle;
        }
    };

    const getEventColor = (type: string) => {
        switch (type) {
            case "tab_switch": return "bg-red-50 border-red-200 text-red-700";
            case "multiple_faces": return "bg-red-50 border-red-200 text-red-700";
            case "fullscreen_exit": return "bg-red-50 border-red-200 text-red-700";
            case "looking_away": return "bg-amber-50 border-amber-200 text-amber-700";
            case "no_face": return "bg-orange-50 border-orange-200 text-orange-700";
            default: return "bg-gray-50 border-gray-200 text-gray-700";
        }
    };

    const formatTimestamp = (timestamp: number) => {
        const mins = Math.floor(timestamp / 60);
        const secs = Math.floor(timestamp % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    // ── Selected job ───────────────────────────────────────────────────────
    const selectedJob = jobs.find(j => j.id === selectedJobId);

    return (
        <DashboardLayout>
            <div className="space-y-6">
                {/* ── Header ───────────────────────────────────────────────────── */}
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-black flex items-center gap-3">
                            <div className="p-2 bg-gradient-to-br from-cyan-500 to-teal-600 rounded-xl">
                                <Code className="w-6 h-6 text-black" />
                            </div>
                            DSA Round Analysis
                        </h1>
                        <p className="text-black/60 mt-1">Review coding round results for your job postings</p>
                    </div>

                    {/* Job Dropdown */}
                    <div className="relative">
                        <button
                            onClick={() => setJobsDropdownOpen(!jobsDropdownOpen)}
                            className="flex items-center gap-3 px-5 py-3 bg-white/10 backdrop-blur-md rounded-xl border border-white/20 text-black hover:bg-white/20 transition-all min-w-[280px]"
                            disabled={isLoadingJobs}
                        >
                            {isLoadingJobs ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                                <>
                                    <FileCode className="w-5 h-5 text-cyan-400" />
                                    <span className="flex-1 text-left truncate">
                                        {selectedJob ? selectedJob.title : "Select a job"}
                                    </span>
                                    <ChevronDown className={`w-5 h-5 transition-transform ${jobsDropdownOpen ? 'rotate-180' : ''}`} />
                                </>
                            )}
                        </button>

                        {jobsDropdownOpen && jobs.length > 0 && (
                            <div className="absolute right-0 mt-2 w-full bg-slate-800/95 backdrop-blur-md rounded-xl border border-white/20 shadow-2xl overflow-hidden z-50">
                                {jobs.map(job => (
                                    <button
                                        key={job.id}
                                        onClick={() => {
                                            setSelectedJobId(job.id);
                                            setJobsDropdownOpen(false);
                                        }}
                                        className={`w-full px-4 py-3 flex items-center justify-between text-left hover:bg-white/10 transition-colors ${job.id === selectedJobId ? 'bg-cyan-500/20' : ''
                                            }`}
                                    >
                                        <div>
                                            <p className="text-black font-medium">{job.title}</p>
                                            <p className="text-black/50 text-sm">{job.role_level || "N/A"}</p>
                                        </div>
                                        <span className="text-cyan-400 text-sm">{job.applicants} sessions</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* ── Stats Cards ──────────────────────────────────────────────── */}
                {results && (
                    <div className="grid grid-cols-3 gap-6">
                        <GlassCard className="p-6">
                            <div className="flex items-center gap-4">
                                <div className="p-3 bg-teal-500/20 rounded-xl">
                                    <CheckCircle className="w-6 h-6 text-teal-400" />
                                </div>
                                <div>
                                    <p className="text-black/60 text-sm">Completed</p>
                                    <p className="text-3xl font-bold text-black">{results.total_completed}</p>
                                </div>
                            </div>
                        </GlassCard>

                        <GlassCard className="p-6">
                            <div className="flex items-center gap-4">
                                <div className="p-3 bg-amber-500/20 rounded-xl">
                                    <Clock className="w-6 h-6 text-amber-400" />
                                </div>
                                <div>
                                    <p className="text-black/60 text-sm">In Progress</p>
                                    <p className="text-3xl font-bold text-black">{results.total_pending}</p>
                                </div>
                            </div>
                        </GlassCard>

                        <GlassCard className="p-6">
                            <div className="flex items-center gap-4">
                                <div className="p-3 bg-teal-500/20 rounded-xl">
                                    <Users className="w-6 h-6 text-teal-400" />
                                </div>
                                <div>
                                    <p className="text-black/60 text-sm">Total Sessions</p>
                                    <p className="text-3xl font-bold text-black">{results.total_completed + results.total_pending}</p>
                                </div>
                            </div>
                        </GlassCard>
                    </div>
                )}

                {/* ── Error State ──────────────────────────────────────────────── */}
                {error && (
                    <GlassCard className="p-6">
                        <div className="flex items-center gap-3 text-red-400">
                            <AlertCircle className="w-5 h-5" />
                            <span>{error}</span>
                        </div>
                    </GlassCard>
                )}

                {/* ── Loading State ────────────────────────────────────────────── */}
                {isLoadingResults && (
                    <GlassCard className="p-12 flex flex-col items-center justify-center">
                        <Loader2 className="w-10 h-10 text-cyan-400 animate-spin mb-4" />
                        <p className="text-black/60">Loading coding results...</p>
                    </GlassCard>
                )}

                {/* ── Results Table ────────────────────────────────────────────── */}
                {!isLoadingResults && results && results.completed_sessions.length > 0 && (
                    <GlassCard className="overflow-hidden">
                        <div className="p-6 border-b border-white/10">
                            <h2 className="font-semibold text-black flex items-center gap-2">
                                <CheckCircle className="w-5 h-5 text-teal-400" />
                                Completed DSA Rounds
                            </h2>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="border-b border-white/10 text-black/60 text-sm">
                                        <th className="text-left px-6 py-4">Candidate</th>
                                        <th className="text-center px-4 py-4">Score</th>
                                        <th className="text-center px-4 py-4">Easy Q</th>
                                        <th className="text-center px-4 py-4">Medium Q</th>
                                        <th className="text-center px-4 py-4">Recommendation</th>
                                        <th className="text-center px-4 py-4">Status</th>
                                        <th className="text-center px-4 py-4">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {results.completed_sessions.map((result) => (
                                        <tr key={result.session_id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                                            <td className="px-6 py-4">
                                                <p className="text-black font-medium">{result.candidate_name}</p>
                                                <p className="text-black/50 text-sm">{result.candidate_email}</p>
                                            </td>
                                            <td className="px-4 py-4 text-center">
                                                <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium ${getPerformanceColor(result.performance_level)}`}>
                                                    {result.percentage.toFixed(0)}%
                                                </span>
                                            </td>
                                            <td className="px-4 py-4 text-center">
                                                <span className="text-black">{result.easy_passed}/{result.easy_total}</span>
                                            </td>
                                            <td className="px-4 py-4 text-center">
                                                <span className="text-black">{result.medium_passed}/{result.medium_total}</span>
                                            </td>
                                            <td className="px-4 py-4 text-center">
                                                <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm border ${getRecommendationBadge(result.hiring_recommendation)}`}>
                                                    {getRecommendationIcon(result.hiring_recommendation)}
                                                    {result.hiring_recommendation.replace(/_/g, ' ')}
                                                </span>
                                            </td>
                                            <td className="px-4 py-4 text-center">
                                                {result.reviewed_by_recruiter ? (
                                                    <span className="text-teal-400 text-sm flex items-center justify-center gap-1">
                                                        <Eye className="w-4 h-4" /> Reviewed
                                                    </span>
                                                ) : (
                                                    <span className="text-amber-400 text-sm">New</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-4 text-center">
                                                <button
                                                    onClick={() => viewResultDetail(result.session_id)}
                                                    className="px-4 py-2 bg-cyan-500/20 text-cyan-400 rounded-lg hover:bg-cyan-500/30 transition-colors flex items-center gap-2 mx-auto"
                                                >
                                                    View Details
                                                    <ChevronRight className="w-4 h-4" />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </GlassCard>
                )}

                {/* ── Empty State ──────────────────────────────────────────────── */}
                {!isLoadingResults && results && results.completed_sessions.length === 0 && (
                    <GlassCard className="p-12 text-center">
                        <Code className="w-12 h-12 text-black/30 mx-auto mb-4" />
                        <h3 className="text-black font-medium mb-2">No Completed Sessions</h3>
                        <p className="text-black/50">Completed coding sessions for this job will appear here.</p>
                    </GlassCard>
                )}

                {/* ══════════════════════════════════════════════════════════════ */}
                {/* DETAIL MODAL */}
                {/* ══════════════════════════════════════════════════════════════ */}
                {selectedResult && (
                    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-6 overflow-y-auto">
                        <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl border border-white/10 w-full max-w-5xl max-h-[90vh] overflow-y-auto">
                            {/* Modal Header */}
                            <div className="sticky top-0 bg-slate-900/95 backdrop-blur-md border-b border-white/10 p-6 flex items-center justify-between">
                                <div>
                                    <h2 className="text-xl font-bold text-black">{selectedResult.candidate.name}</h2>
                                    <p className="text-black/50">{selectedResult.job.title}</p>
                                </div>
                                <button
                                    onClick={() => {
                                        setSelectedResult(null);
                                        setSecurityReport(null);
                                    }}
                                    className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                                >
                                    <X className="w-5 h-5 text-black/60" />
                                </button>
                            </div>

                            {/* Loading State */}
                            {isLoadingDetail && (
                                <div className="p-12 flex flex-col items-center justify-center">
                                    <Loader2 className="w-10 h-10 text-cyan-400 animate-spin mb-4" />
                                    <p className="text-black/60">Loading details...</p>
                                </div>
                            )}

                            {/* Tabs */}
                            <div className="border-b border-white/10 px-6">
                                <div className="flex gap-1">
                                    <button
                                        onClick={() => setActiveTab("report")}
                                        className={`px-6 py-4 font-medium transition-colors relative ${activeTab === "report" ? "text-cyan-400" : "text-black/60 hover:text-black"
                                            }`}
                                    >
                                        <span className="flex items-center gap-2">
                                            <FileCode className="w-4 h-4" />
                                            Coding Report
                                        </span>
                                        {activeTab === "report" && (
                                            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-400" />
                                        )}
                                    </button>
                                    <button
                                        onClick={() => setActiveTab("security")}
                                        className={`px-6 py-4 font-medium transition-colors relative ${activeTab === "security" ? "text-cyan-400" : "text-black/60 hover:text-black"
                                            }`}
                                    >
                                        <span className="flex items-center gap-2">
                                            <Shield className="w-4 h-4" />
                                            Security Report
                                        </span>
                                        {activeTab === "security" && (
                                            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-400" />
                                        )}
                                    </button>
                                </div>
                            </div>

                            {/* ── Report Tab ────────────────────────────────────────────── */}
                            {activeTab === "report" && (
                                <div className="p-6 space-y-6">
                                    {/* Score Overview */}
                                    <div className="grid grid-cols-4 gap-4">
                                        <div className="p-4 bg-white/5 rounded-xl text-center">
                                            <p className="text-black/50 text-sm mb-1">Overall Score</p>
                                            <p className={`text-3xl font-bold ${selectedResult.scores.percentage >= 70 ? 'text-teal-400' :
                                                selectedResult.scores.percentage >= 50 ? 'text-amber-400' : 'text-red-400'
                                                }`}>
                                                {selectedResult.scores.percentage.toFixed(0)}%
                                            </p>
                                        </div>
                                        <div className="p-4 bg-white/5 rounded-xl text-center">
                                            <p className="text-black/50 text-sm mb-1">Performance</p>
                                            <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${getPerformanceColor(selectedResult.scores.performance_level)}`}>
                                                {selectedResult.scores.performance_level.replace(/_/g, ' ')}
                                            </span>
                                        </div>
                                        <div className="p-4 bg-white/5 rounded-xl text-center">
                                            <p className="text-black/50 text-sm mb-1">Easy Question</p>
                                            <p className="text-xl font-bold text-black">
                                                {selectedResult.easy_question.passed}/{selectedResult.easy_question.total}
                                            </p>
                                        </div>
                                        <div className="p-4 bg-white/5 rounded-xl text-center">
                                            <p className="text-black/50 text-sm mb-1">Medium Question</p>
                                            <p className="text-xl font-bold text-black">
                                                {selectedResult.medium_question.passed}/{selectedResult.medium_question.total}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Executive Summary */}
                                    {selectedResult.recommendation.executive_summary && (
                                        <div className="p-5 bg-gradient-to-r from-cyan-500/10 to-teal-500/10 rounded-xl border border-cyan-500/20">
                                            <h3 className="text-black font-semibold flex items-center gap-2 mb-3">
                                                <Sparkles className="w-5 h-5 text-cyan-400" />
                                                Executive Summary
                                            </h3>
                                            <p className="text-black/80">{selectedResult.recommendation.executive_summary}</p>
                                        </div>
                                    )}

                                    {/* Recommendation */}
                                    <div className="flex items-center gap-4 p-4 bg-white/5 rounded-xl">
                                        <div className="p-3 bg-white/10 rounded-xl">
                                            {getRecommendationIcon(selectedResult.recommendation.hiring_recommendation)}
                                        </div>
                                        <div>
                                            <p className="text-black/60 text-sm">Hiring Recommendation</p>
                                            <p className={`font-semibold text-lg ${getRecommendationBadge(selectedResult.recommendation.hiring_recommendation).includes('teal') ? 'text-teal-400' :
                                                getRecommendationBadge(selectedResult.recommendation.hiring_recommendation).includes('red') ? 'text-red-400' : 'text-amber-400'}`}>
                                                {selectedResult.recommendation.hiring_recommendation.replace(/_/g, ' ').toUpperCase()}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Question Evaluations */}
                                    <div>
                                        <h3 className="text-black font-semibold mb-4 flex items-center gap-2">
                                            <Code className="w-5 h-5 text-cyan-400" />
                                            Question Evaluations
                                        </h3>
                                        <div className="space-y-4">
                                            {selectedResult.question_evaluations.map((qe, idx) => (
                                                <div key={idx} className="p-5 bg-white/5 rounded-xl border border-white/10">
                                                    <div className="flex items-center justify-between mb-4">
                                                        <div className="flex items-center gap-3">
                                                            <span className={`px-3 py-1 rounded-full text-xs font-medium ${qe.difficulty.toLowerCase() === 'easy' ? 'bg-teal-500/20 text-teal-400' : 'bg-amber-500/20 text-amber-400'
                                                                }`}>
                                                                {qe.difficulty}
                                                            </span>
                                                            <h4 className="text-black font-medium">{qe.question_title}</h4>
                                                        </div>
                                                        <span className="text-lg font-bold text-black">{qe.score}/{qe.max_score}</span>
                                                    </div>

                                                    {/* Test Results */}
                                                    <div className="flex items-center gap-6 mb-4 text-sm">
                                                        <span className="text-teal-400">
                                                            ✓ {qe.test_results.passed} passed
                                                        </span>
                                                        <span className="text-red-400">
                                                            ✗ {qe.test_results.failed} failed
                                                        </span>
                                                        <span className="text-black/50">
                                                            {qe.language}
                                                        </span>
                                                    </div>

                                                    {/* Code Preview */}
                                                    {qe.submitted_code && (
                                                        <details className="group">
                                                            <summary className="cursor-pointer text-cyan-400 text-sm hover:text-cyan-300 transition-colors">
                                                                View submitted code
                                                            </summary>
                                                            <pre className="mt-3 p-4 bg-slate-950 rounded-lg overflow-x-auto text-sm text-gray-300 font-mono">
                                                                {qe.submitted_code}
                                                            </pre>
                                                        </details>
                                                    )}

                                                    {/* Code Review Status */}
                                                    {qe.code_review.status === 'completed' && (
                                                        <div className="mt-4 p-3 bg-white/5 rounded-lg">
                                                            <p className="text-black/60 text-sm mb-2">AI Code Review:</p>
                                                            <div className="flex gap-4">
                                                                <span className={qe.code_review.understands_code ? 'text-teal-400' : 'text-red-400'}>
                                                                    {qe.code_review.understands_code ? '✓' : '✗'} Understands code
                                                                </span>
                                                                <span className={qe.code_review.can_optimize ? 'text-teal-400' : 'text-red-400'}>
                                                                    {qe.code_review.can_optimize ? '✓' : '✗'} Can optimize
                                                                </span>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Strengths & Improvements */}
                                    <div className="grid grid-cols-2 gap-6">
                                        <div className="p-5 bg-teal-500/10 rounded-xl border border-teal-500/20">
                                            <h3 className="text-teal-400 font-semibold flex items-center gap-2 mb-3">
                                                <TrendingUp className="w-5 h-5" />
                                                Strengths
                                            </h3>
                                            <ul className="space-y-2">
                                                {selectedResult.analysis.overall_strengths.map((s, i) => (
                                                    <li key={i} className="text-black/80 flex items-start gap-2">
                                                        <span className="text-teal-400 mt-1">•</span>
                                                        {s}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                        <div className="p-5 bg-amber-500/10 rounded-xl border border-amber-500/20">
                                            <h3 className="text-amber-400 font-semibold flex items-center gap-2 mb-3">
                                                <TrendingDown className="w-5 h-5" />
                                                Areas for Improvement
                                            </h3>
                                            <ul className="space-y-2">
                                                {selectedResult.analysis.areas_for_improvement.map((s, i) => (
                                                    <li key={i} className="text-black/80 flex items-start gap-2">
                                                        <span className="text-amber-400 mt-1">•</span>
                                                        {s}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    </div>

                                    {/* Recruiter Notes */}
                                    <div className="p-5 bg-white/5 rounded-xl border border-white/10">
                                        <h3 className="text-black font-semibold mb-3">Recruiter Notes</h3>
                                        <textarea
                                            value={recruiterNotes}
                                            onChange={(e) => setRecruiterNotes(e.target.value)}
                                            placeholder="Add your notes about this candidate..."
                                            className="w-full h-32 bg-white/5 border border-white/10 rounded-lg p-4 text-black placeholder:text-black/40 resize-none focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                                        />
                                        <div className="mt-3 flex justify-end">
                                            <button
                                                onClick={saveNotes}
                                                disabled={isSavingNotes}
                                                className="px-4 py-2 bg-cyan-500 text-black rounded-lg hover:bg-cyan-600 transition-colors disabled:opacity-50 flex items-center gap-2"
                                            >
                                                {isSavingNotes && <Loader2 className="w-4 h-4 animate-spin" />}
                                                Save Notes
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* ── Security Tab ──────────────────────────────────────────── */}
                            {activeTab === "security" && (
                                <div className="p-6">
                                    {isLoadingSecurity ? (
                                        <div className="flex flex-col items-center py-12">
                                            <Loader2 className="w-8 h-8 text-cyan-400 animate-spin mb-4" />
                                            <p className="text-black/60">Loading security report...</p>
                                        </div>
                                    ) : securityReport ? (
                                        <div className="space-y-6">
                                            {/* Security Score */}
                                            <div className="flex items-center gap-6 p-6 bg-white/5 rounded-xl">
                                                <div className="text-center">
                                                    <p className={`text-5xl font-bold ${getSecurityScoreColor(securityReport.security_score)}`}>
                                                        {securityReport.security_score}
                                                    </p>
                                                    <p className="text-black/50 text-sm mt-1">Security Score</p>
                                                </div>
                                                <div className="flex-1">
                                                    <span className={`px-4 py-2 rounded-full text-sm font-medium ${securityReport.risk_level === "CLEAN" ? "bg-teal-100 text-teal-700" :
                                                        securityReport.risk_level === "SUSPICIOUS" ? "bg-amber-100 text-amber-700" :
                                                            "bg-red-100 text-red-700"
                                                        }`}>
                                                        {securityReport.risk_level}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Metrics */}
                                            <div className="grid grid-cols-3 gap-4">
                                                <div className="p-4 bg-amber-500/10 rounded-xl border border-amber-500/20">
                                                    <div className="flex items-center gap-2 mb-2">
                                                        <EyeOff className="w-5 h-5 text-amber-400" />
                                                        <span className="text-black font-medium">Looking Away</span>
                                                    </div>
                                                    <p className="text-2xl font-bold text-amber-400">
                                                        {securityReport.metrics.looking_away_percent.toFixed(1)}%
                                                    </p>
                                                </div>
                                                <div className="p-4 bg-orange-500/10 rounded-xl border border-orange-500/20">
                                                    <div className="flex items-center gap-2 mb-2">
                                                        <MonitorOff className="w-5 h-5 text-orange-400" />
                                                        <span className="text-black font-medium">No Face</span>
                                                    </div>
                                                    <p className="text-2xl font-bold text-orange-400">
                                                        {securityReport.metrics.no_face_percent.toFixed(1)}%
                                                    </p>
                                                </div>
                                                <div className="p-4 bg-red-500/10 rounded-xl border border-red-500/20">
                                                    <div className="flex items-center gap-2 mb-2">
                                                        <MonitorOff className="w-5 h-5 text-red-400" />
                                                        <span className="text-black font-medium">Tab Hidden</span>
                                                    </div>
                                                    <p className="text-2xl font-bold text-red-400">
                                                        {securityReport.metrics.tab_hidden_percent.toFixed(1)}%
                                                    </p>
                                                </div>
                                            </div>

                                            {/* Event Counts */}
                                            <div className="grid grid-cols-3 gap-4">
                                                <div className="p-4 bg-white/5 rounded-xl flex items-center gap-3">
                                                    <div className="w-10 h-10 bg-red-500/20 rounded-lg flex items-center justify-center">
                                                        <MonitorOff className="w-5 h-5 text-red-400" />
                                                    </div>
                                                    <div>
                                                        <p className="text-2xl font-bold text-black">{securityReport.event_counts.tab_switch_count}</p>
                                                        <p className="text-black/50 text-xs">Tab Switches</p>
                                                    </div>
                                                </div>
                                                <div className="p-4 bg-white/5 rounded-xl flex items-center gap-3">
                                                    <div className="w-10 h-10 bg-red-500/20 rounded-lg flex items-center justify-center">
                                                        <Users2 className="w-5 h-5 text-red-400" />
                                                    </div>
                                                    <div>
                                                        <p className="text-2xl font-bold text-black">{securityReport.event_counts.multiple_faces_count}</p>
                                                        <p className="text-black/50 text-xs">Multiple Faces</p>
                                                    </div>
                                                </div>
                                                <div className="p-4 bg-white/5 rounded-xl flex items-center gap-3">
                                                    <div className="w-10 h-10 bg-red-500/20 rounded-lg flex items-center justify-center">
                                                        <Maximize className="w-5 h-5 text-red-400" />
                                                    </div>
                                                    <div>
                                                        <p className="text-2xl font-bold text-black">{securityReport.event_counts.fullscreen_exit_count}</p>
                                                        <p className="text-black/50 text-xs">Fullscreen Exits</p>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Timeline */}
                                            {securityReport.timeline.length > 0 && (
                                                <div>
                                                    <h3 className="text-black font-semibold mb-4 flex items-center gap-2">
                                                        <Clock className="w-5 h-5 text-cyan-400" />
                                                        Event Timeline ({securityReport.timeline.length} events)
                                                    </h3>
                                                    <div className="space-y-3 max-h-80 overflow-y-auto">
                                                        {securityReport.timeline.map((event) => {
                                                            const EventIcon = getEventIcon(event.event_type);
                                                            return (
                                                                <div key={event.id} className={`p-3 rounded-lg border ${getEventColor(event.event_type)} flex items-center gap-4`}>
                                                                    <EventIcon className="w-5 h-5" />
                                                                    <div className="flex-grow">
                                                                        <div className="flex items-center justify-between">
                                                                            <span className="font-medium capitalize">
                                                                                {event.event_type.replace(/_/g, ' ')}
                                                                            </span>
                                                                            <span className="text-sm opacity-75">
                                                                                {formatTimestamp(event.timestamp)}
                                                                            </span>
                                                                        </div>
                                                                        <span className="text-xs opacity-75">
                                                                            Risk: +{(event.risk_added * 100).toFixed(0)}%
                                                                        </span>
                                                                    </div>
                                                                    {event.image_url && (
                                                                        <a
                                                                            href={`http://127.0.0.1:8000${event.image_url}`}
                                                                            target="_blank"
                                                                            rel="noopener noreferrer"
                                                                            className="flex-shrink-0 w-16 h-12 bg-white rounded overflow-hidden border border-gray-200 hover:border-teal-400 transition-colors"
                                                                        >
                                                                            <img
                                                                                src={`http://127.0.0.1:8000${event.image_url}`}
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
                                                    <h4 className="font-semibold text-black">No Proctoring Events</h4>
                                                    <p className="text-black/50">No suspicious activity was detected during this session.</p>
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="text-center py-12">
                                            <ShieldAlert className="w-12 h-12 text-black/30 mx-auto mb-4" />
                                            <h3 className="text-black font-medium mb-2">No Security Data</h3>
                                            <p className="text-black/50">Security report is not available for this session.</p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </DashboardLayout>
    );
};

export default DSAAnalysis;
