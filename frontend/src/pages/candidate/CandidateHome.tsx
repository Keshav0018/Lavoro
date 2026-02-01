import { useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { Rocket, Briefcase, User, LogOut, ChevronDown } from "lucide-react";
import ApplyTab from "./tabs/ApplyTab";
import MeTab from "./tabs/MeTab";

type Tab = "apply" | "me";

// Mock user data (replace with actual auth context later)
const mockUser = {
  name: "Keshav Chandak",
  email: "keshav@example.com",
  initials: "KC",
};

export default function CandidateHome() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const activeTab = (searchParams.get("tab") as Tab) || "apply";
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const setActiveTab = (tab: Tab) => {
    setSearchParams({ tab });
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    navigate("/landing");
  };

  return (
    <div className="min-h-screen bg-gradient-main">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-black/20 backdrop-blur-xl border-b border-white/20">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/candidate" className="flex items-center gap-2">
            <Rocket className="w-8 h-8 text-emerald-400" />
            <span className="text-2xl font-bold text-white">CoCode</span>
          </Link>
          
          {/* Navigation Tabs */}
          <nav className="flex items-center gap-2 bg-white/10 backdrop-blur-md rounded-full p-1">
            <button
              onClick={() => setActiveTab("apply")}
              className={`flex items-center gap-2 px-5 py-2 rounded-full font-medium transition-all ${
                activeTab === "apply"
                  ? "bg-white text-emerald-700 shadow-sm"
                  : "text-white/80 hover:text-white"
              }`}
            >
              <Briefcase className="w-4 h-4" />
              Apply
            </button>
            <button
              onClick={() => setActiveTab("me")}
              className={`flex items-center gap-2 px-5 py-2 rounded-full font-medium transition-all ${
                activeTab === "me"
                  ? "bg-white text-emerald-700 shadow-sm"
                  : "text-white/80 hover:text-white"
              }`}
            >
              <User className="w-4 h-4" />
              Me
            </button>
          </nav>

          {/* User Info & Menu */}
          <div className="relative">
            <button
              onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
              className="flex items-center gap-3 bg-white/10 hover:bg-white/20 backdrop-blur-md rounded-full pl-2 pr-4 py-2 transition-all"
            >
              <div className="w-8 h-8 bg-emerald-500 rounded-full flex items-center justify-center text-white font-semibold text-sm">
                {mockUser.initials}
              </div>
              <span className="text-white font-medium hidden sm:block">{mockUser.name}</span>
              <ChevronDown className={`w-4 h-4 text-white/70 transition-transform ${isUserMenuOpen ? "rotate-180" : ""}`} />
            </button>

            {/* Dropdown Menu */}
            {isUserMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-64 glass-card p-2 shadow-xl border border-white/20">
                <div className="px-4 py-3 border-b border-emerald-100/30">
                  <p className="font-semibold text-card-foreground">{mockUser.name}</p>
                  <p className="text-sm text-muted-foreground">{mockUser.email}</p>
                </div>
                <div className="py-1">
                  <button
                    onClick={() => {
                      setActiveTab("me");
                      setIsUserMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2 text-card-foreground hover:bg-emerald-50 rounded-lg transition-colors"
                  >
                    <User className="w-4 h-4" />
                    My Profile
                  </button>
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    Logout
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="pt-24 pb-12 px-6">
        <div className="max-w-5xl mx-auto">
          {activeTab === "apply" && <ApplyTab />}
          {activeTab === "me" && <MeTab />}
        </div>
      </main>
    </div>
  );
}
