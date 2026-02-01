import { cn } from "@/lib/utils";
import { ReactNode } from "react";

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  hover?: boolean;
  style?: React.CSSProperties;
  onClick?: () => void;
}

export function GlassCard({ children, className, hover = false, style, onClick }: GlassCardProps) {
  return (
    <div 
      className={cn(
        hover ? "glass-card-hover" : "glass-card",
        "p-6",
        className
      )}
      style={style}
      onClick={onClick}
    >
      {children}
    </div>
  );
}
