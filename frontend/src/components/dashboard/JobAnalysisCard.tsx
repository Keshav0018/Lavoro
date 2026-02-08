import { GlassCard } from "../ui/GlassCard";
import { AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip, BarChart, Bar, CartesianGrid } from "recharts";

const applicationTrend = [
  { month: "Jan", applications: 320, hires: 12 },
  { month: "Feb", applications: 298, hires: 15 },
  { month: "Mar", applications: 445, hires: 22 },
  { month: "Apr", applications: 512, hires: 28 },
  { month: "May", applications: 389, hires: 18 },
  { month: "Jun", applications: 478, hires: 25 },
  { month: "Jul", applications: 562, hires: 32 },
  { month: "Aug", applications: 498, hires: 29 },
  { month: "Sep", applications: 612, hires: 35 },
  { month: "Oct", applications: 587, hires: 31 },
  { month: "Nov", applications: 534, hires: 27 },
  { month: "Dec", applications: 421, hires: 19 },
];

const sourceData = [
  { source: "LinkedIn", count: 1247, color: "#3B82F6" },
  { source: "Indeed", count: 892, color: "#8B5CF6" },
  { source: "Referral", count: 423, color: "#10B981" },
  { source: "Career Page", count: 285, color: "#F59E0B" },
];

export function JobAnalysisCard() {
  return (
    <GlassCard className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Application Trends</h2>
          <p className="text-sm text-slate-500">Monthly applications vs hires</p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-teal-500" />
            <span className="text-slate-600">Applications</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-teal-500" />
            <span className="text-slate-600">Hires</span>
          </div>
        </div>
      </div>

      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={applicationTrend}>
            <defs>
              <linearGradient id="colorApplications" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.2}/>
                <stop offset="95%" stopColor="#3B82F6" stopOpacity={0}/>
              </linearGradient>
              <linearGradient id="colorHires" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10B981" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis 
              dataKey="month" 
              axisLine={false} 
              tickLine={false}
              tick={{ fill: '#64748B', fontSize: 11 }}
            />
            <YAxis 
              axisLine={false} 
              tickLine={false}
              tick={{ fill: '#64748B', fontSize: 11 }}
              width={40}
            />
            <Tooltip
              contentStyle={{
                background: 'white',
                border: '1px solid #E2E8F0',
                borderRadius: '8px',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)',
                fontSize: '12px',
              }}
            />
            <Area
              type="monotone"
              dataKey="applications"
              stroke="#3B82F6"
              strokeWidth={2}
              fill="url(#colorApplications)"
            />
            <Area
              type="monotone"
              dataKey="hires"
              stroke="#10B981"
              strokeWidth={2}
              fill="url(#colorHires)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </GlassCard>
  );
}

export function SourceBreakdownCard() {
  return (
    <GlassCard className="animate-fade-in" style={{ animationDelay: '0.15s' }}>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Source of Hire</h2>
          <p className="text-sm text-slate-500">Where candidates come from</p>
        </div>
      </div>

      <div className="h-44">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={sourceData} layout="vertical" barSize={16}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={true} vertical={false} />
            <XAxis 
              type="number" 
              axisLine={false} 
              tickLine={false}
              tick={{ fill: '#64748B', fontSize: 11 }}
            />
            <YAxis 
              type="category" 
              dataKey="source" 
              axisLine={false} 
              tickLine={false}
              tick={{ fill: '#334155', fontSize: 12 }}
              width={80}
            />
            <Tooltip
              contentStyle={{
                background: 'white',
                border: '1px solid #E2E8F0',
                borderRadius: '8px',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)',
                fontSize: '12px',
              }}
              formatter={(value: number) => [value.toLocaleString(), 'Candidates']}
            />
            <Bar 
              dataKey="count" 
              fill="#3B82F6" 
              radius={[0, 4, 4, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-4 pt-4 border-t border-slate-100">
        <div className="grid grid-cols-2 gap-3">
          {sourceData.map((item) => (
            <div key={item.source} className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                <span className="text-slate-600">{item.source}</span>
              </div>
              <span className="font-medium text-slate-900">{item.count.toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </GlassCard>
  );
}
