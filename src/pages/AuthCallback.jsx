import { useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/hooks/use-auth';
import { ssoLogin } from '@/redux/slices/authSlice';

function AuthCallback() {
  const { isAuthenticated } = useAuth();

  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const hasProcessedRef = useRef(false);

  useEffect(() => {
    // Prevent duplicate execution in React StrictMode
    if (hasProcessedRef.current) {
      return;
    }

    const params = new URLSearchParams(location.search);
    const code = params.get('code');
    const error = params.get('error');
    const errorDescription = params.get('error_description');

    // Handle OAuth errors from Google
    if (error) {
      toast.error(`Authentication failed: ${errorDescription || error}`);
      navigate('/login');
      return;
    }

    // Validate authorization code
    if (!code) {
      toast.error('Authentication failed: No authorization code received');
      navigate('/login');
      return;
    }

    // Mark as processed before dispatching to prevent race conditions
    hasProcessedRef.current = true;

    // Proceed with SSO login
    dispatch(ssoLogin(code));
  }, [dispatch, location.search, navigate]);

  useEffect(() => {
    if (isAuthenticated) {
      setTimeout(() => {
        navigate('/dashboard');
      }, 2000);
    }
  }, [isAuthenticated, navigate]);

  return (
    <div className="h-full p-2 bg-primary">
      <div className="h-full flex items-center justify-center gap-2 bg-[#0B1323] border-[1px] border-[#1C3362] rounded-sm">
        <Spinner className="text-white" variant="circle" />
        <p className="text-center text-white">Authenticating...</p>
      </div>
    </div>
  );
}

export default AuthCallback;
