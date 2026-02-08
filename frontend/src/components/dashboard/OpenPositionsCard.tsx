import { GlassCard } from "../ui/GlassCard";
import { Briefcase, Users, Clock, TrendingUp, MoreHorizontal } from "lucide-react";

const openPositions = [
  {
    id: 1,
    title: "Senior Frontend Developer",
    department: "Engineering",
    location: "Remote",
    applicants: 127,
    newApplicants: 12,
    daysOpen: 14,
    status: "active",
  },
  {
    id: 2,
    title: "Product Designer",
    department: "Design",
    location: "New York, NY",
    applicants: 89,
    newApplicants: 8,
    daysOpen: 21,
    status: "active",
  },
  {
    id: 3,
    title: "Backend Engineer",
    department: "Engineering",
    location: "San Francisco, CA",
    applicants: 156,
    newApplicants: 15,
    daysOpen: 7,
    status: "urgent",
  },
  {
    id: 4,
    title: "DevOps Engineer",
    department: "Infrastructure",
    location: "Remote",
    applicants: 64,
    newApplicants: 5,
    daysOpen: 28,
    status: "active",
  },
];

export function OpenPositionsCard() {
  return (
    <GlassCard className="animate-fade-in" style={{ animationDelay: '0.25s' }}>
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-lg font-semibold text-slate-900">Open Positions</h2>
        <span className="text-sm font-medium text-teal-600">{openPositions.length} active</span>
      </div>

      <div className="space-y-3">
        {openPositions.map((position) => (
          <div 
            key={position.id} 
            className="p-4 rounded-xl border border-slate-100 hover:border-teal-200 transition-all cursor-pointer group"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-start gap-3">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                  position.status === "urgent" ? "bg-red-50" : "bg-teal-50"
                }`}>
                  <Briefcase className={`w-5 h-5 ${
                    position.status === "urgent" ? "text-red-500" : "text-teal-500"
                  }`} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-slate-900">{position.title}</p>
                    {position.status === "urgent" && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-600 font-medium">
                        Urgent
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-500">{position.department} • {position.location}</p>
                </div>
              </div>
              <button className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-slate-100 rounded">
                <MoreHorizontal className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-6 text-xs">
              <div className="flex items-center gap-1.5 text-slate-600">
                <Users className="w-3.5 h-3.5" />
                <span>{position.applicants} applicants</span>
                {position.newApplicants > 0 && (
                  <span className="text-teal-600 font-medium flex items-center gap-0.5">
                    <TrendingUp className="w-3 h-3" />
                    +{position.newApplicants}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-slate-500">
                <Clock className="w-3.5 h-3.5" />
                <span>{position.daysOpen} days open</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </GlassCard>
  );
}
