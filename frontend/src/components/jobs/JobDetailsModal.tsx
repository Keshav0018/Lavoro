import { X, Briefcase, Clock, TrendingUp, Users, Calendar, MapPin, BadgeCheck, Star } from "lucide-react";
import { JobListItem } from "@/api";

interface JobDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  job: JobListItem | null;
}

export function JobDetailsModal({ isOpen, onClose, job }: JobDetailsModalProps) {
  if (!isOpen || !job) return null;

  const formatDate = (dateString?: string) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", { 
      year: "numeric", 
      month: "long", 
      day: "numeric" 
    });
  };

  return (
    <div 
      className="modal-backdrop flex items-center justify-center p-4 z-50 fixed inset-0 bg-black/40 backdrop-blur-sm" 
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-5xl h-[85vh] bg-[#ebf5f0] rounded-[32px] overflow-hidden flex shadow-2xl animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-50 w-8 h-8 rounded-full bg-black/5 hover:bg-black/10 flex items-center justify-center transition-colors"
        >
          <X className="w-5 h-5 text-gray-500" />
        </button>

        {/* Left Sidebar - Glass Panel Style */}
        <div className="w-[320px] bg-white/40 backdrop-blur-md border-r border-white/50 p-8 flex flex-col h-full overflow-y-auto shrink-0">
          
          {/* Profile / Basic Info */}
          <div className="mb-8">
            <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center mb-4">
              <Briefcase className="w-8 h-8 text-emerald-600" />
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-1">{job.title}</h2>
            <p className="text-sm text-gray-500 font-medium">{job.role_level} Role</p>
          </div>

          {/* Badge */}
          <div className="mb-8">
            <p className="text-xs text-gray-400 font-medium mb-3 pl-1">Status</p>
            <div className="inline-flex items-center gap-2 px-3 py-2 bg-emerald-100/50 rounded-xl border border-emerald-100">
              <BadgeCheck className="w-4 h-4 text-emerald-600" />
              <span className="text-sm font-semibold text-emerald-800 capitalize">
                {job.status} Position
              </span>
            </div>
          </div>

          {/* Details List */}
          <div className="space-y-6 mb-8">
            {/* Experience */}
            <div>
              <p className="text-xs text-gray-400 font-medium mb-1 pl-1">Experience</p>
              <div className="text-sm font-semibold text-gray-800">
                {job.experience_min}-{job.experience_max} Years
              </div>
            </div>

            {/* Difficulty */}
            <div>
              <p className="text-xs text-gray-400 font-medium mb-1 pl-1">Difficulty</p>
              <div className="flex items-center gap-1">
                <Star className="w-3.5 h-3.5 fill-black text-black" />
                <span className="text-sm font-semibold text-gray-800">{job.difficulty}</span>
              </div>
            </div>

            {/* Created */}
            <div>
              <p className="text-xs text-gray-400 font-medium mb-1 pl-1">Posted Date</p>
              <div className="text-sm font-semibold text-gray-800">
                {formatDate(job.created_at)}
              </div>
            </div>
          </div>

          {/* Languages / Domains */}
          <div className="mb-8">
            <p className="text-xs text-gray-400 font-medium mb-3 pl-1">Interview Domains</p>
            <div className="flex flex-wrap gap-2">
              {job.domains.slice(0, 4).map((domain, idx) => (
                <span key={idx} className="px-3 py-1.5 bg-white/60 border border-white/60 rounded-lg text-xs font-semibold text-gray-700">
                  {domain}
                </span>
              ))}
            </div>
          </div>

          {/* Skills Tag Cloud (Now Bonus/Optional Skills) */}
          <div>
            <p className="text-xs text-gray-400 font-medium mb-3 pl-1">Bonus Skills</p>
            <div className="flex flex-wrap gap-2">
              {job.optional_skills.slice(0, 5).map((skill, idx) => (
                <span key={idx} className="px-3 py-1.5 bg-gray-100 rounded-lg text-xs font-medium text-gray-600">
                  {skill}
                </span>
              ))}
            </div>
          </div>
          
        </div>

        {/* Right Content Area */}
        <div className="flex-1 px-8 pb-8 pt-16 overflow-y-auto bg-gradient-to-br from-[#ebf5f0] to-[#e6f0eb]">
          {/* Top Banner Area */}
          <div className="relative overflow-hidden rounded-[24px] bg-[#1a4731] p-6 mb-8 text-white flex items-center justify-between shadow-lg">
            {/* Background Gradient Mesh */}
            <div className="absolute top-0 right-0 w-[300px] h-full bg-gradient-to-l from-[#2d6a4f] to-transparent opacity-50"></div>
            
            <div className="relative z-10">
              <p className="text-emerald-200 text-sm font-medium mb-1">Applications Overview</p>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></div>
                <h3 className="text-2xl font-bold">{job.applicants} Applicants</h3>
              </div>
            </div>

            <div className="relative z-10 flex gap-3">
              <a 
                href={`/resume-shortlisting?job=${job.id}`}
                className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors backdrop-blur-sm"
              >
                <Users className="w-5 h-5" />
              </a>
              <a 
                href={`/ai-interview?job=${job.id}`}
                className="px-6 py-2 bg-[#4ade80] text-[#064e3b] rounded-full font-bold text-sm hover:bg-[#22c55e] transition-colors shadow-lg shadow-emerald-900/20"
              >
                Start Interview
              </a>
            </div>
          </div>

          <h3 className="text-lg font-bold text-gray-800 mb-4 px-1">Job Summary</h3>
          
          {/* Summary / Description */}
          <div className="mb-8 text-sm text-gray-600 leading-relaxed space-y-4 px-1">
            <p>{job.description || "No detailed description provided for this job opening."}</p>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-4 gap-4 mb-8">
            <div className="bg-white/40 p-5 rounded-[20px] border border-white/50 backdrop-blur-sm flex flex-col justify-between h-[140px]">
              <Briefcase className="w-5 h-5 text-gray-400" />
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Type</p>
                <p className="font-bold text-gray-800">Full Time</p>
              </div>
            </div>

            <div className="bg-white/40 p-5 rounded-[20px] border border-white/50 backdrop-blur-sm flex flex-col justify-between h-[140px]">
              <Calendar className="w-5 h-5 text-gray-400" />
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Deadline</p>
                <p className="font-bold text-gray-800">Open</p>
              </div>
            </div>

            <div className="bg-white/40 p-5 rounded-[20px] border border-white/50 backdrop-blur-sm flex flex-col justify-between h-[140px]">
              <TrendingUp className="w-5 h-5 text-gray-400" />
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Experince</p>
                <p className="font-bold text-gray-800">{job.experience_min}-{job.experience_max} Yrs</p>
              </div>
            </div>

            <div className="bg-white/40 p-5 rounded-[20px] border border-white/50 backdrop-blur-sm flex flex-col justify-between h-[140px]">
              <BadgeCheck className="w-5 h-5 text-gray-400" />
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Verified</p>
                <p className="font-bold text-gray-800">Yes</p>
              </div>
            </div>
          </div>

          {/* Core Skills Row (Previously Optional) */}
          {job.core_skills && job.core_skills.length > 0 && (
            <div>
              <h3 className="text-lg font-bold text-gray-800 mb-4 px-1">Core Skills</h3>
              <div className="flex flex-wrap gap-3">
                {job.core_skills.map((skill, idx) => (
                  <span 
                    key={idx} 
                    className="px-4 py-2 bg-emerald-50 text-emerald-700 rounded-xl text-sm font-semibold border border-emerald-100"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
