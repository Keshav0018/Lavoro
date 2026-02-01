import { useState } from "react";
import { ErrorResponse, Link, useNavigate } from "react-router-dom";
import { Rocket, Mail, Lock, User, Building, ArrowRight, Eye, EyeOff, Users, Briefcase, AlertCircle } from "lucide-react";
import { recruiterSignup, candidateSignup } from "../api";

export default function Signup() {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [userType, setUserType] = useState<"candidate" | "recruiter">("recruiter");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    company: "",
    password: "",
    agreeTerms: false,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (userType === "recruiter") {
        await recruiterSignup({
          name: formData.fullName,
          email: formData.email,
          password: formData.password,
          company_name: formData.company,
        });
        // Redirect to recruiter dashboard on success
        navigate("/recruiter");
      } else {
        await candidateSignup({
          name: formData.fullName,
          email: formData.email,
          password: formData.password,
        });
        // Redirect to candidate home on success
        navigate("/candidate");
      }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      // Handle error and show themed error message
      const errorMessage = err.response?.data?.detail || 
                          err.response?.data?.message || 
                          "Failed to create account. Please try again.";
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  return (
    <div className="min-h-screen bg-gradient-main flex">
      {/* Left Side - Branding */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-12">
        <div>
          <Link to="/landing" className="flex items-center gap-2">
            <Rocket className="w-10 h-10 text-emerald-400" />
            <span className="text-3xl font-bold text-white">CoCode</span>
          </Link>
        </div>
        
        <div className="max-w-lg">
          <h1 className="text-5xl font-bold text-emerald-950 mb-6 leading-tight">
            {userType === "recruiter" ? (
              <>Start hiring <span className="text-emerald-700">smarter</span> today</>
            ) : (
              <>Find your <span className="text-emerald-700">dream job</span> today</>
            )}
          </h1>
          <p className="text-xl text-emerald-900/80 mb-8">
            {userType === "recruiter" 
              ? "Join thousands of recruiters using AI to find the best candidates faster than ever."
              : "Showcase your real skills and get matched with the right opportunities."}
          </p>
          
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-emerald-600/20 rounded-full flex items-center justify-center">
                <ArrowRight className="w-5 h-5 text-emerald-700" />
              </div>
              <span className="text-emerald-900">
                {userType === "recruiter" ? "AI-powered resume screening" : "AI-powered skill assessment"}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-emerald-600/20 rounded-full flex items-center justify-center">
                <ArrowRight className="w-5 h-5 text-emerald-700" />
              </div>
              <span className="text-emerald-900">
                {userType === "recruiter" ? "One-click AI interviews" : "Practice with AI interviews"}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-emerald-600/20 rounded-full flex items-center justify-center">
                <ArrowRight className="w-5 h-5 text-emerald-700" />
              </div>
              <span className="text-emerald-900">
                {userType === "recruiter" ? "GitHub-verified skills" : "Showcase your GitHub projects"}
              </span>
            </div>
          </div>
        </div>
        
        <p className="text-emerald-800/60 text-sm">© 2026 CoCode. All rights reserved.</p>
      </div>

      {/* Right Side - Sign Up Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8">
        <div className={`w-full ${userType === "recruiter" ? "max-w-xl" : "max-w-md"}`}>
          {/* Mobile Logo */}
          <div className="lg:hidden flex items-center justify-center gap-2 mb-8">
            <Rocket className="w-8 h-8 text-emerald-600" />
            <span className="text-2xl font-bold text-emerald-900">CoCode</span>
          </div>

          <div className="glass-card p-8">
            <div className="text-center mb-6">
              <h2 className="text-3xl font-bold text-card-foreground mb-2">Create Account</h2>
              <p className="text-muted-foreground">Start your free trial — no credit card required</p>
            </div>

            {/* User Type Toggle */}
            <div className="flex bg-emerald-100/50 rounded-xl p-1 mb-6">
              <button
                type="button"
                onClick={() => setUserType("candidate")}
                className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg font-medium transition-all ${
                  userType === "candidate"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-emerald-600/60 hover:text-emerald-700"
                }`}
              >
                <Users className="w-4 h-4" />
                Candidate
              </button>
              <button
                type="button"
                onClick={() => setUserType("recruiter")}
                className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg font-medium transition-all ${
                  userType === "recruiter"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-emerald-600/60 hover:text-emerald-700"
                }`}
              >
                <Briefcase className="w-4 h-4" />
                Recruiter
              </button>
            </div>

            {/* Error Message */}
            {error && (
              <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-800">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Two column layout for recruiter */}
              <div className={userType === "recruiter" ? "grid grid-cols-1 md:grid-cols-2 gap-4" : "space-y-4"}>
                <div>
                  <label className="block text-card-foreground text-sm font-medium mb-2">Full Name</label>
                  <div className="relative">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground/60" />
                    <input
                      type="text"
                      name="fullName"
                      value={formData.fullName}
                      onChange={handleChange}
                      placeholder="John Doe"
                      className="w-full bg-white/60 border border-emerald-200/50 rounded-xl py-3 pl-12 pr-4 text-card-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition-all"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-card-foreground text-sm font-medium mb-2">
                    {userType === "recruiter" ? "Work Email" : "Email"}
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground/60" />
                    <input
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      placeholder={userType === "recruiter" ? "you@company.com" : "you@email.com"}
                      className="w-full bg-white/60 border border-emerald-200/50 rounded-xl py-3 pl-12 pr-4 text-card-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition-all"
                      required
                    />
                  </div>
                </div>

                {userType === "recruiter" && (
                  <div>
                    <label className="block text-card-foreground text-sm font-medium mb-2">Company Name</label>
                    <div className="relative">
                      <Building className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground/60" />
                      <input
                        type="text"
                        name="company"
                        value={formData.company}
                        onChange={handleChange}
                        placeholder="Your Company"
                        className="w-full bg-white/60 border border-emerald-200/50 rounded-xl py-3 pl-12 pr-4 text-card-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition-all"
                        required
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-card-foreground text-sm font-medium mb-2">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground/60" />
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      placeholder="••••••••"
                      className="w-full bg-white/60 border border-emerald-200/50 rounded-xl py-3 pl-12 pr-12 text-card-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition-all"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground/60 hover:text-muted-foreground transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 pt-2">
                <input
                  type="checkbox"
                  name="agreeTerms"
                  checked={formData.agreeTerms}
                  onChange={handleChange}
                  className="mt-1 w-4 h-4 rounded border-emerald-300 bg-white/60 text-emerald-500 focus:ring-emerald-500/50"
                  required
                />
                <label className="text-sm text-muted-foreground">
                  I agree to the <a href="#" className="text-emerald-600 hover:underline font-medium">Terms of Service</a> and <a href="#" className="text-emerald-600 hover:underline font-medium">Privacy Policy</a>
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className={`w-full py-3 rounded-xl font-semibold transition-all shadow-lg flex items-center justify-center gap-2 mt-2 ${
                  loading
                    ? "bg-emerald-400 cursor-not-allowed"
                    : "bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/20 hover:shadow-emerald-600/30"
                } text-white`}
              >
                {loading ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Creating Account...
                  </>
                ) : (
                  <>
                    Create Account <ArrowRight className="w-5 h-5" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 text-center">
              <p className="text-muted-foreground">
                Already have an account?{" "}
                <Link to="/landing" className="text-emerald-600 hover:underline font-medium">
                  Sign in
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
