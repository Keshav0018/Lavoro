import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { 
  Github, 
  CheckCircle, 
  Loader2, 
  ExternalLink,
  Play,
  Code
} from "lucide-react";
import { getMyApplications, checkGitHubStatus, MyApplication } from "@/api";
import { useToast } from "@/hooks/use-toast";

type ApplicationStatus = "applied" | "shortlisted" | "resume shortlisted for ai interview" | "ai_interview_done" | "interview_completed" | "rejected" | "hired";

const statusConfig: Record<string, { label: string; color: string; bgColor: string; borderColor: string }> = {
  applied: { label: "Applied", color: "text-gray-700", bgColor: "bg-gray-100", borderColor: "border-gray-200" },
  shortlisted: { label: "Selected for AI Interview", color: "text-emerald-700", bgColor: "bg-emerald-50", borderColor: "border-emerald-200" },
  "resume shortlisted for ai interview": { label: "Selected for AI Interview", color: "text-emerald-700", bgColor: "bg-emerald-50", borderColor: "border-emerald-200" },
  ai_interview_done: { label: "AI Interview Completed", color: "text-blue-700", bgColor: "bg-blue-50", borderColor: "border-blue-200" },
  coding_round_done: { label: "Coding Round Completed", color: "text-purple-700", bgColor: "bg-purple-50", borderColor: "border-purple-200" },
  both_completed: { 
    label: "All Rounds Completed", 
    color: "text-teal-900", 
    bgColor: "bg-gradient-to-r from-teal-50 to-emerald-50 shadow-sm", 
    borderColor: "border-teal-200/60" 
  },
  interview_completed: { label: "Interview Completed", color: "text-blue-700", bgColor: "bg-blue-50", borderColor: "border-blue-200" },
  rejected: { label: "Status Update", color: "text-gray-500", bgColor: "bg-gray-50", borderColor: "border-gray-200" },
  hired: { label: "Hired", color: "text-teal-700", bgColor: "bg-teal-50", borderColor: "border-teal-200" },
};

// Helper function to determine smart status
const getSmartStatus = (app: MyApplication) => {
  const aiDone = app.status === "ai_interview_done" || app.status === "interview_completed";
  const codingDone = app.coding_round_status === "completed";
  const hasDsaRound = app.job.dsa_round === true;
  
  // Both rounds completed
  if (aiDone && codingDone && hasDsaRound) {
    return statusConfig.both_completed;
  }
  
  // AI interview done, no DSA round required
  if (aiDone && !hasDsaRound) {
    return statusConfig.ai_interview_done;
  }
  
  // Only coding round done (AI still pending)
  if (codingDone && !aiDone) {
    return statusConfig.coding_round_done;
  }
  
  // AI done but coding pending
  if (aiDone && hasDsaRound && !codingDone) {
    return statusConfig.ai_interview_done;
  }
  
  return statusConfig[app.status as ApplicationStatus] || statusConfig.applied;
};

