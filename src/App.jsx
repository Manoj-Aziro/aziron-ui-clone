import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, Outlet, useLocation } from 'react-router-dom';
import { ErrorBoundary } from 'react-error-boundary';
import { Toaster } from 'sonner';

import { useAuth, isFinanceUser } from '@/hooks/use-auth';
import { LoadingScreen } from '@/components/LoadingScreen';
import { PwaInstallPrompt } from '@/components/PwaInstallPrompt';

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
const LogsPage = lazy(() => import('@/pages/Logs'));
const VaultsPage = lazy(() => import('@/pages/Vaults'));
const ConnectorsPage = lazy(() => import('@/pages/Connectors'));
const TemplatesPage = lazy(() => import('@/pages/Templates'));
const UsagePage = lazy(() => import('@/pages/Usage'));
const ResourcesPage = lazy(() => import('@/pages/Resources'));
const SettingsPage = lazy(() => import('@/pages/Settings'));
const KnowledgeHub = lazy(() => import('@/pages/KnowledgeHub'));
const WorkspacePage = lazy(() => import('@/pages/Workspace'));

// Pulse AI Dashboard Builder
const PulseHomePage = lazy(() => import('@/pages/pulse/PulseHome'));
const PulseBuilderPage = lazy(() => import('@/pages/pulse/PulseBuilder'));
const PulseDashboardPage = lazy(() => import('@/pages/pulse/PulseDashboard'));

// Pulse App — Dynamic Application Factory
const PulseAppsPage = lazy(() => import('@/pages/pulse/PulseApps'));
const PulseAppViewPage = lazy(() => import('@/pages/pulse/PulseAppView'));
const PulseAppGeneratePage = lazy(() => import('@/pages/pulse/PulseAppGenerate'));
const BuildCanvasPage = lazy(() => import('@/pages/pulse/BuildCanvas'));

// Pulse IDE — workspace management and full-screen VS Code
const WorkspaceIDEPage = lazy(() => import('@/pages/WorkspaceIDE'));
const AzironQueryPage = lazy(() => import('@/pages/AzironQuery'));

// Invoice Management Pages (Admin Only)
const InvoiceDashboard = lazy(() => import('@/pages/invoice/Dashboard'));
const CustomersPage = lazy(() => import('@/pages/invoice/Customers'));
const ProjectsPage = lazy(() => import('@/pages/invoice/Projects'));
const CurrencyRatesPage = lazy(() => import('@/pages/invoice/CurrencyRates'));
const InvoiceListPage = lazy(() => import('@/pages/invoice/InvoiceList'));
const InvoiceCreatePage = lazy(() => import('@/pages/invoice/InvoiceCreate'));
const InvoiceEditPage = lazy(() => import('@/pages/invoice/InvoiceEdit'));
const InvoiceDetailPage = lazy(() => import('@/pages/invoice/InvoiceDetail'));
const PaymentsPage = lazy(() => import('@/pages/invoice/Payments'));
const AdvancePaymentsPage = lazy(() => import('@/pages/invoice/AdvancePayments'));
const ReportsPage = lazy(() => import('@/pages/invoice/Reports'));
const AgingReportPage = lazy(() => import('@/pages/invoice/reports/AgingReport'));
const ReceivablesReportPage = lazy(() => import('@/pages/invoice/reports/ReceivablesReport'));
const RevenueReportPage = lazy(() => import('@/pages/invoice/reports/RevenueReport'));
const CustomerRevenueReportPage = lazy(
  () => import('@/pages/invoice/reports/CustomerRevenueReport')
);
const ProjectRevenueReportPage = lazy(() => import('@/pages/invoice/reports/ProjectRevenueReport'));
const DivisionRevenueReportPage = lazy(
  () => import('@/pages/invoice/reports/DivisionRevenueReport')
);
const PaymentTrendsPage = lazy(() => import('@/pages/invoice/reports/PaymentTrends'));
const OverdueReportPage = lazy(() => import('@/pages/invoice/reports/OverdueInvoices'));

const CHUNK_RELOAD_GUARD_KEY_PREFIX = 'aziron:chunk-reload-once';

const isDynamicImportChunkError = (error) => {
  const message = String(error?.message || '').toLowerCase();
  return (
    message.includes('failed to fetch dynamically imported module') ||
    message.includes('chunkloaderror') ||
    message.includes('loading chunk')
  );
};

