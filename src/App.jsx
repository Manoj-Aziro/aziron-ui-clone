import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, Outlet, useLocation } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { ErrorBoundary } from 'react-error-boundary';
import { Toaster } from 'sonner';

import { useAuth } from '@/hooks/use-auth';
import { LoadingScreen } from '@/components/LoadingScreen';
import { SentryTestButton } from '@/components/SentryTestButton';

const AppLayout = lazy(() =>
  import('@/components/app-layout').then((module) => ({ default: module.AppLayout }))
);
const LoginLayout = lazy(() => import('@/layouts/login-layout'));
const LoginPage = lazy(() => import('@/pages/Login'));
const NotFoundPage = lazy(() => import('@/pages/NotFound'));
const DashboardPage = lazy(() => import('@/pages/Dashboard'));
const AgentsPage = lazy(() => import('@/pages/Agents'));
const CreateAgentPage = lazy(() => import('@/components/agent/CreateAgent'));
const EditAgentPage = lazy(() => import('@/components/agent/EditAgent'));
const FlowsPage = lazy(() => import('@/pages/Flows'));
const StoragePage = lazy(() => import('@/pages/Storage'));
const LogsPage = lazy(() => import('@/pages/Logs'));
const VaultsPage = lazy(() => import('@/pages/Vaults'));
const ConnectorsPage = lazy(() => import('@/pages/Connectors'));
const TemplatesPage = lazy(() => import('@/pages/Templates'));
const UsagePage = lazy(() => import('@/pages/Usage'));
const ResourcesPage = lazy(() => import('@/pages/Resources'));
const KnowledgeHub = lazy(() => import('@/pages/KnowledgeHub/Index'));
const KnowHubResources = lazy(() => import('@/pages/KnowledgeHub/Resources'));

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

  // Decode from state like Login page
  const params = new URLSearchParams(location.search);
  const stateParam = params.get('state');
  let isVscodeFlow = false;

  if (stateParam) {
    try {
      const decoded = JSON.parse(window.atob(stateParam));
      isVscodeFlow = decoded.vscode === true;
    } catch (e) {
      // Ignore malformed state param
    }
  }

  if (isVscodeFlow) {
    // Always allow showing login page
    return <Outlet />;
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function AuthCallbackRedirect() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  // Already logged in = skip login page entirely
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Navigate to={`/login${location.search}`} replace />;
}

function App() {
  return (
    <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
      <ErrorBoundary
        fallback={<LoadingScreen message="Something went wrong. Please refresh the page." />}
      >
        <BrowserRouter
          future={{
            v7_startTransition: true,
            v7_relativeSplatPath: true,
          }}
        >
          <Suspense fallback={<LoadingScreen />}>
            <Routes>
              <Route element={<RequireGuest />}>
                <Route path="/login" element={<LoginLayout />}>
                  <Route index element={<LoginPage />} />
                </Route>
              </Route>

              <Route path="/auth/callback" element={<AuthCallbackRedirect />} />

              <Route element={<RequireAuth />}>
                <Route path="/" element={<AppLayout />}>
                  <Route index element={<Navigate to="/dashboard" replace />} />
                  <Route path="dashboard">
                    <Route index element={<DashboardPage />} />
                    <Route path=":conversationId" element={<DashboardPage />} />
                  </Route>
                  <Route path="agents" element={<AgentsPage />} />
                  <Route path="create-agent" element={<CreateAgentPage />} />
                  <Route path="agents/:agentId/edit" element={<EditAgentPage />} />
                  <Route path="flows" element={<FlowsPage />} />
                  <Route path="storage" element={<StoragePage />} />
                  <Route path="logs" element={<LogsPage />} />
                  <Route path="vaults" element={<VaultsPage />} />
                  <Route path="connectors" element={<ConnectorsPage />} />
                  <Route path="templates" element={<TemplatesPage />} />
                  <Route path="usage" element={<UsagePage />} />
                  <Route path="resources" element={<ResourcesPage />} />
                  <Route path="knowledge-hub">
                    <Route index element={<KnowledgeHub />} />
                    <Route path="resources" element={<KnowHubResources />} />
                  </Route>
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
        <Toaster />
        <SentryTestButton />
      </ErrorBoundary>
    </GoogleOAuthProvider>
  );
}

export default App;
