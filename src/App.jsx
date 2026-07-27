import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  BrowserRouter,
  HashRouter,
  Navigate,
  Route,
  Routes,
  Outlet,
  useLocation,
} from 'react-router-dom';
import { ErrorBoundary } from 'react-error-boundary';
import { Toaster } from 'sonner';

import {
  useAuth,
  isAdminUser,
  isArAdmin,
  isFinanceUser,
  isStakeholdersUser,
  isInterviewAdminUser,
  isSignalAdmin,
  isSignalUser,
} from '@/hooks/use-auth';
import { LoadingScreen } from '@/components/LoadingScreen';
import { PwaInstallPrompt } from '@/components/PwaInstallPrompt';
import { recoverFromChunkLoadError } from '@/utils/chunkLoadRecovery';
import { recordPageLoad, recordPageView } from '@/lib/rumClient';
import { ENV_VALUE, DISABLE_FEATURES, ROOT_PAGES } from '@/constants';
import {
  extractRedirectUriFromSearch,
  hasPendingEditorAuthRequest,
  isEditorAuthRequest,
  isVscodeOAuthState,
} from '@/utils/oauth';
import { clearPendingPostAuthTarget, peekPendingPostAuthTarget } from '@/utils/postAuthRedirect';
import { buildVisitorAppCallbackUrl } from '@/utils/visitorAppRedirect';
import InsuranceLayout from './components/insurance/common/InsuranceLayout';
import { INSURANCE_PAGES } from './components/insurance/common/constants';

