import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { 
  Github, 
  CheckCircle, 
  Loader2, 
  ExternalLink,
  Video,
  Play,
  Clock,
  CheckCircle2
} from "lucide-react";
import { getMyApplications, checkGitHubStatus, getEligibleInterviewJobs, MyApplication, EligibleInterviewJob } from "@/api";
import { useToast } from "@/hooks/use-toast";

type ApplicationStatus = "applied" | "shortlisted" | "resume shortlisted for ai interview" | "interview_completed" | "rejected" | "hired";

const statusConfig: Record<ApplicationStatus, { label: string; color: string; bgColor: string; borderColor: string }> = {
  applied: { label: "Applied", color: "text-yellow-700", bgColor: "bg-yellow-50", borderColor: "border-yellow-200" },
  shortlisted: { label: "Shortlisted", color: "text-emerald-700", bgColor: "bg-emerald-100", borderColor: "border-emerald-300" },
  "resume shortlisted for ai interview": { label: "Selected for AI Interview", color: "text-teal-700", bgColor: "bg-teal-50", borderColor: "border-teal-200" },
  interview_completed: { label: "Interview Completed", color: "text-blue-700", bgColor: "bg-blue-100", borderColor: "border-blue-300" },
  rejected: { label: "Rejected", color: "text-red-600", bgColor: "bg-red-50", borderColor: "border-red-200" },
  hired: { label: "Hired", color: "text-emerald-600", bgColor: "bg-emerald-50", borderColor: "border-emerald-300" },
};

export default function MeTab() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [applications, setApplications] = useState<MyApplication[]>([]);
  const [eligibleInterviews, setEligibleInterviews] = useState<EligibleInterviewJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [interviewsLoading, setInterviewsLoading] = useState(true);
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

      // Fetch eligible interviews
      try {
        const interviews = await getEligibleInterviewJobs();
        setEligibleInterviews(interviews);
      } catch (error) {
        console.error("Failed to load eligible interviews:", error);
      } finally {
        setInterviewsLoading(false);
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
        <h1 className="text-3xl font-bold text-white mb-2">My Applications</h1>
        <p className="text-white/70">Track your application status</p>
      </div>

      {/* Eligible AI Interviews Section */}
      {eligibleInterviews.length > 0 && (
        <div className="mb-8">
          <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
            <Video className="w-5 h-5 text-emerald-400" />
            AI Interviews
          </h2>
          <div className="grid gap-4">
            {eligibleInterviews.map((interview) => (
              <div 
                key={interview.job_id}
                className="glass-card p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
              >
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                    interview.interview_status === "completed" 
                      ? "bg-emerald-500/20" 
                      : interview.interview_status === "in_progress"
                      ? "bg-yellow-500/20"
                      : "bg-blue-500/20"
                  }`}>
                    {interview.interview_status === "completed" ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                    ) : interview.interview_status === "in_progress" ? (
                      <Clock className="w-6 h-6 text-yellow-500" />
                    ) : (
                      <Video className="w-6 h-6 text-blue-500" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-semibold text-card-foreground">{interview.job_title}</h3>
                    <p className="text-sm text-muted-foreground">{interview.company_name}</p>
                  </div>
                </div>
                
                <div className="flex items-center gap-3">
                  {interview.interview_status === "completed" ? (
                    <span className="px-4 py-2 bg-emerald-500/10 text-emerald-600 rounded-lg text-sm font-medium">
                      Interview Completed
                    </span>
                  ) : interview.interview_status === "in_progress" ? (
                    <button
                      onClick={() => navigate(`/candidate/interview/${interview.job_id}`)}
                      className="flex items-center gap-2 px-4 py-2 bg-yellow-500 hover:bg-yellow-600 text-white rounded-lg font-medium transition-colors text-sm"
                    >
                      <Play className="w-4 h-4" />
                      Resume Interview
                    </button>
                  ) : (
                    <button
                      onClick={() => navigate(`/candidate/interview/${interview.job_id}`)}
                      className="flex items-center gap-2 px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-semibold transition-all shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40"
                    >
                      <Play className="w-5 h-5" />
                      Start Interview
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Applications Table */}
      <div className="glass-card overflow-hidden mb-8">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-emerald-200/30">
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
                    <Loader2 className="w-6 h-6 text-emerald-400 animate-spin mx-auto mb-2" />
                    <span className="text-muted-foreground">Loading applications...</span>
                  </td>
                </tr>
              ) : applications.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-muted-foreground">
                    No applications yet. Go to the <span className="text-emerald-600 font-medium">Apply</span> tab to browse jobs.
                  </td>
                </tr>
              ) : (
                applications.map((app) => {
                  const status = statusConfig[app.status as ApplicationStatus] || statusConfig.applied;
                  return (
                    <tr key={app.application_id} className="border-b border-emerald-100/30 last:border-0">
                      <td className="py-4 px-6 text-center text-card-foreground font-medium">{app.job.title}</td>
                      <td className="py-4 px-6 text-center text-muted-foreground">{app.company_name}</td>
                      <td className="py-4 px-6 text-center text-muted-foreground capitalize">{app.job.role_level}</td>
                      <td className="py-4 px-6 text-center">
                        <span className={`inline-flex px-3 py-1 rounded-full text-sm font-medium border ${status.bgColor} ${status.color} ${status.borderColor}`}>
                          {status.label}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-center">
                        {app.status === "shortlisted" || app.status === "resume shortlisted for ai interview" ? (
                          <button
                            onClick={() => navigate(`/candidate/interview/${app.job.id}`)}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg font-medium transition-colors text-sm"
                          >
                            <Play className="w-4 h-4" />
                            Start Interview
                          </button>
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
                <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center">
                  <CheckCircle className="w-6 h-6 text-emerald-600" />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-full text-xs font-medium">
                      <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                      Connected
                    </span>
                  </div>
                  <a
                    href={`https://github.com/${githubUsername}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-lg font-semibold text-card-foreground hover:text-emerald-600 transition-colors"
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
