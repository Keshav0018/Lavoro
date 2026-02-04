import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { GlassCard } from "@/components/ui/GlassCard";
import { Plus, FileText, Users, Briefcase, Clock, TrendingUp, CircleDot, CheckCircle2, Mic, UserCheck } from "lucide-react";
import { useState, useEffect } from "react";
import { CreateJobModal } from "@/components/jobs/CreateJobModal";
import { JobDetailsModal } from "@/components/jobs/JobDetailsModal";
import { useAuth } from "@/hooks/useAuth";
import { getAllJobs, JobListItem } from "@/api";

type JobStage = "application" | "shortlisting" | "resume shortlisted" | "ai_interview" | "offline_interview" | "completed";

const stageConfig: Record<JobStage, { label: string; icon: React.ReactNode; color: string; bgColor: string }> = {
  application: { 
    label: "Accepting Applications", 
    icon: <CircleDot className="w-4 h-4" />, 
    color: "text-emerald-700", 
    bgColor: "bg-emerald-50" 
  },
  shortlisting: { 
    label: "Resume Shortlisting", 
    icon: <FileText className="w-4 h-4" />, 
    color: "text-amber-600", 
    bgColor: "bg-amber-50" 
  },
  "resume shortlisted": { 
    label: "Resume Shortlisted", 
    icon: <FileText className="w-4 h-4" />, 
    color: "text-teal-600", 
    bgColor: "bg-teal-50" 
  },
  ai_interview: { 
    label: "AI Interview in Progress", 
    icon: <Mic className="w-4 h-4" />, 
    color: "text-purple-600", 
    bgColor: "bg-purple-50" 
  },
  offline_interview: { 
    label: "Offline Interview", 
    icon: <UserCheck className="w-4 h-4" />, 
    color: "text-indigo-600", 
    bgColor: "bg-indigo-50" 
  },
  completed: { 
    label: "Hiring Completed", 
    icon: <CheckCircle2 className="w-4 h-4" />, 
    color: "text-emerald-600", 
    bgColor: "bg-emerald-50" 
  },
};