const AppLayout = lazy(() =>
  import('@/components/app-layout').then((module) => ({ default: module.AppLayout }))
);
const LoginLayout = lazy(() => import('@/layouts/login-layout'));
const LoginPage = lazy(() => import('@/pages/Login'));
const SsoHandoffPage = lazy(() => import('@/pages/SsoHandoff'));
const SsoLogoutPage = lazy(() => import('@/pages/SsoLogout'));
const NotFoundPage = lazy(() => import('@/pages/NotFound'));
const DashboardPage = lazy(() => import('@/pages/Dashboard'));
const AgentsPage = lazy(() => import('@/pages/Agents'));
const CreateAgentPage = lazy(() => import('@/components/agent/CreateAgent'));
const EditAgentPage = lazy(() => import('@/components/agent/EditAgent'));
const FlowsPage = lazy(() => import('@/pages/Flows'));
const FlowCreatePage = lazy(() => import('@/pages/FlowCreate'));
const FlowEditPage = lazy(() => import('@/pages/FlowEdit'));
const SkillsPage = lazy(() => import('@/pages/Skills'));
const SkillEditorPage = lazy(() => import('@/pages/SkillEditor'));
const LogsPage = lazy(() => import('@/pages/Logs'));
const VaultsPage = lazy(() => import('@/pages/Vaults'));
const ConnectorsPage = lazy(() => import('@/pages/Connectors'));
const TemplatesPage = lazy(() => import('@/pages/Templates'));
const UsagePage = lazy(() => import('@/pages/Usage'));
const ResourcesPage = lazy(() => import('@/pages/Resources'));
const SettingsPage = lazy(() => import('@/pages/Settings'));
const KnowledgeHub = lazy(() => import('@/pages/KnowledgeHub'));
const WorkspacePage = lazy(() => import('@/pages/Workspace'));
const NotebooksPage = lazy(() => import('@/pages/Notebooks'));
const ModelsPage = lazy(() => import('@/pages/Models'));
const ProfileLayout = lazy(() => import('@/components/profile/ProfileLayout'));
const ProfileOverviewPage = lazy(() => import('@/pages/ProfileOverview'));
const ProfileInsurancePage = lazy(() => import('@/pages/ProfileInsurance'));
const ProfileInsuranceOverviewPage = lazy(() => import('@/pages/ProfileInsuranceOverview'));
const ProfileInsuranceEnrollmentPage = lazy(() => import('@/pages/ProfileInsuranceEnrollment'));
const ProfileInsuranceSubmittedPage = lazy(() => import('@/pages/ProfileInsuranceSubmitted'));
const MarketplacePage = lazy(() => import('@/pages/Marketplace'));
const PulseFixConfirmPage = lazy(() => import('@/pages/PulseFixConfirm'));
const PulseLayout = lazy(() => import('@/pages/Pulse/PulseLayout'));
const PulseDashboardPage = lazy(() => import('@/pages/Pulse/PulseDashboard'));
const PulseOverviewDraftPage = lazy(() => import('@/pages/Pulse/PulseOverviewDraft'));
const PulsePrReviewOverviewPage = lazy(() => import('@/pages/Pulse/PulsePrReviewOverview'));
const PulseSessionDetailPage = lazy(() => import('@/pages/Pulse/PulseSessionDetail'));
const PulseTicketsPage = lazy(() => import('@/pages/Pulse/PulseTickets'));
const PulseTicketDetailPage = lazy(() => import('@/pages/Pulse/PulseTicketDetail'));
const PulseAgentPage = lazy(() => import('@/pages/Pulse/agent/PulseAgent'));
const PulseFlowsPage = lazy(() => import('@/pages/Pulse/PulseFlows'));
const PulseFlowRunDetailPage = lazy(() => import('@/pages/Pulse/PulseFlowRunDetail'));
const PulseRunsPage = lazy(() => import('@/pages/Pulse/PulseRuns'));
const PulseStartRunPage = lazy(() => import('@/pages/Pulse/PulseStartRun'));
const PulseRunDetailPage = lazy(() => import('@/pages/Pulse/PulseRunDetail'));
const PulseTestControlPage = lazy(() => import('@/pages/Pulse/PulseTestControlPage'));
const PulseFleetPage = lazy(() => import('@/pages/Pulse/PulseFleet'));
const PulseSettingsPage = lazy(() => import('@/pages/Pulse/PulseSettings'));
const SecurityLayout = lazy(() => import('@/pages/Security/SecurityLayout'));
const SecurityOverviewPage = lazy(() => import('@/pages/Security/SecurityOverview'));
const SecurityScanDetailPage = lazy(() => import('@/pages/Security/SecurityScanDetail'));
const SignalLayout = lazy(() => import('@/pages/Signal/SignalLayout'));
const SignalOverviewPage = lazy(() => import('@/pages/Signal/SignalOverview'));
const SignalIncidentsPage = lazy(() => import('@/pages/Signal/SignalIncidents'));
const SignalIncidentDetailPage = lazy(() => import('@/pages/Signal/SignalIncidentDetail'));
const SignalEventsPage = lazy(() => import('@/pages/Signal/SignalEvents'));
const SignalTopologyPage = lazy(() => import('@/pages/Signal/SignalTopology'));
const SignalCorrelationPage = lazy(() => import('@/pages/Signal/SignalCorrelation'));
const SignalHygienePage = lazy(() => import('@/pages/Signal/SignalHygiene'));
const SignalIntegrationsPage = lazy(() => import('@/pages/Signal/SignalIntegrations'));
const SignalSettingsPage = lazy(() => import('@/pages/Signal/SignalSettings'));
const SignalLabPage = lazy(() => import('@/pages/Signal/SignalLab'));
const HarnessLayout = lazy(() => import('@/pages/Harness/HarnessLayout'));
const HarnessOverviewPage = lazy(() => import('@/pages/Harness/HarnessOverview'));
const HarnessRequestsPage = lazy(() => import('@/pages/Harness/HarnessRequests'));
const HarnessKeysPage = lazy(() => import('@/pages/Harness/HarnessKeys'));
const HarnessPlansPage = lazy(() => import('@/pages/Harness/HarnessPlans'));
const HarnessProvidersPage = lazy(() => import('@/pages/Harness/HarnessProviders'));
const HarnessMcpToolsPage = lazy(() => import('@/pages/Harness/HarnessMcpTools'));
const HarnessSavingsPage = lazy(() => import('@/pages/Harness/HarnessSavings'));
const CanvasProjectsPage = lazy(() => import('@/pages/Canvas/CanvasProjects'));
const CanvasBuilderPage = lazy(() => import('@/pages/Canvas/CanvasBuilder'));
const CanvasStudioPage = lazy(() => import('@/pages/Canvas/CanvasStudio'));
const CanvasPublishedPage = lazy(() => import('@/pages/Canvas/CanvasPublished'));

const CANVAS_STUDIO_ENABLED = import.meta.env.VITE_CANVAS_STUDIO === '1';