export default function MeTab() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [applications, setApplications] = useState<MyApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [isGithubConnected, setIsGithubConnected] = useState(false);
  const [githubUsername, setGithubUsername] = useState<string | null>(null);
  const [githubLoading, setGithubLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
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
        // Ignore - just means not connected
      } finally {
        setGithubLoading(false);
      }
    };

    fetchData();
  }, [toast]);

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">My Applications</h1>
        <p className="text-gray-500">Track your application status</p>
      </div>


      {/* Applications Table */}
      <div className="glass-card overflow-hidden mb-8">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-center py-4 px-6 text-card-foreground font-semibold">Job Title</th>
                <th className="text-center py-4 px-6 text-card-foreground font-semibold">Company</th>
                <th className="text-center py-4 px-6 text-card-foreground font-semibold">Role Level</th>
                <th className="text-center py-4 px-6 text-card-foreground font-semibold">Status</th>
                <th className="text-center py-4 px-6 text-card-foreground font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center">
                    <Loader2 className="w-6 h-6 text-teal-500 animate-spin mx-auto mb-2" />
                    <span className="text-muted-foreground">Loading applications...</span>
                  </td>
                </tr>
              ) : applications.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-muted-foreground">
                    No applications yet. Go to the <span className="text-teal-600 font-medium">Apply</span> tab to browse jobs.
                  </td>
                </tr>
              ) : (
                applications.map((app) => {
                  const status = getSmartStatus(app);
                  const aiDone = app.status === "ai_interview_done" || app.status === "interview_completed";
                  const codingDone = app.coding_round_status === "completed";
                  const hasDsaRound = app.job.dsa_round === true;
                  const needsAiInterview = app.status === "shortlisted" || app.status === "resume shortlisted for ai interview";
                  const needsCodingRound = hasDsaRound && !codingDone && aiDone;
                  const allDone = (aiDone && !hasDsaRound) || (aiDone && codingDone && hasDsaRound);
                  
                  return (
                    <tr key={app.application_id} className="border-b border-gray-100 last:border-0">
                      <td className="py-4 px-6 text-center text-card-foreground font-medium">{app.job.title}</td>
                      <td className="py-4 px-6 text-center text-muted-foreground">{app.company_name}</td>
                      <td className="py-4 px-6 text-center text-muted-foreground capitalize">{app.job.role_level}</td>
                      <td className="py-4 px-6 text-center">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${status.bgColor} ${status.color} ${status.borderColor}`}>
                          {status === statusConfig.both_completed && <CheckCircle className="w-3.5 h-3.5 text-teal-600" />}
                          {status.label}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-center">
                        {needsAiInterview ? (
                          <div className="flex flex-col gap-2">
                            <button
                              onClick={() => navigate(`/candidate/interview/${app.job.id}`)}
                              className="inline-flex items-center gap-2 px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white rounded-lg font-medium transition-colors text-sm w-full justify-center shadow-sm"
                            >
                              <Play className="w-4 h-4" />
                              Start AI Interview
                            </button>
                            {hasDsaRound && !codingDone && (
                              <button
                                onClick={() => navigate(`/candidate/coding-round/${app.job.id}`)}
                                className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-gray-50 text-gray-900 border border-gray-200 rounded-lg font-medium transition-colors text-sm w-full justify-center shadow-sm"
                              >
                                <Code className="w-4 h-4" />
                                Start Coding Round
                              </button>
                            )}
                          </div>
                        ) : needsCodingRound ? (
                          <button
                            onClick={() => navigate(`/candidate/coding-round/${app.job.id}`)}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white rounded-lg font-medium transition-colors text-sm shadow-sm"
                          >
                            <Code className="w-4 h-4" />
                            Start Coding Round
                          </button>
                        ) : allDone ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-teal-50 to-emerald-50 text-teal-900 border border-teal-200/60 rounded-full text-xs font-medium shadow-sm">
                            <CheckCircle className="w-3.5 h-3.5 text-teal-600" />
                            Completed
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Practice Coding Card */}


      {/* GitHub Connection Card */}
      <div className="glass-card overflow-hidden">
        <div className="bg-gradient-to-r from-gray-900 to-gray-800 px-8 py-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center">
              <Github className="w-8 h-8 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">GitHub Profile</h2>
              <p className="text-white/60 text-sm">Showcase your coding projects</p>
            </div>
          </div>
        </div>
        
        <div className="p-8">
          {githubLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />
              Checking connection...
            </div>
          ) : isGithubConnected ? (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-teal-100 rounded-full flex items-center justify-center">
                  <CheckCircle className="w-6 h-6 text-teal-600" />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-teal-100 text-teal-700 rounded-full text-xs font-medium">
                      <span className="w-1.5 h-1.5 bg-teal-500 rounded-full"></span>
                      Connected
                    </span>
                  </div>
                  <a
                    href={`https://github.com/${githubUsername}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-lg font-semibold text-card-foreground hover:text-teal-600 transition-colors"
                  >
                    @{githubUsername}
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                Your repositories are being analyzed to verify your skills.
              </p>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
              <div className="flex-1">
                <p className="text-card-foreground font-medium mb-1">Boost your profile</p>
                <p className="text-muted-foreground text-sm">
                  Connect your GitHub when applying to jobs to improve your shortlisting chances.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
