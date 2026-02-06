import { useState, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { Rocket, Upload, X, FileText, CheckCircle, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

// Mock job data (replace with API call later)
const mockJob = {
  id: "1",
  title: "Senior Frontend Developer",
  company: "TechCorp Inc.",
  description: "We are looking for an experienced frontend developer to join our team. You will work on cutting-edge web applications using React and TypeScript.",
  skills: ["React", "TypeScript", "Tailwind CSS", "Next.js", "GraphQL"],
};

export default function Apply() {
  const { jobId } = useParams<{ jobId: string }>();
  const { toast } = useToast();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  // Use mock data (in real app, fetch based on jobId)
  const job = mockJob;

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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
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
  };

  const handleSubmit = async () => {
    if (!file) {
      toast({
        title: "No resume uploaded",
        description: "Please upload your resume to apply.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    
    try {
      // Create FormData for multipart/form-data request
      const formData = new FormData();
      formData.append("job_id", jobId || "");
      formData.append("resume", file);

      // Get auth token
      const token = localStorage.getItem("access_token");
      
      const response = await fetch("http://localhost:8000/candidates/apply", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
        },
        body: formData,
      });

      if (!response.ok) {
        let errorData;
        try {
          errorData = await response.json();
        } catch {
          errorData = { detail: null };
        }
        
        // For 400 errors (bad request), assume it's a resume issue
        if (response.status === 400) {
          toast({
            title: "Resume Issue",
            description: "We couldn't process your resume. Please check the format and upload it again.",
            variant: "destructive",
          });
        } else if (response.status === 401 || response.status === 403) {
          toast({
            title: "Authentication Error",
            description: "Please log in again to submit your application.",
            variant: "destructive",
          });
        } else if (response.status === 404) {
          toast({
            title: "Job Not Found",
            description: "This job is no longer available.",
            variant: "destructive",
          });
        } else {
          toast({
            title: "Application Failed",
            description: errorData.detail || "Something went wrong. Please try again later.",
            variant: "destructive",
          });
        }
        setIsSubmitting(false);
        return;
      }

      const data = await response.json();
      
      setIsSubmitting(false);
      setIsModalOpen(false);
      setIsSuccess(true);
      setFile(null);

      toast({
        title: "✅ Application submitted successfully",
        description: "You can track your status in My Applications",
      });
    } catch (error) {
      console.error("Application error:", error);
      toast({
        title: "Network error",
        description: "Failed to submit application. Please check your connection and try again.",
        variant: "destructive",
      });
      setIsSubmitting(false);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setFile(null);
  };

  return (
    <div className="min-h-screen bg-gradient-main">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-black/20 backdrop-blur-xl border-b border-white/20">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/landing" className="flex items-center gap-2">
            <Rocket className="w-8 h-8 text-emerald-400" />
            <span className="text-2xl font-bold text-white">CoCode</span>
          </Link>
          <Link to="/me" className="text-white/80 hover:text-white transition-colors">
            My Applications
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="pt-24 pb-12 px-6">
        <div className="max-w-2xl mx-auto">
          {/* Back Link */}
          <Link 
            to="/landing" 
            className="inline-flex items-center gap-2 text-white/70 hover:text-white mb-6 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Jobs
          </Link>

          {/* Job Info Card */}
          <div className="glass-card p-8 mb-8">
            <h1 className="text-3xl font-bold text-card-foreground mb-2">{job.title}</h1>
            <p className="text-lg text-emerald-600 font-medium mb-4">{job.company}</p>
            <p className="text-muted-foreground mb-6">{job.description}</p>
            
            {/* Skills */}
            <div className="flex flex-wrap gap-2 mb-8">
              {job.skills.map((skill) => (
                <span
                  key={skill}
                  className="px-3 py-1 bg-emerald-100 text-emerald-700 rounded-full text-sm font-medium"
                >
                  {skill}
                </span>
              ))}
            </div>

            {/* Apply Button */}
            {isSuccess ? (
              <div className="flex items-center gap-3 text-emerald-600 bg-emerald-50 rounded-xl px-6 py-4">
                <CheckCircle className="w-6 h-6" />
                <div>
                  <p className="font-semibold">Application submitted successfully!</p>
                  <p className="text-sm text-emerald-600/80">You can track your status in <Link to="/me" className="underline font-medium">My Applications</Link></p>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setIsModalOpen(true)}
                className="w-full bg-emerald-500 hover:bg-emerald-600 text-white py-4 rounded-xl font-semibold text-lg transition-all shadow-lg shadow-emerald-500/20 hover:shadow-emerald-600/30"
              >
                Apply Now
              </button>
            )}
          </div>
        </div>
      </main>

      {/* Apply Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <div 
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={closeModal}
          />
          
          {/* Modal */}
          <div className="relative w-full max-w-md glass-card p-8 bg-white/90 backdrop-blur-xl border border-white/30 shadow-2xl">
            {/* Close Button */}
            <button
              onClick={closeModal}
              className="absolute top-4 right-4 text-muted-foreground hover:text-card-foreground transition-colors"
            >
              <X className="w-6 h-6" />
            </button>

            <h2 className="text-2xl font-bold text-card-foreground mb-6">Apply for this Job</h2>

            {/* Resume Upload */}
            <div className="mb-6">
              <label className="block text-card-foreground text-sm font-medium mb-3">
                Resume (PDF only)
              </label>
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer ${
                  isDragging
                    ? "border-emerald-500 bg-emerald-50"
                    : file
                    ? "border-emerald-400 bg-emerald-50"
                    : "border-emerald-200 hover:border-emerald-300 bg-white/50"
                }`}
              >
                <input
                  type="file"
                  accept=".pdf"
                  onChange={handleFileChange}
                  className="hidden"
                  id="resume-upload"
                />
                <label htmlFor="resume-upload" className="cursor-pointer">
                  {file ? (
                    <div className="flex items-center justify-center gap-3">
                      <FileText className="w-8 h-8 text-emerald-600" />
                      <div className="text-left">
                        <p className="font-medium text-card-foreground">{file.name}</p>
                        <p className="text-sm text-muted-foreground">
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
                      <Upload className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
                      <p className="text-card-foreground font-medium mb-1">
                        Drag & drop your resume here
                      </p>
                      <p className="text-sm text-muted-foreground">
                        or click to browse (PDF only)
                      </p>
                    </>
                  )}
                </label>
              </div>
            </div>

            {/* Buttons */}
            <div className="flex gap-3">
              <button
                onClick={closeModal}
                className="flex-1 py-3 rounded-xl font-medium border border-emerald-200 text-card-foreground hover:bg-emerald-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmit}
                disabled={isSubmitting || !file}
                className={`flex-1 py-3 rounded-xl font-semibold text-white transition-all ${
                  isSubmitting || !file
                    ? "bg-emerald-300 cursor-not-allowed"
                    : "bg-emerald-500 hover:bg-emerald-600 shadow-lg shadow-emerald-500/20"
                }`}
              >
                {isSubmitting ? "Submitting..." : "Submit Application"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