// Invoice Management Pages (Admin Only)
const CustomersPage = lazy(() => import('@/pages/invoice/Customers'));
const ProjectsPage = lazy(() => import('@/pages/invoice/Projects'));
const InvoiceCustomerDetailPage = lazy(() => import('@/pages/invoice/InvoiceCustomerDetail'));
const InvoiceProjectDetailPage = lazy(() => import('@/pages/invoice/InvoiceProjectDetail'));
const InvoiceProjectUploadPage = lazy(() => import('@/pages/invoice/InvoiceProjectUpload'));
const CurrencyRatesPage = lazy(() => import('@/pages/invoice/CurrencyRates'));
const InvoiceListPage = lazy(() => import('@/pages/invoice/InvoiceList'));
const CreditNotesPage = lazy(() => import('@/pages/invoice/CreditNotes'));
const InvoiceCreatePage = lazy(() => import('@/pages/invoice/InvoiceCreate'));
const InvoiceEditPage = lazy(() => import('@/pages/invoice/InvoiceEdit'));
const InvoiceDetailPage = lazy(() => import('@/pages/invoice/InvoiceDetail'));
const PaymentsPage = lazy(() => import('@/pages/invoice/Payments'));
const AdvancePaymentsPage = lazy(() => import('@/pages/invoice/AdvancePayments'));
const ReportsPage = lazy(() => import('@/pages/invoice/Reports'));
const InvoiceUserManagementPage = lazy(() => import('@/pages/invoice/InvoiceUserManagement'));
const ReceivablesReportPage = lazy(
  () => import('@/pages/invoice/reports/ReceivablesOverdueReport')
);
const CustomerRevenueReportPage = lazy(
  () => import('@/pages/invoice/reports/CustomerRevenueReport')
);
const ProjectRevenueReportPage = lazy(() => import('@/pages/invoice/reports/ProjectRevenueReport'));
const PendingInvoiceReportPage = lazy(() => import('@/pages/invoice/reports/PendingInvoiceReport'));
const CustomerMsaReportPage = lazy(() => import('@/pages/invoice/reports/CustomerMsaReport'));
const ProjectSowReportPage = lazy(() => import('@/pages/invoice/reports/ProjectSowReport'));

// Talent Assurance Pages (admin and az_ta_* groups)
const InterviewDashboardPage = lazy(() => import('@/pages/interview/InterviewDashboard'));
const RequisitionsPage = lazy(() => import('@/pages/interview/Requisitions'));
const RequisitionDetailPage = lazy(() => import('@/pages/interview/RequisitionDetail'));
const CandidatesPage = lazy(() => import('@/pages/interview/Candidates'));
const CandidateDetailPage = lazy(() => import('@/pages/interview/CandidateDetail'));
const ApplicationsPage = lazy(() => import('@/pages/interview/Applications'));
const ApplicationDetailPage = lazy(() => import('@/pages/interview/ApplicationDetail'));
const SessionsPage = lazy(() => import('@/pages/interview/Sessions'));
const SessionDetailPage = lazy(() => import('@/pages/interview/SessionDetail'));
const CandidateRoomPage = lazy(() => import('@/pages/interview/CandidateRoom'));
const ScorecardsPage = lazy(() => import('@/pages/interview/Scorecards'));
const ScorecardDetailPage = lazy(() => import('@/pages/interview/ScorecardDetail'));
const InterviewSettingsPage = lazy(() => import('@/pages/interview/InterviewSettings'));
const SessionLiveMonitorPage = lazy(() => import('@/pages/interview/SessionLiveMonitor'));
const InterviewAuditPage = lazy(() => import('@/pages/interview/InterviewAudit'));

//Insurance Pages
const OverviewPage = lazy(() => import('@/pages/insurance/Overview'));
const FinancialInsightsPage = lazy(() => import('@/pages/insurance/FinancialInsights'));
const ConfigurationPage = lazy(() => import('@/pages/insurance/Configuration'));

const handleGlobalAppError = (error) => {
  recoverFromChunkLoadError(error).catch(() => {
    // Error recovery is best-effort and should not throw from the boundary callback.
  });
};

const isElectronRuntime = () =>
  typeof navigator !== 'undefined' && /electron/i.test(navigator.userAgent ?? '');

const getRumNow = () => window.performance?.now?.() ?? Date.now();

