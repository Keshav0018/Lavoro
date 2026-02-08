import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { 
  Rocket, 
  Github, 
  CheckCircle, 
  Loader2, 
  ExternalLink,
  Briefcase,
  Calendar,
  Clock,
  FileText,
  Code
} from "lucide-react";
import { getMyApplications, checkGitHubStatus, MyApplication } from "@/api";
import { useToast } from "@/hooks/use-toast";

type ApplicationStatus = 
  | "applied" 
  | "shortlisted" 
  | "ai_interview_done" 
  | "interview_completed" 
  | "rejected" 
  | "hired"
  | "resume shortlisted for ai interview";

const statusConfig: Record<string, { label: string; color: string; bgColor: string }> = {
  applied: { label: "Applied", color: "text-yellow-700", bgColor: "bg-yellow-100" },
  shortlisted: { label: "Selected for AI Interview", color: "text-emerald-700", bgColor: "bg-emerald-100" },
  "resume shortlisted for ai interview": { label: "Selected for AI Interview", color: "text-emerald-700", bgColor: "bg-emerald-100" },
  ai_interview_done: { label: "AI Interview Completed", color: "text-blue-700", bgColor: "bg-blue-100" },
  coding_round_done: { label: "Coding Round Completed", color: "text-purple-700", bgColor: "bg-purple-100" },
  both_completed: { label: "All Rounds Completed", color: "text-indigo-700", bgColor: "bg-indigo-100" },
  interview_completed: { label: "Interview Completed", color: "text-indigo-700", bgColor: "bg-indigo-100" },
  rejected: { label: "Rejected", color: "text-red-700", bgColor: "bg-red-100" },
  hired: { label: "Hired", color: "text-purple-700", bgColor: "bg-purple-100" },
};

// Helper function to determine smart status
const getSmartStatus = (app: MyApplication) => {
  const aiDone = app.status === "ai_interview_done" || app.status === "interview_completed";
  const codingDone = app.coding_round_status === "completed";
  const hasDsaRound = app.job.dsa_round === true;  // Explicit boolean check
  
  // Debug logging
  console.log("Smart status check:", {
    status: app.status,
    coding_round_status: app.coding_round_status,
    dsa_round: app.job.dsa_round,
    aiDone,
    codingDone,
    hasDsaRound
  });
  
  // Both rounds completed
  if (aiDone && codingDone && hasDsaRound) {
    console.log("Returning: both_completed");
    return statusConfig.both_completed;
  }
  
  // AI interview done, no DSA round required
  if (aiDone && !hasDsaRound) {
    console.log("Returning: ai_interview_done (no DSA)");
    return statusConfig.ai_interview_done;
  }
  
  // Only coding round done (AI still pending)
  if (codingDone && !aiDone) {
    console.log("Returning: coding_round_done");
    return statusConfig.coding_round_done;
  }
  
  // AI done but coding pending
  if (aiDone && hasDsaRound && !codingDone) {
    console.log("Returning: ai_interview_done (coding pending)");
    return statusConfig.ai_interview_done;
  }
  
  console.log("Returning: default status", app.status);
  return statusConfig[app.status as ApplicationStatus] || statusConfig.applied;
};

