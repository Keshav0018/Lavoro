import { X, Briefcase, TrendingUp, GraduationCap, Zap, Upload, FileText, BadgeCheck, Calendar, Github, AlertTriangle, ArrowRight, Loader2 } from "lucide-react";
import { CandidateJob, applyToJob, getGitHubLoginUrl } from "@/api";
import { useState, useCallback, useRef, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";

interface CandidateJobDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  job: CandidateJob | null;
  onApply: (jobId: number) => void;
  hasApplied: boolean;
}

// Helper to parse JSON strings safely
const parseJsonArray = (jsonString: string): string[] => {
  try {
    return JSON.parse(jsonString);
  } catch {
    return [];
  }
};

export function CandidateJobDetailsModal({ isOpen, onClose, job, onApply, hasApplied }: CandidateJobDetailsModalProps) {
  const { toast } = useToast();
  const [showApplySection, setShowApplySection] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [githubUrl, setGithubUrl] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const applySectionRef = useRef<HTMLDivElement>(null);

  // Scroll to apply section when it becomes visible
  useEffect(() => {
    if (showApplySection && applySectionRef.current) {
      applySectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [showApplySection]);

  // All hooks MUST be called before any early return
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && droppedFile.type === "application/pdf") {
      setFile(droppedFile);
    } else {
      toast({
        title: "Invalid file type",
        description: "Please upload a PDF file only.",
        variant: "destructive",
      });
    }
  }, [toast]);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile && selectedFile.type === "application/pdf") {
      setFile(selectedFile);
    } else if (selectedFile) {
      toast({
        title: "Invalid file type",
        description: "Please upload a PDF file only.",
        variant: "destructive",
      });
    }
  }, [toast]);

  const handleClose = useCallback(() => {
    setShowApplySection(false);
    setFile(null);
    setGithubUrl("");
    onClose();
  }, [onClose]);

  const handleSubmit = useCallback(async () => {
    if (!file || !job) {
      toast({
        title: "No resume uploaded",
        description: "Please upload your resume to apply.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    
    try {
      // Call API to apply
      const response = await applyToJob(job.id, file, githubUrl || undefined);
      
      // Mark as applied
      onApply(job.id);
      
      // Check if GitHub URL was provided
      if (githubUrl && githubUrl.trim()) {
        toast({
          title: "📄 Resume uploaded!",
          description: "Step 1 complete. Now connecting to GitHub to verify your projects...",
        });
        
        // Small delay so user can see the toast before redirect
        await new Promise(resolve => setTimeout(resolve, 1500));
        
        // Redirect to GitHub OAuth with resume_id for project mapping
        const githubLoginUrl = getGitHubLoginUrl(response.candidate_id, response.resume_id);
        window.location.href = githubLoginUrl;
      } else {
        // No GitHub URL - just show success and close modal
        toast({
          title: "🎉 Application submitted!",
          description: "Your application has been successfully submitted. Good luck!",
        });
        
        // Close the modal after a short delay
        await new Promise(resolve => setTimeout(resolve, 1000));
        handleClose();
      }
      
    } catch (error) {
      console.log("Application error:", error);
      
      // Check if it's an axios error with status 400
      if (error && typeof error === 'object' && 'response' in error) {
        const axiosError = error as { response?: { status: number; data?: { detail?: string } } };
        
        if (axiosError.response?.status === 400) {
          toast({
            title: "Resume Issue",
            description: "We couldn't process your resume. Please check the format and upload it again.",
            variant: "destructive",
          });
          return;
        }
      }
      
      // Fallback for other errors
      const errorMessage = error instanceof Error ? error.message : "Something went wrong. Please try again.";
      toast({
        title: "Application failed",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [file, job, githubUrl, onApply, toast, handleClose]);

  // Early return AFTER all hooks
  if (!isOpen || !job) return null;

  const coreSkills = parseJsonArray(job.core_skills);
  const optionalSkills = parseJsonArray(job.optional_skills);
  const domains = parseJsonArray(job.interview_domains);

  const formatDate = (dateString?: string) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", { 
      year: "numeric", 
      month: "long", 
      day: "numeric" 
    });
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" 
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-600 to-emerald-500 px-6 py-5 text-white relative overflow-hidden shrink-0">
          <div className="absolute inset-0 opacity-10">
            <div className="absolute top-0 right-0 w-64 h-64 bg-white rounded-full -translate-y-1/2 translate-x-1/2"></div>
            <div className="absolute bottom-0 left-0 w-48 h-48 bg-white rounded-full translate-y-1/2 -translate-x-1/2"></div>
          </div>
          
          <button
            onClick={handleClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors z-20"
          >
            <X className="w-5 h-5 text-white" />
          </button>

          <div className="relative z-10 pr-10">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm shrink-0">
                <Briefcase className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-xl font-bold mb-2">{job.title}</h2>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-emerald-100 text-sm">
                  <span className="flex items-center gap-1.5">
                    <GraduationCap className="w-4 h-4" />
                    {job.role_level}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4" />
                    {job.experience_min}-{job.experience_max} years exp
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-4 h-4" />
                    Posted {formatDate(job.created_at)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Content - Scrollable */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Quick Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
              <div className="flex items-center gap-2 text-gray-500 text-xs font-medium mb-1">
                <Briefcase className="w-3.5 h-3.5" />
                Job Type
              </div>
              <p className="font-semibold text-gray-900">Full Time</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
              <div className="flex items-center gap-2 text-gray-500 text-xs font-medium mb-1">
                <GraduationCap className="w-3.5 h-3.5" />
                Level
              </div>
              <p className="font-semibold text-gray-900">{job.role_level}</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
              <div className="flex items-center gap-2 text-gray-500 text-xs font-medium mb-1">
                <TrendingUp className="w-3.5 h-3.5" />
                Experience
              </div>
              <p className="font-semibold text-gray-900">{job.experience_min}-{job.experience_max} Years</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
              <div className="flex items-center gap-2 text-gray-500 text-xs font-medium mb-1">
                <Zap className="w-3.5 h-3.5" />
                Difficulty
              </div>
              <p className={`font-semibold ${
                job.difficulty === "Easy" 
                  ? "text-green-600"
                  : job.difficulty === "Medium"
                  ? "text-yellow-600"
                  : "text-red-600"
              }`}>{job.difficulty}</p>
            </div>
          </div>

          {/* Description */}
          <div className="mb-6">
            <h3 className="text-lg font-bold text-gray-900 mb-3">About This Role</h3>
            <p className="text-gray-600 leading-relaxed whitespace-pre-line">
              {job.description || "No detailed description provided for this position."}
            </p>
          </div>

          {/* Core Skills */}
          {coreSkills.length > 0 && (
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3">Required Skills</h3>
              <div className="flex flex-wrap gap-2">
                {coreSkills.map((skill, idx) => (
                  <span 
                    key={idx} 
                    className="px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-lg text-sm font-medium border border-emerald-100"
                  >
                    {skill.length > 50 ? skill.substring(0, 50) + "..." : skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Optional Skills */}
          {optionalSkills.length > 0 && (
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3">Nice to Have</h3>
              <div className="flex flex-wrap gap-2">
                {optionalSkills.map((skill, idx) => (
                  <span 
                    key={idx} 
                    className="px-3 py-1.5 bg-gray-100 text-gray-600 rounded-lg text-sm font-medium"
                  >
                    {skill.length > 50 ? skill.substring(0, 50) + "..." : skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Interview Topics */}
          {domains.length > 0 && (
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3">Interview Topics</h3>
              <div className="flex flex-wrap gap-2">
                {domains.map((domain, idx) => (
                  <span 
                    key={idx} 
                    className="px-3 py-1.5 bg-blue-50 text-blue-700 rounded-lg text-sm font-medium border border-blue-100"
                  >
                    {domain}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Apply Section */}
          {showApplySection && !hasApplied && (
            <div 
              ref={applySectionRef}
              className="bg-gradient-to-br from-emerald-50 to-emerald-100/50 rounded-xl p-6 border-2 border-emerald-200 shadow-lg shadow-emerald-100"
            >
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 bg-emerald-500 rounded-full flex items-center justify-center">
                  <Upload className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Complete Your Application</h3>
                  <p className="text-sm text-gray-500">Upload resume and add your GitHub profile</p>
                </div>
              </div>
              
              {/* Two Column Layout */}
              <div className="grid md:grid-cols-2 gap-6 mb-6">
                {/* Left: Resume Upload */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Resume <span className="text-red-500">*</span>
                  </label>
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={`border-2 border-dashed rounded-xl p-6 text-center transition-all cursor-pointer h-[180px] flex flex-col items-center justify-center ${
                      isDragging
                        ? "border-emerald-500 bg-emerald-100"
                        : file
                        ? "border-emerald-400 bg-white"
                        : "border-emerald-300 hover:border-emerald-400 bg-white"
                    }`}
                  >
                    <input
                      type="file"
                      accept=".pdf"
                      onChange={handleFileChange}
                      className="hidden"
                      id="modal-resume-upload"
                    />
                    <label htmlFor="modal-resume-upload" className="cursor-pointer w-full">
                      {file ? (
                        <div className="flex items-center justify-center gap-3">
                          <FileText className="w-8 h-8 text-emerald-600" />
                          <div className="text-left">
                            <p className="font-medium text-gray-800 truncate max-w-[150px]">{file.name}</p>
                            <p className="text-sm text-gray-500">
                              {(file.size / 1024 / 1024).toFixed(2)} MB
                            </p>
                          </div>
                          <button
                            onClick={(e) => {
                              e.preventDefault();
                              setFile(null);
                            }}
                            className="ml-2 text-red-500 hover:text-red-600"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <Upload className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
                          <p className="text-gray-700 font-medium text-sm mb-1">
                            Drag & drop resume
                          </p>
                          <p className="text-xs text-gray-500">
                            or click to browse (PDF)
                          </p>
                        </>
                      )}
                    </label>
                  </div>
                </div>

                {/* Right: GitHub URL */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    GitHub Profile URL
                    <span className="text-gray-400 font-normal ml-1">(Optional)</span>
                  </label>
                  <div className="relative mb-3">
                    <Github className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="url"
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                      placeholder="https://github.com/username"
                      className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition-all"
                    />
                  </div>
                  
                  {/* Disclaimer */}
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex gap-2">
                    <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm text-amber-800 font-medium">Important</p>
                      <p className="text-xs text-amber-700">
                        Not providing a GitHub profile will significantly reduce your chances of getting shortlisted. We analyze your projects to assess technical skills.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3">
                <button
                  onClick={() => setShowApplySection(false)}
                  className="flex-1 py-3 rounded-xl font-medium border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={isSubmitting || !file}
                  className={`flex-1 py-3 rounded-xl font-semibold text-white transition-all flex items-center justify-center gap-2 ${
                    isSubmitting || !file
                      ? "bg-emerald-300 cursor-not-allowed"
                      : "bg-emerald-500 hover:bg-emerald-600 shadow-lg shadow-emerald-500/20"
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      Continue
                      <ArrowRight className="w-5 h-5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-gray-100 p-4 bg-gray-50 flex items-center justify-between">
          <button
            onClick={handleClose}
            className="px-6 py-2.5 rounded-xl font-medium text-gray-600 hover:bg-gray-100 transition-colors"
          >
            Close
          </button>

          {hasApplied ? (
            <div className="flex items-center gap-2 px-6 py-2.5 bg-emerald-100 text-emerald-700 rounded-xl font-semibold">
              <BadgeCheck className="w-5 h-5" />
              Already Applied
            </div>
          ) : !showApplySection ? (
            <button 
              onClick={() => setShowApplySection(true)}
              className="px-8 py-2.5 bg-emerald-500 text-white rounded-xl font-semibold hover:bg-emerald-600 transition-colors shadow-lg shadow-emerald-500/20"
            >
              Apply Now
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
