import { GlassCard } from "../ui/GlassCard";

const applicants = [
  {
    id: 1,
    name: "Annette Black",
    subtitle: "Applied on 24 September, 2025",
    avatar: "AB",
    color: "bg-rose-100 text-rose-600",
  },
  {
    id: 2,
    name: "Darrell Steward",
    subtitle: "Senior Frontend Developer",
    avatar: "DS",
    color: "bg-amber-100 text-amber-600",
  },
  {
    id: 3,
    name: "Kathryn Murphy",
    subtitle: "Product Designer",
    avatar: "KM",
    color: "bg-emerald-100 text-emerald-600",
  },
];

export function ApplicationRequestCard() {
  return (
    <GlassCard className="animate-fade-in" style={{ animationDelay: '0.2s' }}>
      <h2 className="text-lg font-semibold text-card-foreground mb-4">Application Request</h2>
      
      <div className="space-y-2">
        {applicants.map((applicant) => (
          <div key={applicant.id} className="applicant-row">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium ${applicant.color}`}>
              {applicant.avatar}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-card-foreground truncate">{applicant.name}</p>
              <p className="text-sm text-muted-foreground truncate">{applicant.subtitle}</p>
            </div>
          </div>
        ))}
      </div>
    </GlassCard>
  );
}
