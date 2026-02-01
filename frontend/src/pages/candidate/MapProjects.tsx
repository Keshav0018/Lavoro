import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { 
  Github, 
  FolderGit2, 
  Check, 
  X, 
  ChevronRight, 
  Loader2, 
  ArrowRight,
  Star,
  GitFork,
  Lock,
  Globe,
  Search,
  SkipForward,
  CheckCircle
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { 
  getResumeProjects, 
  getGitHubRepos, 
  mapProjectToRepo,
  ResumeProject,
  GitHubRepo
} from "@/api";

export default function MapProjects() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const resumeId = searchParams.get("resume_id");
  
  const [projects, setProjects] = useState<ResumeProject[]>([]);
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentProjectIndex, setCurrentProjectIndex] = useState(0);
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepo | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isMapping, setIsMapping] = useState(false);
  const [mappedProjects, setMappedProjects] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!resumeId) {
      toast({
        title: "Invalid request",
        description: "No resume ID provided",
        variant: "destructive",
      });
      navigate("/candidate?tab=apply");
      return;
    }

    const fetchData = async () => {
      try {
        const [projectsData, reposData] = await Promise.all([
          getResumeProjects(parseInt(resumeId)),
          getGitHubRepos()
        ]);
        
        // Filter out already mapped projects
        const unmappedProjects = projectsData.projects.filter(p => !p.is_mapped);
        setProjects(unmappedProjects);
        setRepos(reposData.repos);
        
        // Set initial mapped projects
        const mapped = new Set(
          projectsData.projects.filter(p => p.is_mapped).map(p => p.name)
        );
        setMappedProjects(mapped);
        
      } catch (error) {
        toast({
          title: "Failed to load data",
          description: "Please try again later.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [resumeId, navigate, toast]);

  const currentProject = projects[currentProjectIndex];
  const isComplete = currentProjectIndex >= projects.length;

  const filteredRepos = repos.filter(repo => 
    repo.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    repo.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (repo.description?.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const handleMapRepo = async () => {
    if (!selectedRepo || !currentProject || !resumeId) return;
    
    setIsMapping(true);
    try {
      await mapProjectToRepo(
        parseInt(resumeId),
        currentProject.name,
        selectedRepo.full_name
      );
      
      toast({
        title: "✅ Project mapped successfully",
        description: `${currentProject.name} → ${selectedRepo.name}`,
      });
      
      setMappedProjects(prev => new Set(prev).add(currentProject.name));
      setSelectedRepo(null);
      setSearchQuery("");
      setCurrentProjectIndex(prev => prev + 1);
      
    } catch (error) {
      toast({
        title: "Failed to map project",
        description: "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsMapping(false);
    }
  };

  const handleSkip = () => {
    setSelectedRepo(null);
    setSearchQuery("");
    setCurrentProjectIndex(prev => prev + 1);
  };

  const handleFinish = () => {
    navigate("/candidate?tab=me");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-emerald-400 animate-spin mx-auto mb-4" />
          <p className="text-white/70">Loading your projects and repositories...</p>
        </div>
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 flex items-center justify-center p-4">
        <div className="bg-white/95 backdrop-blur-xl rounded-2xl p-8 max-w-md text-center shadow-2xl">
          {/* Success Animation */}
          <div className="relative w-20 h-20 mx-auto mb-6">
            <div className="absolute inset-0 bg-emerald-400 rounded-full animate-ping opacity-25"></div>
            <div className="relative w-20 h-20 bg-gradient-to-br from-emerald-400 to-emerald-600 rounded-full flex items-center justify-center shadow-lg">
              <CheckCircle className="w-10 h-10 text-white" />
            </div>
          </div>
          
          <h2 className="text-2xl font-bold text-gray-900 mb-2">🎉 Application Complete!</h2>
          
          <div className="bg-emerald-50 rounded-xl p-4 mb-4 text-left">
            <p className="text-emerald-800 font-medium mb-2">What we've received:</p>
            <ul className="text-sm text-emerald-700 space-y-1">
              <li className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4" /> Your resume has been uploaded
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4" /> GitHub account connected
              </li>
            </ul>
          </div>
          
          <p className="text-gray-600 mb-6">
            No projects were found in your resume to map, but your application has been submitted successfully!
          </p>
          <button
            onClick={handleFinish}
            className="w-full py-3 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white rounded-xl font-semibold hover:from-emerald-600 hover:to-emerald-700 transition-all shadow-lg flex items-center justify-center gap-2"
          >
            View My Applications
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  }

  if (isComplete) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 flex items-center justify-center p-4">
        <div className="bg-white/95 backdrop-blur-xl rounded-2xl p-8 max-w-md text-center shadow-2xl">
          {/* Success Animation */}
          <div className="relative w-20 h-20 mx-auto mb-6">
            <div className="absolute inset-0 bg-emerald-400 rounded-full animate-ping opacity-25"></div>
            <div className="relative w-20 h-20 bg-gradient-to-br from-emerald-400 to-emerald-600 rounded-full flex items-center justify-center shadow-lg">
              <CheckCircle className="w-10 h-10 text-white" />
            </div>
          </div>
          
          <h2 className="text-2xl font-bold text-gray-900 mb-2">🎉 Application Complete!</h2>
          
          <div className="bg-emerald-50 rounded-xl p-4 mb-4 text-left">
            <p className="text-emerald-800 font-medium mb-2">What we've received:</p>
            <ul className="text-sm text-emerald-700 space-y-1">
              <li className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4" /> Your resume has been uploaded
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4" /> GitHub account connected
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4" /> {mappedProjects.size} project{mappedProjects.size !== 1 ? 's' : ''} mapped to repositories
              </li>
            </ul>
          </div>
          
          <p className="text-gray-600 mb-2">
            Your application has been successfully submitted!
          </p>
          <p className="text-sm text-gray-500 mb-6">
            Our system is now analyzing your GitHub contributions. This helps verify your skills and improves your shortlisting chances.
          </p>
          
          <button
            onClick={handleFinish}
            className="w-full py-3 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white rounded-xl font-semibold hover:from-emerald-600 hover:to-emerald-700 transition-all shadow-lg flex items-center justify-center gap-2"
          >
            View My Applications
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="w-12 h-12 bg-white/10 backdrop-blur-sm rounded-xl flex items-center justify-center">
              <Github className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-3xl font-bold text-white">Map Your Projects</h1>
          </div>
          <p className="text-emerald-200/80 max-w-xl mx-auto">
            Link your resume projects to GitHub repositories. This helps us verify your contributions and assess your technical skills.
          </p>
        </div>

        {/* Progress */}
        <div className="mb-8">
          <div className="flex items-center justify-between text-sm text-white/70 mb-2">
            <span>Progress</span>
            <span>{currentProjectIndex + 1} of {projects.length} projects</span>
          </div>
          <div className="h-2 bg-white/10 rounded-full overflow-hidden">
            <div 
              className="h-full bg-emerald-400 transition-all duration-500"
              style={{ width: `${((currentProjectIndex) / projects.length) * 100}%` }}
            />
          </div>
        </div>

        {/* Main Content */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Left: Current Project */}
          <div className="bg-white/95 backdrop-blur-xl rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-emerald-100 rounded-lg flex items-center justify-center">
                <FolderGit2 className="w-5 h-5 text-emerald-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Current Project</p>
                <h2 className="text-xl font-bold text-gray-900">{currentProject.name}</h2>
              </div>
            </div>

            {currentProject.description && (
              <p className="text-gray-600 mb-4 text-sm leading-relaxed">
                {currentProject.description}
              </p>
            )}

            {currentProject.technologies.length > 0 && (
              <div className="mb-6">
                <p className="text-xs text-gray-500 font-medium mb-2">Technologies Used</p>
                <div className="flex flex-wrap gap-2">
                  {currentProject.technologies.map((tech, idx) => (
                    <span 
                      key={idx}
                      className="px-3 py-1 bg-emerald-50 text-emerald-700 rounded-full text-sm font-medium"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Selected Repo Display */}
            {selectedRepo && (
              <div className="bg-emerald-50 border-2 border-emerald-200 rounded-xl p-4 mb-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Github className="w-5 h-5 text-gray-700" />
                    <div>
                      <p className="font-semibold text-gray-900">{selectedRepo.name}</p>
                      <p className="text-sm text-gray-500">{selectedRepo.full_name}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedRepo(null)}
                    className="text-gray-400 hover:text-red-500"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-3">
              <button
                onClick={handleSkip}
                className="flex-1 py-3 rounded-xl font-medium border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors flex items-center justify-center gap-2"
              >
                <SkipForward className="w-4 h-4" />
                Skip
              </button>
              <button
                onClick={handleMapRepo}
                disabled={!selectedRepo || isMapping}
                className={`flex-1 py-3 rounded-xl font-semibold text-white transition-all flex items-center justify-center gap-2 ${
                  !selectedRepo || isMapping
                    ? "bg-emerald-300 cursor-not-allowed"
                    : "bg-emerald-500 hover:bg-emerald-600 shadow-lg shadow-emerald-500/20"
                }`}
              >
                {isMapping ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Mapping...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    Map Repository
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right: Repo Selection */}
          <div className="bg-white/95 backdrop-blur-xl rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <Github className="w-5 h-5 text-gray-700" />
              <h3 className="text-lg font-bold text-gray-900">Select Repository</h3>
            </div>

            {/* Search */}
            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search repositories..."
                className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400"
              />
            </div>

            {/* Repo List */}
            <div className="space-y-2 max-h-[400px] overflow-y-auto pr-2">
              {filteredRepos.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <Github className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                  <p>No repositories found</p>
                </div>
              ) : (
                filteredRepos.map((repo) => (
                  <div
                    key={repo.id}
                    onClick={() => setSelectedRepo(repo)}
                    className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                      selectedRepo?.id === repo.id
                        ? "border-emerald-500 bg-emerald-50"
                        : "border-gray-100 hover:border-emerald-200 hover:bg-emerald-50/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <p className="font-semibold text-gray-900 truncate">{repo.name}</p>
                          {repo.private ? (
                            <Lock className="w-3.5 h-3.5 text-gray-400" />
                          ) : (
                            <Globe className="w-3.5 h-3.5 text-gray-400" />
                          )}
                        </div>
                        <p className="text-sm text-gray-500 truncate">{repo.description || "No description"}</p>
                        <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                          {repo.language && (
                            <span className="flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                              {repo.language}
                            </span>
                          )}
                          <span className="flex items-center gap-1">
                            <Star className="w-3 h-3" />
                            {repo.stargazers_count}
                          </span>
                          <span className="flex items-center gap-1">
                            <GitFork className="w-3 h-3" />
                            {repo.forks_count}
                          </span>
                        </div>
                      </div>
                      {selectedRepo?.id === repo.id && (
                        <div className="w-6 h-6 bg-emerald-500 rounded-full flex items-center justify-center shrink-0">
                          <Check className="w-4 h-4 text-white" />
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
