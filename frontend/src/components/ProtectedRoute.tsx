import { Navigate, useLocation } from "react-router-dom";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: ("recruiter" | "candidate")[];
}

export default function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const location = useLocation();
  const token = localStorage.getItem("token");
  const role = localStorage.getItem("role") as "recruiter" | "candidate" | null;

  // Not logged in - redirect to landing
  if (!token) {
    return <Navigate to="/" replace state={{ from: location }} />;
  }

  // If specific roles are required, check if user has the right role
  if (allowedRoles && allowedRoles.length > 0) {
    if (!role || !allowedRoles.includes(role)) {
      // Redirect to the appropriate dashboard based on role
      if (role === "candidate") {
        return <Navigate to="/candidate" replace />;
      } else if (role === "recruiter") {
        return <Navigate to="/recruiter" replace />;
      } else {
        // Unknown role, redirect to landing
        return <Navigate to="/" replace />;
      }
    }
  }

  return <>{children}</>;
}
