import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Outlet } from 'react-router-dom';

const authState = vi.hoisted(() => ({
  isAuthenticated: false,
  user: null,
  isFinance: false,
  isStakeholder: false,
  isInterview: false,
  isAdmin: false,
  isAr: false,
  dashboardThrows: false,
  recoverFromChunkLoadError: vi.fn(() => Promise.resolve(false)),
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ isAuthenticated: authState.isAuthenticated, user: authState.user }),
  isFinanceUser: () => authState.isFinance,
  isStakeholdersUser: () => authState.isStakeholder,
  isInterviewAdminUser: () => authState.isInterview,
  isAdminUser: () => authState.isAdmin,
  isArAdmin: () => authState.isAr,
  isSignalUser: () => authState.isAdmin,
  isSignalAdmin: () => authState.isAdmin,
}));

vi.mock('@/utils/chunkLoadRecovery', () => ({
  recoverFromChunkLoadError: (...args) => authState.recoverFromChunkLoadError(...args),
}));

vi.mock('@/components/LoadingScreen', () => ({
  LoadingScreen: ({ message = 'loading' }) => <div>{message}</div>,
}));

vi.mock('@/components/PwaInstallPrompt', () => ({
  PwaInstallPrompt: () => <div>PwaInstallPrompt</div>,
}));

vi.mock('sonner', () => ({
  Toaster: () => <div>Toaster</div>,
}));

vi.mock('@/components/app-layout', () => ({
  AppLayout: () => (
    <div>
      AppLayout
      <Outlet />
    </div>
  ),
}));

vi.mock('@/layouts/login-layout', () => ({
  default: () => (
    <div>
      LoginLayout
      <Outlet />
    </div>
  ),
}));

vi.mock('@/pages/Login', () => ({
  default: () => <div>LoginPage</div>,
}));

vi.mock('@/pages/Dashboard', () => ({
  default: () => {
    if (authState.dashboardThrows) {
      throw new Error('Dashboard explode');
    }
    return <div>DashboardPage</div>;
  },
}));

vi.mock('@/pages/Logs', () => ({ default: () => <div>LogsPage</div> }));
vi.mock('@/pages/Connectors', () => ({ default: () => <div>ConnectorsPage</div> }));
vi.mock('@/pages/Workspace', () => ({ default: () => <div>WorkspacePage</div> }));
vi.mock('@/pages/invoice/Reports', () => ({ default: () => <div>ReportsPage</div> }));
vi.mock('@/pages/invoice/reports/ReceivablesOverdueReport', () => ({
  default: () => <div>ReceivablesReportPage</div>,
}));
vi.mock('@/pages/invoice/reports/CustomerRevenueReport', () => ({
  default: () => <div>CustomerRevenueReportPage</div>,
}));
vi.mock('@/pages/invoice/reports/ProjectRevenueReport', () => ({
  default: () => <div>ProjectRevenueReportPage</div>,
}));
vi.mock('@/pages/invoice/reports/ProjectSowReport', () => ({
  default: () => <div>ProjectSowReportPage</div>,
}));
vi.mock('@/pages/invoice/InvoiceList', () => ({ default: () => <div>InvoiceListPage</div> }));
vi.mock('@/pages/NotFound', () => ({ default: () => <div>NotFoundPage</div> }));

