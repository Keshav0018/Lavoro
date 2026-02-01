import { useAuth } from "@/hooks/useAuth";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { JobAnalysisCard } from "@/components/dashboard/JobAnalysisCard";
import { AIAssistantCard } from "@/components/dashboard/AIAssistantCard";
import { ApplicationRequestCard } from "@/components/dashboard/ApplicationRequestCard";
import { UpcomingInterviewsCard } from "@/components/dashboard/UpcomingInterviewsCard";

const Index = () => {
  // Protect this page - require authentication and recruiter role
  useAuth(true, true);

  return (
    <DashboardLayout>
      <div className="grid grid-cols-3 gap-6">
        {/* Top Row */}
        <JobAnalysisCard />
        <AIAssistantCard />
        
        {/* Bottom Row */}
        <ApplicationRequestCard />
        <UpcomingInterviewsCard />
      </div>
    </DashboardLayout>
  );
};

export default Index;
