import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, Outlet, useLocation } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { ErrorBoundary } from 'react-error-boundary';
import { Toaster } from 'sonner';

import { useAuth } from '@/hooks/use-auth';

const AppLayout = lazy(() =>
  import('@/components/app-layout').then((module) => ({ default: module.AppLayout }))
);
const LoginLayout = lazy(() => import('@/layouts/login-layout'));
const LoginPage = lazy(() => import('@/pages/Login'));
const AuthCallbackPage = lazy(() => import('@/pages/AuthCallback'));
const NotFoundPage = lazy(() => import('@/pages/NotFound'));
const AgentsPage = lazy(() => import('@/pages/Agents'));
const FlowsPage = lazy(() => import('@/pages/Flows'));
const StoragePage = lazy(() => import('@/pages/Storage'));
const LogsPage = lazy(() => import('@/pages/Logs'));
const EnvironmentalVariablesPage = lazy(() => import('@/pages/EnvironmentalVariables'));
const ConnectorsPage = lazy(() => import('@/pages/Connectors'));
const TemplatesPage = lazy(() => import('@/pages/Templates'));
const UsagePage = lazy(() => import('@/pages/Usage'));
const ResourcesPage = lazy(() => import('@/pages/Resources'));

function RequireAuth() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

function RequireGuest() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (isAuthenticated) {
    const from =
      location.state?.from?.pathname && location.state.from.pathname !== '/login'
        ? location.state.from.pathname
        : '/';

    return <Navigate to={from} replace />;
  }

  return <Outlet />;
}

function App() {
  return (
    <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
      <ErrorBoundary
        fallback={
          <div className="flex min-h-screen items-center justify-center text-muted-foreground">
            Something went wrong. Please refresh the page.
          </div>
        }
      >
        <BrowserRouter>
          <Suspense
            fallback={
              <div className="flex min-h-screen items-center justify-center text-muted-foreground">
                Loading…
              </div>
            }
          >
            <Routes>
              <Route element={<RequireGuest />}>
                <Route path="/login" element={<LoginLayout />}>
                  <Route index element={<LoginPage />} />
                </Route>
              </Route>

              <Route path="/auth/callback" element={<AuthCallbackPage />} />

              <Route element={<RequireAuth />}>
                <Route path="/" element={<AppLayout />}>
                  <Route index element={<Navigate to="/agents" replace />} />
                  <Route path="agents" element={<AgentsPage />} />
                  <Route path="flows" element={<FlowsPage />} />
                  <Route path="storage" element={<StoragePage />} />
                  <Route path="logs" element={<LogsPage />} />
                  <Route path="environmental-variables" element={<EnvironmentalVariablesPage />} />
                  <Route path="connectors" element={<ConnectorsPage />} />
                  <Route path="templates" element={<TemplatesPage />} />
                  <Route path="usage" element={<UsagePage />} />
                  <Route path="resources" element={<ResourcesPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
        <Toaster />
      </ErrorBoundary>
    </GoogleOAuthProvider>
  );
}

export default App;