// Unused routes still need resolvable modules for lazy imports.
vi.mock('@/pages/Agents', () => ({ default: () => <div>AgentsPage</div> }));
vi.mock('@/components/agent/CreateAgent', () => ({ default: () => <div>CreateAgentPage</div> }));
vi.mock('@/components/agent/EditAgent', () => ({ default: () => <div>EditAgentPage</div> }));
vi.mock('@/pages/Flows', () => ({ default: () => <div>FlowsPage</div> }));
vi.mock('@/pages/FlowCreate', () => ({ default: () => <div>FlowCreatePage</div> }));
vi.mock('@/pages/FlowEdit', () => ({ default: () => <div>FlowEditPage</div> }));
vi.mock('@/pages/Skills', () => ({ default: () => <div>SkillsPage</div> }));
vi.mock('@/pages/SkillEditor', () => ({ default: () => <div>SkillEditorPage</div> }));
vi.mock('@/pages/Vaults', () => ({ default: () => <div>VaultsPage</div> }));
vi.mock('@/pages/Templates', () => ({ default: () => <div>TemplatesPage</div> }));
vi.mock('@/pages/Usage', () => ({ default: () => <div>UsagePage</div> }));
vi.mock('@/pages/Resources', () => ({ default: () => <div>ResourcesPage</div> }));
vi.mock('@/pages/Settings', () => ({ default: () => <div>SettingsPage</div> }));
vi.mock('@/pages/KnowledgeHub', () => ({ default: () => <div>KnowledgeHub</div> }));
vi.mock('@/pages/invoice/Customers', () => ({ default: () => <div>CustomersPage</div> }));
vi.mock('@/pages/invoice/Projects', () => ({ default: () => <div>ProjectsPage</div> }));
vi.mock('@/pages/invoice/InvoiceCustomerDetail', () => ({
  default: () => <div>InvoiceCustomerDetailPage</div>,
}));
vi.mock('@/pages/invoice/InvoiceProjectDetail', () => ({
  default: () => <div>InvoiceProjectDetailPage</div>,
}));
vi.mock('@/pages/invoice/CurrencyRates', () => ({ default: () => <div>CurrencyRatesPage</div> }));
vi.mock('@/pages/invoice/InvoiceCreate', () => ({ default: () => <div>InvoiceCreatePage</div> }));
vi.mock('@/pages/invoice/InvoiceEdit', () => ({ default: () => <div>InvoiceEditPage</div> }));
vi.mock('@/pages/invoice/InvoiceDetail', () => ({ default: () => <div>InvoiceDetailPage</div> }));
vi.mock('@/pages/invoice/Payments', () => ({ default: () => <div>PaymentsPage</div> }));
vi.mock('@/pages/invoice/AdvancePayments', () => ({
  default: () => <div>AdvancePaymentsPage</div>,
}));
vi.mock('@/pages/invoice/InvoiceUserManagement', () => ({
  default: () => <div>InvoiceUserManagementPage</div>,
}));
vi.mock('@/pages/interview/InterviewDashboard', () => ({
  default: () => <div>InterviewDashboardPage</div>,
}));
vi.mock('@/pages/interview/Requisitions', () => ({ default: () => <div>RequisitionsPage</div> }));
vi.mock('@/pages/interview/RequisitionDetail', () => ({
  default: () => <div>RequisitionDetailPage</div>,
}));
vi.mock('@/pages/interview/Candidates', () => ({ default: () => <div>CandidatesPage</div> }));
vi.mock('@/pages/interview/CandidateDetail', () => ({
  default: () => <div>CandidateDetailPage</div>,
}));
vi.mock('@/pages/interview/Applications', () => ({ default: () => <div>ApplicationsPage</div> }));
vi.mock('@/pages/interview/ApplicationDetail', () => ({
  default: () => <div>ApplicationDetailPage</div>,
}));
vi.mock('@/pages/interview/Sessions', () => ({ default: () => <div>SessionsPage</div> }));
vi.mock('@/pages/interview/SessionDetail', () => ({
  default: () => <div>SessionDetailPage</div>,
}));
vi.mock('@/pages/interview/Scorecards', () => ({ default: () => <div>ScorecardsPage</div> }));
vi.mock('@/pages/interview/ScorecardDetail', () => ({
  default: () => <div>ScorecardDetailPage</div>,
}));
vi.mock('@/pages/interview/InterviewSettings', () => ({
  default: () => <div>InterviewSettingsPage</div>,
}));

// Insurance routes (RequireAdmin) — InsuranceLayout is a static (non-lazy) import.
vi.mock('@/components/insurance/common/InsuranceLayout', () => ({
  default: () => (
    <div>
      InsuranceLayout
      <Outlet />
    </div>
  ),
}));
vi.mock('@/pages/insurance/Overview', () => ({ default: () => <div>OverviewPage</div> }));
vi.mock('@/pages/insurance/FinancialInsights', () => ({
  default: () => <div>FinancialInsightsPage</div>,
}));
vi.mock('@/pages/insurance/Configuration', () => ({
  default: () => <div>ConfigurationPage</div>,
}));