export default function Me() {
  const { toast } = useToast();
  const [applications, setApplications] = useState<MyApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [isGithubConnected, setIsGithubConnected] = useState(false);
  const [githubUsername, setGithubUsername] = useState<string | null>(null);
  const [githubLoading, setGithubLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch applications
        const appData = await getMyApplications();
        setApplications(appData.applications);
      } catch (error) {
        toast({
          title: "Failed to load applications",
          description: "Please try again later.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }

      // Check GitHub status
      try {
        const githubStatus = await checkGitHubStatus();
        setIsGithubConnected(githubStatus.connected);
        if (githubStatus.username) {
          setGithubUsername(githubStatus.username);
        }
      } catch {
        // Ignore error - just means not connected
      } finally {
        setGithubLoading(false);
      }
    };

    fetchData();
  }, [toast]);

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <div className="min-h-screen bg-gradient-main">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-black/20 backdrop-blur-xl border-b border-white/20">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/candidate" className="flex items-center gap-2">
            <Rocket className="w-8 h-8 text-emerald-400" />
            <span className="text-2xl font-bold text-white">CoCode</span>
          </Link>
          <nav className="flex items-center gap-6">
            <Link to="/candidate" className="text-white/80 hover:text-white transition-colors">
              Browse Jobs
            </Link>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="pt-24 pb-12 px-6">
        <div className="max-w-5xl mx-auto">
          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-white mb-2">My Applications</h1>
            <p className="text-white/70">
              {applications.length} application{applications.length !== 1 ? 's' : ''} submitted
            </p>
          </div>

          {/* Loading State */}
          {loading ? (
            <div className="glass-card p-12 text-center">
              <Loader2 className="w-8 h-8 text-emerald-400 animate-spin mx-auto mb-4" />
              <p className="text-white/70">Loading your applications...</p>
            </div>
          ) : applications.length === 0 ? (
            /* Empty State */
            <div className="glass-card p-12 text-center">
              <div className="w-16 h-16 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <Briefcase className="w-8 h-8 text-emerald-400" />
              </div>
              <h3 className="text-xl font-semibold text-white mb-2">No applications yet</h3>
              <p className="text-white/60 mb-6">Start applying to jobs to track your progress here.</p>
              <Link
                to="/candidate?tab=apply"
                className="inline-flex items-center gap-2 px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-semibold transition-colors"
              >
                Browse Jobs
              </Link>
            </div>
          ) : (
            /* Applications Grid */
            <div className="space-y-4 mb-8">
              {applications.map((app) => {
                const status = getSmartStatus(app);
                const aiDone = app.status === "ai_interview_done" || app.status === "interview_completed";
                const codingDone = app.coding_round_status === "completed";
                const hasDsaRound = app.job.dsa_round;
                const needsAiInterview = app.status === "shortlisted" || app.status === "resume shortlisted for ai interview";
                const needsCodingRound = hasDsaRound && !codingDone && aiDone;
                
                return (
                  <div
                    key={app.application_id}
                    className="glass-card p-6 hover:border-emerald-400/30 transition-all"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      {/* Job Info */}
                      <div className="flex-1">
                        <div className="flex items-start gap-4">
                          <div className="w-12 h-12 bg-emerald-500/20 rounded-xl flex items-center justify-center flex-shrink-0">
                            <Briefcase className="w-6 h-6 text-emerald-400" />
                          </div>
                          <div>
                            <h3 className="text-lg font-semibold text-white mb-1">
                              {app.job.title}
                            </h3>
                            <div className="flex flex-wrap items-center gap-3 text-sm text-white/60">
                              <span className="flex items-center gap-1">
                                <Clock className="w-4 h-4" />
                                {app.job.role_level}
                              </span>
                              <span>•</span>
                              <span>{app.job.experience_min}-{app.job.experience_max} years exp</span>
                              <span>•</span>
                              <span className="capitalize">{app.job.difficulty}</span>
                              {hasDsaRound && (
                                <>
                                  <span>•</span>
                                  <span className="flex items-center gap-1 text-purple-400">
                                    <Code className="w-4 h-4" />
                                    DSA Round
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Skills */}
                        {app.job.core_skills.length > 0 && (
                          <div className="flex flex-wrap gap-2 mt-3 ml-16">
                            {app.job.core_skills.slice(0, 5).map((skill, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-1 bg-emerald-500/20 text-emerald-300 rounded-md text-xs"
                              >
                                {skill}
                              </span>
                            ))}
                            {app.job.core_skills.length > 5 && (
                              <span className="px-2 py-1 text-white/50 text-xs">
                                +{app.job.core_skills.length - 5} more
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Status & Date */}
                      <div className="flex flex-col items-end gap-2 ml-16 md:ml-0">
                        <span
                          className={`inline-flex px-3 py-1 rounded-full text-sm font-medium ${status.bgColor} ${status.color}`}
                        >
                          {status.label}
                        </span>
                        {/* Show sub-status indicators */}
                        {hasDsaRound && (
                          <div className="flex gap-2 text-xs">
                            <span className={aiDone ? "text-emerald-400" : "text-white/40"}>
                              AI {aiDone ? "✓" : "○"}
                            </span>
                            <span className={codingDone ? "text-purple-400" : "text-white/40"}>
                              Coding {codingDone ? "✓" : "○"}
                            </span>
                          </div>
                        )}
                        <span className="flex items-center gap-1 text-sm text-white/50">
                          <Calendar className="w-4 h-4" />
                          Applied {formatDate(app.applied_at)}
                        </span>
                      </div>

                      {/* Action */}
                      <div className="ml-16 md:ml-0 flex flex-col gap-2">
                        {needsAiInterview && (
                          <Link
                            to={`/interview/${app.application_id}`}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg font-medium transition-colors text-sm"
                          >
                            Start AI Interview
                          </Link>
                        )}
                        {needsCodingRound && (
                          <Link
                            to={`/coding/${app.job.id}`}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-purple-500 hover:bg-purple-600 text-white rounded-lg font-medium transition-colors text-sm"
                          >
                            <Code className="w-4 h-4" />
                            Start Coding Round
                          </Link>
                        )}
                        {!needsAiInterview && !needsCodingRound && (
                          <button
                            disabled
                            className="inline-flex items-center gap-2 px-4 py-2 bg-white/10 text-white/50 rounded-lg font-medium text-sm cursor-not-allowed"
                          >
                            <FileText className="w-4 h-4" />
                            {aiDone && codingDone ? "Completed" : aiDone && !hasDsaRound ? "Completed" : "View Details"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* GitHub Connection Card */}
          <div className="glass-card p-8">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-gray-900 rounded-xl flex items-center justify-center flex-shrink-0">
                <Github className="w-7 h-7 text-white" />
              </div>
              <div className="flex-1">
                <h2 className="text-xl font-bold text-white mb-2">GitHub Profile</h2>

                {githubLoading ? (
                  <div className="flex items-center gap-2 text-white/60">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Checking connection...
                  </div>
                ) : isGithubConnected ? (
                  <div>
                    <div className="flex items-center gap-3 mb-4">
                      <div className="flex items-center gap-2">
                        <CheckCircle className="w-5 h-5 text-emerald-500" />
                        <span className="text-emerald-400 font-medium">Connected</span>
                      </div>
                      <a
                        href={`https://github.com/${githubUsername}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-white hover:text-emerald-400 transition-colors"
                      >
                        @{githubUsername}
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                    <p className="text-white/60 text-sm">
                      Your GitHub repositories are being analyzed to verify your skills.
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="text-white/60 mb-4">
                      Connect your GitHub to improve your shortlisting chances. We analyze your contributions to verify your skills.
                    </p>
                    <p className="text-white/50 text-sm">
                      You can connect GitHub when applying to a job by providing your GitHub URL.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
