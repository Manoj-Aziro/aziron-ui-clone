import { lazy } from 'react';
import {
  createRoute,
  createRouter,
  createRootRoute,
  redirect,
  Outlet,
  useLocation,
  Navigate,
} from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/router-devtools';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { ErrorBoundary } from 'react-error-boundary';
import { Toaster } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { LoadingScreen } from '@/components/LoadingScreen';

// Root route component
function RootComponent() {
  return (
    <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
      <ErrorBoundary
        fallback={<LoadingScreen message="Something went wrong. Please refresh the page." />}
      >
        <Outlet />
        <Toaster />
        {import.meta.env.DEV && <TanStackRouterDevtools />}
      </ErrorBoundary>
    </GoogleOAuthProvider>
  );
}

// Create root route
const rootRoute = createRootRoute({
  component: RootComponent,
});

// Lazy load page components
const AppLayout = lazy(() =>
  import('@/components/app-layout').then((module) => ({ default: module.AppLayout }))
);
const LoginLayout = lazy(() => import('@/layouts/login-layout'));
const LoginPage = lazy(() => import('@/pages/Login'));
const NotFoundPage = lazy(() => import('@/pages/NotFound'));
const DashboardPage = lazy(() => import('@/pages/Dashboard'));
const AgentsPage = lazy(() => import('@/pages/Agents'));
const CreateAgentPage = lazy(() => import('@/pages/CreateAgent'));
const EditAgentPage = lazy(() => import('@/pages/EditAgent'));
const FlowsPage = lazy(() => import('@/pages/Flows'));
const StoragePage = lazy(() => import('@/pages/Storage'));
const LogsPage = lazy(() => import('@/pages/Logs'));
const EnvironmentalVariablesPage = lazy(() => import('@/pages/EnvironmentalVariables'));
const ConnectorsPage = lazy(() => import('@/pages/Connectors'));
const TemplatesPage = lazy(() => import('@/pages/Templates'));
const UsagePage = lazy(() => import('@/pages/Usage'));
const ResourcesPage = lazy(() => import('@/pages/Resources'));
const KnowledgeHub = lazy(() => import('@/pages/KnowledgeHub/index'));
const KnowHubResources = lazy(() => import('@/pages/KnowledgeHub/resources'));

// Auth guard wrapper component
function RequireAuthGuard() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

// Guest guard wrapper component
function RequireGuestGuard() {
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

// Auth callback redirect component
function AuthCallbackRedirect() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  // Already logged in = skip login page entirely
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Navigate to={`/login${location.search}`} replace />;
}

// Route definitions

// Guest routes layout (login)
const guestLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'guest',
  component: RequireGuestGuard,
});

const loginLayoutRoute = createRoute({
  getParentRoute: () => guestLayoutRoute,
  path: '/login',
  component: LoginLayout,
});

const loginIndexRoute = createRoute({
  getParentRoute: () => loginLayoutRoute,
  path: '',
  component: LoginPage,
});

// Auth callback route
const authCallbackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auth/callback',
  component: AuthCallbackRedirect,
});

// Protected routes layout
const protectedLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'protected',
  component: RequireAuthGuard,
});

const appLayoutRoute = createRoute({
  getParentRoute: () => protectedLayoutRoute,
  id: 'app',
  component: AppLayout,
});

// Root index - redirect to dashboard
const rootIndexRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/',
  component: () => <Navigate to="/dashboard" replace />,
});

// Dashboard routes
const dashboardIndexRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/dashboard',
  component: DashboardPage,
});

const dashboardConversationRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/dashboard/$conversationId',
  component: DashboardPage,
});

// Agent routes
const agentsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/agents',
  component: AgentsPage,
});

const createAgentRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/create-agent',
  component: CreateAgentPage,
});

const editAgentRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/agents/$agentId/edit',
  component: EditAgentPage,
});

// Other routes
const flowsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/flows',
  component: FlowsPage,
});

const storageRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/storage',
  component: StoragePage,
});

const logsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/logs',
  component: LogsPage,
});

const environmentalVariablesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/environmental-variables',
  component: EnvironmentalVariablesPage,
});

const connectorsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/connectors',
  component: ConnectorsPage,
});

const templatesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/templates',
  component: TemplatesPage,
});

const usageRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/usage',
  component: UsagePage,
});

const resourcesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/resources',
  component: ResourcesPage,
});

// Knowledge Hub routes
const knowledgeHubIndexRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/knowledge-hub',
  component: KnowledgeHub,
});

const knowledgeHubResourcesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/knowledge-hub/resources',
  component: KnowHubResources,
});

// 404 route
const notFoundRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '*',
  component: NotFoundPage,
});

// Build route tree
const routeTree = rootRoute.addChildren([
  guestLayoutRoute.addChildren([loginLayoutRoute.addChildren([loginIndexRoute])]),
  authCallbackRoute,
  protectedLayoutRoute.addChildren([
    appLayoutRoute.addChildren([
      rootIndexRoute,
      dashboardIndexRoute,
      dashboardConversationRoute,
      agentsRoute,
      createAgentRoute,
      editAgentRoute,
      flowsRoute,
      storageRoute,
      logsRoute,
      environmentalVariablesRoute,
      connectorsRoute,
      templatesRoute,
      usageRoute,
      resourcesRoute,
      knowledgeHubIndexRoute,
      knowledgeHubResourcesRoute,
      notFoundRoute,
    ]),
  ]),
]);

// Create and export router
export const router = createRouter({
  routeTree,
  defaultPendingComponent: () => <LoadingScreen />,
  defaultErrorComponent: ({ error }) => (
    <LoadingScreen message={`Error: ${error.message}`} />
  ),
});

// Type augmentation for type-safe routing
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