// AR-admin gated invoice routes.
vi.mock('@/pages/invoice/InvoiceProjectUpload', () => ({
  default: () => <div>InvoiceProjectUploadPage</div>,
}));

import App from '@/App';

function renderAt(path) {
  window.history.pushState({}, 'Test', path);
  return render(<App />);
}

describe('App routing and guards', () => {
  beforeEach(() => {
    authState.isAuthenticated = false;
    authState.user = null;
    authState.isFinance = false;
    authState.isStakeholder = false;
    authState.isInterview = false;
    authState.isAdmin = false;
    authState.isAr = false;
    authState.dashboardThrows = false;
    authState.recoverFromChunkLoadError.mockReset();
    authState.recoverFromChunkLoadError.mockResolvedValue(false);
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('renders login route for unauthenticated users', async () => {
    renderAt('/login');

    expect(await screen.findByText('LoginLayout')).toBeInTheDocument();
    expect(screen.getByText('LoginPage')).toBeInTheDocument();
    expect(screen.getByText('PwaInstallPrompt')).toBeInTheDocument();
    expect(screen.getByText('Toaster')).toBeInTheDocument();
  });

  it('allows vscode login flow even when authenticated', async () => {
    authState.isAuthenticated = true;
    const encodedState = window.btoa(JSON.stringify({ vscode: true }));

    renderAt(`/login?state=${encodedState}`);

    expect(await screen.findByText('LoginLayout')).toBeInTheDocument();
    expect(screen.getByText('LoginPage')).toBeInTheDocument();
  });

  it('allows pulse extension login when redirect_uri is present and user is authenticated', async () => {
    authState.isAuthenticated = true;
    const redirectUri = encodeURIComponent(
      'vscode://aziron.aziron-pulse-review/auth/callback?state=test-state'
    );

    renderAt(`/login?redirect_uri=${redirectUri}`);

    expect(await screen.findByText('LoginLayout')).toBeInTheDocument();
    expect(screen.getByText('LoginPage')).toBeInTheDocument();
  });

  it('redirects authenticated users away from guest login page', async () => {
    authState.isAuthenticated = true;

    renderAt('/login?state=not-json');
    expect(await screen.findByText('DashboardPage')).toBeInTheDocument();
  });

  it('redirects auth callback to login with original query when unauthenticated', async () => {
    renderAt('/auth/callback?code=abc');
    expect(await screen.findByText('LoginLayout')).toBeInTheDocument();
  });

  it('redirects auth callback to dashboard when authenticated', async () => {
    authState.isAuthenticated = true;

    renderAt('/auth/callback?code=abc');
    expect(await screen.findByText('DashboardPage')).toBeInTheDocument();
  });

  it('routes authenticated vscode SSO callbacks back through login', async () => {
    authState.isAuthenticated = true;
    const state = window.btoa(
      JSON.stringify({
        vscode: true,
        redirectUri: 'vscode://aziron.aziron-pulse-review/auth/callback?state=s1',
      })
    );

    renderAt(`/auth/callback?code=abc&state=${encodeURIComponent(state)}`);

    expect(await screen.findByText('LoginLayout')).toBeInTheDocument();
    expect(screen.getByText('LoginPage')).toBeInTheDocument();
  });

  it('redirects unauthenticated protected paths to login', async () => {
    renderAt('/dashboard');

    expect(await screen.findByText('LoginLayout')).toBeInTheDocument();
    expect(screen.getByText('LoginPage')).toBeInTheDocument();
  });

  it('routes root index to dashboard for authenticated users', async () => {
    authState.isAuthenticated = true;

    renderAt('/');
    expect(await screen.findByText('DashboardPage')).toBeInTheDocument();
  });

  it.each([
    ['/skills', 'SkillsPage'],
    ['/skills/new', 'SkillEditorPage'],
    ['/skills/skill-1/edit', 'SkillEditorPage'],
  ])('allows authenticated users to reach %s', async (path, expectedPage) => {
    authState.isAuthenticated = true;

    renderAt(path);
    expect(await screen.findByText(expectedPage)).toBeInTheDocument();
  });

  it('blocks disabled feature routes in prod', async () => {
    authState.isAuthenticated = true;
    vi.stubEnv('VITE_ENV', 'prod');

    renderAt('/logs');
    expect(await screen.findByText('DashboardPage')).toBeInTheDocument();
  });

  it('allows feature routes in non-prod', async () => {
    authState.isAuthenticated = true;
    vi.stubEnv('VITE_ENV', 'dev');

    renderAt('/logs');
    expect(await screen.findByText('LogsPage')).toBeInTheDocument();
  });

  it('allows connectors and workspace routes in non-prod', async () => {
    authState.isAuthenticated = true;
    vi.stubEnv('VITE_ENV', 'dev');

    renderAt('/connectors');
    expect(await screen.findByText('ConnectorsPage')).toBeInTheDocument();
  });

  it('allows workspace route in non-prod', async () => {
    authState.isAuthenticated = true;
    vi.stubEnv('VITE_ENV', 'dev');

    renderAt('/workspace');
    expect(await screen.findByText('WorkspacePage')).toBeInTheDocument();
  });

  it('blocks invoice reports for users without finance/stakeholder roles', async () => {
    authState.isAuthenticated = true;

    renderAt('/invoice-reports/receivables');
    expect(await screen.findByText('DashboardPage')).toBeInTheDocument();
  });

  it('allows invoice reports for stakeholder users', async () => {
    authState.isAuthenticated = true;
    authState.isStakeholder = true;

    renderAt('/invoice-reports/customer-revenue');
    expect(await screen.findByText('CustomerRevenueReportPage')).toBeInTheDocument();
  });

  it('allows invoice reports for finance users', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;

    renderAt('/invoice-reports/project-revenue');
    expect(await screen.findByText('ProjectRevenueReportPage')).toBeInTheDocument();
  });

  it('redirects legacy project-msa invoice report route to project-sow', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;

    renderAt('/invoice-reports/project-msa');
    expect(await screen.findByText('ProjectSowReportPage')).toBeInTheDocument();
  });

  it('enforces finance-only invoice management', async () => {
    authState.isAuthenticated = true;

    renderAt('/invoices/list');
    expect(await screen.findByText('DashboardPage')).toBeInTheDocument();
  });

  it('allows finance users to access invoice management', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;

    renderAt('/invoices/list');
    expect(await screen.findByText('InvoiceListPage')).toBeInTheDocument();
  });

  it('blocks Talent Assurance routes for users without TA access', async () => {
    authState.isAuthenticated = true;

    renderAt('/interview/dashboard');
    expect(await screen.findByText('DashboardPage')).toBeInTheDocument();
  });

  it.each([
    ['/interview', 'RequisitionsPage'],
    ['/interview/dashboard', 'InterviewDashboardPage'],
    ['/interview/requisitions', 'RequisitionsPage'],
    ['/interview/requisitions/req-1', 'RequisitionDetailPage'],
    ['/interview/candidates', 'CandidatesPage'],
    ['/interview/candidates/cand-1', 'CandidateDetailPage'],
    ['/interview/applications', 'ApplicationsPage'],
    ['/interview/applications/app-1', 'ApplicationDetailPage'],
    ['/interview/sessions', 'SessionsPage'],
    ['/interview/sessions/sess-1', 'SessionDetailPage'],
    ['/interview/scorecards', 'ScorecardsPage'],
    ['/interview/scorecards/eval-1', 'ScorecardDetailPage'],
    ['/interview/settings', 'InterviewSettingsPage'],
  ])('allows Talent Assurance access to %s', async (path, expectedPage) => {
    authState.isAuthenticated = true;
    authState.isInterview = true;

    renderAt(path);
    expect(await screen.findByText(expectedPage)).toBeInTheDocument();
  });

  it('uses global error boundary and invokes chunk-load recovery callback', async () => {
    authState.isAuthenticated = true;
    authState.dashboardThrows = true;

    renderAt('/dashboard');

    expect(
      await screen.findByText('Something went wrong. Please refresh the page.')
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(authState.recoverFromChunkLoadError).toHaveBeenCalled();
    });
  });

  it('renders protected 404 for unknown route', async () => {
    authState.isAuthenticated = true;

    renderAt('/unknown-protected-path');
    expect(await screen.findByText('NotFoundPage')).toBeInTheDocument();
  });

  it('redirects non-admin users away from insurance routes to dashboard', async () => {
    authState.isAuthenticated = true;
    authState.isAdmin = false;

    renderAt('/insurance/overview');
    expect(await screen.findByText('DashboardPage')).toBeInTheDocument();
  });

  it('redirects unauthenticated users to login from insurance routes', async () => {
    authState.isAuthenticated = false;

    renderAt('/insurance/overview');
    expect(await screen.findByText('LoginLayout')).toBeInTheDocument();
  });

  it('allows admin users to reach the insurance overview page', async () => {
    authState.isAuthenticated = true;
    authState.isAdmin = true;

    renderAt('/insurance/overview');
    expect(await screen.findByText('OverviewPage')).toBeInTheDocument();
    expect(screen.getByText('InsuranceLayout')).toBeInTheDocument();
  });

  it('routes the insurance index to overview for admin users', async () => {
    authState.isAuthenticated = true;
    authState.isAdmin = true;

    renderAt('/insurance');
    expect(await screen.findByText('OverviewPage')).toBeInTheDocument();
  });

  it('allows admin users to reach the insurance financial insights page', async () => {
    authState.isAuthenticated = true;
    authState.isAdmin = true;

    renderAt('/insurance/financial-insights');
    expect(await screen.findByText('FinancialInsightsPage')).toBeInTheDocument();
  });

  it('allows admin users to reach the insurance configuration page', async () => {
    authState.isAuthenticated = true;
    authState.isAdmin = true;

    renderAt('/insurance/configuration');
    expect(await screen.findByText('ConfigurationPage')).toBeInTheDocument();
  });

  it('blocks non-AR-admin finance users from invoice create routes', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;
    authState.isAr = false;

    renderAt('/invoices/create');
    expect(await screen.findByText('InvoiceListPage')).toBeInTheDocument();
  });

  it('allows AR-admin finance users to reach the invoice create route', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;
    authState.isAr = true;

    renderAt('/invoices/create');
    expect(await screen.findByText('InvoiceCreatePage')).toBeInTheDocument();
  });

  it('blocks non-AR-admin finance users from invoice user management', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;
    authState.isAr = false;

    renderAt('/invoice-users');
    expect(await screen.findByText('InvoiceListPage')).toBeInTheDocument();
  });

  it('allows AR-admin finance users to reach invoice user management', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;
    authState.isAr = true;

    renderAt('/invoice-users');
    expect(await screen.findByText('InvoiceUserManagementPage')).toBeInTheDocument();
  });

  it('hands off app-connect OAuth callbacks to the backend', async () => {
    // Build an app-connect state token: base64url( JSON({ p: 'conn-1' }) ).
    const json = JSON.stringify({ p: 'conn-1' });
    const b64 = window.btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const state = `${b64}.sig`;
    const search = `?code=the-code&state=${encodeURIComponent(state)}`;

    window.history.pushState({}, 'Test', `/auth/callback${search}`);

    const replaceSpy = vi.fn();
    const originalLocation = window.location;
    // jsdom's location.replace is non-configurable, so swap the whole location
    // object with a stand-in (history is untouched, so BrowserRouter still works).
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, search, replace: replaceSpy },
    });

    try {
      render(<App />);
      await waitFor(() => {
        expect(replaceSpy).toHaveBeenCalled();
      });
      expect(replaceSpy.mock.calls[0][0]).toContain('/api/v1/app-connections/conn-1/callback');
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
    }
  });

  it('falls through to login when the callback state is not app-connect', async () => {
    authState.isAuthenticated = false;
    // A two-part state whose first segment decodes to JSON without a `p` field.
    const json = JSON.stringify({ notP: true });
    const b64 = window.btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const state = `${b64}.sig`;

    renderAt(`/auth/callback?code=the-code&state=${encodeURIComponent(state)}`);
    expect(await screen.findByText('LoginLayout')).toBeInTheDocument();
  });
});
