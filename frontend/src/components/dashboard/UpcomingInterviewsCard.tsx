import { GlassCard } from "../ui/GlassCard";
import { ChevronLeft, ChevronRight } from "lucide-react";

const interviewDates = [22, 24, 25];
const highlightedDate = 25;

const weekDays = [
  { day: 22, weekday: "Mon" },
  { day: 23, weekday: "Tue" },
  { day: 24, weekday: "Wed" },
  { day: 25, weekday: "Thu" },
  { day: 26, weekday: "Fri" },
];

export function UpcomingInterviewsCard() {
  return (
    <GlassCard className="animate-fade-in" style={{ animationDelay: '0.3s' }}>
      <h2 className="text-lg font-semibold text-card-foreground mb-4">Upcoming Interviews</h2>
      
      {/* Month Navigation */}
      <div className="flex items-center justify-center gap-4 mb-6">
        <button className="p-1 hover:bg-muted rounded-lg transition-colors">
          <ChevronLeft className="w-4 h-4 text-muted-foreground" />
        </button>
        <span className="text-sm font-medium text-card-foreground">September, 2025</span>
        <button className="p-1 hover:bg-muted rounded-lg transition-colors">
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </button>
      </div>

      {/* Calendar Days */}
      <div className="flex justify-center gap-2">
        {weekDays.map(({ day, weekday }) => {
          const hasInterview = interviewDates.includes(day);
          const isHighlighted = day === highlightedDate;
          
          return (
            <div key={day} className="flex flex-col items-center gap-1">
              <span className="text-xs text-muted-foreground">{weekday}</span>
              <div 
                className={`calendar-day ${hasInterview ? 'has-interview' : ''} ${isHighlighted ? 'highlighted' : ''}`}
              >
                {day}
              </div>
            </div>
          );
        })}
      </div>

      {/* Interview Preview */}
      <div className="mt-6 p-4 rounded-xl bg-accent/10 border border-accent/20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center">
            <span className="text-xs font-medium text-accent">JD</span>
          </div>
          <div>
            <p className="text-sm font-medium text-card-foreground">John Doe - Technical Interview</p>
            <p className="text-xs text-muted-foreground">2:00 PM - 3:00 PM</p>
          </div>
        </div>
      </div>
    </GlassCard>
  );
}
