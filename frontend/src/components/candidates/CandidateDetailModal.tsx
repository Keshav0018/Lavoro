import { X, FileText, Github, Brain, Star } from "lucide-react";

interface CandidateDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  candidate: {
    name: string;
    email: string;
    summary: string;
    skills: string[];
    aiExplanation: string;
    githubAnalysis?: string;
    technicalAssessment?: string;
    resumeScore?: number;
    githubScore?: number;
    interviewScore?: number;
    status?: string;
    verdict?: string;
  } | null;
  type: "resume" | "interview";
}

export function CandidateDetailModal({ isOpen, onClose, candidate, type }: CandidateDetailModalProps) {
  if (!isOpen || !candidate) return null;

  const getScoreClass = (score: number) => {
    if (score >= 80) return "score-high";
    if (score >= 60) return "score-medium";
    return "score-low";
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={onClose}>
      <div className="modal-backdrop absolute inset-0" />
      <div 
        className="relative w-full max-w-lg h-full bg-card/95 backdrop-blur-xl shadow-2xl animate-slide-in-right overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 bg-card/95 backdrop-blur-sm border-b border-border p-6 z-10">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-accent/10 flex items-center justify-center text-accent text-xl font-semibold">
                {candidate.name.split(' ').map(n => n[0]).join('')}
              </div>
              <div>
                <h2 className="text-xl font-semibold text-card-foreground">{candidate.name}</h2>
                <p className="text-sm text-muted-foreground">{candidate.email}</p>
              </div>
            </div>
            <button 
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-muted flex items-center justify-center hover:bg-muted/80 transition-colors"
            >
              <X className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Scores */}
          <div className="grid grid-cols-2 gap-4">
            {type === "resume" ? (
              <>
                <div className="glass-card p-4 text-center">
                  <FileText className="w-6 h-6 mx-auto mb-2 text-muted-foreground" />
                  <p className={`text-2xl font-bold ${getScoreClass(candidate.resumeScore || 0)}`}>
                    {candidate.resumeScore}%
                  </p>
                  <p className="text-sm text-muted-foreground">Resume Score</p>
                </div>
                <div className="glass-card p-4 text-center">
                  <Github className="w-6 h-6 mx-auto mb-2 text-muted-foreground" />
                  <p className={`text-2xl font-bold ${getScoreClass(candidate.githubScore || 0)}`}>
                    {candidate.githubScore}%
                  </p>
                  <p className="text-sm text-muted-foreground">GitHub Score</p>
                </div>
              </>
            ) : (
              <div className="glass-card p-4 text-center col-span-2">
                <Star className="w-6 h-6 mx-auto mb-2 text-muted-foreground" />
                <p className={`text-2xl font-bold ${getScoreClass(candidate.interviewScore || 0)}`}>
                  {candidate.interviewScore}%
                </p>
                <p className="text-sm text-muted-foreground">Interview Score</p>
              </div>
            )}
          </div>

          {/* Summary */}
          <section>
            <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wide mb-3">
              {type === "resume" ? "Resume Summary" : "Interview Summary"}
            </h3>
            <div className="glass-card p-4">
              <p className="text-card-foreground">{candidate.summary}</p>
            </div>
          </section>

          {/* Skills */}
          <section>
            <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wide mb-3">
              {type === "resume" ? "Key Skills" : "Strengths Demonstrated"}
            </h3>
            <div className="flex flex-wrap gap-2">
              {candidate.skills.map((skill, index) => (
                <span 
                  key={index}
                  className="px-3 py-1.5 rounded-full bg-accent/10 text-accent text-sm font-medium"
                >
                  {skill}
                </span>
              ))}
            </div>
          </section>

          {/* GitHub Analysis or Technical Assessment */}
          {type === "resume" && candidate.githubAnalysis && (
            <section>
              <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wide mb-3">
                GitHub Analysis
              </h3>
              <div className="glass-card p-4">
                <p className="text-card-foreground">{candidate.githubAnalysis}</p>
              </div>
            </section>
          )}

          {type === "interview" && candidate.technicalAssessment && (
            <section>
              <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wide mb-3">
                Technical Assessment
              </h3>
              <div className="glass-card p-4">
                <p className="text-card-foreground">{candidate.technicalAssessment}</p>
              </div>
            </section>
          )}

          {/* AI Explanation */}
          <section>
            <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-2">
              <Brain className="w-4 h-4" />
              AI Recommendation
            </h3>
            <div className="glass-card p-4 border-l-4 border-accent">
              <p className="text-card-foreground">{candidate.aiExplanation}</p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
