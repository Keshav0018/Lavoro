import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { GlassCard } from "@/components/ui/GlassCard";
import { useState, useEffect } from "react";
import { Eye } from "lucide-react";
import { CandidateDetailModal } from "@/components/candidates/CandidateDetailModal";

const candidates = [
  {
    id: 1,
    name: "Sarah Johnson",
    email: "sarah.j@email.com",
    resumeScore: 92,
    githubScore: 88,
    status: "Shortlisted",
    summary: "5+ years of experience in React and TypeScript. Strong background in building scalable web applications.",
    skills: ["React", "TypeScript", "Node.js", "GraphQL", "AWS"],
    githubAnalysis: "Active contributor with 1.2k+ commits. Maintains 3 popular open-source projects.",
    aiExplanation: "Strong match for the Senior Frontend Developer role. Demonstrated expertise in React ecosystem with proven track record of building production applications.",
  },
  {
    id: 2,
    name: "Michael Chen",
    email: "m.chen@email.com",
    resumeScore: 87,
    githubScore: 95,
    status: "Shortlisted",
    summary: "Full-stack developer with focus on frontend technologies. Led multiple successful product launches.",
    skills: ["Vue.js", "React", "Python", "PostgreSQL", "Docker"],
    githubAnalysis: "Exceptional GitHub presence with 2.5k+ stars on personal projects. Regular OSS contributor.",
    aiExplanation: "Excellent technical profile with strong open-source contributions. GitHub activity indicates passionate developer.",
  },
  {
    id: 3,
    name: "Emily Davis",
    email: "emily.d@email.com",
    resumeScore: 78,
    githubScore: 72,
    status: "Under Review",
    summary: "Junior developer with 2 years experience. Eager to learn and grow in a dynamic environment.",
    skills: ["JavaScript", "React", "CSS", "HTML", "Git"],
    githubAnalysis: "Growing portfolio with consistent activity. Shows learning progression.",
    aiExplanation: "Promising candidate for junior roles. Resume shows growth potential and enthusiasm.",
  },
  {
    id: 4,
    name: "James Wilson",
    email: "j.wilson@email.com",
    resumeScore: 65,
    githubScore: 58,
    status: "Rejected",
    summary: "Career transitioner from marketing to tech. Completed bootcamp training.",
    skills: ["HTML", "CSS", "JavaScript", "React basics"],
    githubAnalysis: "Limited activity. Mostly tutorial-based projects.",
    aiExplanation: "Does not meet minimum requirements for senior position. Consider for entry-level roles.",
  },
];

const ResumeShortlisting = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCandidate, setSelectedCandidate] = useState<typeof candidates[0] | null>(null);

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
            AI is shortlisting resumes...
          </h2>
          <p className="text-muted-foreground">Analyzing qualifications and matching with job requirements</p>
        </div>
      </DashboardLayout>
    );
  }

  const getScoreClass = (score: number) => {
    if (score >= 80) return "score-high";
    if (score >= 60) return "score-medium";
    return "score-low";
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Shortlisted":
        return "badge-active";
      case "Under Review":
        return "badge-pending";
      default:
        return "badge-closed";
    }
  };

  return (
    <DashboardLayout>
      <div>
        <h1 className="text-2xl font-bold text-foreground mb-6">Resume Shortlisting</h1>

        <GlassCard className="animate-fade-in p-0">
          <table className="glass-table">
            <thead>
              <tr className="border-b border-border">
                <th>Candidate</th>
                <th>Resume Score</th>
                <th>GitHub Score</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {candidates.map((candidate, index) => (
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
                    <span className={`text-lg font-semibold ${getScoreClass(candidate.resumeScore)}`}>
                      {candidate.resumeScore}%
                    </span>
                  </td>
                  <td>
                    <span className={`text-lg font-semibold ${getScoreClass(candidate.githubScore)}`}>
                      {candidate.githubScore}%
                    </span>
                  </td>
                  <td>
                    <span className={getStatusBadge(candidate.status)}>{candidate.status}</span>
                  </td>
                  <td>
                    <button
                      onClick={() => setSelectedCandidate(candidate)}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-accent/10 text-accent text-sm font-medium hover:bg-accent/20 transition-colors"
                    >
                      <Eye className="w-4 h-4" />
                      View Details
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
        type="resume"
      />
    </DashboardLayout>
  );
};

export default ResumeShortlisting;
