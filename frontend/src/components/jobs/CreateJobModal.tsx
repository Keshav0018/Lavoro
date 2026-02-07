import { useState, useRef } from "react";
import { X, Sparkles, Loader2, CheckCircle, AlertCircle, Plus, Trash2 } from "lucide-react";
import {
  createJob,
  generateAIDescription,
  updateJob,
  generateAISetup,
  saveInterviewSetup,
  finalizeJob,
} from "@/api";

interface CreateJobModalProps {
  isOpen: boolean;
  onClose: () => void;
  onJobCreated?: () => void;
}

type Step = "basic" | "description" | "setup" | "finalize";

export function CreateJobModal({ isOpen, onClose, onJobCreated }: CreateJobModalProps) {
  const [currentStep, setCurrentStep] = useState<Step>("basic");
  const [jobId, setJobId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  
  // Form data
  const [formData, setFormData] = useState({
    title: "",
    role_level: "",
    experience_min: 0,
    experience_max: 0,
    difficulty: "",
    dsa_round: false,
  });

  const [description, setDescription] = useState("");
  const [aiGeneratingDesc, setAiGeneratingDesc] = useState(false);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  const [interviewSetup, setInterviewSetup] = useState({
    domains: [] as string[],
    core_skills: [] as string[],
    optional_skills: [] as string[],
  });
  const [aiGeneratingSetup, setAiGeneratingSetup] = useState(false);
  const [editingSetup, setEditingSetup] = useState(false);
  const [newDomain, setNewDomain] = useState("");
  const [newCoreSkill, setNewCoreSkill] = useState("");
  const [newOptionalSkill, setNewOptionalSkill] = useState("");

  const [finalizing, setFinalizing] = useState(false);
  const [success, setSuccess] = useState(false);

  if (!isOpen) return null;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const target = e.target;
    const value = target.value;
    const name = target.name;
    const isCheckbox = (target as HTMLInputElement).type === 'checkbox';
    const checked = (target as HTMLInputElement).checked;

    setFormData((prev) => ({
      ...prev,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      [name]: isCheckbox ? checked : (name.includes("experience") ? parseInt(value) || 0 : value),
    }));
  };

  // Step 1: Create Job Draft
  const handleCreateDraft = async () => {
    setError("");
    if (!formData.title) {
      setError("Job title is required");
      return;
    }

    setLoading(true);
    try {
      const response = await createJob(formData);
      setJobId(response.job_id);
      setCurrentStep("description");
    } catch (err: any) {
      setError(err.response?.data?.detail || "Failed to create job");
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Generate AI Description
  const handleGenerateDescription = async () => {
    if (!jobId) return;

    setAiGeneratingDesc(true);
    setError("");
    try {
      const response = await generateAIDescription(jobId);
      setDescription(response.description);
    } catch (err: any) {
      setError(err.response?.data?.detail || "Failed to generate description");
    } finally {
      setAiGeneratingDesc(false);
    }
  };

  // Auto-save description on blur
  const handleDescriptionBlur = async () => {
    if (!jobId || !description) return;

    try {
      await updateJob(jobId, { description });
    } catch (err) {
      console.error("Failed to save description:", err);
    }
  };

  const handleNextToSetup = async () => {
    if (!description) {
      setError("Please add a job description");
      return;
    }
    
    // Explicitly save description before moving on
    if (jobId) {
      try {
        setLoading(true);
        await updateJob(jobId, { description });
        setCurrentStep("setup");
      } catch (err: any) {
        setError("Failed to save description");
      } finally {
        setLoading(false);
      }
    }
  };

  // Step 3: Generate AI Setup
  const handleGenerateSetup = async () => {
    if (!jobId) return;

    setAiGeneratingSetup(true);
    setError("");
    try {
      const response = await generateAISetup(jobId);
      setInterviewSetup({
        domains: response.domains,
        core_skills: response.core_skills,
        optional_skills: response.optional_skills,
      });
      setEditingSetup(true);
    } catch (err: any) {
      setError(err.response?.data?.detail || "Failed to generate interview setup");
    } finally {
      setAiGeneratingSetup(false);
    }
  };

  // Add/Remove functions for setup editing
  const addDomain = () => {
    if (newDomain.trim()) {
      setInterviewSetup(prev => ({
        ...prev,
        domains: [...prev.domains, newDomain.trim()]
      }));
      setNewDomain("");
    }
  };

  const removeDomain = (index: number) => {
    setInterviewSetup(prev => ({
      ...prev,
      domains: prev.domains.filter((_, i) => i !== index)
    }));
  };

  const addCoreSkill = () => {
    if (newCoreSkill.trim()) {
      setInterviewSetup(prev => ({
        ...prev,
        core_skills: [...prev.core_skills, newCoreSkill.trim()]
      }));
      setNewCoreSkill("");
    }
  };

  const removeCoreSkill = (index: number) => {
    setInterviewSetup(prev => ({
      ...prev,
      core_skills: prev.core_skills.filter((_, i) => i !== index)
    }));
  };

  const addOptionalSkill = () => {
    if (newOptionalSkill.trim()) {
      setInterviewSetup(prev => ({
        ...prev,
        optional_skills: [...prev.optional_skills, newOptionalSkill.trim()]
      }));
      setNewOptionalSkill("");
    }
  };

  const removeOptionalSkill = (index: number) => {
    setInterviewSetup(prev => ({
      ...prev,
      optional_skills: prev.optional_skills.filter((_, i) => i !== index)
    }));
  };

  // Auto-save setup
  const handleSaveSetup = async () => {
    if (!jobId) return;

    try {
      await saveInterviewSetup(jobId, interviewSetup);
    } catch (err) {
      console.error("Failed to save setup:", err);
    }
  };

  const handleNextToFinalize = async () => {
    if (interviewSetup.domains.length === 0 || interviewSetup.core_skills.length === 0) {
      setError("Please generate interview setup with at least one domain and one core skill");
      return;
    }
    
    // Save setup before moving to finalize
    await handleSaveSetup();
    setCurrentStep("finalize");
  };

  // Step 4: Finalize Job
  const handleFinalizeJob = async () => {
    if (!jobId) return;

    setFinalizing(true);
    setError("");
    try {
      await finalizeJob(jobId);
      setSuccess(true);
      setTimeout(() => {
        onJobCreated?.();
        handleClose();
      }, 1500);
    } catch (err: any) {
      setError(err.response?.data?.detail || "Failed to finalize job");
    } finally {
      setFinalizing(false);
    }
  };

  const handleClose = () => {
    setCurrentStep("basic");
    setJobId(null);
    setFormData({
      title: "",
      role_level: "",
      experience_min: 0,
      experience_max: 0,
      difficulty: "",
      dsa_round: false,
    });
    setDescription("");
    setInterviewSetup({
      domains: [],
      core_skills: [],
      optional_skills: [],
    });
    setEditingSetup(false);
    setError("");
    setSuccess(false);
    onClose();
  };

  return (
    <div className="modal-backdrop flex items-center justify-center p-4" onClick={handleClose}>
      <div
        className="glass-modal w-full max-w-4xl max-h-[90vh] overflow-y-auto animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-8 border-b border-emerald-100">
          <div>
            <h2 className="text-2xl font-bold text-emerald-950">Create New Job</h2>
            <div className="flex items-center gap-2 mt-4">
              {["basic", "description", "setup", "finalize"].map((step, idx) => (
                <div key={step} className="flex items-center">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-all ${
                    currentStep === step 
                      ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/30" 
                      : idx < ["basic", "description", "setup", "finalize"].indexOf(currentStep)
                      ? "bg-emerald-500/20 text-emerald-700"
                      : "bg-gray-100 text-gray-400"
                  }`}>
                    {idx + 1}
                  </div>
                  {idx < 3 && (
                    <div className={`w-16 h-0.5 mx-1 transition-colors ${
                      idx < ["basic", "description", "setup", "finalize"].indexOf(currentStep)
                        ? "bg-emerald-500/30"
                        : "bg-gray-200"
                    }`} />
                  )}
                </div>
              ))}
            </div>
          </div>
          <button
            onClick={handleClose}
            className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors"
          >
            <X className="w-5 h-5 text-gray-600" />
          </button>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mx-8 mt-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {/* Success Message */}
        {success && (
          <div className="mx-8 mt-6 p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3">
            <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-emerald-800">Job created successfully!</p>
          </div>
        )}

        {/* Content */}
        <div className="p-8 space-y-8">
          {/* Step 1: Basic Info */}
          {currentStep === "basic" && (
            <section>
              <h3 className="text-xl font-bold text-emerald-950 mb-6">Basic Job Information</h3>
              <div className="grid grid-cols-2 gap-6">
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Job Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="title"
                    value={formData.title}
                    onChange={handleInputChange}
                    placeholder="e.g. Senior Frontend Developer"
                    className="w-full px-4 py-3 rounded-xl bg-white border border-gray-200 text-gray-900 placeholder:text-gray-400 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 transition-all"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Role Level</label>
                  <select
                    name="role_level"
                    value={formData.role_level}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 rounded-xl bg-white border border-gray-200 text-gray-900 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 transition-all"
                  >
                    <option value="">Select level</option>
                    <option value="Intern">Intern</option>
                    <option value="Entry">Entry Level</option>
                    <option value="Mid">Mid Level</option>
                    <option value="Senior">Senior</option>
                    <option value="Lead">Lead</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Difficulty</label>
                  <select
                    name="difficulty"
                    value={formData.difficulty}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 rounded-xl bg-white border border-gray-200 text-gray-900 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 transition-all"
                  >
                    <option value="">Select difficulty</option>
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Min Experience (years)
                  </label>
                  <input
                    type="number"
                    name="experience_min"
                    value={formData.experience_min}
                    onChange={handleInputChange}
                    min="0"
                    className="w-full px-4 py-3 rounded-xl bg-white border border-gray-200 text-gray-900 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 transition-all"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Max Experience (years)
                  </label>
                  <input
                    type="number"
                    name="experience_max"
                    value={formData.experience_max}
                    onChange={handleInputChange}
                    min="0"
                    className="w-full px-4 py-3 rounded-xl bg-white border border-gray-200 text-gray-900 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 transition-all"
                  />
                </div>
              </div>

              <div className="mt-6">
                 <label className="flex items-center gap-3 p-4 border border-gray-200 rounded-xl cursor-pointer hover:bg-gray-50 transition-colors">
                  <input
                    type="checkbox"
                    name="dsa_round"
                    checked={formData.dsa_round}
                    onChange={handleInputChange}
                    className="w-5 h-5 text-emerald-600 rounded focus:ring-emerald-500 border-gray-300"
                  />
                  <div>
                    <span className="font-medium text-gray-900">Include DSA Round</span>
                    <p className="text-sm text-gray-500">Enable a coding assessment round for this position</p>
                  </div>
                </label>
              </div>
            </section>
          )}

          {/* Step 2: Description */}
          {currentStep === "description" && (
            <section>
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-emerald-950">Job Description</h3>
                <button
                  onClick={handleGenerateDescription}
                  disabled={aiGeneratingDesc}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-semibold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/25 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {aiGeneratingDesc ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Generate with AI
                    </>
                  )}
                </button>
              </div>
              <textarea
                ref={descriptionRef}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onBlur={handleDescriptionBlur}
                rows={12}
                placeholder="Describe the role, responsibilities, and requirements..."
                className="w-full px-4 py-3 rounded-xl bg-white border border-gray-200 text-gray-900 placeholder:text-gray-400 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 transition-all resize-none"
              />
              <p className="text-xs text-gray-500 mt-3">
                💡 Changes are auto-saved when you click outside the text area
              </p>
            </section>
          )}

          {/* Step 3: Interview Setup */}
          {currentStep === "setup" && (
            <section>
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h3 className="text-2xl font-bold text-emerald-950">Interview Setup</h3>
                  <p className="text-sm text-gray-500 mt-1">Define domains and skills for candidate evaluation</p>
                </div>
                <button
                  onClick={handleGenerateSetup}
                  disabled={aiGeneratingSetup}
                  className="flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 text-white text-base font-semibold hover:bg-emerald-600 transition-all shadow-xl shadow-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {aiGeneratingSetup ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5" />
                      Generate with AI
                    </>
                  )}
                </button>
              </div>

              {editingSetup ? (
                <div className="space-y-8">
                  {/* Domains */}
                  <div>
                    <div className="mb-4 pb-3 border-b border-gray-100">
                      <h4 className="text-sm font-medium text-gray-600 uppercase tracking-wide">Interview Domains</h4>
                    </div>
                    <div className="flex flex-wrap gap-2 mb-4">
                      {interviewSetup.domains.map((domain, idx) => (
                        <span
                          key={idx}
                          className="group px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-lg text-sm font-medium flex items-center gap-2 hover:bg-emerald-100 transition-colors"
                        >
                          {domain}
                          <button
                            onClick={() => removeDomain(idx)}
                            className="opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-emerald-600 hover:text-red-600" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newDomain}
                        onChange={(e) => setNewDomain(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && addDomain()}
                        placeholder="Add domain..."
                        className="flex-1 px-4 py-2.5 rounded-lg bg-white border border-gray-200 text-sm text-gray-900 placeholder:text-gray-400 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
                      />
                      <button
                        onClick={addDomain}
                        className="px-4 py-2.5 rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 transition-colors shadow-sm"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Core Skills */}
                  <div>
                    <div className="mb-4 pb-3 border-b border-gray-100">
                      <h4 className="text-sm font-medium text-gray-600 uppercase tracking-wide">Core Skills</h4>
                    </div>
                    <div className="flex flex-wrap gap-2 mb-4">
                      {interviewSetup.core_skills.map((skill, idx) => (
                        <span
                          key={idx}
                          className="group px-3 py-1.5 bg-emerald-100 text-emerald-800 rounded-lg text-sm font-medium flex items-center gap-2 hover:bg-emerald-200 transition-colors"
                        >
                          {skill}
                          <button
                            onClick={() => removeCoreSkill(idx)}
                            className="opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-emerald-700 hover:text-red-600" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newCoreSkill}
                        onChange={(e) => setNewCoreSkill(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && addCoreSkill()}
                        placeholder="Add core skill..."
                        className="flex-1 px-4 py-2.5 rounded-lg bg-white border border-gray-200 text-sm text-gray-900 placeholder:text-gray-400 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
                      />
                      <button
                        onClick={addCoreSkill}
                        className="px-4 py-2.5 rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 transition-colors shadow-sm"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Optional Skills */}
                  <div>
                    <div className="mb-4 pb-3 border-b border-gray-100">
                      <h4 className="text-sm font-medium text-gray-600 uppercase tracking-wide">Optional Skills</h4>
                    </div>
                    <div className="flex flex-wrap gap-2 mb-4">
                      {interviewSetup.optional_skills.map((skill, idx) => (
                        <span
                          key={idx}
                          className="group px-3 py-1.5 bg-emerald-50/50 text-emerald-600 rounded-lg text-sm font-medium flex items-center gap-2 hover:bg-emerald-100 transition-colors border border-emerald-200/50"
                        >
                          {skill}
                          <button
                            onClick={() => removeOptionalSkill(idx)}
                            className="opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-emerald-600 hover:text-red-600" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newOptionalSkill}
                        onChange={(e) => setNewOptionalSkill(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && addOptionalSkill()}
                        placeholder="Add optional skill..."
                        className="flex-1 px-4 py-2.5 rounded-lg bg-white border border-gray-200 text-sm text-gray-900 placeholder:text-gray-400 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
                      />
                      <button
                        onClick={addOptionalSkill}
                        className="px-4 py-2.5 rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 transition-colors shadow-sm"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-16 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
                  <Sparkles className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-600 font-medium text-lg">Click "Generate with AI" to create interview setup</p>
                  <p className="text-sm text-gray-500 mt-2">You'll be able to edit and customize the results</p>
                </div>
              )}
            </section>
          )}

          {/* Step 4: Finalize */}
          {currentStep === "finalize" && (
            <section className="space-y-6">
              <div>
                <h3 className="text-2xl font-bold text-emerald-950 mb-2">Review Job Details</h3>
                <p className="text-sm text-gray-500">Review all information before publishing</p>
              </div>
                
              <div className="space-y-6 bg-gradient-to-br from-gray-50 to-white rounded-2xl p-8 border border-gray-100">
                <div className="pb-6 border-b border-gray-100">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Job Title</p>
                  <p className="text-2xl font-bold text-gray-900">{formData.title}</p>
                </div>

                <div className="grid grid-cols-3 gap-6">
                  {formData.role_level && (
                    <div>
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Role Level</p>
                      <p className="font-semibold text-gray-900">{formData.role_level}</p>
                    </div>
                  )}

                  {(formData.experience_min > 0 || formData.experience_max > 0) && (
                    <div>
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Experience</p>
                      <p className="font-semibold text-gray-900">
                        {formData.experience_min} - {formData.experience_max} years
                      </p>
                    </div>
                  )}

                  {formData.difficulty && (
                    <div>
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Difficulty</p>
                      <p className="font-semibold text-gray-900">{formData.difficulty}</p>
                    </div>
                  )}

                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">DSA Round</p>
                    <p className={`font-semibold ${formData.dsa_round ? 'text-emerald-700' : 'text-gray-500'}`}>
                      {formData.dsa_round ? 'Included' : 'Not Included'}
                    </p>
                  </div>
                </div>

                <div className="pt-6 border-t border-gray-100">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Description</p>
                  <p className="text-sm text-gray-700 leading-relaxed line-clamp-4">{description}</p>
                </div>

                <div className="pt-6 border-t border-gray-100">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Interview Domains</p>
                  <div className="flex flex-wrap gap-2">
                    {interviewSetup.domains.map((domain, idx) => (
                      <span key={idx} className="px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-lg text-sm font-medium">
                        {domain}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-6 border-t border-gray-100">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
                    Core Skills ({interviewSetup.core_skills.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {interviewSetup.core_skills.slice(0, 10).map((skill, idx) => (
                      <span key={idx} className="px-3 py-1.5 bg-emerald-100 text-emerald-800 rounded-lg text-sm font-medium">
                        {skill}
                      </span>
                    ))}
                    {interviewSetup.core_skills.length > 10 && (
                      <span className="px-3 py-1.5 bg-gray-100 text-gray-600 rounded-lg text-sm font-medium">
                        +{interviewSetup.core_skills.length - 10} more
                      </span>
                    )}
                  </div>
                </div>

                {interviewSetup.optional_skills.length > 0 && (
                  <div className="pt-6 border-t border-gray-100">
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
                      Optional Skills ({interviewSetup.optional_skills.length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {interviewSetup.optional_skills.slice(0, 8).map((skill, idx) => (
                        <span key={idx} className="px-3 py-1.5 bg-emerald-50/50 text-emerald-600 rounded-lg text-sm font-medium border border-emerald-200/50">
                          {skill}
                        </span>
                      ))}
                      {interviewSetup.optional_skills.length > 8 && (
                        <span className="px-3 py-1.5 bg-gray-100 text-gray-600 rounded-lg text-sm font-medium">
                          +{interviewSetup.optional_skills.length - 8} more
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="p-8 border-t border-gray-100 bg-gray-50/50">
          <div className="flex justify-between items-center">
            <button
              onClick={handleClose}
              className="px-6 py-3 rounded-xl text-gray-600 hover:bg-gray-100 transition-colors font-medium"
            >
              Cancel
            </button>

            <div className="flex gap-3">
              {currentStep !== "basic" && (
                <button
                  onClick={() => {
                    if (currentStep === "description") setCurrentStep("basic");
                    if (currentStep === "setup") setCurrentStep("description");
                    if (currentStep === "finalize") setCurrentStep("setup");
                  }}
                  className="px-6 py-3 rounded-xl bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors font-medium"
                >
                  Back
                </button>
              )}

              {currentStep === "basic" && (
                <button
                  onClick={handleCreateDraft}
                  disabled={loading}
                  className="px-8 py-3 rounded-xl bg-emerald-500 text-white font-semibold hover:bg-emerald-600 transition-all shadow-xl shadow-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 text-base"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    "Next: Description →"
                  )}
                </button>
              )}

              {currentStep === "description" && (
                <button 
                  onClick={handleNextToSetup} 
                  className="px-8 py-3 rounded-xl bg-emerald-500 text-white font-semibold hover:bg-emerald-600 transition-all shadow-xl shadow-emerald-500/30 text-base"
                >
                  Next: Interview Setup →
                </button>
              )}

              {currentStep === "setup" && (
                <button 
                  onClick={handleNextToFinalize} 
                  className="px-8 py-3 rounded-xl bg-emerald-500 text-white font-semibold hover:bg-emerald-600 transition-all shadow-xl shadow-emerald-500/30 text-base"
                >
                  Next: Review →
                </button>
              )}

              {currentStep === "finalize" && (
                <button
                  onClick={handleFinalizeJob}
                  disabled={finalizing}
                  className="px-8 py-3 rounded-xl bg-emerald-500 text-white font-bold hover:bg-emerald-600 transition-all shadow-xl shadow-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 text-base"
                >
                  {finalizing ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Publishing...
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-5 h-5" />
                      Publish Job
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
