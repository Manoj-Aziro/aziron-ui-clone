import { lazy, Suspense, useMemo, useState } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import PropTypes from 'prop-types';

import {
  isAdminUser,
  isArAdmin,
  isFinanceUser,
  isInterviewAdminUser,
  isPulseUser,
  isStakeholdersUser,
  useAuth,
  useAuthActions,
} from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { getValidAccessToken } from '@/lib/apiClient';
import { getBackendBaseUrl } from '@/lib/backendUrl';

const CONTRACT_VERSION = '1.0.0';
const InvoiceRemoteApp = lazy(() => import('aziron_invoice/InvoiceApp'));

function InvoiceRemoteLoading() {
  return (
    <div className="flex min-h-64 items-center justify-center px-4 py-10 text-sm text-muted-foreground">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
      Loading invoice workspace...
    </div>
  );
}

function InvoiceRemoteErrorFallback({ error, onRetry }) {
  return (
    <div className="flex min-h-64 items-center justify-center px-4 py-10">
      <div className="w-full max-w-xl rounded-lg border border-destructive/25 bg-background p-6 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">Invoice workspace unavailable</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The invoice remote could not be loaded. Check that the local invoice app is running, then
          try again.
        </p>
        {error?.message ? (
          <p className="mt-3 break-words rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
            {error.message}
          </p>
        ) : null}
        <Button className="mt-5" type="button" variant="outline" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry
        </Button>
      </div>
    </div>
  );
}

InvoiceRemoteErrorFallback.propTypes = {
  error: PropTypes.shape({
    message: PropTypes.string,
  }),
  onRetry: PropTypes.func.isRequired,
};

function createPermissionContract(user) {
  return {
    isAdminUser: (candidate = user) => isAdminUser(candidate),
    isArAdmin: (candidate = user) => isArAdmin(candidate),
    isFinanceUser: (candidate = user) => isFinanceUser(candidate),
    isStakeholdersUser: (candidate = user) => isStakeholdersUser(candidate),
    isInterviewAdminUser: (candidate = user) => isInterviewAdminUser(candidate),
    isPulseUser: (candidate = user) => isPulseUser(candidate),
  };
}

export default function InvoiceRemoteBoundary() {
  const auth = useAuth();
  const { logout } = useAuthActions();
  const { i18n } = useTranslation();
  const [retryKey, setRetryKey] = useState(0);
  const user = auth?.user ?? null;
  const language = i18n.resolvedLanguage || i18n.language;

  const contract = useMemo(
    () => ({
      version: CONTRACT_VERSION,
      user,
      auth: {
        user,
        getUser: () => user,
        getAccessToken: getValidAccessToken,
        getValidAccessToken,
        logout,
      },
      backend: {
        getBaseUrl: getBackendBaseUrl,
        getBackendBaseUrl,
      },
      permissions: createPermissionContract(user),
      i18n: {
        instance: i18n,
        language,
      },
    }),
    [i18n, language, logout, user]
  );

  const retry = () => {
    setRetryKey((currentKey) => currentKey + 1);
  };

  return (
    <ErrorBoundary
      fallbackRender={({ error }) => <InvoiceRemoteErrorFallback error={error} onRetry={retry} />}
      resetKeys={[retryKey]}
    >
      <Suspense fallback={<InvoiceRemoteLoading />}>
        <InvoiceRemoteApp key={retryKey} contract={contract} />
      </Suspense>
    </ErrorBoundary>
  );
}
