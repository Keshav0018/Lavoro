import { useState, useEffect } from "react";
import { Search, CheckCircle, Clock, Building, Briefcase, GraduationCap, Zap, Loader2, MapPin, Users, ArrowRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getCandidateJobs, CandidateJob } from "@/api";
import { CandidateJobDetailsModal } from "@/components/candidates/CandidateJobDetailsModal";

// Helper to parse JSON strings safely
const parseJsonArray = (jsonString: string): string[] => {
  try {
    return JSON.parse(jsonString);
  } catch {
    return [];
  }
};

// Helper to format date
const formatDate = (dateString: string): string => {
  const date = new Date(dateString);
  const now = new Date();
  const diffTime = Math.abs(now.getTime() - date.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  return `${Math.floor(diffDays / 30)} months ago`;
};

export default function ApplyTab() {
  const { toast } = useToast();
  const [jobs, setJobs] = useState<CandidateJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedJob, setSelectedJob] = useState<CandidateJob | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [appliedJobs, setAppliedJobs] = useState<Set<number>>(new Set());

  // Fetch jobs on mount
  useEffect(() => {
    const fetchJobs = async () => {
      try {
        const data = await getCandidateJobs();
        setJobs(data);
      } catch (error) {
        toast({
          title: "Failed to load jobs",
          description: "Please try again later.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };
    fetchJobs();
  }, [toast]);

  const filteredJobs = jobs.filter((job) => {
    const coreSkills = parseJsonArray(job.core_skills);
    const optionalSkills = parseJsonArray(job.optional_skills);
    const allSkills = [...coreSkills, ...optionalSkills];
    
    return (
      job.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      job.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      allSkills.some((skill) => skill.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  });

  const handleCardClick = (job: CandidateJob) => {
    setSelectedJob(job);
    setIsModalOpen(true);
  };

  const handleApply = (jobId: number) => {
    setAppliedJobs((prev) => new Set(prev).add(jobId));
    setIsModalOpen(false);
    setSelectedJob(null);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedJob(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-2">Find Your Next Role</h1>
        <p className="text-white/70">Browse and apply to jobs that match your skills</p>
      </div>

      {/* Search Bar */}
      <div className="relative mb-8">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by job title, company, or skill..."
          className="w-full bg-white/90 backdrop-blur-md border border-emerald-200/50 rounded-xl py-4 pl-12 pr-4 text-card-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition-all"
        />
      </div>

      {/* Jobs Grid - Glassmorphism Cards */}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {filteredJobs.length === 0 ? (
          <div className="glass-card p-12 text-center col-span-full">
            <p className="text-muted-foreground">No jobs found matching your search.</p>
          </div>
        ) : (
          filteredJobs.map((job) => {
            const coreSkills = parseJsonArray(job.core_skills);
            const hasApplied = appliedJobs.has(job.id);
            
            return (
              <div 
                key={job.id} 
                onClick={() => handleCardClick(job)}
                className="bg-white/70 backdrop-blur-xl rounded-2xl p-6 cursor-pointer hover:shadow-2xl hover:shadow-emerald-500/10 hover:-translate-y-1 transition-all duration-300 border border-white/50 group relative overflow-hidden"
              >
                {/* Glassmorphism gradient overlay */}
                <div className="absolute inset-0 bg-gradient-to-br from-white/80 via-white/40 to-emerald-50/30 pointer-events-none"></div>
                <div className="absolute -top-24 -right-24 w-48 h-48 bg-emerald-200/20 rounded-full blur-3xl pointer-events-none group-hover:bg-emerald-300/30 transition-colors"></div>
                
                {/* Content */}
                <div className="relative z-10">
                  {/* Header */}
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-xl flex items-center justify-center flex-shrink-0 shadow-lg shadow-emerald-500/30">
                        <Building className="w-6 h-6 text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-lg font-bold text-gray-900 group-hover:text-emerald-600 transition-colors line-clamp-1">
                          {job.title}
                        </h3>
                        <p className="text-sm text-gray-500 font-medium">{job.role_level} Position</p>
                      </div>
                    </div>
                    <span className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap backdrop-blur-sm ${
                      job.difficulty === "Easy" 
                        ? "bg-green-100/80 text-green-700 border border-green-200/50"
                        : job.difficulty === "Medium"
                        ? "bg-amber-100/80 text-amber-700 border border-amber-200/50"
                        : "bg-red-100/80 text-red-700 border border-red-200/50"
                    }`}>
                      <Zap className="w-3 h-3" />
                      {job.difficulty}
                    </span>
                  </div>

                  {/* Description Preview */}
                  <p className="text-sm text-gray-600 mb-4 line-clamp-2 leading-relaxed">
                    {job.description || "Exciting opportunity to join our team and work on cutting-edge projects."}
                  </p>

                  {/* Info Tags */}
                  <div className="flex flex-wrap items-center gap-2 mb-4 text-xs">
                    <span className="flex items-center gap-1.5 px-3 py-1.5 bg-white/60 backdrop-blur-sm text-gray-700 rounded-lg font-medium border border-gray-200/50">
                      <GraduationCap className="w-3.5 h-3.5" />
                      {job.role_level}
                    </span>
                    <span className="flex items-center gap-1.5 px-3 py-1.5 bg-white/60 backdrop-blur-sm text-gray-700 rounded-lg font-medium border border-gray-200/50">
                      <Briefcase className="w-3.5 h-3.5" />
                      {job.experience_min}-{job.experience_max} yrs
                    </span>
                    <span className="flex items-center gap-1.5 px-3 py-1.5 bg-white/60 backdrop-blur-sm text-gray-700 rounded-lg font-medium border border-gray-200/50">
                      <Clock className="w-3.5 h-3.5" />
                      {formatDate(job.created_at)}
                    </span>
                  </div>

                  {/* Skills Preview */}
                  <div className="mb-5">
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Key Skills</p>
                    <div className="flex flex-wrap gap-1.5">
                      {coreSkills.slice(0, 4).map((skill, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 bg-emerald-50/80 backdrop-blur-sm text-emerald-700 rounded-md text-xs font-medium border border-emerald-200/50"
                        >
                          {skill.length > 12 ? skill.substring(0, 12) + "..." : skill}
                        </span>
                      ))}
                      {coreSkills.length > 4 && (
                        <span className="px-2.5 py-1 bg-white/60 backdrop-blur-sm text-gray-500 rounded-md text-xs font-medium border border-gray-200/50">
                          +{coreSkills.length - 4} more
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="flex items-center justify-between pt-4 border-t border-gray-200/50">
                    {hasApplied ? (
                      <div className="flex items-center gap-2 text-emerald-600 font-semibold text-sm">
                        <CheckCircle className="w-4 h-4" />
                        Applied
                      </div>
                    ) : (
                      <span className="text-sm text-gray-500">Click to view details</span>
                    )}
                    <div className="flex items-center gap-1.5 text-emerald-600 font-semibold text-sm group-hover:gap-2.5 transition-all">
                      View Job
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Job Details Modal */}
      <CandidateJobDetailsModal
        isOpen={isModalOpen}
        onClose={closeModal}
        job={selectedJob}
        onApply={handleApply}
        hasApplied={selectedJob ? appliedJobs.has(selectedJob.id) : false}
      />
    </div>
  );
}
