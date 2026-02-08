import { Sidebar } from "./Sidebar";
import { Search, Share2, Bell } from "lucide-react";
import { useState, useEffect } from "react";

interface DashboardLayoutProps {
  children: React.ReactNode;
  userName?: string;
  customHeader?: React.ReactNode;
  hideDefaultHeader?: boolean;
}

export function DashboardLayout({ children, userName, customHeader, hideDefaultHeader = false }: DashboardLayoutProps) {
  // Get user name from localStorage if not provided as prop
  const [displayName, setDisplayName] = useState<string>("there");

  useEffect(() => {
    if (userName) {
      setDisplayName(userName);
    } else {
      const storedName = localStorage.getItem('userName');
      if (storedName && storedName.trim()) {
        // Capitalize first letter of each word
        const formattedName = storedName
          .split(' ')
          .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
          .join(' ');
        setDisplayName(formattedName);
      }
    }
  }, [userName]);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 17) return "Good Afternoon";
    return "Good Evening";
  };

  return (
    <div className="min-h-screen bg-gradient-main">
      <Sidebar />
      <main className="ml-20 min-h-screen relative z-10 p-6">
        {/* Custom Header or Default Header */}
        {customHeader ? (
          <div className="mb-6">{customHeader}</div>
        ) : !hideDefaultHeader && (
          <div className="flex items-center justify-between mb-6">
            {/* Greeting */}
            <h1 className="text-2xl font-semibold text-gray-900">
              {getGreeting()}, {displayName}
            </h1>

            {/* Search Bar */}
            <div className="flex-1 max-w-md mx-8">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search here..."
                  className="w-full bg-white border border-gray-200 rounded-full py-2.5 pl-11 pr-4 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 transition-all"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3">
              <button className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors">
                <Share2 className="w-4 h-4 text-gray-600" />
              </button>
              <button className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors">
                <Bell className="w-4 h-4 text-gray-600" />
              </button>
              <button className="btn-glow text-sm text-white">
                Add new
              </button>
            </div>
          </div>
        )}

        {/* Page Content */}
        {children}
      </main>
    </div>
  );
}
