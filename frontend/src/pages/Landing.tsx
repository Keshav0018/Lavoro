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
      <header className="fixed top-0 left-0 right-0 z-50 bg-black/20 backdrop-blur-xl border-b border-white/20">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Rocket className="w-8 h-8 text-emerald-400" />
            <span className="text-2xl font-bold text-white">CoCode</span>
          </div>
          <nav className="hidden md:flex items-center gap-8">
            <a href="#features" className="text-white/80 hover:text-white transition-colors">Features</a>
            <a href="#how-it-works" className="text-white/80 hover:text-white transition-colors">How It Works</a>
            <a href="#testimonials" className="text-white/80 hover:text-white transition-colors">Testimonials</a>
          </nav>
          <div className="flex items-center gap-4">
            <Link to="/login" className="text-white/90 hover:text-white transition-colors">Login</Link>
            <Link to="/signup" className="bg-emerald-500 hover:bg-emerald-600 text-white px-5 py-2 rounded-full font-medium transition-colors shadow-lg shadow-emerald-500/20">
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-32 pb-20 px-6">
        <div className="max-w-5xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-md rounded-full px-4 py-2 mb-8 border border-white/30">
            <Rocket className="w-4 h-4 text-emerald-400" />
            <span className="text-white text-sm">AI-Powered Recruitment Platform</span>
          </div>
          
          <h1 className="text-5xl md:text-7xl font-bold text-white mb-6 leading-tight">
            Hire smarter.<br />
            <span className="text-emerald-400">Shortlist faster.</span><br />
            Interview better.
          </h1>
          
          <p className="text-xl text-white/80 max-w-3xl mx-auto mb-10">
            AI-powered recruitment that analyzes real skills — not just resumes.
            CoCode helps recruiters instantly shortlist candidates and run AI-driven interviews using resumes, GitHub activity, and intelligent scoring.
          </p>
          
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link to="/signup" className="bg-emerald-500 hover:bg-emerald-600 text-white px-8 py-4 rounded-full font-semibold text-lg transition-all shadow-lg shadow-emerald-500/20 hover:shadow-emerald-600/30 flex items-center gap-2">
              Get Started <ArrowRight className="w-5 h-5" />
            </Link>
            <button className="bg-white/20 backdrop-blur-md border border-white/30 rounded-full px-8 py-4 text-white font-semibold text-lg hover:bg-white/30 transition-colors">
              Request Demo
            </button>
          </div>
        </div>
      </section>

      {/* Why CoCode Section */}
      <section id="features" className="py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 text-emerald-600 mb-4">
              <Search className="w-5 h-5" />
              <span className="text-sm font-medium uppercase tracking-wider">Why CoCode?</span>
            </div>
            <h2 className="text-4xl md:text-5xl font-bold text-emerald-900 mb-6">
              Hiring shouldn't be slow, biased, or guess-heavy.
            </h2>
            <p className="text-lg text-emerald-800/60 max-w-3xl mx-auto">
              CoCode replaces manual screening with AI-powered analysis that understands what candidates claim, what they've actually built, and how well they fit your job. All in one clean dashboard.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="glass-card p-8 hover:bg-white/50 transition-colors">
              <div className="w-14 h-14 bg-emerald-500/20 rounded-xl flex items-center justify-center mb-6">
                <Brain className="w-7 h-7 text-emerald-600" />
              </div>
              <h3 className="text-xl font-semibold text-card-foreground mb-3">AI Resume Shortlisting</h3>
              <p className="text-muted-foreground mb-4">Upload resumes, click Start, and let AI parse, analyze, verify with GitHub, and rank candidates by relevance.</p>
              <ul className="space-y-2">
                <li className="flex items-center gap-2 text-emerald-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-500" /> Parse resumes automatically
                </li>
                <li className="flex items-center gap-2 text-emerald-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-500" /> Analyze skills & experience
                </li>
                <li className="flex items-center gap-2 text-emerald-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-500" /> Verify projects using GitHub
                </li>
                <li className="flex items-center gap-2 text-emerald-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-500" /> Rank candidates by relevance
                </li>
              </ul>
            </div>

            <div className="glass-card p-8 hover:bg-white/50 transition-colors">
              <div className="w-14 h-14 bg-emerald-500/20 rounded-xl flex items-center justify-center mb-6">
                <Mic className="w-7 h-7 text-emerald-600" />
              </div>
              <h3 className="text-xl font-semibold text-card-foreground mb-3">AI Interviews (One Click)</h3>
              <p className="text-muted-foreground mb-4">Run structured AI interviews that ask role-specific questions and evaluate answers objectively.</p>
              <ul className="space-y-2">
                <li className="flex items-center gap-2 text-emerald-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-500" /> Ask role-specific questions
                </li>
                <li className="flex items-center gap-2 text-emerald-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-500" /> Evaluate answers objectively
                </li>
                <li className="flex items-center gap-2 text-emerald-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-500" /> Generate detailed insights
                </li>
                <li className="flex items-center gap-2 text-emerald-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-500" /> No scheduling chaos
                </li>
              </ul>
            </div>

            <div className="glass-card p-8 hover:bg-white/50 transition-colors">
              <div className="w-14 h-14 bg-emerald-500/20 rounded-xl flex items-center justify-center mb-6">
                <BarChart3 className="w-7 h-7 text-emerald-600" />
              </div>
              <h3 className="text-xl font-semibold text-card-foreground mb-3">Clear Hiring Insights</h3>
              <p className="text-muted-foreground mb-4">Track everything from one place. Make decisions with confidence, not instinct.</p>
              <ul className="space-y-2">
                <li className="flex items-center gap-2 text-emerald-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-500" /> Applications & shortlists
                </li>
                <li className="flex items-center gap-2 text-emerald-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-500" /> Interview performance
                </li>
                <li className="flex items-center gap-2 text-emerald-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-500" /> Hiring success rate
                </li>
                <li className="flex items-center gap-2 text-emerald-700 text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-500" /> Data-driven decisions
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
            <div className="inline-flex items-center gap-2 text-emerald-600 mb-4">
              <Puzzle className="w-5 h-5" />
              <span className="text-sm font-medium uppercase tracking-wider">Built for Modern Recruiters</span>
            </div>
            <h2 className="text-4xl font-bold text-emerald-900 mb-6">
              Whether you're hiring one developer or scaling a team — CoCode adapts.
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="glass-card p-6 text-center hover:bg-white/50 transition-colors">
              <Zap className="w-10 h-10 text-emerald-600 mx-auto mb-4" />
              <h3 className="text-card-foreground font-medium mb-2">Fast & Intuitive</h3>
              <p className="text-muted-foreground text-sm">Clean dashboard that just works</p>
            </div>
            <div className="glass-card p-6 text-center hover:bg-white/50 transition-colors">
              <Target className="w-10 h-10 text-emerald-600 mx-auto mb-4" />
              <h3 className="text-card-foreground font-medium mb-2">Role-Specific</h3>
              <p className="text-muted-foreground text-sm">Tailored evaluation criteria</p>
            </div>
            <div className="glass-card p-6 text-center hover:bg-white/50 transition-colors">
              <Shield className="w-10 h-10 text-emerald-600 mx-auto mb-4" />
              <h3 className="text-card-foreground font-medium mb-2">Secure & Private</h3>
              <p className="text-muted-foreground text-sm">Your data stays protected</p>
            </div>
            <div className="glass-card p-6 text-center hover:bg-white/50 transition-colors">
              <Puzzle className="w-10 h-10 text-emerald-600 mx-auto mb-4" />
              <h3 className="text-card-foreground font-medium mb-2">Workflow Ready</h3>
              <p className="text-muted-foreground text-sm">Fits your existing process</p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 text-emerald-600 mb-4">
              <Zap className="w-5 h-5" />
              <span className="text-sm font-medium uppercase tracking-wider">How It Works</span>
            </div>
            <h2 className="text-4xl font-bold text-emerald-900">Four Simple Steps</h2>
          </div>

          <div className="grid md:grid-cols-4 gap-8">
            <div className="text-center">
              <div className="w-16 h-16 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold text-white shadow-lg shadow-emerald-500/30">1</div>
              <h3 className="text-xl font-semibold text-card-foreground mb-3">Create a Job</h3>
              <p className="text-muted-foreground">Add role details and let AI generate job descriptions & interview criteria.</p>
            </div>
            <div className="text-center">
              <div className="w-16 h-16 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold text-white shadow-lg shadow-emerald-500/30">2</div>
              <h3 className="text-xl font-semibold text-card-foreground mb-3">Start Shortlisting</h3>
              <p className="text-muted-foreground">Upload resumes → AI analyzes → ranked shortlist appears.</p>
            </div>
            <div className="text-center">
              <div className="w-16 h-16 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold text-white shadow-lg shadow-emerald-500/30">3</div>
              <h3 className="text-xl font-semibold text-card-foreground mb-3">Run AI Interviews</h3>
              <p className="text-muted-foreground">One click to start. Detailed analysis delivered instantly.</p>
            </div>
            <div className="text-center">
              <div className="w-16 h-16 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold text-white shadow-lg shadow-emerald-500/30">4</div>
              <h3 className="text-xl font-semibold text-card-foreground mb-3">Hire with Confidence</h3>
              <p className="text-muted-foreground">Clear data. Clear decisions.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section id="testimonials" className="py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 text-emerald-600 mb-4">
              <Star className="w-5 h-5" />
              <span className="text-sm font-medium uppercase tracking-wider">Why Teams Choose CoCode</span>
            </div>
            <h2 className="text-4xl font-bold text-emerald-900">Loved by Recruiters</h2>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="glass-card p-8">
              <div className="flex gap-1 mb-4">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                ))}
              </div>
              <p className="text-card-foreground mb-6">"We reduced screening time by more than 70% and finally had confidence in shortlisting decisions."</p>
              <p className="text-emerald-600 font-medium">— Tech Hiring Manager</p>
            </div>
            <div className="glass-card p-8">
              <div className="flex gap-1 mb-4">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                ))}
              </div>
              <p className="text-card-foreground mb-6">"GitHub-based verification is a game changer. We can see what candidates have actually built."</p>
              <p className="text-emerald-600 font-medium">— Engineering Lead</p>
            </div>
            <div className="glass-card p-8">
              <div className="flex gap-1 mb-4">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                ))}
              </div>
              <p className="text-card-foreground mb-6">"Clean UI, powerful AI, zero friction. Exactly what our HR team needed."</p>
              <p className="text-emerald-600 font-medium">— HR Director</p>
            </div>
          </div>
        </div>
      </section>

      {/* Fair AI Section */}
      <section className="py-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 text-emerald-600 mb-4">
            <Shield className="w-5 h-5" />
            <span className="text-sm font-medium uppercase tracking-wider">Fair. Fast. Explainable AI.</span>
          </div>
          <h2 className="text-4xl font-bold text-emerald-900 mb-8">Hiring powered by intelligence — not bias.</h2>
          
          <div className="flex flex-wrap justify-center gap-6">
            <div className="glass-card px-6 py-3 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-emerald-500" />
              <span className="text-card-foreground">Transparent scoring</span>
            </div>
            <div className="glass-card px-6 py-3 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-emerald-500" />
              <span className="text-card-foreground">Skill-based evaluation</span>
            </div>
            <div className="glass-card px-6 py-3 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-emerald-500" />
              <span className="text-card-foreground">No black-box decisions</span>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-5xl font-bold text-emerald-900 mb-6">Ready to Hire Smarter?</h2>
          <p className="text-xl text-emerald-800/70 mb-10">
            Stop guessing. Start hiring with clarity.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link to="/signup" className="bg-emerald-500 hover:bg-emerald-600 text-white px-10 py-4 rounded-full font-semibold text-lg transition-all shadow-lg shadow-emerald-500/20 hover:shadow-emerald-600/30 flex items-center gap-2">
              Get Started Free <ArrowRight className="w-5 h-5" />
            </Link>
            <button className="glass-card px-10 py-4 text-emerald-800 font-semibold text-lg hover:bg-white/50 transition-colors">
              Request a Demo
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-6 border-t border-emerald-200/30">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2">
            <Rocket className="w-6 h-6 text-emerald-600" />
            <span className="text-xl font-bold text-emerald-900">CoCode</span>
          </div>
          <p className="text-emerald-700/60 text-sm">© 2026 CoCode. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <a href="#" className="text-emerald-700/60 hover:text-emerald-900 transition-colors text-sm">Privacy</a>
            <a href="#" className="text-emerald-700/60 hover:text-emerald-900 transition-colors text-sm">Terms</a>
            <a href="#" className="text-emerald-700/60 hover:text-emerald-900 transition-colors">
              <Github className="w-5 h-5" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