const handleGlobalAppError = (error) => {
  if (typeof window === 'undefined' || !isDynamicImportChunkError(error)) {
    return;
  }

  const release = window.__AZIRON_RELEASE__?.release || 'unknown-release';
  const guardKey = `${CHUNK_RELOAD_GUARD_KEY_PREFIX}:${release}`;
  const hasReloaded = window.sessionStorage.getItem(guardKey) === '1';

  if (!hasReloaded) {
    window.sessionStorage.setItem(guardKey, '1');
    window.location.reload();
  }
};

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
    } catch {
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
    <ErrorBoundary
      onError={handleGlobalAppError}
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
                <Route path="create-flow" element={<FlowsPage />} />
                <Route path="flows/:flowId" element={<FlowsPage />} />
                <Route path="logs" element={<LogsPage />} />
                <Route path="vaults" element={<VaultsPage />} />
                <Route path="connectors" element={<ConnectorsPage />} />
                <Route path="templates" element={<TemplatesPage />} />
                <Route path="usage" element={<UsagePage />} />
                <Route path="resources" element={<ResourcesPage />} />
                <Route path="knowledge-hub" element={<KnowledgeHub />} />
                <Route path="settings" element={<Navigate to="/settings/account" replace />} />
                <Route path="settings/:tabName" element={<SettingsPage />} />
                <Route path="settings/:tabName/:tabAction" element={<SettingsPage />} />
                <Route
                  path="settings/:tabName/:tabAction/:tabSubAction"
                  element={<SettingsPage />}
                />
                <Route path="workspace" element={<WorkspacePage />} />
                <Route path="workspace/:pulseId" element={<WorkspaceIDEPage />} />
                <Route path="pulse" element={<PulseHomePage />} />
                <Route path="pulse/new" element={<PulseBuilderPage />} />
                <Route path="pulse/:id" element={<PulseDashboardPage />} />
                <Route path="pulse-apps" element={<PulseAppsPage />} />
                <Route path="pulse-apps/generate" element={<PulseAppGeneratePage />} />
                <Route path="pulse-apps/:id" element={<PulseAppViewPage />} />
                <Route path="pulse-apps/build" element={<BuildCanvasPage />} />
                <Route path="pulse-apps/build/:id" element={<BuildCanvasPage />} />
                <Route path="aziron-query" element={<AzironQueryPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>

            {/* Finance Invoice Management Routes */}
            <Route element={<RequireFinance />}>
              <Route path="/" element={<AppLayout />}>
                <Route path="invoices">
                  <Route index element={<Navigate to="/invoices/list" replace />} />
                  {/* <Route path="dashboard" element={<InvoiceDashboard />} /> */}
                  <Route path="list" element={<InvoiceListPage />} />
                  <Route path="create" element={<InvoiceCreatePage />} />
                  <Route path=":invoiceId/edit" element={<InvoiceEditPage />} />
                  <Route path=":invoiceId" element={<InvoiceDetailPage />} />
                </Route>
                <Route path="invoice-customers" element={<CustomersPage />} />
                <Route path="invoice-projects" element={<ProjectsPage />} />
                <Route path="currency-rates" element={<CurrencyRatesPage />} />
                <Route path="payments">
                  <Route index element={<PaymentsPage />} />
                  <Route path="advance" element={<AdvancePaymentsPage />} />
                </Route>
                <Route path="invoice-reports">
                  <Route index element={<ReportsPage />} />
                  <Route path="aging" element={<AgingReportPage />} />
                  <Route path="receivables" element={<ReceivablesReportPage />} />
                  <Route path="revenue" element={<RevenueReportPage />} />
                  <Route path="customer-revenue" element={<CustomerRevenueReportPage />} />
                  <Route path="project-revenue" element={<ProjectRevenueReportPage />} />
                  <Route path="division-revenue" element={<DivisionRevenueReportPage />} />
                  <Route path="overdue" element={<OverdueReportPage />} />
                  <Route path="payment-trends" element={<PaymentTrendsPage />} />
                </Route>
              </Route>
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
      <PwaInstallPrompt />
      <Toaster closeButton />
    </ErrorBoundary>
  );
}

export default App;
