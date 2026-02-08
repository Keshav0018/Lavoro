import { GlassCard } from "../ui/GlassCard";
import { Users, UserCheck, CalendarCheck, Clock, TrendingUp, TrendingDown } from "lucide-react";

const stats = [
  {
    label: "Total Applications",
    value: "2,847",
    change: "+12.5%",
    trend: "up",
    icon: Users,
    color: "bg-teal-50 text-teal-600",
  },
  {
    label: "Interviews Scheduled",
    value: "156",
    change: "+8.2%",
    trend: "up",
    icon: CalendarCheck,
    color: "bg-violet-50 text-violet-600",
  },
  {
    label: "Offers Extended",
    value: "34",
    change: "+23.1%",
    trend: "up",
    icon: UserCheck,
    color: "bg-teal-50 text-teal-600",
  },
  {
    label: "Avg. Time to Hire",
    value: "18 days",
    change: "-3.2 days",
    trend: "up",
    icon: Clock,
    color: "bg-amber-50 text-amber-600",
  },
];

export function StatsOverview() {
  return (
    <div className="grid grid-cols-4 gap-4 animate-fade-in">
      {stats.map((stat) => (
        <GlassCard key={stat.label} className="p-5">
          <div className="flex items-start justify-between">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${stat.color}`}>
              <stat.icon className="w-5 h-5" />
            </div>
            <div className={`flex items-center gap-1 text-xs font-medium ${
              stat.trend === "up" ? "text-teal-600" : "text-red-500"
            }`}>
              {stat.trend === "up" ? (
                <TrendingUp className="w-3 h-3" />
              ) : (
                <TrendingDown className="w-3 h-3" />
              )}
              {stat.change}
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-semibold text-slate-900">{stat.value}</p>
            <p className="text-sm text-slate-500 mt-0.5">{stat.label}</p>
          </div>
        </GlassCard>
      ))}
    </div>
  );
}
