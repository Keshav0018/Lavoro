import { GlassCard } from "../ui/GlassCard";
import { useState } from "react";
import { Send, Plus, Mic } from "lucide-react";

const aiOrbImage= "/ai_orb.png";

const suggestions = [
  "Do you want to prepare for an upcoming interview?",
  "Would you like to connect with recruiters directly?",
  "Set a reminder for your next interview?",
  "How confident are you about your next interview?",
];

export function AIAssistantCard() {
  const [message, setMessage] = useState("");

  const handleSend = () => {
    if (message.trim()) {
      // Handle sending message
      setMessage("");
    }
  };

  return (
    <GlassCard className="row-span-2 animate-fade-in" style={{ animationDelay: '0.1s' }}>
      <div className="flex flex-col items-center justify-center h-full min-h-[400px] text-center">
        {/* AI Orb Image */}
        <div className="relative mb-8">
          <img 
            src={aiOrbImage}
            alt="AI Assistant" 
            className="w-36 h-36 object-contain animate-float drop-shadow-[0_0_30px_rgba(74,222,128,0.5)]"
          />
        </div>

        {/* Main Question */}
        <h3 className="text-xl font-medium text-card-foreground mb-6">
          What's on your mind today?
        </h3>

        {/* Suggestions */}
        <div className="space-y-3 w-full max-w-xs mb-6">
          {suggestions.map((suggestion, index) => (
            <p 
              key={index} 
              className="text-sm text-muted-foreground/70 hover:text-muted-foreground transition-colors cursor-pointer"
            >
              {suggestion}
            </p>
          ))}
        </div>

        {/* Chat Input Box */}
        <div className="w-full max-w-md px-4">
          <div className="flex items-center gap-3 bg-white rounded-full py-3 px-5 shadow-sm">
            <button className="w-7 h-7 rounded-full border border-gray-300 flex items-center justify-center hover:bg-gray-100 transition-colors flex-shrink-0">
              <Plus className="w-4 h-4 text-gray-500" />
            </button>
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Ask Crewly..."
              className="flex-1 min-w-0 bg-transparent text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none"
            />
            <button className="w-7 h-7 flex items-center justify-center hover:opacity-70 transition-opacity flex-shrink-0">
              <Mic className="w-5 h-5 text-gray-400" />
            </button>
            <button 
              onClick={handleSend}
              className="w-8 h-8 rounded-full bg-emerald-500 hover:bg-emerald-400 flex items-center justify-center transition-colors shadow-md flex-shrink-0"
            >
              <Send className="w-4 h-4 text-white" />
            </button>
          </div>
        </div>
      </div>
    </GlassCard>
  );
}
