import { useEffect } from "react";
import { Link } from "react-router-dom";
import { Rocket, Search, Zap, Brain, Mic, BarChart3, Target, Shield, Puzzle, CheckCircle, ArrowRight, Github, Star } from "lucide-react";
import { healthCheck } from "../api";

export default function Landing() {
  useEffect(() => {
    healthCheck() 
      .then((data) => {
        console.log("API Connection Test:", data);
      })
      .catch((error) => {
        console.error("API Connection Error:", error);
      });
  }, []);

  return (
    <div className="min-h-screen bg-gradient-main">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-white/90 backdrop-blur-xl border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Rocket className="w-8 h-8 text-teal-600" />
            <span className="text-2xl font-semibold text-gray-900 tracking-tight">LAVORO</span>
          </div>
          <nav className="hidden md:flex items-center gap-8">
            <a href="#features" className="text-gray-600 hover:text-gray-900 transition-colors text-sm font-medium">Features</a>
            <a href="#how-it-works" className="text-gray-600 hover:text-gray-900 transition-colors text-sm font-medium">How It Works</a>
            <a href="#testimonials" className="text-gray-600 hover:text-gray-900 transition-colors text-sm font-medium">Testimonials</a>
          </nav>
          <div className="flex items-center gap-4">
            <Link to="/login" className="text-gray-700 hover:text-gray-900 transition-colors text-sm font-medium">Login</Link>
            <Link to="/signup" className="bg-teal-600 hover:bg-teal-700 text-white px-5 py-2 rounded-lg font-medium transition-colors text-sm">
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-32 pb-20 px-6">
        <div className="max-w-5xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-teal-50 rounded-lg px-4 py-2 mb-8 border border-teal-200">
            <Rocket className="w-4 h-4 text-teal-600" />
            <span className="text-teal-700 text-sm font-medium">AI-Powered Recruitment Platform</span>
          </div>
          
          <h1 className="text-5xl md:text-6xl font-semibold text-gray-900 mb-6 leading-tight tracking-tight">
            Hire smarter.<br />
            <span className="text-teal-600">Shortlist faster.</span><br />
            Interview better.
          </h1>
          
          <p className="text-lg text-gray-600 max-w-2xl mx-auto mb-10 leading-relaxed">
            AI-powered recruitment that analyzes real skills — not just resumes.
            LAVORO helps recruiters instantly shortlist candidates and run AI-driven interviews using resumes, GitHub activity, and intelligent scoring.
          </p>
          
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link to="/signup" className="bg-teal-600 hover:bg-teal-700 text-white px-8 py-3 rounded-lg font-medium text-base transition-colors flex items-center gap-2">
              Get Started <ArrowRight className="w-5 h-5" />
            </Link>
            <button className="bg-white border border-gray-200 rounded-lg px-8 py-3 text-gray-700 font-medium text-base hover:bg-gray-50 transition-colors shadow-sm">
              Request Demo
            </button>
          </div>
        </div>
      </section>

      {/* Why LAVORO Section */}
      <section id="features" className="py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 text-teal-600 mb-4">
              <Search className="w-5 h-5" />
              <span className="text-sm font-medium uppercase tracking-wider">Why LAVORO?</span>
            </div>
            <h2 className="text-4xl md:text-5xl font-bold text-gray-900 mb-6">
              Hiring shouldn't be slow, biased, or guess-heavy.
            </h2>
            <p className="text-lg text-gray-600 max-w-3xl mx-auto">
              LAVORO replaces manual screening with AI-powered analysis that understands what candidates claim, what they've actually built, and how well they fit your job. All in one clean dashboard.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="glass-card p-8 hover:bg-white/50 transition-colors">
              <div className="w-14 h-14 bg-teal-100 rounded-xl flex items-center justify-center mb-6">
                <Brain className="w-7 h-7 text-teal-600" />
              </div>
              <h3 className="text-xl font-semibold text-card-foreground mb-3">AI Resume Shortlisting</h3>
              <p className="text-muted-foreground mb-4">Upload resumes, click Start, and let AI parse, analyze, verify with GitHub, and rank candidates by relevance.</p>
              <ul className="space-y-2">
                <li className="flex items-center gap-2 text-gray-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-teal-500" /> Parse resumes automatically
                </li>
                <li className="flex items-center gap-2 text-gray-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-teal-500" /> Analyze skills & experience
                </li>
                <li className="flex items-center gap-2 text-slate-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-teal-500" /> Verify projects using GitHub
                </li>
                <li className="flex items-center gap-2 text-slate-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-teal-500" /> Rank candidates by relevance
                </li>
              </ul>
            </div>

            <div className="glass-card p-8 hover:shadow-md transition-shadow">
              <div className="w-12 h-12 bg-teal-50 rounded-lg flex items-center justify-center mb-6">
                <Mic className="w-6 h-6 text-teal-600" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mb-3">AI Interviews (One Click)</h3>
              <p className="text-slate-600 text-sm mb-4 leading-relaxed">Run structured AI interviews that ask role-specific questions and evaluate answers objectively.</p>
              <ul className="space-y-2">
                <li className="flex items-center gap-2 text-slate-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-teal-500" /> Ask role-specific questions
                </li>
                <li className="flex items-center gap-2 text-slate-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-teal-500" /> Evaluate answers objectively
                </li>
                <li className="flex items-center gap-2 text-slate-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-teal-500" /> Generate detailed insights
                </li>
                <li className="flex items-center gap-2 text-slate-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-teal-500" /> No scheduling chaos
                </li>
              </ul>
            </div>

            <div className="glass-card p-8 hover:shadow-md transition-shadow">
              <div className="w-12 h-12 bg-teal-50 rounded-lg flex items-center justify-center mb-6">
                <BarChart3 className="w-6 h-6 text-teal-600" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mb-3">Clear Hiring Insights</h3>
              <p className="text-slate-600 text-sm mb-4 leading-relaxed">Track everything from one place. Make decisions with confidence, not instinct.</p>
              <ul className="space-y-2">
                <li className="flex items-center gap-2 text-slate-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-teal-500" /> Applications & shortlists
                </li>
                <li className="flex items-center gap-2 text-slate-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-teal-500" /> Interview performance
                </li>
                <li className="flex items-center gap-2 text-slate-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-teal-500" /> Hiring success rate
                </li>
                <li className="flex items-center gap-2 text-slate-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-teal-500" /> Data-driven decisions
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Built for Modern Recruiters */}
      <section className="py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 text-teal-600 mb-4">
              <Puzzle className="w-5 h-5" />
              <span className="text-sm font-medium uppercase tracking-wider">Built for Modern Recruiters</span>
            </div>
            <h2 className="text-3xl font-semibold text-slate-900 mb-6 tracking-tight">
              Whether you're hiring one developer or scaling a team — LAVORO adapts.
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="glass-card p-6 text-center hover:shadow-md transition-shadow">
              <Zap className="w-10 h-10 text-teal-500 mx-auto mb-4" />
              <h3 className="text-slate-900 font-medium mb-2">Fast & Intuitive</h3>
              <p className="text-slate-600 text-sm">Clean dashboard that just works</p>
            </div>
            <div className="glass-card p-6 text-center hover:shadow-md transition-shadow">
              <Target className="w-10 h-10 text-teal-500 mx-auto mb-4" />
              <h3 className="text-slate-900 font-medium mb-2">Role-Specific</h3>
              <p className="text-slate-600 text-sm">Tailored evaluation criteria</p>
            </div>
            <div className="glass-card p-6 text-center hover:shadow-md transition-shadow">
              <Shield className="w-10 h-10 text-teal-500 mx-auto mb-4" />
              <h3 className="text-slate-900 font-medium mb-2">Secure & Private</h3>
              <p className="text-slate-600 text-sm">Your data stays protected</p>
            </div>
            <div className="glass-card p-6 text-center hover:shadow-md transition-shadow">
              <Puzzle className="w-10 h-10 text-teal-500 mx-auto mb-4" />
              <h3 className="text-slate-900 font-medium mb-2">Workflow Ready</h3>
              <p className="text-slate-600 text-sm">Fits your existing process</p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 text-teal-600 mb-4">
              <Zap className="w-5 h-5" />
              <span className="text-sm font-medium uppercase tracking-wider">How It Works</span>
            </div>
            <h2 className="text-3xl font-semibold text-slate-900 tracking-tight">Four Simple Steps</h2>
          </div>

          <div className="grid md:grid-cols-4 gap-8">
            <div className="text-center">
              <div className="w-14 h-14 bg-teal-600 rounded-full flex items-center justify-center mx-auto mb-6 text-xl font-bold text-black shadow-md">1</div>
              <h3 className="text-lg font-semibold text-slate-900 mb-3">Create a Job</h3>
              <p className="text-slate-600 text-sm">Add role details and let AI generate job descriptions & interview criteria.</p>
            </div>
            <div className="text-center">
              <div className="w-14 h-14 bg-teal-600 rounded-full flex items-center justify-center mx-auto mb-6 text-xl font-bold text-black shadow-md">2</div>
              <h3 className="text-lg font-semibold text-slate-900 mb-3">Start Shortlisting</h3>
              <p className="text-slate-600 text-sm">Upload resumes → AI analyzes → ranked shortlist appears.</p>
            </div>
            <div className="text-center">
              <div className="w-14 h-14 bg-teal-600 rounded-full flex items-center justify-center mx-auto mb-6 text-xl font-bold text-black shadow-md">3</div>
              <h3 className="text-lg font-semibold text-slate-900 mb-3">Run AI Interviews</h3>
              <p className="text-slate-600 text-sm">One click to start. Detailed analysis delivered instantly.</p>
            </div>
            <div className="text-center">
              <div className="w-14 h-14 bg-teal-600 rounded-full flex items-center justify-center mx-auto mb-6 text-xl font-bold text-black shadow-md">4</div>
              <h3 className="text-lg font-semibold text-slate-900 mb-3">Hire with Confidence</h3>
              <p className="text-slate-600 text-sm">Clear data. Clear decisions.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section id="testimonials" className="py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 text-teal-600 mb-4">
              <Star className="w-5 h-5" />
              <span className="text-sm font-medium uppercase tracking-wider">Why Teams Choose LAVORO</span>
            </div>
            <h2 className="text-3xl font-semibold text-slate-900 tracking-tight">Loved by Recruiters</h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="glass-card p-8">
              <div className="flex gap-1 mb-4">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                ))}
              </div>
              <p className="text-slate-700 mb-6">"We reduced screening time by more than 70% and finally had confidence in shortlisting decisions."</p>
              <p className="text-teal-600 font-medium">— Tech Hiring Manager</p>
            </div>
            <div className="glass-card p-8">
              <div className="flex gap-1 mb-4">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                ))}
              </div>
              <p className="text-slate-700 mb-6">"GitHub-based verification is a game changer. We can see what candidates have actually built."</p>
              <p className="text-teal-600 font-medium">— Engineering Lead</p>
            </div>
            <div className="glass-card p-8">
              <div className="flex gap-1 mb-4">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                ))}
              </div>
              <p className="text-slate-700 mb-6">"Clean UI, powerful AI, zero friction. Exactly what our HR team needed."</p>
              <p className="text-teal-600 font-medium">— HR Director</p>
            </div>
          </div>
        </div>
      </section>

      {/* Fair AI Section */}
      <section className="py-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 text-teal-600 mb-4">
            <Shield className="w-5 h-5" />
            <span className="text-sm font-medium uppercase tracking-wider">Fair. Fast. Explainable AI.</span>
          </div>
          <h2 className="text-3xl font-semibold text-slate-900 mb-8 tracking-tight">Hiring powered by intelligence — not bias.</h2>
          
          <div className="flex flex-wrap justify-center gap-4">
            <div className="glass-card px-6 py-3 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-teal-500" />
              <span className="text-slate-700">Transparent scoring</span>
            </div>
            <div className="glass-card px-6 py-3 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-teal-500" />
              <span className="text-slate-700">Skill-based evaluation</span>
            </div>
            <div className="glass-card px-6 py-3 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-teal-500" />
              <span className="text-slate-700">No black-box decisions</span>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-4xl font-semibold text-slate-900 mb-6 tracking-tight">Ready to Hire Smarter?</h2>
          <p className="text-lg text-slate-600 mb-10">
            Stop guessing. Start hiring with clarity.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link to="/signup" className="bg-teal-600 hover:bg-teal-700 text-white px-10 py-4 rounded-lg font-medium text-base transition-all shadow-md flex items-center gap-2">
              Get Started Free <ArrowRight className="w-5 h-5" />
            </Link>
            <button className="glass-card px-10 py-4 text-slate-700 font-medium text-base hover:shadow-md transition-shadow">
              Request a Demo
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-6 border-t border-slate-200">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2">
            <Rocket className="w-6 h-6 text-teal-600" />
            <span className="text-xl font-bold text-slate-900">LAVORO</span>
          </div>
          <p className="text-slate-500 text-sm">© 2026 LAVORO. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <a href="#" className="text-slate-500 hover:text-slate-900 transition-colors text-sm">Privacy</a>
            <a href="#" className="text-slate-500 hover:text-slate-900 transition-colors text-sm">Terms</a>
            <a href="#" className="text-slate-500 hover:text-slate-900 transition-colors">
              <Github className="w-5 h-5" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
