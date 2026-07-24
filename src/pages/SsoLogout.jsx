import { useEffect, useMemo, useRef } from 'react';

import { Spinner } from '@/components/ui/spinner';
import { useAuthActions } from '@/hooks/use-auth';
import { isAllowedExternalRedirect } from '@/utils/oauth';

export default function SsoLogout() {
  const { logout } = useAuthActions();
  const hasProcessedRef = useRef(false);

  const redirect = useMemo(
    () => new globalThis.URLSearchParams(globalThis.location.search).get('redirect') || '',
    []
  );
  const allowed = isAllowedExternalRedirect(redirect);

  useEffect(() => {
    if (!allowed || hasProcessedRef.current) return;

    hasProcessedRef.current = true;
    logout();
    globalThis.location.replace(redirect);
  }, [allowed, logout, redirect]);

  return (
    <div className="h-full p-2">
      <div className="h-full flex items-center justify-center gap-2 rounded-sm p-4">
        {allowed === false ? (
          <div className="text-center text-foreground">
            <div className="text-lg font-semibold">Sign-out request not allowed</div>
            <p className="text-sm text-muted-foreground mt-2">
              The requested redirect is not an approved Aziron application.
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 text-foreground">
            <Spinner variant="circle" />
            <p>Signing you out...</p>
          </div>
        )}
      </div>
    </div>
  );
}