function RumRouteTracker() {
  const location = useLocation();
  const { pathname } = location;
  const routeStartedAtRef = useRef(0);

  useEffect(() => {
    const route = pathname;
    recordPageView({ route });

    const startedAt = routeStartedAtRef.current || getRumNow();
    const nextFrame =
      typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame
        : (callback) => window.setTimeout(callback, 0);

    const cancelFrame =
      typeof cancelAnimationFrame === 'function'
        ? cancelAnimationFrame
        : (id) => window.clearTimeout(id);

    const frameId = nextFrame(() => {
      recordPageLoad({
        route,
        durationMS: Math.max(getRumNow() - startedAt, 1),
      });
      routeStartedAtRef.current = getRumNow();
    });

    return () => cancelFrame(frameId);
  }, [pathname]);

  return null;
}

function RequireAuth() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

function RequireFinance() {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!isFinanceUser(user)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function RequireArAdmin() {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!isArAdmin(user)) {
    return <Navigate to="/invoices/list" replace />;
  }

  return <Outlet />;
}

function RequireInvoiceReportsAccess() {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!isFinanceUser(user) && !isStakeholdersUser(user)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function RequireInterviewAdmin() {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!isInterviewAdminUser(user)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function RequireSignal() {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!isSignalUser(user)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function RequireSignalAdmin() {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!isSignalAdmin(user)) {
    return <Navigate to="/signal" replace />;
  }

  return <Outlet />;
}

function RequireAdmin() {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!isAdminUser(user)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function ExternalRedirect({ to }) {
  useEffect(() => {
    window.location.replace(to);
  }, [to]);

  return <LoadingScreen />;
}

function PendingPostAuthRedirect({ to }) {
  useEffect(() => {
    clearPendingPostAuthTarget();
  }, []);

  return <Navigate to={to} replace />;
}

function RequireGuest() {
  const { isAuthenticated, token, user } = useAuth();
  const location = useLocation();
  const hasEditorRedirect = Boolean(extractRedirectUriFromSearch(location.search));

  const params = new URLSearchParams(location.search);
  const stateParam = params.get('state');
  let isVscodeFlow = isVscodeOAuthState(stateParam);
  const isEditorAuthFlow = isEditorAuthRequest(location.search);
  const isEditorAuthHandoff = Boolean(location.state?.editorAuthHandoff);

  if (stateParam) {
    try {
      const decoded = JSON.parse(window.atob(stateParam));
      isVscodeFlow = decoded.vscode === true;
    } catch {
      // Ignore malformed state param
    }
  }

  if (
    isVscodeFlow ||
    isEditorAuthFlow ||
    hasEditorRedirect ||
    hasPendingEditorAuthRequest() ||
    isEditorAuthHandoff
  ) {
    // Always allow showing login page for editor sign-in handoffs, including
    // the moment after login when the URL has been cleaned but the handoff
    // token is still being handed back to the editor (stored in sessionStorage
    // or signalled via navigation state when sessionStorage is unavailable).
    return <Outlet />;
  }

  if (isAuthenticated) {
    const pendingTarget = peekPendingPostAuthTarget();
    if (pendingTarget) {
      return <PendingPostAuthRedirect to={pendingTarget} />;
    }

    const visitorAppUrl = buildVisitorAppCallbackUrl({ user, token });
    if (visitorAppUrl) {
      return <ExternalRedirect to={visitorAppUrl} />;
    }

    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function RequireFeature({ featureKey }) {
  const isProd = import.meta.env.VITE_ENV === ENV_VALUE;
  const disabledFeatures = isProd ? DISABLE_FEATURES : [];
  if (featureKey && disabledFeatures.includes(featureKey)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function AuthCallbackRedirect() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  // null = still checking, true = app-connect (redirecting to backend), false = normal SSO
  const [appConnect, setAppConnect] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const code = params.get('code');
    const state = params.get('state');
    if (code && state) {
      try {
        const parts = state.split('.');
        if (parts.length === 2) {
          const b64 = parts[0].replaceAll('-', '+').replaceAll('_', '/');
          const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
          const payload = JSON.parse(window.atob(padded));
          if (payload?.p) {
            // App-connect OAuth — hand off to backend to exchange code + save connection
            const backendUrl = (
              import.meta.env?.VITE_BACKEND_BASE_URL || 'http://localhost:8080'
            ).replace(/\/+$/, '');
            window.location.replace(
              `${backendUrl}/api/v1/app-connections/${payload.p}/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`
            );
            return;
          }
        }
      } catch {
        // Not an app-connect state; fall through
      }
    }
    window.setTimeout(() => setAppConnect(false), 0);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Render nothing while detecting which flow this is
  if (appConnect === null || appConnect === true) return null;

  // Normal SSO flow
  if (isAuthenticated) {
    const params = new URLSearchParams(location.search);
    if (isVscodeOAuthState(params.get('state'))) {
      return <Navigate to={`/login${location.search}`} replace />;
    }
    return <Navigate to="/dashboard" replace />;
  }

  return <Navigate to={`/login${location.search}`} replace />;
}

function App() {
  const Router = isElectronRuntime() ? HashRouter : BrowserRouter;

  return (
    <ErrorBoundary
      onError={handleGlobalAppError}
      fallback={<LoadingScreen message="Something went wrong. Please refresh the page." />}
    >
      <Router
        future={{
          v7_startTransition: true,
          v7_relativeSplatPath: true,
        }}
      >
        <RumRouteTracker />
        <Suspense fallback={<LoadingScreen />}>
          <Routes>
            <Route element={<RequireGuest />}>
              <Route path="/login" element={<LoginLayout />}>
                <Route index element={<LoginPage />} />
              </Route>
            </Route>

            <Route path="/auth/callback" element={<AuthCallbackRedirect />} />

            {/* Cross-app SSO handoff — returns a token to an allowlisted external app */}
            <Route path="/sso/handoff" element={<SsoHandoffPage />} />
            <Route path="/sso/logout" element={<SsoLogoutPage />} />

            {/* Public canvas published page — shareable without login */}
            <Route path="/canvas/p/:slug" element={<CanvasPublishedPage />} />

            {/* Public candidate interview room — joined via signed link, no login */}
            <Route path="/interview/room/:sessionId" element={<CandidateRoomPage />} />

            <Route element={<RequireAuth />}>
              <Route path="/pulse/fix/confirm" element={<PulseFixConfirmPage />} />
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
                <Route path="create-flow" element={<FlowCreatePage />} />
                <Route path="flows/:flowId" element={<FlowEditPage />} />
                <Route path="skills" element={<SkillsPage />} />
                <Route path="skills/new" element={<SkillEditorPage />} />
                <Route path="skills/:skillId/edit" element={<SkillEditorPage />} />
                <Route element={<RequireFeature featureKey="logs" />}>
                  <Route path="logs" element={<LogsPage />} />
                </Route>
                <Route path="vaults" element={<VaultsPage />} />
                <Route element={<RequireFeature featureKey="connectors" />}>
                  <Route path="connectors" element={<ConnectorsPage />} />
                </Route>
                <Route path="templates" element={<TemplatesPage />} />
                <Route path="usage" element={<UsagePage />} />
                <Route path="resources" element={<ResourcesPage />} />
                <Route path="marketplace" element={<MarketplacePage />} />
                <Route path="pulse" element={<PulseLayout />}>
                  <Route index element={<PulseDashboardPage />} />
                  {/* Draft-first consolidated dashboard — parallel to the live Overview. */}
                  <Route path="overview-draft" element={<PulseOverviewDraftPage />} />
                  <Route path="pr-review" element={<PulsePrReviewOverviewPage />} />
                  <Route path="tickets" element={<PulseTicketsPage />} />
                  <Route path="tickets/:ticketId" element={<PulseTicketDetailPage />} />
                  <Route path="agent/:sessionId" element={<PulseAgentPage />} />
                  <Route path="flows" element={<PulseFlowsPage />} />
                  <Route path="flows/:flowId/runs/:runId" element={<PulseFlowRunDetailPage />} />
                  <Route path="runs" element={<PulseRunsPage />} />
                  <Route path="runs/new" element={<PulseStartRunPage />} />
                  <Route path="runs/:runId" element={<PulseRunDetailPage />} />
                  <Route path="runs/:runId/:view" element={<PulseRunDetailPage />} />
                  <Route path="flow" element={<PulseTestControlPage />} />
                  <Route path="signalchain" element={<PulseTestControlPage />} />
                  <Route path="selection" element={<PulseTestControlPage />} />
                  <Route path="change-graph" element={<PulseTestControlPage />} />
                  <Route path="coverage" element={<PulseTestControlPage />} />
                  <Route path="flake" element={<PulseTestControlPage />} />
                  <Route path="risk-model" element={<PulseTestControlPage />} />
                  <Route path="code-intel" element={<PulseTestControlPage />} />
                  <Route path="code-intelligence" element={<PulseTestControlPage />} />
                  <Route path="shadow-replay" element={<PulseTestControlPage />} />
                  <Route path="fleet" element={<PulseFleetPage />} />
                  <Route path="settings" element={<PulseSettingsPage />} />
                  <Route path="settings/:section" element={<PulseSettingsPage />} />
                  <Route path="sessions/:sessionId" element={<PulseSessionDetailPage />} />
                  <Route path="code-search" element={<Navigate to="/pulse" replace />} />
                </Route>
                <Route element={<RequireAdmin />}>
                  <Route path="harness" element={<HarnessLayout />}>
                    <Route index element={<HarnessOverviewPage />} />
                    <Route path="requests" element={<HarnessRequestsPage />} />
                    <Route path="keys" element={<HarnessKeysPage />} />
                    <Route path="plans" element={<HarnessPlansPage />} />
                    <Route path="providers" element={<HarnessProvidersPage />} />
                    <Route path="mcp-tools" element={<HarnessMcpToolsPage />} />
                    <Route path="savings" element={<HarnessSavingsPage />} />
                  </Route>
                </Route>
                <Route path="canvas" element={<CanvasProjectsPage />} />
                <Route path="canvas/new" element={<Navigate to="/canvas" replace />} />
                <Route
                  path="canvas/:projectId"
                  element={CANVAS_STUDIO_ENABLED ? <CanvasStudioPage /> : <CanvasBuilderPage />}
                />
                <Route path="security" element={<SecurityLayout />}>
                  <Route index element={<SecurityOverviewPage />} />
                  <Route path="scans" element={<SecurityOverviewPage />} />
                  <Route path="scans/:scanId" element={<SecurityScanDetailPage />} />
                </Route>
                <Route path="knowledge-hub" element={<KnowledgeHub />} />
                <Route path="profile" element={<ProfileLayout />}>
                  <Route index element={<ProfileOverviewPage />} />
                  <Route path="insurance" element={<ProfileInsurancePage />}>
                    {/* <Route index element={<ProfileInsuranceSubmittedPage />} /> */}
                    <Route index element={<ProfileInsuranceOverviewPage />} />

                    <Route path="enrollment" element={<ProfileInsuranceEnrollmentPage />} />

                    <Route path="submitted" element={<ProfileInsuranceSubmittedPage />} />

                    <Route path="*" element={<Navigate to="/profile/insurance" replace />} />
                  </Route>

                  <Route path="*" element={<Navigate to="/profile" replace />} />
                </Route>
                <Route path="settings" element={<Navigate to="/settings/account" replace />} />
                <Route path="settings/:tabName" element={<SettingsPage />} />
                <Route path="settings/:tabName/:tabAction" element={<SettingsPage />} />
                <Route
                  path="settings/:tabName/:tabAction/:tabSubAction"
                  element={<SettingsPage />}
                />
                <Route element={<RequireFeature featureKey="workspace" />}>
                  <Route path="workspace" element={<WorkspacePage />} />
                </Route>
                <Route path="notebooks" element={<NotebooksPage />} />
                <Route path="notebooks/:notebookId" element={<NotebooksPage />} />
                <Route path="models" element={<ModelsPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>

            {/* Insurance Routes — admin only */}
            <Route element={<RequireAdmin />}>
              <Route path={INSURANCE}>
                <Route index element={<Navigate to={`/${INSURANCE}/${OVERVIEW}`} replace />} />
                <Route element={<InsuranceLayout />}>
                  <Route path={OVERVIEW} element={<OverviewPage />} />
                  <Route path={FINANCES} element={<FinancialInsightsPage />} />
                </Route>
                <Route path={CONFIG} element={<ConfigurationPage />} />
              </Route>
            </Route>

            {/* Invoice Reports Routes */}
            <Route element={<RequireInvoiceReportsAccess />}>
              <Route path="/" element={<AppLayout />}>
                <Route path="invoice-reports">
                  <Route index element={<ReportsPage />} />
                  <Route path="receivables" element={<ReceivablesReportPage />} />
                  <Route path="customer-revenue" element={<CustomerRevenueReportPage />} />
                  <Route path="project-revenue" element={<ProjectRevenueReportPage />} />
                  <Route path="pending-invoices" element={<PendingInvoiceReportPage />} />
                  <Route path="customer-msa" element={<CustomerMsaReportPage />} />
                  <Route
                    path="project-msa"
                    element={<Navigate to="/invoice-reports/project-sow" replace />}
                  />
                  <Route path="project-sow" element={<ProjectSowReportPage />} />
                </Route>
              </Route>
            </Route>

            {/* Finance Invoice Management Routes */}
            <Route element={<RequireFinance />}>
              <Route path="/" element={<AppLayout />}>
                <Route path="invoices">
                  <Route index element={<Navigate to="/invoice-reports" replace />} />
                  {/* <Route path="dashboard" element={<InvoiceDashboard />} /> */}
                  <Route path="dashboard" element={<Navigate to="/invoices/list" replace />} />
                  <Route path="list" element={<InvoiceListPage />} />
                  <Route element={<RequireArAdmin />}>
                    <Route path="create" element={<InvoiceCreatePage />} />
                    <Route path=":invoiceId/edit" element={<InvoiceEditPage />} />
                  </Route>
                  <Route path=":invoiceId" element={<InvoiceDetailPage />} />
                </Route>
                <Route path="credit-notes" element={<CreditNotesPage />} />
                <Route path="invoice-customers">
                  <Route index element={<CustomersPage />} />
                  <Route path=":customerId" element={<InvoiceCustomerDetailPage />} />
                </Route>
                <Route path="invoice-projects">
                  <Route index element={<ProjectsPage />} />
                  <Route path=":projectId" element={<InvoiceProjectDetailPage />} />
                  <Route path=":projectId/upload" element={<InvoiceProjectUploadPage />} />
                </Route>
                <Route path="currency-rates" element={<CurrencyRatesPage />} />
                <Route path="payments">
                  <Route index element={<PaymentsPage />} />
                  <Route path="advance" element={<AdvancePaymentsPage />} />
                </Route>
                <Route element={<RequireArAdmin />}>
                  <Route path="invoice-users" element={<InvoiceUserManagementPage />} />
                </Route>
              </Route>
            </Route>

            {/* Talent Assurance Routes (admin and az_ta_* groups) */}
            <Route element={<RequireInterviewAdmin />}>
              <Route path="/" element={<AppLayout />}>
                <Route path="interview">
                  <Route index element={<Navigate to="/interview/requisitions" replace />} />
                  <Route path="dashboard" element={<InterviewDashboardPage />} />
                  <Route path="requisitions" element={<RequisitionsPage />} />
                  <Route path="requisitions/:id" element={<RequisitionDetailPage />} />
                  <Route path="candidates" element={<CandidatesPage />} />
                  <Route path="candidates/:id" element={<CandidateDetailPage />} />
                  <Route path="applications" element={<ApplicationsPage />} />
                  <Route path="applications/:id" element={<ApplicationDetailPage />} />
                  <Route path="sessions" element={<SessionsPage />} />
                  <Route path="sessions/:id" element={<SessionDetailPage />} />
                  <Route path="sessions/:id/monitor" element={<SessionLiveMonitorPage />} />
                  <Route path="scorecards" element={<ScorecardsPage />} />
                  <Route path="scorecards/:id" element={<ScorecardDetailPage />} />
                  <Route path="audit" element={<InterviewAuditPage />} />
                  <Route path="settings" element={<InterviewSettingsPage />} />
                </Route>
              </Route>
            </Route>

            {/* Signal AIOps Routes (admin and az_signal_* groups) */}
            <Route element={<RequireSignal />}>
              <Route path="/" element={<AppLayout />}>
                <Route path="signal" element={<SignalLayout />}>
                  <Route index element={<SignalOverviewPage />} />
                  <Route path="incidents" element={<SignalIncidentsPage />} />
                  <Route path="incidents/:id" element={<SignalIncidentDetailPage />} />
                  <Route path="events" element={<SignalEventsPage />} />
                  <Route path="topology" element={<SignalTopologyPage />} />
                  <Route path="hygiene" element={<SignalHygienePage />} />
                  <Route path="integrations" element={<SignalIntegrationsPage />} />
                  <Route element={<RequireSignalAdmin />}>
                    <Route path="correlation" element={<SignalCorrelationPage />} />
                    <Route path="settings" element={<SignalSettingsPage />} />
                    <Route path="lab" element={<SignalLabPage />} />
                  </Route>
                </Route>
              </Route>
            </Route>
          </Routes>
        </Suspense>
      </Router>
      <PwaInstallPrompt />
      <Toaster closeButton />
    </ErrorBoundary>
  );
}

const { INSURANCE } = ROOT_PAGES;
const { FINANCES, OVERVIEW, CONFIG } = INSURANCE_PAGES;

export default App;
