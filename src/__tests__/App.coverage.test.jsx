import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Outlet } from 'react-router-dom';

// Complementary coverage for src/App.jsx. The sibling App.test.jsx already
// covers the common guards/routes; this file targets the still-uncovered
// branches: RequireAdmin (insurance), RequireArAdmin (invoice create/edit),
// RequireFinance/RequireInvoiceReportsAccess/RequireInterviewAdmin
// unauthenticated redirects, the AuthCallbackRedirect app-connect handoff,
// and the lazy page modules that the existing suite never navigates to.

const authState = vi.hoisted(() => ({
  isAuthenticated: false,
  user: null,
  isAdmin: false,
  isArAdmin: false,
  isFinance: false,
  isStakeholder: false,
  isInterview: false,
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ isAuthenticated: authState.isAuthenticated, user: authState.user }),
  isAdminUser: () => authState.isAdmin,
  isArAdmin: () => authState.isArAdmin,
  isFinanceUser: () => authState.isFinance,
  isStakeholdersUser: () => authState.isStakeholder,
  isInterviewAdminUser: () => authState.isInterview,
  isSignalUser: () => authState.isAdmin,
  isSignalAdmin: () => authState.isAdmin,
}));

vi.mock('@/utils/chunkLoadRecovery', () => ({
  recoverFromChunkLoadError: () => Promise.resolve(false),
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

vi.mock('@/components/insurance/common/InsuranceLayout', () => ({
  default: () => (
    <div>
      InsuranceLayout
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

vi.mock('@/components/profile/ProfileLayout', () => ({
  default: () => (
    <div>
      ProfileLayout
      <Outlet />
    </div>
  ),
}));

// Simple page stubs. Mocks do not carry across test files, so every lazy
// import referenced by App.jsx must resolve here.
const pageStub = (label) => ({ default: () => <div>{label}</div> });

vi.mock('@/pages/Login', () => pageStub('LoginPage'));
vi.mock('@/pages/SsoHandoff', () => pageStub('SsoHandoffPage'));
vi.mock('@/pages/SsoLogout', () => pageStub('SsoLogoutPage'));
vi.mock('@/pages/NotFound', () => pageStub('NotFoundPage'));
vi.mock('@/pages/Dashboard', () => pageStub('DashboardPage'));
vi.mock('@/pages/Agents', () => pageStub('AgentsPage'));
vi.mock('@/components/agent/CreateAgent', () => pageStub('CreateAgentPage'));
vi.mock('@/components/agent/EditAgent', () => pageStub('EditAgentPage'));
vi.mock('@/pages/Flows', () => pageStub('FlowsPage'));
vi.mock('@/pages/FlowCreate', () => pageStub('FlowCreatePage'));
vi.mock('@/pages/FlowEdit', () => pageStub('FlowEditPage'));
vi.mock('@/pages/Skills', () => pageStub('SkillsPage'));
vi.mock('@/pages/SkillEditor', () => pageStub('SkillEditorPage'));
vi.mock('@/pages/Logs', () => pageStub('LogsPage'));
vi.mock('@/pages/Vaults', () => pageStub('VaultsPage'));
vi.mock('@/pages/Connectors', () => pageStub('ConnectorsPage'));
vi.mock('@/pages/Templates', () => pageStub('TemplatesPage'));
vi.mock('@/pages/Usage', () => pageStub('UsagePage'));
vi.mock('@/pages/Resources', () => pageStub('ResourcesPage'));
vi.mock('@/pages/Settings', () => pageStub('SettingsPage'));
vi.mock('@/pages/KnowledgeHub', () => pageStub('KnowledgeHub'));
vi.mock('@/pages/Workspace', () => pageStub('WorkspacePage'));
vi.mock('@/pages/Notebooks', () => pageStub('NotebooksPage'));
vi.mock('@/pages/Models', () => pageStub('ModelsPage'));
vi.mock('@/pages/ProfileOverview', () => pageStub('ProfileOverviewPage'));
vi.mock('@/pages/ProfileInsurance', () => ({
  default: () => (
    <div>
      ProfileInsurancePage
      <Outlet />
    </div>
  ),
}));
vi.mock('@/pages/ProfileInsuranceOverview', () => pageStub('ProfileInsuranceOverviewPage'));
vi.mock('@/pages/ProfileInsuranceEnrollment', () => pageStub('ProfileInsuranceEnrollmentPage'));
vi.mock('@/pages/ProfileInsuranceSubmitted', () => pageStub('ProfileInsuranceSubmittedPage'));
vi.mock('@/pages/Marketplace', () => pageStub('MarketplacePage'));
vi.mock('@/pages/Pulse/PulseLayout', () => ({
  default: () => (
    <div>
      PulseLayout
      <Outlet />
    </div>
  ),
}));
vi.mock('@/pages/Pulse/PulseDashboard', () => pageStub('PulseDashboardPage'));
vi.mock('@/pages/Pulse/PulsePrReviewOverview', () => pageStub('PulsePrReviewOverviewPage'));
vi.mock('@/pages/Pulse/PulseSettings', () => pageStub('PulseSettingsPage'));
vi.mock('@/pages/Pulse/PulseSessionDetail', () => pageStub('PulseSessionDetailPage'));
vi.mock('@/pages/Pulse/PulseTickets', () => pageStub('PulseTicketsPage'));
vi.mock('@/pages/Pulse/PulseTicketDetail', () => pageStub('PulseTicketDetailPage'));
vi.mock('@/pages/Pulse/agent/PulseAgent', () => pageStub('PulseAgentPage'));
vi.mock('@/pages/Canvas/CanvasProjects', () => pageStub('CanvasProjectsPage'));
vi.mock('@/pages/Canvas/CanvasBuilder', () => pageStub('CanvasBuilderPage'));
vi.mock('@/pages/Canvas/CanvasPublished', () => pageStub('CanvasPublishedPage'));

vi.mock('@/pages/invoice/Customers', () => pageStub('CustomersPage'));
vi.mock('@/pages/invoice/Projects', () => pageStub('ProjectsPage'));
vi.mock('@/pages/invoice/InvoiceCustomerDetail', () => pageStub('InvoiceCustomerDetailPage'));
vi.mock('@/pages/invoice/InvoiceProjectDetail', () => pageStub('InvoiceProjectDetailPage'));
vi.mock('@/pages/invoice/InvoiceProjectUpload', () => pageStub('InvoiceProjectUploadPage'));
vi.mock('@/pages/invoice/CurrencyRates', () => pageStub('CurrencyRatesPage'));
vi.mock('@/pages/invoice/InvoiceList', () => pageStub('InvoiceListPage'));
vi.mock('@/pages/invoice/CreditNotes', () => pageStub('CreditNotesPage'));
vi.mock('@/pages/invoice/InvoiceCreate', () => pageStub('InvoiceCreatePage'));
vi.mock('@/pages/invoice/InvoiceEdit', () => pageStub('InvoiceEditPage'));
vi.mock('@/pages/invoice/InvoiceDetail', () => pageStub('InvoiceDetailPage'));
vi.mock('@/pages/invoice/Payments', () => pageStub('PaymentsPage'));
vi.mock('@/pages/invoice/AdvancePayments', () => pageStub('AdvancePaymentsPage'));
vi.mock('@/pages/invoice/Reports', () => pageStub('ReportsPage'));
vi.mock('@/pages/invoice/reports/ReceivablesOverdueReport', () =>
  pageStub('ReceivablesReportPage')
);
vi.mock('@/pages/invoice/reports/CustomerRevenueReport', () =>
  pageStub('CustomerRevenueReportPage')
);
vi.mock('@/pages/invoice/reports/ProjectRevenueReport', () => pageStub('ProjectRevenueReportPage'));
vi.mock('@/pages/invoice/reports/PendingInvoiceReport', () => pageStub('PendingInvoiceReportPage'));
vi.mock('@/pages/invoice/reports/CustomerMsaReport', () => pageStub('CustomerMsaReportPage'));
vi.mock('@/pages/invoice/reports/ProjectSowReport', () => pageStub('ProjectSowReportPage'));

vi.mock('@/pages/interview/InterviewDashboard', () => pageStub('InterviewDashboardPage'));
vi.mock('@/pages/interview/Requisitions', () => pageStub('RequisitionsPage'));
vi.mock('@/pages/interview/RequisitionDetail', () => pageStub('RequisitionDetailPage'));
vi.mock('@/pages/interview/Candidates', () => pageStub('CandidatesPage'));
vi.mock('@/pages/interview/CandidateDetail', () => pageStub('CandidateDetailPage'));
vi.mock('@/pages/interview/Applications', () => pageStub('ApplicationsPage'));
vi.mock('@/pages/interview/ApplicationDetail', () => pageStub('ApplicationDetailPage'));
vi.mock('@/pages/interview/Sessions', () => pageStub('SessionsPage'));
vi.mock('@/pages/interview/SessionDetail', () => pageStub('SessionDetailPage'));
vi.mock('@/pages/interview/CandidateRoom', () => pageStub('CandidateRoomPage'));
vi.mock('@/pages/interview/Scorecards', () => pageStub('ScorecardsPage'));
vi.mock('@/pages/interview/ScorecardDetail', () => pageStub('ScorecardDetailPage'));
vi.mock('@/pages/interview/InterviewSettings', () => pageStub('InterviewSettingsPage'));

vi.mock('@/pages/insurance/Overview', () => pageStub('OverviewPage'));
vi.mock('@/pages/insurance/FinancialInsights', () => pageStub('FinancialInsightsPage'));
vi.mock('@/pages/insurance/Configuration', () => pageStub('ConfigurationPage'));

import App from '@/App';

function renderAt(path) {
  // Unmount any previous render so tests that navigate multiple times do not
  // leave duplicate trees mounted (which makes findByText ambiguous).
  cleanup();
  window.history.pushState({}, 'Test', path);
  return render(<App />);
}

describe('App.jsx complementary coverage', () => {
  beforeEach(() => {
    authState.isAuthenticated = false;
    authState.user = null;
    authState.isAdmin = false;
    authState.isArAdmin = false;
    authState.isFinance = false;
    authState.isStakeholder = false;
    authState.isInterview = false;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // --- AuthCallbackRedirect: app-connect handoff (lines 250-269) ---
  it('hands off app-connect OAuth callback to the backend', async () => {
    // state is a two-part token; first part is base64url JSON with a "p"
    // (provider) field, which marks this as an app-connection callback.
    const payload = window.btoa(JSON.stringify({ p: 'slack' }));
    const state = `${payload}.signaturepart`;
    const search = `?code=the-code&state=${encodeURIComponent(state)}`;

    // location.replace is non-configurable in jsdom, so swap window.location
    // for a complete stub. Mirror every field BrowserRouter reads so the
    // router stays consistent (a partial stub desyncs it and spins).
    const replace = vi.fn();
    const originalLocation = window.location;
    delete window.location;
    window.location = {
      href: `http://localhost/auth/callback${search}`,
      origin: 'http://localhost',
      protocol: 'http:',
      host: 'localhost',
      hostname: 'localhost',
      port: '',
      pathname: '/auth/callback',
      search,
      hash: '',
      ancestorOrigins: [],
      assign: vi.fn(),
      reload: vi.fn(),
      replace,
      toString: () => `http://localhost/auth/callback${search}`,
    };

    vi.stubEnv('VITE_BACKEND_BASE_URL', 'https://api.example.com/');

    renderAt(`/auth/callback${search}`);

    await waitFor(() => {
      expect(replace).toHaveBeenCalledTimes(1);
    });
    const target = replace.mock.calls[0][0];
    expect(target).toContain('https://api.example.com/api/v1/app-connections/slack/callback');
    expect(target).toContain('code=the-code');

    window.location = originalLocation;
  });

  it('falls through to normal SSO when app-connect state has no provider', async () => {
    authState.isAuthenticated = true;
    // Valid two-part base64url state but payload without "p" -> normal flow.
    const payload = window.btoa(JSON.stringify({ foo: 'bar' }));
    const state = `${payload}.sig`;
    renderAt(`/auth/callback?code=c1&state=${encodeURIComponent(state)}`);
    expect(await screen.findByText('DashboardPage')).toBeInTheDocument();
  });

  it('falls through to normal SSO when callback has no code/state params', async () => {
    renderAt('/auth/callback');
    expect(await screen.findByText('LoginLayout')).toBeInTheDocument();
  });

  // --- RequireGuest malformed state branch (lines 208-215) ---
  it('ignores a malformed base64 state param on the login guard', async () => {
    authState.isAuthenticated = true;
    // Non-base64 string triggers the catch branch; user stays redirected.
    renderAt('/login?state=%%%not-base64%%%');
    expect(await screen.findByText('DashboardPage')).toBeInTheDocument();
  });

  // --- RequireAdmin / Insurance routes (lines 185-196, 383-392) ---
  it('redirects non-admin users away from insurance routes', async () => {
    authState.isAuthenticated = true;
    authState.isAdmin = false;
    renderAt('/insurance/overview');
    expect(await screen.findByText('DashboardPage')).toBeInTheDocument();
  });

  it('redirects unauthenticated users from insurance routes to login', async () => {
    renderAt('/insurance/overview');
    expect(await screen.findByText('LoginLayout')).toBeInTheDocument();
  });

  it('routes admin users through insurance index to overview', async () => {
    authState.isAuthenticated = true;
    authState.isAdmin = true;
    renderAt('/insurance');
    expect(await screen.findByText('OverviewPage')).toBeInTheDocument();
    expect(screen.getByText('InsuranceLayout')).toBeInTheDocument();
  });

  it('renders insurance financial insights for admin users', async () => {
    authState.isAuthenticated = true;
    authState.isAdmin = true;
    renderAt('/insurance/financial-insights');
    expect(await screen.findByText('FinancialInsightsPage')).toBeInTheDocument();
  });

  it('renders insurance configuration page (outside layout) for admin users', async () => {
    authState.isAuthenticated = true;
    authState.isAdmin = true;
    renderAt('/insurance/configuration');
    expect(await screen.findByText('ConfigurationPage')).toBeInTheDocument();
  });

  // --- RequireFinance unauthenticated redirect (line 129) ---
  it('redirects unauthenticated users from invoice management to login', async () => {
    renderAt('/invoices/list');
    expect(await screen.findByText('LoginLayout')).toBeInTheDocument();
  });

  // --- RequireInvoiceReportsAccess unauthenticated redirect (line 159) ---
  it('redirects unauthenticated users from invoice reports to login', async () => {
    renderAt('/invoice-reports');
    expect(await screen.findByText('LoginLayout')).toBeInTheDocument();
  });

  // --- RequireInterviewAdmin unauthenticated redirect (line 174) ---
  it('redirects unauthenticated users from interview routes to login', async () => {
    renderAt('/interview/dashboard');
    expect(await screen.findByText('LoginLayout')).toBeInTheDocument();
  });

  // --- RequireArAdmin: nested guard inside finance invoice routes (140-151) ---
  it('blocks non-AR-admin finance users from creating invoices', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;
    authState.isArAdmin = false;
    renderAt('/invoices/create');
    // RequireArAdmin -> Navigate to /invoices/list
    expect(await screen.findByText('InvoiceListPage')).toBeInTheDocument();
  });

  it('allows AR-admin finance users to create invoices', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;
    authState.isArAdmin = true;
    renderAt('/invoices/create');
    expect(await screen.findByText('InvoiceCreatePage')).toBeInTheDocument();
  });

  it('allows AR-admin finance users to edit invoices', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;
    authState.isArAdmin = true;
    renderAt('/invoices/inv-1/edit');
    expect(await screen.findByText('InvoiceEditPage')).toBeInTheDocument();
  });

  it('allows AR-admin finance users to upload to a project', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;
    authState.isArAdmin = true;
    renderAt('/invoice-projects/proj-1/upload');
    expect(await screen.findByText('InvoiceProjectUploadPage')).toBeInTheDocument();
  });

  it('allows non-AR-admin finance users to upload to a project', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;
    authState.isArAdmin = false;
    renderAt('/invoice-projects/proj-1/upload');
    expect(await screen.findByText('InvoiceProjectUploadPage')).toBeInTheDocument();
  });

  it('blocks authenticated non-finance users from uploading to a project', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = false;
    authState.isArAdmin = false;
    renderAt('/invoice-projects/proj-1/upload');
    expect(await screen.findByText('DashboardPage')).toBeInTheDocument();
    expect(screen.queryByText('InvoiceProjectUploadPage')).not.toBeInTheDocument();
  });

  it('blocks authenticated non-finance users from credit notes', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = false;
    renderAt('/credit-notes');
    expect(await screen.findByText('DashboardPage')).toBeInTheDocument();
    expect(screen.queryByText('CreditNotesPage')).not.toBeInTheDocument();
  });

  it('allows finance users to access credit notes', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;
    renderAt('/credit-notes');
    expect(await screen.findByText('CreditNotesPage')).toBeInTheDocument();
  });

  it('redirects invoices index to invoice-reports for finance users', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;
    authState.isStakeholder = true;
    renderAt('/invoices');
    expect(await screen.findByText('ReportsPage')).toBeInTheDocument();
  });

  it('redirects invoices/dashboard to the invoice list for finance users', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;
    renderAt('/invoices/dashboard');
    expect(await screen.findByText('InvoiceListPage')).toBeInTheDocument();
  });

  it('renders invoice detail page for finance users', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;
    renderAt('/invoices/inv-9');
    expect(await screen.findByText('InvoiceDetailPage')).toBeInTheDocument();
  });

  it('renders invoice customers, projects, currency rates, and payments', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;

    renderAt('/invoice-customers');
    expect(await screen.findByText('CustomersPage')).toBeInTheDocument();

    renderAt('/invoice-customers/cust-1');
    expect(await screen.findByText('InvoiceCustomerDetailPage')).toBeInTheDocument();

    renderAt('/invoice-projects');
    expect(await screen.findByText('ProjectsPage')).toBeInTheDocument();

    renderAt('/invoice-projects/proj-1');
    expect(await screen.findByText('InvoiceProjectDetailPage')).toBeInTheDocument();

    renderAt('/currency-rates');
    expect(await screen.findByText('CurrencyRatesPage')).toBeInTheDocument();

    renderAt('/payments');
    expect(await screen.findByText('PaymentsPage')).toBeInTheDocument();

    renderAt('/payments/advance');
    expect(await screen.findByText('AdvancePaymentsPage')).toBeInTheDocument();
  });

  it('renders remaining invoice reports (pending, customer-msa)', async () => {
    authState.isAuthenticated = true;
    authState.isFinance = true;

    renderAt('/invoice-reports/pending-invoices');
    expect(await screen.findByText('PendingInvoiceReportPage')).toBeInTheDocument();

    renderAt('/invoice-reports/customer-msa');
    expect(await screen.findByText('CustomerMsaReportPage')).toBeInTheDocument();
  });

  // --- Public routes that don't require auth ---
  it('renders the SSO handoff page without authentication', async () => {
    renderAt('/sso/handoff');
    expect(await screen.findByText('SsoHandoffPage')).toBeInTheDocument();
  });

  it('renders the SSO logout bridge without authentication', async () => {
    renderAt('/sso/logout');
    expect(await screen.findByText('SsoLogoutPage')).toBeInTheDocument();
  });

  it('renders the public published canvas page without authentication', async () => {
    renderAt('/canvas/p/my-slug');
    expect(await screen.findByText('CanvasPublishedPage')).toBeInTheDocument();
  });

  it('renders the public candidate interview room without authentication', async () => {
    renderAt('/interview/room/sess-xyz');
    expect(await screen.findByText('CandidateRoomPage')).toBeInTheDocument();
  });

  // --- Protected page modules not visited by the existing suite ---
  it.each([
    ['/agents', 'AgentsPage'],
    ['/create-agent', 'CreateAgentPage'],
    ['/agents/a-1/edit', 'EditAgentPage'],
    ['/flows', 'FlowsPage'],
    ['/create-flow', 'FlowCreatePage'],
    ['/flows/f-1', 'FlowEditPage'],
    ['/skills', 'SkillsPage'],
    ['/skills/new', 'SkillEditorPage'],
    ['/skills/skill-1/edit', 'SkillEditorPage'],
    ['/vaults', 'VaultsPage'],
    ['/templates', 'TemplatesPage'],
    ['/usage', 'UsagePage'],
    ['/resources', 'ResourcesPage'],
    ['/marketplace', 'MarketplacePage'],
    ['/pulse', 'PulseDashboardPage'],
    ['/pulse/pr-review', 'PulsePrReviewOverviewPage'],
    ['/pulse/settings', 'PulseSettingsPage'],
    ['/pulse/tickets', 'PulseTicketsPage'],
    ['/pulse/tickets/t-1', 'PulseTicketDetailPage'],
    ['/pulse/agent/s-1', 'PulseAgentPage'],
    ['/pulse/sessions/s-1', 'PulseSessionDetailPage'],
    ['/canvas', 'CanvasProjectsPage'],
    ['/canvas/proj-1', 'CanvasBuilderPage'],
    ['/knowledge-hub', 'KnowledgeHub'],
    ['/notebooks', 'NotebooksPage'],
    ['/notebooks/nb-1', 'NotebooksPage'],
    ['/models', 'ModelsPage'],
    ['/dashboard/conv-1', 'DashboardPage'],
  ])('renders %s for authenticated users', async (path, expected) => {
    authState.isAuthenticated = true;
    renderAt(path);
    expect(await screen.findByText(expected)).toBeInTheDocument();
  });

  it('redirects pulse/code-search back to pulse', async () => {
    authState.isAuthenticated = true;

    renderAt('/pulse/code-search');
    expect(await screen.findByText('PulseDashboardPage')).toBeInTheDocument();
  });

  it('redirects bare /settings to the account tab', async () => {
    authState.isAuthenticated = true;
    renderAt('/settings');
    expect(await screen.findByText('SettingsPage')).toBeInTheDocument();
  });

  it('renders nested settings sub-action routes', async () => {
    authState.isAuthenticated = true;
    renderAt('/settings/account/edit/avatar');
    expect(await screen.findByText('SettingsPage')).toBeInTheDocument();
  });

  // --- Profile layout and nested insurance enrollment routes (350-364) ---
  it('renders the profile overview at the profile index', async () => {
    authState.isAuthenticated = true;
    renderAt('/profile');
    expect(await screen.findByText('ProfileOverviewPage')).toBeInTheDocument();
  });

  it('renders the profile insurance overview at its index', async () => {
    authState.isAuthenticated = true;
    renderAt('/profile/insurance');
    expect(await screen.findByText('ProfileInsuranceOverviewPage')).toBeInTheDocument();
  });

  it('renders the profile insurance enrollment route', async () => {
    authState.isAuthenticated = true;
    renderAt('/profile/insurance/enrollment');
    expect(await screen.findByText('ProfileInsuranceEnrollmentPage')).toBeInTheDocument();
  });

  it('renders the profile insurance submitted route', async () => {
    authState.isAuthenticated = true;
    renderAt('/profile/insurance/submitted');
    expect(await screen.findByText('ProfileInsuranceSubmittedPage')).toBeInTheDocument();
  });

  it('redirects unknown profile insurance subpaths back to insurance', async () => {
    authState.isAuthenticated = true;
    renderAt('/profile/insurance/nope');
    expect(await screen.findByText('ProfileInsuranceOverviewPage')).toBeInTheDocument();
  });

  it('redirects unknown profile subpaths back to the profile root', async () => {
    authState.isAuthenticated = true;
    renderAt('/profile/nope');
    expect(await screen.findByText('ProfileOverviewPage')).toBeInTheDocument();
  });

  // --- Interview detail route not covered by the existing suite ---
  it('renders interview applications detail for TA admins', async () => {
    authState.isAuthenticated = true;
    authState.isInterview = true;
    renderAt('/interview/applications/app-9');
    expect(await screen.findByText('ApplicationDetailPage')).toBeInTheDocument();
  });
});
