import { GlassCard } from "../ui/GlassCard";
import { Clock, MoreHorizontal, ExternalLink } from "lucide-react";

const recentApplications = [
  {
    id: 1,
    name: "Sarah Chen",
    role: "Senior Frontend Developer",
    avatar: "SC",
    color: "bg-teal-100 text-teal-600",
    time: "2 hours ago",
    match: 94,
    status: "new",
  },
  {
    id: 2,
    name: "Michael Torres",
    role: "Full Stack Engineer",
    avatar: "MT",
    color: "bg-violet-100 text-violet-600",
    time: "4 hours ago",
    match: 88,
    status: "screening",
  },
  {
    id: 3,
    name: "Emily Watson",
    role: "Product Designer",
    avatar: "EW",
    color: "bg-teal-100 text-teal-600",
    time: "5 hours ago",
    match: 91,
    status: "new",
  },
  {
    id: 4,
    name: "David Kim",
    role: "Backend Developer",
    avatar: "DK",
    color: "bg-amber-100 text-amber-600",
    time: "Yesterday",
    match: 85,
    status: "interview",
  },
  {
    id: 5,
    name: "Jessica Patel",
    role: "DevOps Engineer",
    avatar: "JP",
    color: "bg-rose-100 text-rose-600",
    time: "Yesterday",
    match: 82,
    status: "screening",
  },
];

const statusStyles: Record<string, string> = {
  new: "bg-teal-50 text-teal-600",
  screening: "bg-amber-50 text-amber-600",
  interview: "bg-violet-50 text-violet-600",
};

export function ApplicationRequestCard() {
  return (
    <GlassCard className="animate-fade-in" style={{ animationDelay: '0.2s' }}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-slate-900">Recent Applications</h2>
        <button className="text-sm text-teal-600 hover:text-teal-700 font-medium flex items-center gap-1">
          View all <ExternalLink className="w-3 h-3" />
        </button>
      </div>
      
      <div className="space-y-3">
        {recentApplications.map((applicant) => (
          <div 
            key={applicant.id} 
            className="flex items-center gap-3 p-3 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer group"
          >
            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold ${applicant.color}`}>
              {applicant.avatar}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-medium text-slate-900 truncate">{applicant.name}</p>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${statusStyles[applicant.status]}`}>
                  {applicant.status}
                </span>
              </div>
              <p className="text-sm text-slate-500 truncate">{applicant.role}</p>
            </div>
            <div className="text-right flex-shrink-0">
              <div className="text-sm font-semibold text-teal-600">{applicant.match}% match</div>
              <div className="text-xs text-slate-400 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {applicant.time}
              </div>
            </div>
            <button className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-slate-100 rounded">
              <MoreHorizontal className="w-4 h-4 text-slate-400" />
            </button>
          </div>
        ))}
      </div>
    </GlassCard>
  );
}
