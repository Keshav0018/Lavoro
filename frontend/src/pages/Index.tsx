import { useAuth } from "@/hooks/useAuth";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatsOverview } from "@/components/dashboard/StatsOverview";
import { JobAnalysisCard, SourceBreakdownCard } from "@/components/dashboard/JobAnalysisCard";
import { HiringFunnelCard } from "@/components/dashboard/HiringFunnelCard";
import { ApplicationRequestCard } from "@/components/dashboard/ApplicationRequestCard";
import { UpcomingInterviewsCard } from "@/components/dashboard/UpcomingInterviewsCard";
import { OpenPositionsCard } from "@/components/dashboard/OpenPositionsCard";

const Index = () => {
  // Protect this page - require authentication and recruiter role
  useAuth(true, true);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Stats Row */}
        <StatsOverview />

        {/* Charts Row */}
        <div className="grid grid-cols-3 gap-6">
          <JobAnalysisCard />
          <SourceBreakdownCard />
          <HiringFunnelCard />
        </div>

        {/* Content Row */}
        <div className="grid grid-cols-2 gap-6">
          <ApplicationRequestCard />
          <OpenPositionsCard />
        </div>

        {/* Interviews Row */}
        <UpcomingInterviewsCard />
      </div>
    </DashboardLayout>
  );
};

export default Index;
