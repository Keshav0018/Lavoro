import { GlassCard } from "../ui/GlassCard";
import { Video, Phone, Users, MapPin, Clock } from "lucide-react";

const upcomingInterviews = [
  {
    id: 1,
    candidate: "Sarah Chen",
    avatar: "SC",
    avatarColor: "bg-blue-100 text-blue-600",
    role: "Senior Frontend Developer",
    type: "Technical",
    typeIcon: Video,
    time: "Today, 2:00 PM",
    duration: "1 hour",
    interviewers: ["John D.", "Emma S."],
  },
  {
    id: 2,
    candidate: "Michael Torres",
    avatar: "MT",
    avatarColor: "bg-violet-100 text-violet-600",
    role: "Full Stack Engineer",
    type: "Phone Screen",
    typeIcon: Phone,
    time: "Today, 4:30 PM",
    duration: "30 min",
    interviewers: ["Lisa K."],
  },
  {
    id: 3,
    candidate: "David Kim",
    avatar: "DK",
    avatarColor: "bg-amber-100 text-amber-600",
    role: "Backend Developer",
    type: "Panel",
    typeIcon: Users,
    time: "Tomorrow, 10:00 AM",
    duration: "1.5 hours",
    interviewers: ["John D.", "Mark R.", "Anna P."],
  },
  {
    id: 4,
    candidate: "Emily Watson",
    avatar: "EW",
    avatarColor: "bg-teal-100 text-teal-600",
    role: "Product Designer",
    type: "On-site",
    typeIcon: MapPin,
    time: "Feb 10, 11:00 AM",
    duration: "2 hours",
    interviewers: ["Design Team"],
  },
];

export function UpcomingInterviewsCard() {
  return (
    <GlassCard className="animate-fade-in" style={{ animationDelay: '0.3s' }}>
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-lg font-semibold text-slate-900">Upcoming Interviews</h2>
        <span className="text-xs text-slate-500 bg-slate-100 px-2 py-1 rounded-md">This week</span>
      </div>

      <div className="grid grid-cols-4 gap-4">
        {upcomingInterviews.map((interview) => (
          <div 
            key={interview.id} 
            className="p-4 rounded-xl border border-slate-100 hover:border-teal-200 hover:bg-teal-50/30 transition-all cursor-pointer"
          >
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold ${interview.avatarColor}`}>
                {interview.avatar}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-slate-900 truncate">{interview.candidate}</p>
                <p className="text-sm text-slate-500 truncate">{interview.role}</p>
              </div>
              <div className={`flex items-center gap-1 text-xs px-2 py-1 rounded-full ${
                interview.type === "Technical" ? "bg-violet-50 text-violet-600" :
                interview.type === "Phone Screen" ? "bg-blue-50 text-blue-600" :
                interview.type === "Panel" ? "bg-amber-50 text-amber-600" :
                "bg-teal-50 text-teal-600"
              }`}>
                <interview.typeIcon className="w-3 h-3" />
                {interview.type}
              </div>
            </div>
            
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <div className="flex items-center gap-1 text-slate-600">
                <Clock className="w-3 h-3" />
                <span>{interview.time}</span>
                <span className="text-slate-300 mx-1">•</span>
                <span>{interview.duration}</span>
              </div>
              <div className="text-slate-500">
                {interview.interviewers.length > 1 
                  ? `${interview.interviewers.length} interviewers`
                  : interview.interviewers[0]
                }
              </div>
            </div>
          </div>
        ))}
      </div>
    </GlassCard>
  );
}
