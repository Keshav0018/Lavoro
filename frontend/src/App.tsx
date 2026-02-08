import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import Jobs from "./pages/Jobs";
import ResumeShortlisting from "./pages/ResumeShortlisting";
import AIInterview from "./pages/AIInterview";
import DSAAnalysis from "./pages/DSAAnalysis";
import FinalReport from "./pages/FinalReport";
import Landing from "./pages/Landing";
import Signup from "./pages/Signup";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import Apply from "./pages/candidate/Apply";
import Me from "./pages/candidate/Me";
import CandidateHome from "./pages/candidate/CandidateHome";
import MapProjects from "./pages/candidate/MapProjects";
import CandidateInterview from "./pages/candidate/CandidateInterview";
import CodingRound from "./pages/candidate/CodingRound";
import ProtectedRoute from "./components/ProtectedRoute";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<Landing />} />
          <Route path="/landing" element={<Landing />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/login" element={<Login />} />

          {/* Recruiter Protected Routes */}
          <Route path="/recruiter" element={
            <ProtectedRoute allowedRoles={["recruiter"]}>
              <Index />
            </ProtectedRoute>
          } />
          <Route path="/jobs" element={
            <ProtectedRoute allowedRoles={["recruiter"]}>
              <Jobs />
            </ProtectedRoute>
          } />
          <Route path="/resume-shortlisting" element={
            <ProtectedRoute allowedRoles={["recruiter"]}>
              <ResumeShortlisting />
            </ProtectedRoute>
          } />
          <Route path="/ai-interview" element={
            <ProtectedRoute allowedRoles={["recruiter"]}>
              <AIInterview />
            </ProtectedRoute>
          } />
          <Route path="/dsa-analysis" element={
            <ProtectedRoute allowedRoles={["recruiter"]}>
              <DSAAnalysis />
            </ProtectedRoute>
          } />
          <Route path="/final-report" element={
            <ProtectedRoute allowedRoles={["recruiter"]}>
              <FinalReport />
            </ProtectedRoute>
          } />

          {/* Candidate Protected Routes */}
          <Route path="/candidate" element={
            <ProtectedRoute allowedRoles={["candidate"]}>
              <CandidateHome />
            </ProtectedRoute>
          } />
          <Route path="/apply/:jobId" element={
            <ProtectedRoute allowedRoles={["candidate"]}>
              <Apply />
            </ProtectedRoute>
          } />
          <Route path="/me" element={
            <ProtectedRoute allowedRoles={["candidate"]}>
              <Me />
            </ProtectedRoute>
          } />
          <Route path="/candidate/map-projects" element={
            <ProtectedRoute allowedRoles={["candidate"]}>
              <MapProjects />
            </ProtectedRoute>
          } />
          <Route path="/candidate/interview/:jobId" element={
            <ProtectedRoute allowedRoles={["candidate"]}>
              <CandidateInterview />
            </ProtectedRoute>
          } />
          <Route path="/candidate/coding-round/:jobId" element={
            <ProtectedRoute allowedRoles={["candidate"]}>
              <CodingRound />
            </ProtectedRoute>
          } />

          {/* Catch-all */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
