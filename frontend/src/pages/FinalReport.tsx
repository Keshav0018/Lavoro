import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import {
  Trophy,
  Medal,
  Users,
  FileText,
  Code,
  Brain,
  Crown,
  TrendingUp,
  Loader2,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  GitBranch,
  Shield,
  Flag,
  ChevronRight,
  Mail,
  Calendar,
  Clock,
  Send,
  X,
} from "lucide-react";
import {
  getJobsWithFinalReport,
  getFinalReport,
  sendInterviewInvite,
  type FinalReportJob,
  type FinalReport,
  type CandidateReport,
} from "@/api";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

// ─── Config Maps ─────────────────────────────────────────────────────────

const performanceLevelConfig: Record<string, { label: string; color: string; bg: string }> = {
  excellent:         { label: "Excellent",  color: "text-emerald-700", bg: "bg-emerald-50 border-emerald-200" },
  good:              { label: "Good",       color: "text-teal-700",    bg: "bg-teal-50 border-teal-200" },
  average:           { label: "Average",    color: "text-amber-700",   bg: "bg-amber-50 border-amber-200" },
  needs_improvement: { label: "Needs Work", color: "text-orange-700",  bg: "bg-orange-50 border-orange-200" },
  poor:              { label: "Poor",       color: "text-red-700",     bg: "bg-red-50 border-red-200" },
};

const recommendationConfig: Record<string, { label: string; color: string; bg: string }> = {
  strong_yes: { label: "Strong Hire",   color: "text-emerald-800", bg: "bg-emerald-100 border-emerald-300" },
  yes:        { label: "Hire",          color: "text-teal-800",    bg: "bg-teal-100 border-teal-300" },
  maybe:      { label: "Maybe",         color: "text-amber-800",   bg: "bg-amber-100 border-amber-300" },
  no:         { label: "Do Not Hire",   color: "text-red-700",     bg: "bg-red-100 border-red-300" },
  strong_no:  { label: "Strong Reject", color: "text-red-800",     bg: "bg-red-200 border-red-400" },
};

const githubVerdictLabel: Record<string, string> = {
  mostly_authentic: "Mostly Authentic",
  mostly_tutorials: "Mostly Tutorials",
  mixed_quality:    "Mixed Quality",
  no_repos_matched: "No Repos Matched",
  no_github_data:   "No GitHub Data",
};

// ─── Score Ring ───────────────────────────────────────────────────────────

function ScoreCircle({ score, size = "md" }: { score: number; size?: "sm" | "md" }) {
  const color =
    score >= 80 ? "text-emerald-600" :
    score >= 65 ? "text-teal-600" :
    score >= 50 ? "text-amber-600" :
    score >= 35 ? "text-orange-600" : "text-red-600";
  const ringColor =
    score >= 80 ? "stroke-emerald-500" :
    score >= 65 ? "stroke-teal-500" :
    score >= 50 ? "stroke-amber-500" :
    score >= 35 ? "stroke-orange-500" : "stroke-red-500";

  const dim = size === "sm" ? 40 : 52;
  const strokeW = size === "sm" ? 3 : 3.5;
  const r = (dim - strokeW * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.min(score, 100) / 100) * circ;

  return (
    <div className="relative" style={{ width: dim, height: dim }}>
      <svg width={dim} height={dim} className="-rotate-90">
        <circle cx={dim / 2} cy={dim / 2} r={r} fill="none" stroke="#e2e8f0" strokeWidth={strokeW} />
        <circle cx={dim / 2} cy={dim / 2} r={r} fill="none" className={ringColor}
          strokeWidth={strokeW} strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.6s ease" }} />
      </svg>
      <span className={`absolute inset-0 flex items-center justify-center ${size === "sm" ? "text-xs" : "text-sm"} font-bold ${color}`}>
        {score.toFixed(0)}
      </span>
    </div>
  );
}

// ─── Dimension Bar ───────────────────────────────────────────────────────

