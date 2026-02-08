import { GlassCard } from "../ui/GlassCard";

const funnelData = [
  { stage: "Applications Received", count: 2847, percentage: 100, color: "bg-teal-500" },
  { stage: "Resume Screened", count: 1423, percentage: 50, color: "bg-teal-400" },
  { stage: "Phone Screen", count: 412, percentage: 14.5, color: "bg-violet-500" },
  { stage: "Technical Interview", count: 156, percentage: 5.5, color: "bg-violet-400" },
  { stage: "Final Interview", count: 67, percentage: 2.4, color: "bg-teal-500" },
  { stage: "Offer Extended", count: 34, percentage: 1.2, color: "bg-teal-400" },
];

export function HiringFunnelCard() {
  return (
    <GlassCard className="animate-fade-in" style={{ animationDelay: '0.1s' }}>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold text-slate-900">Hiring Pipeline</h2>
        <span className="text-xs text-slate-500 bg-slate-100 px-2 py-1 rounded-md">Last 30 days</span>
      </div>
      
      <div className="space-y-3">
        {funnelData.map((item, index) => (
          <div key={item.stage} className="group">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-sm text-slate-700">{item.stage}</span>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-900">{item.count.toLocaleString()}</span>
                <span className="text-xs text-slate-400">({item.percentage}%)</span>
              </div>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div 
                className={`h-full ${item.color} rounded-full transition-all duration-500 group-hover:opacity-80`}
                style={{ width: `${item.percentage}%` }}
              />
            </div>
            {index < funnelData.length - 1 && (
              <div className="flex justify-center my-1">
                <div className="w-px h-2 bg-slate-200" />
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-6 pt-4 border-t border-slate-100">
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-500">Conversion Rate</span>
          <span className="font-semibold text-teal-600">1.19%</span>
        </div>
      </div>
    </GlassCard>
  );
}
