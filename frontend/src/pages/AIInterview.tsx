import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { GlassCard } from "@/components/ui/GlassCard";
import { useState, useEffect } from "react";
import { Eye } from "lucide-react";
import { CandidateDetailModal } from "@/components/candidates/CandidateDetailModal";

const interviewCandidates = [
  {
    id: 1,
    name: "Sarah Johnson",
    email: "sarah.j@email.com",
    interviewScore: 94,
    verdict: "Strongly Recommended",
    summary: "Excellent communication skills and deep technical knowledge. Demonstrated problem-solving abilities.",
    skills: ["System Design", "Algorithm Optimization", "Team Collaboration"],
    technicalAssessment: "Solved complex algorithmic problems efficiently. Showed strong understanding of system design principles.",
    aiExplanation: "Top performer in the interview. Highly recommended for the position based on technical competence and cultural fit.",
  },
  {
    id: 2,
    name: "Michael Chen",
    email: "m.chen@email.com",
    interviewScore: 88,
    verdict: "Recommended",
    summary: "Strong technical background with good communication. Could improve on explaining complex concepts.",
    skills: ["Backend Development", "Database Design", "API Architecture"],
    technicalAssessment: "Solid performance on coding challenges. Good understanding of backend technologies.",
    aiExplanation: "Strong candidate with room for growth. Recommended for technical roles with mentorship opportunities.",
  },
  {
    id: 3,
    name: "Emily Davis",
    email: "emily.d@email.com",
    interviewScore: 72,
    verdict: "Consider",
    summary: "Shows potential but lacks experience. Eager to learn and receptive to feedback.",
    skills: ["Frontend Basics", "Learning Agility", "Positive Attitude"],
    technicalAssessment: "Struggled with some advanced concepts but showed good problem-solving approach.",
    aiExplanation: "Suitable for junior positions with training program. Shows growth mindset.",
  },
  {
    id: 4,
    name: "James Wilson",
    email: "j.wilson@email.com",
    interviewScore: 45,
    verdict: "Not Recommended",
    summary: "Unable to demonstrate required technical skills. Communication gaps observed.",
    skills: ["Basic Coding"],
    technicalAssessment: "Did not meet minimum technical requirements for the role.",
    aiExplanation: "Does not meet the criteria for this position. Suggest alternative career paths.",
  },
];

const AIInterview = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCandidate, setSelectedCandidate] = useState<typeof interviewCandidates[0] | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setIsLoading(false), 2500);
    return () => clearTimeout(timer);
  }, []);

  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center min-h-[60vh]">
          <div className="spinner mb-6" />
          <h2 className="text-xl font-semibold text-foreground mb-2 animate-pulse-soft">
            AI is analyzing interviews...
          </h2>
          <p className="text-muted-foreground">Processing responses and generating insights</p>
        </div>
      </DashboardLayout>
    );
  }

  const getScoreClass = (score: number) => {
    if (score >= 80) return "score-high";
    if (score >= 60) return "score-medium";
    return "score-low";
  };

  const getVerdictBadge = (verdict: string) => {
    switch (verdict) {
      case "Strongly Recommended":
      case "Recommended":
        return "badge-active";
      case "Consider":
        return "badge-pending";
      default:
        return "badge-closed";
    }
  };

  return (
    <DashboardLayout>
      <div>
        <h1 className="text-2xl font-bold text-foreground mb-6">AI Interview Results</h1>

        <GlassCard className="animate-fade-in p-0">
          <table className="glass-table">
            <thead>
              <tr className="border-b border-border">
                <th>Candidate</th>
                <th>Interview Score</th>
                <th>Verdict</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {interviewCandidates.map((candidate, index) => (
                <tr 
                  key={candidate.id}
                  className="animate-fade-in"
                  style={{ animationDelay: `${index * 0.1}s` }}
                >
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center text-accent font-medium">
                        {candidate.name.split(' ').map(n => n[0]).join('')}
                      </div>
                      <div>
                        <p className="font-medium text-card-foreground">{candidate.name}</p>
                        <p className="text-sm text-muted-foreground">{candidate.email}</p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`text-lg font-semibold ${getScoreClass(candidate.interviewScore)}`}>
                      {candidate.interviewScore}%
                    </span>
                  </td>
                  <td>
                    <span className={getVerdictBadge(candidate.verdict)}>{candidate.verdict}</span>
                  </td>
                  <td>
                    <button
                      onClick={() => setSelectedCandidate(candidate)}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-accent/10 text-accent text-sm font-medium hover:bg-accent/20 transition-colors"
                    >
                      <Eye className="w-4 h-4" />
                      View Detailed Analysis
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassCard>
      </div>

      <CandidateDetailModal
        isOpen={!!selectedCandidate}
        onClose={() => setSelectedCandidate(null)}
        candidate={selectedCandidate}
        type="interview"
      />
    </DashboardLayout>
  );
};

export default AIInterview;
