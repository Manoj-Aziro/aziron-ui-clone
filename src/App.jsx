import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, Outlet, useLocation } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { ErrorBoundary } from 'react-error-boundary';
import { Toaster } from 'sonner';

import { useAuth } from '@/hooks/use-auth';
import { LoadingScreen } from '@/components/LoadingScreen';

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
const KnowledgeHub = lazy(() => import('./pages/KnowledgeHub'));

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
const PaymentTrendsPage = lazy(() => import('@/pages/invoice/reports/PaymentTrends'));
const OverdueReportPage = lazy(() => import('@/pages/invoice/reports/OverdueInvoices'));
const DiagnosticTestPage = lazy(() => import('@/pages/invoice/DiagnosticTest'));

function RequireAuth() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

function RequireAdmin() {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (user?.role !== 'admin') {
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
                  <Route path="flows/create" element={<FlowsPage />} />
                  <Route path="flows/:flowId/edit" element={<FlowsPage />} />
                  <Route path="logs" element={<LogsPage />} />
                  <Route path="vaults" element={<VaultsPage />} />
                  <Route path="connectors" element={<ConnectorsPage />} />
                  <Route path="templates" element={<TemplatesPage />} />
                  <Route path="usage" element={<UsagePage />} />
                  <Route path="resources" element={<ResourcesPage />} />
                  <Route path="knowledge-hub" element={<KnowledgeHub />} />
                </Route>
              </Route>

              {/* Admin-Only Invoice Management Routes */}
              <Route element={<RequireAdmin />}>
                <Route path="/" element={<AppLayout />}>
                  <Route path="invoices">
                    <Route index element={<Navigate to="/invoices/dashboard" replace />} />
                    <Route path="dashboard" element={<InvoiceDashboard />} />
                    <Route path="diagnostic" element={<DiagnosticTestPage />} />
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
                    <Route path="overdue" element={<OverdueReportPage />} />
                    <Route path="payment-trends" element={<PaymentTrendsPage />} />
                  </Route>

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