const Jobs = () => {
  // Protect this page - require authentication and recruiter role
  useAuth(true, true);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [selectedJob, setSelectedJob] = useState<JobListItem | null>(null);
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchJobs = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getAllJobs();
      setJobs(data);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      setError(err.response?.data?.detail || "Failed to load jobs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, []);

  const handleJobCreated = () => {
    // Refresh the job list
    fetchJobs();
    setIsModalOpen(false);
  };

  const handleJobClick = (job: JobListItem) => {
    setSelectedJob(job);
    setIsDetailsModalOpen(true);
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "open":
        return "px-3 py-1 bg-emerald-100 text-emerald-700 rounded-full text-xs font-semibold";
      case "draft":
        return "px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-xs font-semibold";
      case "closed":
        return "px-3 py-1 bg-red-100 text-red-700 rounded-full text-xs font-semibold";
      default:
        return "px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-semibold";
    }
  };

  return (
    <DashboardLayout>
      <div>
        {/* Page Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-emerald-1000 ">Job Openings</h1>
            <p className="text-gray-350 mt-1">Manage your job postings and track applications</p>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-700 text-white font-semibold hover:bg-emerald-800 transition-all shadow-lg shadow-emerald-700/25"
          >
            <Plus className="w-5 h-5" />
            Create Job
          </button>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-red-800 text-sm">
            {error}
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="glass-card p-6 animate-pulse">
                <div className="h-6 bg-gray-200 rounded w-3/4 mb-3"></div>
                <div className="h-4 bg-gray-200 rounded w-1/2 mb-4"></div>
                <div className="h-4 bg-gray-200 rounded w-full mb-2"></div>
                <div className="h-4 bg-gray-200 rounded w-2/3"></div>
              </div>
            ))}
          </div>
        ) : jobs.length === 0 ? (
          /* Empty State */
          <div className="text-center py-16 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
            <Briefcase className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-700 mb-2">No jobs yet</h3>
            <p className="text-gray-500 mb-6">Create your first job posting to start hiring</p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-700 text-white font-semibold hover:bg-emerald-800 transition-all shadow-lg shadow-emerald-700/25"
            >
              <Plus className="w-5 h-5" />
              Create Your First Job
            </button>
          </div>
        ) : (
          /* Job Cards Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {jobs.map((job, index) => (
              <GlassCard 
                key={job.id} 
                hover 
                className="animate-fade-in p-6 cursor-pointer"
                style={{ animationDelay: `${index * 0.05}s` }}
                onClick={() => handleJobClick(job)}
              >
                {/* Header */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <h3 className="font-bold text-lg text-gray-900 mb-1 line-clamp-1">{job.title}</h3>
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      {job.role_level && (
                        <span className="flex items-center gap-1">
                          <Briefcase className="w-3.5 h-3.5" />
                          {job.role_level}
                        </span>
                      )}
                      {job.experience_min !== undefined && job.experience_max !== undefined && (
                        <>
                          <span className="text-gray-300">•</span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {job.experience_min}-{job.experience_max} yrs
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <span className={getStatusBadgeClass(job.status)}>
                    {job.status.charAt(0).toUpperCase() + job.status.slice(1)}
                  </span>
                </div>

                {/* Domains */}
                {job.domains && job.domains.length > 0 && (
                  <div className="mb-4">
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Domains</p>
                    <div className="flex flex-wrap gap-2">
                      {job.domains.slice(0, 2).map((domain, idx) => (
                        <span key={idx} className="px-3 py-1.5 bg-[#e6f4ea] text-[#1f2937] rounded-lg text-xs font-medium border border-transparent hover:border-[#d1e7dd] transition-colors">
                          {domain}
                        </span>
                      ))}
                      {job.domains.length > 2 && (
                        <span className="px-3 py-1.5 bg-gray-50 text-gray-500 rounded-lg text-xs font-medium">
                          +{job.domains.length - 2}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Core Skills */}
                {job.core_skills && job.core_skills.length > 0 && (
                  <div className="mb-4">
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Skills</p>
                    <div className="flex flex-wrap gap-2">
                      {job.core_skills.slice(0, 3).map((skill, idx) => (
                        <span key={idx} className="px-3 py-1.5 bg-[#e6f4ea] text-[#1f2937] rounded-lg text-xs font-medium border border-transparent hover:border-[#d1e7dd] transition-colors">
                          {skill}
                        </span>
                      ))}
                      {job.core_skills.length > 3 && (
                        <span className="px-3 py-1.5 bg-gray-50 text-gray-500 rounded-lg text-xs font-medium">
                          +{job.core_skills.length - 3}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Stats */}
                <div className="flex items-center gap-4 text-sm text-gray-600 mb-6 pt-4 border-t border-gray-100">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-emerald-600" />
                    <span className="font-medium">{job.applicants}</span>
                    <span className="text-gray-500">applicants</span>
                  </div>
                  {job.difficulty && (
                    <>
                      <span className="text-gray-300">•</span>
                      <div className="flex items-center gap-1.5">
                        <TrendingUp className="w-4 h-4 text-gray-400" />
                        <span className="text-gray-600">{job.difficulty}</span>
                      </div>
                    </>
                  )}
                </div>

                {/* Actions / Stage Status */}
                <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                  {(() => {
                    const stage = (job.stage || "application") as JobStage;
                    const config = stageConfig[stage];
                    
                    // For application stage, show status indicator
                    if (stage === "application") {
                      return (
                        <div className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg ${config.bgColor} ${config.color} text-sm font-medium`}>
                          {config.icon}
                          {config.label}
                        </div>
                      );
                    }
                    
                    // For shortlisting stage, enable Resume button
                    if (stage === "shortlisting") {
                      return (
                        <>
                          <a
                            href={`/resume-shortlisting?job=${job.id}`}
                            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 transition-colors"
                          >
                            <FileText className="w-4 h-4" />
                            Resumes
                          </a>
                          <div className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-gray-100 text-gray-400 text-sm font-medium cursor-not-allowed">
                            <Users className="w-4 h-4" />
                            Interview
                          </div>
                        </>
                      );
                    }
                    
                    // For ai_interview or later stages, enable both buttons
                    if (stage === "ai_interview" || stage === "offline_interview" || stage === "completed") {
                      return (
                        <>
                          <a
                            href={`/resume-shortlisting?job=${job.id}`}
                            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-gray-100 text-gray-700 text-sm font-medium hover:bg-gray-200 transition-colors"
                          >
                            <FileText className="w-4 h-4" />
                            Resumes
                          </a>
                          <a
                            href={`/ai-interview?job=${job.id}`}
                            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 transition-colors"
                          >
                            <Users className="w-4 h-4" />
                            Interview
                          </a>
                        </>
                      );
                    }
                    
                    // Default fallback
                    return (
                      <div className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg ${config.bgColor} ${config.color} text-sm font-medium`}>
                        {config.icon}
                        {config.label}
                      </div>
                    );
                  })()}
                </div>
              </GlassCard>
            ))}
          </div>
        )}
      </div>

      <CreateJobModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)}
        onJobCreated={handleJobCreated}
      />

      <JobDetailsModal
        isOpen={isDetailsModalOpen}
        onClose={() => setIsDetailsModalOpen(false)}
        job={selectedJob}
      />
    </DashboardLayout>
  );
};

export default Jobs;
