import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useDispatch } from 'react-redux';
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
import { joinBackendUrl } from '@/lib/backendUrl';

const VS_CODE_REDIRECT_DELAY_MS = 800;
const DASHBOARD_REDIRECT_DELAY_MS = 2000;

function AuthCallback() {
  const { isAuthenticated, token } = useAuth();

  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const hasProcessedRef = useRef(false);
  const hasNotifiedVscodeRef = useRef(false);
  const redirectCandidate = useMemo(
    () => extractRedirectUriFromSearch(location.search),
    [location.search]
  );
  const isVscodeFlow = useMemo(() => isVscodeRedirect(redirectCandidate), [redirectCandidate]);
  const vscodeRedirectUri = useMemo(
    () => (isVscodeFlow ? redirectCandidate : getVscodeCallbackUri()),
    [isVscodeFlow, redirectCandidate]
  );
  const showVscodeSuccess = isAuthenticated && isVscodeFlow;

  useEffect(() => {
    // Prevent duplicate execution in React StrictMode
    if (hasProcessedRef.current) {
      return;
    }

    const params = new window.URLSearchParams(location.search);
    const code = params.get('code');
    const error = params.get('error');
    const errorDescription = params.get('error_description');

    // Handle OAuth provider errors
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

    // Detect app-connection OAuth state (has provider field "p" encoded in base64 part before ".")
    try {
      const state = params.get('state');
      const parts = state?.split('.');
      if (parts?.length === 2) {
        const decoded = JSON.parse(atob(parts[0].replaceAll('-', '+').replaceAll('_', '/')));
        if (decoded?.p) {
          // App-connect flow — hand off to backend which will exchange code + redirect back
          window.location.replace(
            joinBackendUrl(
              `/api/v1/app-connections/${decoded.p}/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`
            )
          );
          return;
        }
      }
    } catch {
      // Not an app-connect state; fall through to SSO login
    }

    // Mark as processed before dispatching to prevent race conditions
    hasProcessedRef.current = true;

    // Proceed with SSO login
    dispatch(ssoLogin(code));
  }, [dispatch, isAuthenticated, location.search, navigate]);

  useEffect(() => {
    if (isAuthenticated) {
      if (isVscodeFlow) {
        if (!token || hasNotifiedVscodeRef.current) {
          return;
        }

        hasNotifiedVscodeRef.current = true;

        const targetUri = buildVscodeCallbackUrl(vscodeRedirectUri, token);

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

    window.location.href = buildVscodeCallbackUrl(vscodeRedirectUri, token);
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