function DimensionRow({ icon: Icon, label, score, color }: {
  icon: typeof FileText; label: string; score: number; color: string;
}) {
  const barColor =
    score >= 80 ? "bg-emerald-500" : score >= 65 ? "bg-teal-500" :
    score >= 50 ? "bg-amber-500" : score >= 35 ? "bg-orange-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-3">
      <Icon className={`w-3.5 h-3.5 ${color} flex-shrink-0`} />
      <span className="text-[11px] font-medium text-slate-600 w-16 flex-shrink-0">{label}</span>
      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.min(score, 100)}%`, transition: "width 0.6s ease" }} />
      </div>
      <span className="text-[11px] font-semibold text-slate-700 w-8 text-right">{score.toFixed(0)}%</span>
    </div>
  );
}

// ─── Candidate Row ───────────────────────────────────────────────────────

function CandidateCard({ candidate, hasDsa, jobId, jobTitle }: { candidate: CandidateReport; hasDsa: boolean; jobId: number; jobTitle: string }) {
  const [expanded, setExpanded] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [inviteDate, setInviteDate] = useState("");
  const [inviteTime, setInviteTime] = useState("10:00 AM");
  const [inviteMessage, setInviteMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const perf = performanceLevelConfig[candidate.aggregate.performance_level] || performanceLevelConfig.average;
  const rec = recommendationConfig[candidate.aggregate.hiring_recommendation] || recommendationConfig.maybe;

  const handleSendInvite = async () => {
    if (!inviteDate || !inviteTime) return;
    setSending(true);
    setSendError(null);
    
    const invitePayload = {
      candidate_id: candidate.candidate_id,
      job_id: jobId,
      interview_date: inviteDate,
      interview_time: inviteTime,
      message: inviteMessage || undefined,
    };
    
    console.log("📧 [SendInvite] Attempting to send invite with payload:", invitePayload);
    
    try {
      const response = await sendInterviewInvite(invitePayload);
      console.log("✅ [SendInvite] Successfully sent invite:", response);
      setSent(true);
      setShowInvite(false);
    } catch (error: any) {
      console.error("❌ [SendInvite] Failed to send invite");
      console.error("   └─ Error:", error);
      console.error("   └─ Error Message:", error?.message);
      console.error("   └─ Error Response:", error?.response);
      console.error("   └─ Error Response Data:", error?.response?.data);
      console.error("   └─ Error Response Status:", error?.response?.status);
      console.error("   └─ Payload was:", invitePayload);
      
      const errorMessage = error?.response?.data?.detail || error?.message || "Failed to send invite. Please try again.";
      setSendError(errorMessage);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden transition-shadow hover:shadow-md">
      {/* ── Row ────────────────────────────────── */}
      <div className="flex items-center gap-4 px-5 py-4">
        {getRankBadge(candidate.rank)}

        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-900 truncate">{candidate.candidate_name}</p>
          <p className="text-xs text-slate-500 truncate">{candidate.candidate_email}</p>
        </div>

        {/* Dimension bars — desktop */}
        <div className="hidden md:flex flex-col gap-1.5 w-52">
          <DimensionRow icon={FileText} label="Resume" score={candidate.resume.score} color="text-blue-500" />
          {hasDsa && <DimensionRow icon={Code} label="Coding" score={candidate.coding?.score ?? 0} color="text-violet-500" />}
          <DimensionRow icon={Brain} label="Interview" score={candidate.interview.score} color="text-teal-500" />
        </div>

        <ScoreCircle score={candidate.aggregate.aggregate_score} />

        <div className="hidden lg:flex flex-col items-end gap-1">
          <Badge variant="outline" className={`${perf.bg} ${perf.color} text-[10px] border px-2 py-0`}>{perf.label}</Badge>
          <Badge variant="outline" className={`${rec.bg} ${rec.color} text-[10px] border px-2 py-0`}>{rec.label}</Badge>
        </div>

        <button
          onClick={() => setExpanded(!expanded)}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-all ${
            expanded
              ? "bg-slate-900 text-white hover:bg-slate-800"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          {expanded ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          {expanded ? "Hide" : "View Details"}
        </button>

        {/* Invite button */}
        {sent ? (
          <span className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5" /> Invited
          </span>
        ) : (
          <button
            onClick={() => setShowInvite(!showInvite)}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-all ${
              showInvite
                ? "bg-blue-600 text-white hover:bg-blue-700"
                : "bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            {showInvite ? "Cancel" : "Send Invite"}
          </button>
        )}
      </div>

      {/* ── Invite Form ────────────────────────── */}
      {showInvite && !sent && (
        <div className="border-t border-blue-100 bg-blue-50/50 px-5 py-4">
          <div className="flex items-center gap-2 mb-3">
            <Mail className="w-4 h-4 text-blue-600" />
            <span className="text-sm font-semibold text-slate-800">Send Interview Invite</span>
            <span className="text-xs text-slate-500">to {candidate.candidate_email}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <div>
              <label className="text-[11px] font-medium text-slate-600 mb-1 block">
                <Calendar className="w-3 h-3 inline mr-1" />Interview Date *
              </label>
              <input
                type="date"
                value={inviteDate}
                onChange={(e) => setInviteDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600 mb-1 block">
                <Clock className="w-3 h-3 inline mr-1" />Interview Time *
              </label>
              <select
                value={inviteTime}
                onChange={(e) => setInviteTime(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white"
              >
                {["9:00 AM","9:30 AM","10:00 AM","10:30 AM","11:00 AM","11:30 AM","12:00 PM","12:30 PM","1:00 PM","1:30 PM","2:00 PM","2:30 PM","3:00 PM","3:30 PM","4:00 PM","4:30 PM","5:00 PM","5:30 PM","6:00 PM"].map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="mb-3">
            <label className="text-[11px] font-medium text-slate-600 mb-1 block">Custom Message (optional)</label>
            <textarea
              value={inviteMessage}
              onChange={(e) => setInviteMessage(e.target.value)}
              rows={2}
              placeholder={`We were impressed by your performance and would love to invite you for an interview for the ${jobTitle} role...`}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white resize-none"
            />
          </div>

          {sendError && (
            <div className="flex items-center gap-1.5 text-xs text-red-600 mb-3">
              <AlertCircle className="w-3.5 h-3.5" /> {sendError}
            </div>
          )}

          <button
            onClick={handleSendInvite}
            disabled={!inviteDate || !inviteTime || sending}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {sending ? "Sending..." : "Send Interview Invite"}
          </button>
        </div>
      )}

      {/* ── Expanded ───────────────────────────── */}
      {expanded && (
        <div className="border-t border-slate-100 bg-slate-50/40 px-5 py-5">
          <div className={`grid gap-4 ${hasDsa ? "grid-cols-1 lg:grid-cols-3" : "grid-cols-1 lg:grid-cols-2"}`}>
            {/* RESUME */}
            <DimensionPanel title="Resume Evaluation" icon={FileText} iconColor="text-blue-600" iconBg="bg-blue-50" score={candidate.resume.score}>
              <div className="flex items-center gap-2 mb-3">
                {candidate.resume.passed ? <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" /> : <XCircle className="w-4 h-4 text-red-400 flex-shrink-0" />}
                <span className="text-xs text-slate-600">
                  {candidate.resume.decision === "ai_interview" && "Qualified for AI Interview"}
                  {candidate.resume.decision === "manual_review" && "Flagged for Manual Review"}
                  {candidate.resume.decision === "reject" && "Rejected by Auto-Screen"}
                  {!["ai_interview", "manual_review", "reject"].includes(candidate.resume.decision) && "Evaluated"}
                </span>
              </div>

              {(candidate.resume.core_skills_matched.length > 0 || candidate.resume.core_skills_missing.length > 0) && (
                <div className="space-y-2 mb-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-500">Core Skills Match</span>
                    <span className="text-[11px] font-semibold text-slate-700">{candidate.resume.core_match_ratio}%</span>
                  </div>
                  <Progress value={candidate.resume.core_match_ratio} className="h-1.5" />
                  {candidate.resume.core_skills_matched.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {candidate.resume.core_skills_matched.map((s, i) => (
                        <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">{s}</span>
                      ))}
                    </div>
                  )}
                  {candidate.resume.core_skills_missing.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {candidate.resume.core_skills_missing.map((s, i) => (
                        <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-red-50 text-red-600 border border-red-200">{s}</span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {candidate.resume.github?.available && (
                <div className="border-t border-slate-100 pt-2 mt-2 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <GitBranch className="w-3 h-3 text-slate-400" />
                    <span className="text-[11px] font-medium text-slate-500">GitHub Analysis</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <MiniStat label="Repos" value={String(candidate.resume.github.repos_analyzed)} />
                    <MiniStat label="Authentic" value={String(candidate.resume.github.authentic_count)} />
                  </div>
                  <p className="text-[10px] text-slate-500">Verdict: <span className="font-medium text-slate-700">{githubVerdictLabel[candidate.resume.github.verdict] || candidate.resume.github.verdict}</span></p>
                </div>
              )}

              {candidate.resume.projects && candidate.resume.projects.length > 0 && (
                <div className="border-t border-slate-100 pt-2 mt-2">
                  <span className="text-[11px] font-medium text-slate-500">Projects</span>
                  <div className="mt-1 space-y-1">
                    {candidate.resume.projects.slice(0, 3).map((p, i) => (
                      <div key={i} className="flex items-start gap-1.5">
                        <ChevronRight className="w-3 h-3 text-slate-400 mt-0.5 flex-shrink-0" />
                        <div>
                          <span className="text-xs font-medium text-slate-700">{p.name}</span>
                          {p.domain && <span className="text-[10px] text-slate-400 ml-1">({p.domain})</span>}
                          {p.tech_stack.length > 0 && (
                            <div className="flex flex-wrap gap-0.5 mt-0.5">
                              {p.tech_stack.slice(0, 4).map((t, j) => (
                                <span key={j} className="text-[9px] px-1 py-px bg-slate-100 text-slate-500 rounded">{t}</span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {candidate.resume.overall_assessment && (
                <div className="border-t border-slate-100 pt-2 mt-2">
                  <span className="text-[11px] font-medium text-slate-500">AI Assessment</span>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed line-clamp-3">{candidate.resume.overall_assessment}</p>
                </div>
              )}

              <FlagsList green={candidate.resume.green_flags} red={candidate.resume.red_flags} />
              {(candidate.resume.strengths.length > 0 || candidate.resume.weaknesses.length > 0) && (
                <div className="border-t border-slate-100 pt-2 mt-2 space-y-2">
                  <BulletList items={candidate.resume.strengths} label="Strengths" color="emerald" />
                  <BulletList items={candidate.resume.weaknesses} label="Weaknesses" color="amber" />
                </div>
              )}
            </DimensionPanel>

            {/* CODING */}
            {hasDsa && (
              <DimensionPanel title="DSA Coding Round" icon={Code} iconColor="text-violet-600" iconBg="bg-violet-50"
                score={candidate.coding?.score ?? 0} empty={!candidate.coding} emptyLabel="Not Attempted">
                {candidate.coding && (
                  <>
                    <div className="grid grid-cols-2 gap-2 mb-3">
                      <MiniStat label="Easy" value={`${candidate.coding.easy_passed}/${candidate.coding.easy_total}`} sub="passed" />
                      <MiniStat label="Medium" value={`${candidate.coding.medium_passed}/${candidate.coding.medium_total}`} sub="passed" />
                    </div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-slate-500">Total Score</span>
                      <span className="font-semibold text-slate-700">{candidate.coding.total_score}/{candidate.coding.max_score}</span>
                    </div>
                    <Progress value={candidate.coding.score} className="h-1.5 mb-3" />
                    {candidate.coding.executive_summary && (
                      <p className="text-xs text-slate-600 leading-relaxed border-l-2 border-violet-200 pl-2 mb-3 line-clamp-4">{candidate.coding.executive_summary}</p>
                    )}
                    <BulletList items={candidate.coding.strengths} label="Strengths" color="emerald" />
                    <BulletList items={candidate.coding.improvements} label="To Improve" color="amber" />
                  </>
                )}
              </DimensionPanel>
            )}

            {/* INTERVIEW */}
            <DimensionPanel title="AI Interview" icon={Brain} iconColor="text-teal-600" iconBg="bg-teal-50" score={candidate.interview.score}>
              <div className="grid grid-cols-2 gap-2 mb-3">
                <MiniStat label="Technical" value={`${candidate.interview.technical_percentage.toFixed(0)}%`} sub={`${candidate.interview.technical_score}/${candidate.interview.technical_max}`} />
                <MiniStat label="Behavioral" value={`${candidate.interview.behavioral_percentage.toFixed(0)}%`} sub={`${candidate.interview.behavioral_score}/${candidate.interview.behavioral_max}`} />
              </div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-slate-500">Avg. per Question</span>
                <span className="font-semibold text-slate-700">{candidate.interview.average_score.toFixed(1)}/10</span>
              </div>
              <Progress value={candidate.interview.score} className="h-1.5 mb-3" />
              {candidate.interview.executive_summary && (
                <p className="text-xs text-slate-600 leading-relaxed border-l-2 border-teal-200 pl-2 mb-3 line-clamp-4">{candidate.interview.executive_summary}</p>
              )}
              {candidate.interview.technical_skills && candidate.interview.technical_skills.length > 0 && (
                <div className="mb-3">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Skills</span>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {candidate.interview.technical_skills.map((skill, i) => (
                      <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200">{skill}</span>
                    ))}
                  </div>
                </div>
              )}
              <BulletList items={candidate.interview.strengths} label="Strengths" color="emerald" />
              <BulletList items={candidate.interview.improvements} label="To Improve" color="amber" />
            </DimensionPanel>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────

export default function FinalReportPage() {
  const [jobs, setJobs] = useState<FinalReportJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [report, setReport] = useState<FinalReport | null>(null);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [loadingReport, setLoadingReport] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoadingJobs(true);
    getJobsWithFinalReport()
      .then((data) => {
        setJobs(data.jobs);
        if (data.jobs.length > 0) setSelectedJobId(data.jobs[0].id);
      })
      .catch(() => setError("Failed to load jobs"))
      .finally(() => setLoadingJobs(false));
  }, []);

  useEffect(() => {
    if (!selectedJobId) return;
    setLoadingReport(true);
    setError(null);
    getFinalReport(selectedJobId)
      .then(setReport)
      .catch(() => setError("Failed to load report"))
      .finally(() => setLoadingReport(false));
  }, [selectedJobId]);

  const stats = report
    ? {
        total: report.total_candidates,
        strongYes: report.candidates.filter(
          (c) => c.aggregate.hiring_recommendation === "strong_yes" || c.aggregate.hiring_recommendation === "yes"
        ).length,
        topScore: report.candidates.length > 0 ? report.candidates[0].aggregate.aggregate_score : 0,
        avgScore:
          report.candidates.length > 0
            ? (report.candidates.reduce((s, c) => s + c.aggregate.aggregate_score, 0) / report.candidates.length).toFixed(1)
            : "0",
      }
    : null;

  return (
    <DashboardLayout
      customHeader={
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Final Report</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Aggregated candidate rankings across Resume, Coding, and Interview evaluations
            </p>
          </div>
          {jobs.length > 0 && (
            <select
              value={selectedJobId ?? ""}
              onChange={(e) => setSelectedJobId(Number(e.target.value))}
              className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300 min-w-[220px]"
            >
              {jobs.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title} — {job.candidates_evaluated} evaluated
                </option>
              ))}
            </select>
          )}
        </div>
      }
    >
      {/* Loading */}
      {(loadingJobs || loadingReport) && (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-6 h-6 text-slate-400 animate-spin" />
          <span className="ml-2 text-sm text-slate-500">Loading report...</span>
        </div>
      )}

      {/* Error */}
      {error && !loadingJobs && !loadingReport && (
        <div className="bg-white border border-slate-200 rounded-xl text-center py-16">
          <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-900">{error}</p>
          <p className="text-xs text-slate-500 mt-1">Please try refreshing the page.</p>
        </div>
      )}

      {/* Empty */}
      {!loadingJobs && !loadingReport && !error && jobs.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl text-center py-20">
          <BarChart3 className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-base font-semibold text-slate-700">No Reports Available</p>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Reports appear after candidates complete AI interviews. Create a job and run your hiring pipeline to get started.
          </p>
        </div>
      )}

      {/* Report */}
      {!loadingJobs && !loadingReport && !error && report && stats && (
        <div className="space-y-5">
          {/* Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard icon={Users} iconColor="text-blue-600" iconBg="bg-blue-50" label="Candidates" value={stats.total} />
            <StatCard icon={CheckCircle2} iconColor="text-emerald-600" iconBg="bg-emerald-50" label="Recommended" value={stats.strongYes} sub="hire / strong hire" />
            <StatCard icon={Trophy} iconColor="text-amber-600" iconBg="bg-amber-50" label="Top Score" value={`${stats.topScore.toFixed(1)}%`} />
            <StatCard icon={TrendingUp} iconColor="text-teal-600" iconBg="bg-teal-50" label="Average" value={`${stats.avgScore}%`} />
          </div>

          {/* Rankings */}
          <div>
            <h2 className="text-sm font-semibold text-slate-800 mb-3">
              Candidate Rankings
              <span className="text-slate-400 font-normal ml-1.5">({report.total_candidates})</span>
            </h2>
            <div className="space-y-2">
              {report.candidates.map((candidate) => (
                <CandidateCard
                  key={candidate.candidate_id}
                  candidate={candidate}
                  hasDsa={report.has_dsa_round}
                  jobId={report.job_id}
                  jobTitle={report.job_title}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────

function getRankBadge(rank: number) {
  if (rank === 1) return <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-gradient-to-br from-yellow-400 to-amber-500 shadow-sm"><Crown className="w-4 h-4 text-white" /></div>;
  if (rank === 2) return <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-gradient-to-br from-slate-300 to-slate-500 shadow-sm"><Medal className="w-4 h-4 text-white" /></div>;
  if (rank === 3) return <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-gradient-to-br from-amber-600 to-amber-800 shadow-sm"><Medal className="w-4 h-4 text-white" /></div>;
  return <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-slate-100 border border-slate-200"><span className="text-xs font-semibold text-slate-600">#{rank}</span></div>;
}

function DimensionPanel({ title, icon: Icon, iconColor, iconBg, score, children, empty, emptyLabel }: {
  title: string; icon: typeof FileText; iconColor: string; iconBg: string;
  score: number; children: React.ReactNode; empty?: boolean; emptyLabel?: string;
}) {
  return (
    <div className="bg-white rounded-lg border border-slate-200/80 p-4 flex flex-col">
      <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div className={`w-7 h-7 rounded-md ${iconBg} flex items-center justify-center`}>
            <Icon className={`w-3.5 h-3.5 ${iconColor}`} />
          </div>
          <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
        </div>
        <ScoreCircle score={score} size="sm" />
      </div>
      {empty ? (
        <div className="flex-1 flex items-center justify-center py-6">
          <p className="text-xs text-slate-400">{emptyLabel || "No data"}</p>
        </div>
      ) : <div className="flex-1">{children}</div>}
    </div>
  );
}

function MiniStat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-slate-50 rounded-md px-3 py-2 text-center">
      <p className="text-[10px] text-slate-500 font-medium">{label}</p>
      <p className="text-sm font-semibold text-slate-800">{value}</p>
      {sub && <p className="text-[9px] text-slate-400">{sub}</p>}
    </div>
  );
}

function BulletList({ items, label, color }: { items?: string[]; label: string; color: "emerald" | "amber" }) {
  if (!items || items.length === 0) return null;
  const dotColor = color === "emerald" ? "bg-emerald-400" : "bg-amber-400";
  const txt = color === "emerald" ? "text-emerald-700" : "text-amber-700";
  return (
    <div className="mb-2">
      <span className={`text-[10px] font-semibold uppercase tracking-wider ${txt}`}>{label}</span>
      <ul className="mt-1 space-y-0.5">
        {items.slice(0, 4).map((s, i) => (
          <li key={i} className="flex items-start gap-1.5 text-xs text-slate-600 leading-snug">
            <span className={`w-1 h-1 rounded-full ${dotColor} mt-1.5 flex-shrink-0`} />
            <span className="line-clamp-2">{s}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FlagsList({ green, red }: { green?: string[]; red?: string[] }) {
  if ((!green || green.length === 0) && (!red || red.length === 0)) return null;
  return (
    <div className="border-t border-slate-100 pt-2 mt-2 space-y-1.5">
      {green && green.length > 0 && (
        <div>
          <div className="flex items-center gap-1 mb-0.5"><Shield className="w-3 h-3 text-emerald-500" /><span className="text-[10px] font-semibold text-emerald-700 uppercase tracking-wider">Green Flags</span></div>
          {green.slice(0, 3).map((f, i) => <p key={i} className="text-xs text-slate-600 ml-4 leading-snug">{f}</p>)}
        </div>
      )}
      {red && red.length > 0 && (
        <div>
          <div className="flex items-center gap-1 mb-0.5"><Flag className="w-3 h-3 text-red-500" /><span className="text-[10px] font-semibold text-red-700 uppercase tracking-wider">Red Flags</span></div>
          {red.slice(0, 3).map((f, i) => <p key={i} className="text-xs text-slate-600 ml-4 leading-snug">{f}</p>)}
        </div>
      )}
    </div>
  );
}

function StatCard({ icon: Icon, iconColor, iconBg, label, value, sub }: {
  icon: typeof Users; iconColor: string; iconBg: string;
  label: string; value: string | number; sub?: string;
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-4 flex items-center gap-3">
      <div className={`w-10 h-10 rounded-lg ${iconBg} flex items-center justify-center flex-shrink-0`}>
        <Icon className={`w-5 h-5 ${iconColor}`} />
      </div>
      <div>
        <p className="text-xs text-slate-500 font-medium">{label}</p>
        <p className="text-xl font-bold text-slate-900 leading-tight">{value}</p>
        {sub && <p className="text-[10px] text-slate-400">{sub}</p>}
      </div>
    </div>
  );
}
