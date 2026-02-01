import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

interface AuthState {
  isAuthenticated: boolean;
  isRecruiter: boolean;
  token: string | null;
  role: string | null;
}

export const useAuth = (requireAuth: boolean = true, requireRecruiter: boolean = true) => {
  const navigate = useNavigate();
  const [authState, setAuthState] = useState<AuthState>({
    isAuthenticated: false,
    isRecruiter: false,
    token: null,
    role: null,
  });

  useEffect(() => {
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('role');

    const isAuthenticated = !!token;
    const isRecruiter = role === 'recruiter';

    setAuthState({
      isAuthenticated,
      isRecruiter,
      token,
      role,
    });

    // Redirect if authentication is required but not met
    if (requireAuth && !isAuthenticated) {
      navigate('/landing');
    } else if (requireRecruiter && !isRecruiter) {
      navigate('/landing');
    }
  }, [navigate, requireAuth, requireRecruiter]);

  return authState;
};

export const logout = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('role');
};
