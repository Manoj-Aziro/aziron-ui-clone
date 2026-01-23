import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/hooks/use-auth';
import { ssoLogin } from '@/redux/slices/authSlice';
import {
  buildVscodeCallbackUrl,
  extractRedirectUriFromSearch,
  getVscodeCallbackUri,
  isVscodeRedirect,
} from '@/utils/oauth';

const VS_CODE_REDIRECT_DELAY_MS = 800;
const DASHBOARD_REDIRECT_DELAY_MS = 2000;

function AuthCallback() {
  const { isAuthenticated, token } = useAuth();
  const user = useSelector((state) => state.auth.user);

  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const hasProcessedRef = useRef(false);
  const hasNotifiedVscodeRef = useRef(false);
  const [isVscodeFlow, setIsVscodeFlow] = useState(false);
  const [vscodeRedirectUri, setVscodeRedirectUri] = useState(() => getVscodeCallbackUri());
  const [showVscodeSuccess, setShowVscodeSuccess] = useState(false);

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

    // If we're already authenticated (e.g. returning user), treat as success
    if (!code && isAuthenticated) {
      hasProcessedRef.current = true;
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
  }, [dispatch, isAuthenticated, location.search, navigate]);

  useEffect(() => {
    const candidate = extractRedirectUriFromSearch(location.search);
    if (isVscodeRedirect(candidate)) {
      setIsVscodeFlow(true);
      setVscodeRedirectUri(candidate);
    } else {
      setIsVscodeFlow(false);
      setVscodeRedirectUri(getVscodeCallbackUri());
    }
  }, [location.search]);

  useEffect(() => {
    if (isAuthenticated) {
      if (isVscodeFlow) {
        setShowVscodeSuccess(true);

        if (!token || hasNotifiedVscodeRef.current) {
          return;
        }

        hasNotifiedVscodeRef.current = true;

        // Get userName from user object (first_name + last_name)
        let userName = '';
        if (user && user.first_name && user.last_name) {
          userName = `${user.first_name} ${user.last_name}`;
        }
        const targetUri = buildVscodeCallbackUrl(vscodeRedirectUri, token, userName);

        const timeoutId = window.setTimeout(() => {
          window.location.href = targetUri;
        }, VS_CODE_REDIRECT_DELAY_MS);

        return () => window.clearTimeout(timeoutId);
      }

      const timeoutId = window.setTimeout(() => {
        navigate('/dashboard');
      }, DASHBOARD_REDIRECT_DELAY_MS);

      return () => window.clearTimeout(timeoutId);
    }
  }, [isAuthenticated, isVscodeFlow, navigate, token, vscodeRedirectUri]);

  const handleOpenVscode = useCallback(() => {
    if (!token) {
      return;
    }

    // Get userName from user object (first_name + last_name)
    let userName = '';
    if (user && user.first_name && user.last_name) {
      userName = `${user.first_name} ${user.last_name}`;
    }
    window.location.href = buildVscodeCallbackUrl(vscodeRedirectUri, token, userName);
  }, [token, vscodeRedirectUri]);

  const content = useMemo(() => {
    if (isVscodeFlow) {
      if (showVscodeSuccess) {
        return (
          <div className="flex flex-col items-center gap-5">
            <div className="text-lg font-semibold text-white">Signed in to FusionX</div>
            <p className="text-sm text-white/80 text-center">
              You can return to VS Code. If nothing happens automatically, click the button below.
            </p>
            <button
              type="button"
              onClick={handleOpenVscode}
              className="px-4 py-2 rounded bg-[#1F3B6F] text-white hover:bg-[#23447f]"
            >
              Open VS Code
            </button>
          </div>
        );
      }

      return (
        <div className="flex flex-col items-center gap-2">
          <Spinner className="text-white" variant="circle" />
          <p className="text-center text-white">Finishing sign-in...</p>
        </div>
      );
    }

    return (
      <>
        <Spinner className="text-white" variant="circle" />
        <p className="text-center text-white">Authenticating...</p>
      </>
    );
  }, [handleOpenVscode, isVscodeFlow, showVscodeSuccess]);

  return (
    <div className="h-full p-2">
      <div className="h-full flex items-center justify-center gap-2 bg-[#0B1323] border-[1px] border-[#1C3362] rounded-sm">
        {content}
      </div>
    </div>
  );
}

export default AuthCallback;
