import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/hooks/use-auth';
import { isAllowedExternalRedirect, buildExternalCallbackUrl } from '@/utils/oauth';
import { storePendingPostAuthTarget } from '@/utils/postAuthRedirect';

// Cross-app SSO bridge. An allowlisted Aziron app (e.g. Visitor Management)
// sends the user to /sso/handoff?redirect=<its callback>. If the user is already
// signed in to Aziron we hand the token back to that app; otherwise we send them
// to the Aziron login (they retry from the app once signed in). A token is ONLY
// returned to origins on the VITE_EXTERNAL_REDIRECT_ALLOWLIST — never elsewhere.
//
// This route is intentionally isolated from the OAuth provider callback flow
// (Login.jsx / AuthCallback.jsx) so it cannot affect platform sign-in.
export default function SsoHandoff() {
  const navigate = useNavigate();
  const { isAuthenticated, token } = useAuth();

  const redirect = useMemo(
    () => new globalThis.URLSearchParams(globalThis.location.search).get('redirect') || '',
    []
  );
  const allowed = isAllowedExternalRedirect(redirect);

  useEffect(() => {
    if (!allowed) return;
    if (isAuthenticated && token) {
      globalThis.location.replace(buildExternalCallbackUrl(redirect, token));
    } else {
      // Not signed in yet — go to the normal Aziron login, but REMEMBER where we
      // were headed. Without this the pending handoff was dropped: the user
      // authenticated, landed on the Aziron dashboard, and the requesting app
      // never received its token (it looked as though sign-in had simply gone to
      // the wrong place).
      //
      // Login consumes this target on success and returns here, now
      // authenticated, so the branch above releases the token. The stored target
      // is re-validated against the external allowlist on the way out, so this
      // can only ever resume a handoff that was already permitted.
      storePendingPostAuthTarget(
        `${globalThis.location.pathname}${globalThis.location.search}`
      );
      navigate('/login', { replace: true });
    }
  }, [allowed, isAuthenticated, token, redirect, navigate]);

  return (
    <div className="h-full p-2">
      <div className="h-full flex items-center justify-center gap-2 rounded-sm p-4">
        {allowed === false ? (
          <div className="text-center text-foreground">
            <div className="text-lg font-semibold">Sign-in request not allowed</div>
            <p className="text-sm text-muted-foreground mt-2">
              The requested redirect is not an approved Aziron application.
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 text-foreground">
            <Spinner variant="circle" />
            <p>Connecting your Aziron account…</p>
          </div>
        )}
      </div>
    </div>
  );
}
