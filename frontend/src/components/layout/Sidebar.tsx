import { cn } from "@/lib/utils";
import {
  Home,
  Briefcase,
  Wrench,
  FileText,
  BarChart3,
  Settings,
  HelpCircle,
  Brain,
  Code,
  Trophy
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";

const navItems = [
  { icon: Home, path: "/recruiter", label: "Dashboard" },
  { icon: Briefcase, path: "/jobs", label: "Jobs" },
  { icon: Wrench, path: "/resume-shortlisting", label: "Resume Shortlisting" },
  { icon: Brain, path: "/ai-interview", label: "AI Interview" },
  { icon: Code, path: "/dsa-analysis", label: "DSA Analysis" },
  { icon: Trophy, path: "/final-report", label: "Final Report" },
  { icon: BarChart3, path: "/analytics", label: "Analytics" },
];

const bottomItems = [
  { icon: Settings, path: "/settings", label: "Settings" },
  { icon: HelpCircle, path: "/help", label: "Help" },
];

export function Sidebar() {
  const location = useLocation();

  return (
    <aside className="fixed left-0 top-0 h-full w-20 bg-white border-r border-gray-200 flex flex-col items-center py-6 z-50">
      {/* Logo */}
      <div className="sidebar-icon active mb-8">
        <Briefcase className="w-6 h-6 text-sidebar-primary-foreground" />
      </div>

      {/* Main Navigation */}
      <nav className="flex-1 flex flex-col items-center gap-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "sidebar-icon",
                isActive && "active"
              )}
              title={item.label}
            >
              <Icon className={cn(
                "w-5 h-5",
                isActive ? "text-sidebar-primary-foreground" : "text-sidebar-foreground/60"
              )} />
            </Link>
          );
        })}
      </nav>

      {/* Bottom Navigation */}
      <div className="flex flex-col items-center gap-3">
        {bottomItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "sidebar-icon",
                isActive && "active"
              )}
              title={item.label}
            >
              <Icon className={cn(
                "w-5 h-5",
                isActive ? "text-sidebar-primary-foreground" : "text-sidebar-foreground/60"
              )} />
            </Link>
          );
        })}
      </div>
    </aside>
  );
}
