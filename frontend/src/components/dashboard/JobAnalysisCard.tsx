import { GlassCard } from "../ui/GlassCard";
import { LineChart, Line, XAxis, YAxis, ResponsiveContainer, Tooltip } from "recharts";

const chartData = [
  { month: "Jul", value: 65 },
  { month: "Aug", value: 85 },
  { month: "Sep", value: 75 },
  { month: "Oct", value: 95 },
  { month: "Nov", value: 80 },
  { month: "Dec", value: 110 },
];

const metrics = [
  { label: "Applications", value: "128" },
  { label: "Shortlisted", value: "60" },
  { label: "Hired Success", value: "58%" },
];

export function JobAnalysisCard() {
  return (
    <GlassCard className="col-span-2 row-span-1 animate-fade-in">
      <div className="flex items-start justify-between mb-6">
        <h2 className="text-xl font-semibold text-card-foreground">Job Analysis</h2>
        <div className="flex gap-8">
          {metrics.map((metric) => (
            <div key={metric.label} className="text-right">
              <p className="text-2xl font-bold text-card-foreground">{metric.value}</p>
              <p className="text-sm text-muted-foreground">{metric.label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData}>
            <XAxis 
              dataKey="month" 
              axisLine={false} 
              tickLine={false}
              tick={{ fill: 'hsl(160 10% 45%)', fontSize: 12 }}
            />
            <YAxis 
              axisLine={false} 
              tickLine={false}
              tick={{ fill: 'hsl(160 10% 45%)', fontSize: 12 }}
              domain={[20, 150]}
              ticks={[20, 40, 60, 80, 100, 150]}
            />
            <Tooltip
              contentStyle={{
                background: 'rgba(255, 255, 255, 0.95)',
                border: 'none',
                borderRadius: '12px',
                boxShadow: '0 4px 20px rgba(0, 0, 0, 0.1)',
              }}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke="hsl(145 65% 40%)"
              strokeWidth={2.5}
              dot={false}
              className="chart-line"
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Red accent bar at bottom */}
      <div className="mt-4 h-1.5 bg-gradient-to-r from-red-400 via-red-300 to-transparent rounded-full opacity-60" />
    </GlassCard>
  );
}
