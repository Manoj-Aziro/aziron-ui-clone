import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/hooks/use-auth';
import { buildExternalCallbackUrl, isAllowedExternalRedirect } from '@/utils/oauth';
import { storePendingPostAuthTarget } from '@/utils/postAuthRedirect';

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
      return;
    }

    storePendingPostAuthTarget(`${globalThis.location.pathname}${globalThis.location.search}`);
    navigate('/login', { replace: true });
  }, [allowed, isAuthenticated, navigate, redirect, token]);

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
            <p>Connecting your Aziron account...</p>
          </div>
        )}
      </div>
    </div>
  );
}
