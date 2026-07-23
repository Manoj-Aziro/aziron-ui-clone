import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Customers from '../Customers';
import Projects from '../Projects';
import InvoiceList from '../InvoiceList';
import InvoiceDetail from '../InvoiceDetail';
import InvoiceEdit from '../InvoiceEdit';
import Payments from '../Payments';
import RevenueReport from '../reports/RevenueReport';
import CustomerRevenueReport from '../reports/CustomerRevenueReport';
import ProjectRevenueReport from '../reports/ProjectRevenueReport';
import DivisionRevenueReport from '../reports/DivisionRevenueReport';
import PaymentTrends from '../reports/PaymentTrends';

const mockDispatch = vi.fn();
const mockNavigate = vi.fn();
const INVOICE_CURRENCY_PREFERENCE_KEY = 'invoice_currency_preference';

let mockState;
let mockAuthUser;

const humanizeTranslationKey = (value = '') =>
  String(value)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options = {}) => {
      const overrides = {
        'customers.title': 'Customers',
        'projects.title': 'Projects',
        'list.title': 'Invoices',
        'payments.title': 'Payments',
        'common.backToReports': 'Back to reports',
        'revenue.title': 'Revenue Analysis',
        'divisionRevenue.title': 'Month on Month Revenue Report',
        'customerRevenue.title': 'Customer Revenue Report',
        'projectRevenue.title': 'Project Revenue Report',
        'paymentTrends.title': 'Payment Trends',
        'detail.editButton': 'Edit',
        'detail.lock.button': 'Lock Invoice',
        'detail.unlock.button': 'Unlock Invoice',
        'detail.unlock.title': 'Unlock Invoice',
      };

      if (Object.prototype.hasOwnProperty.call(overrides, key)) {
        return overrides[key];
      }

      if (options?.defaultValue) {
        return options.defaultValue;
      }

      const parts = String(key || '')
        .split('.')
        .filter(Boolean);
      if (parts.length === 0) {
        return '';
      }

      const lastPart = parts[parts.length - 1];
      if (lastPart === 'title' && parts.length > 1) {
        return humanizeTranslationKey(parts[parts.length - 2]);
      }

      return humanizeTranslationKey(lastPart);
    },
  }),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (selector) => selector(mockState),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');

  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ user: mockAuthUser }),
  useAuthUser: () => mockAuthUser,
  isArAdmin: (user) => Array.isArray(user?.groups) && user.groups.includes('ar_admin'),
  isFinanceUser: (user) =>
    Array.isArray(user?.groups) &&
    user.groups.some((group) => ['ar_admin', 'ar_user'].includes(group)),
}));

const createBaseState = () => ({
  auth: {
    user: { groups: ['ar_admin'] },
    token: 'test-token',
  },
  customer: {
    customers: [
      {
        id: 'cust-1',
        name: 'Acme Corp',
        billing_book: 'India Billing',
        division: 'Aziro India',
        team_category: 'Digital',
        supported_currencies: ['USD'],
        status: 'active',
      },
    ],
    allCustomers: [
      {
        id: 'cust-1',
        name: 'Acme Corp',
      },
    ],
    loading: false,
    error: null,
    pagination: {
      page: 1,
      limit: 25,
      total: 1,
      totalPages: 1,
    },
  },
  project: {
    projects: [
      {
        id: 'proj-1',
        name: 'Platform Revamp',
        project_code: 'ACM-PLAT-1',
        customer_id: 'cust-1',
        billing_type: 'fixed_price',
        gst_applicable: true,
        gst_percentage: 18,
        status: 'active',
      },
    ],
    allProjects: [
      {
        id: 'proj-1',
        name: 'Platform Revamp',
      },
    ],
    loading: false,
    error: null,
    pagination: {
      page: 1,
      limit: 25,
      total: 1,
      totalPages: 1,
    },
  },
  invoice: {
    invoices: [
      {
        id: 'inv-1',
        invoice_number: 'INV-001',
        invoice_date: '2026-03-01',
        customer_id: 'cust-1',
        project_id: 'proj-1',
        customer: { id: 'cust-1', name: 'Acme Corp' },
        project: { id: 'proj-1', name: 'Platform Revamp' },
        total_amount: 1000,
        outstanding_amount: 250,
        gross_revenue: 850,
        month: 'March',
        year: 2026,
        division: 'Aziro India',
        status: 'open',
        currency: 'USD',
        created_at: '2026-03-02T00:00:00Z',
      },
    ],
    currentInvoice: null,
    loading: false,
    error: null,
    pagination: {
      page: 1,
      limit: 25,
      total: 1,
      totalPages: 1,
    },
    filters: {
      status: '',
      customerId: '',
      projectId: '',
      division: '',
      team: '',
      dateFrom: '',
      dateTo: '',
    },
  },
  payment: {
    payments: [
      {
        id: 'pay-1',
        payment_date: '2026-03-05',
        reference_number: 'REF-123',
        customer_id: 'cust-1',
        invoice_id: 'inv-1',
        payment_amount: 750,
        payment_method: 'ACH',
        currency: 'USD',
      },
    ],
    currentPayment: null,
    advancePayments: [],
    loading: false,
    error: null,
    pagination: {
      page: 1,
      limit: 50,
      total: 1,
      totalPages: 1,
    },
  },
  creditNote: {
    creditNotes: [],
    loading: false,
    error: null,
    pagination: {
      page: 1,
      limit: 50,
      total: 0,
      totalPages: 0,
    },
  },
  report: {
    revenue: {
      data: [
        { period: 'March 2026', total_revenue: 5000, total_invoices: 3 },
        { period: 'April 2026', total_revenue: 2500, total_invoices: 2 },
      ],
    },
    paymentTrends: {
      data: [
        { period: 'Mar 2026', total_payments: 3, total_amount: 3000 },
        { period: 'Apr 2026', total_payments: 2, total_amount: 1800 },
      ],
    },
    overdue: null,
    loading: false,
    error: null,
    agingPagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
    overduePagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
  },
});

const renderWithRouter = (ui, initialEntry = '/') =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="*" element={ui} />
      </Routes>
    </MemoryRouter>
  );

describe('invoice route smoke tests', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
    mockNavigate.mockClear();
    mockState = createBaseState();
    mockAuthUser = { groups: ['ar_admin'] };
    mockState.auth.user = mockAuthUser;
    window.localStorage.setItem(INVOICE_CURRENCY_PREFERENCE_KEY, 'USD');
  });

  it('renders customers page and opens the create dialog', async () => {
    const user = userEvent.setup();

    renderWithRouter(<Customers />, '/invoice-customers');

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /add|create/i }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
  });

  it('renders projects page and opens the create dialog', async () => {
    const user = userEvent.setup();

    renderWithRouter(<Projects />, '/invoice-projects');

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /add|create/i }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
  });

  it('renders invoice list page with filters shown by default', () => {
    renderWithRouter(<InvoiceList />, '/invoices/list');

    expect(screen.getByRole('heading', { name: 'Invoices' })).toBeInTheDocument();
    expect(screen.getByText('INV-001')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /hide filters/i })).toBeInTheDocument();
    expect(screen.getByText('All Statuses')).toBeInTheDocument();
    expect(screen.getByText('All Customers')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create invoice/i })).toBeInTheDocument();
  });

  it('clears a persisted division filter before invoice list refetches', () => {
    mockState.invoice.filters = {
      ...mockState.invoice.filters,
      division: 'Aziro India',
    };

    renderWithRouter(<InvoiceList />, '/invoices/list');

    expect(mockDispatch).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        type: 'invoice/setFilters',
        payload: expect.objectContaining({
          division: '',
        }),
      })
    );
  });

  it('renders payments page with filters shown by default', () => {
    renderWithRouter(<Payments />, '/payments');

    expect(screen.getByRole('heading', { name: 'Payments' })).toBeInTheDocument();
    expect(screen.getByText('REF-123')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /hide filters/i })).toBeInTheDocument();
    expect(screen.getByText('All Methods')).toBeInTheDocument();
    expect(screen.getByText('All Customers')).toBeInTheDocument();
  });

  it('renders nested customer and invoice values on the payments page', () => {
    mockState.customer.customers = [];
    mockState.invoice.invoices = [];
    mockState.payment.payments = [
      {
        id: 'pay-nested-1',
        payment_date: '2026-02-28T00:00:00Z',
        reference_number: 'REF-NESTED-1',
        customer_id: 'cust-nested-1',
        invoice_id: 'inv-nested-1',
        payment_amount: 177725,
        payment_method: 'Wire Transfer',
        customer: {
          id: 'cust-nested-1',
          name: 'Bakkt',
        },
        invoice: {
          id: 'inv-nested-1',
          invoice_number: 'US260148',
          currency: 'USD',
        },
      },
    ];

    renderWithRouter(<Payments />, '/payments');

    expect(screen.getByText('Bakkt')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'US260148' })).toBeInTheDocument();
    expect(screen.getByText('$177,725.00')).toBeInTheDocument();
    expect(screen.queryByText('Unknown')).not.toBeInTheDocument();
  });

  it('renders invoice detail with clear invoice, payment, and credit note breakdowns', async () => {
    const user = userEvent.setup();

    mockState.invoice.currentInvoice = {
      id: 'd7db3c53-26b7-402c-a736-e0119b4ff6e3',
      invoice_number: 'Sat001',
      invoice_date: '2026-03-12T00:00:00Z',
      due_date: '2026-04-11',
      customer_id: 'cust-1',
      project_id: 'proj-1',
      month: '2026-02',
      credit_period_days: 30,
      currency: 'INR',
      gross_revenue: 250000,
      reimbursement_amount: 2000,
      gst_amount: 45360,
      total_amount: 297360,
      total_invoice_value: 297360,
      received_amount: 297360,
      outstanding_amount: 0,
      status: 'paid',
      customer: { id: 'cust-1', name: 'Acme Corp' },
      project: { id: 'proj-1', name: 'Platform Revamp' },
      payments: [
        {
          id: 'pay-1',
          invoice_id: 'd7db3c53-26b7-402c-a736-e0119b4ff6e3',
          payment_date: '2026-03-12T00:00:00Z',
          payment_amount: 100000,
          payment_method: 'Wire Transfer',
          recorded_by: 'admin',
        },
        {
          id: 'pay-2',
          invoice_id: 'd7db3c53-26b7-402c-a736-e0119b4ff6e3',
          payment_date: '2026-03-12T00:00:00Z',
          payment_amount: 108860,
          payment_method: 'Wire Transfer',
          recorded_by: 'admin',
        },
      ],
      credit_notes: [
        {
          id: 'cn-1',
          credit_note_number: 'CNAnix01',
          invoice_id: 'd7db3c53-26b7-402c-a736-e0119b4ff6e3',
          credit_date: '2026-03-12T00:00:00Z',
          amount: 50000,
          reason: 'CN',
          credit_type: 'partial',
          status: 'submitted',
        },
        {
          id: 'cn-2',
          credit_note_number: 'CN002',
          invoice_id: 'd7db3c53-26b7-402c-a736-e0119b4ff6e3',
          credit_date: '2026-03-12T00:00:00Z',
          amount: 25000,
          reason: 'CN',
          credit_type: 'partial',
          status: 'submitted',
        },
      ],
    };
    mockState.payment.payments = mockState.invoice.currentInvoice.payments;
    mockState.creditNote.creditNotes = mockState.invoice.currentInvoice.credit_notes;

    render(
      <MemoryRouter initialEntries={['/invoices/d7db3c53-26b7-402c-a736-e0119b4ff6e3']}>
        <Routes>
          <Route path="/invoices/:invoiceId" element={<InvoiceDetail />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getAllByText('Original Invoice Total').length).toBeGreaterThan(0);
    expect(screen.getAllByText('GST Reversal on Credit Notes').length).toBeGreaterThan(0);
    expect(screen.getByText('Net Collectible After Credits')).toBeInTheDocument();
    expect(screen.getByText('Payments Received')).toBeInTheDocument();
    expect(screen.getAllByText('₹13,500.00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('₹2,08,860.00').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('tab', { name: /payments \(2\)/i }));

    expect(screen.getByText('Credit Note Impact')).toBeInTheDocument();
    expect(screen.getAllByText('₹2,08,860.00').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('tab', { name: /credit notes \(2\)/i }));

    expect(screen.getByText('Credit Note Base Total')).toBeInTheDocument();
    expect(screen.getByText('Total Invoice Reduction')).toBeInTheDocument();
    expect(screen.getByText('Revised Invoice Total')).toBeInTheDocument();
    expect(screen.getAllByText('₹88,500.00').length).toBeGreaterThan(0);
  });

  it('shows the invoice edit button only for AR admin users on unlocked invoices', () => {
    mockState.invoice.currentInvoice = {
      id: 'draft-invoice-1',
      invoice_number: 'INV-DRAFT-001',
      is_locked: false,
      invoice_date: '2026-03-12T00:00:00Z',
      customer_id: 'cust-1',
      project_id: 'proj-1',
      month: '2026-03',
      currency: 'USD',
      gross_revenue: 1000,
      reimbursement_amount: 0,
      gst_amount: 180,
      total_amount: 1180,
      total_invoice_value: 1180,
      received_amount: 0,
      outstanding_amount: 1180,
      status: 'draft',
      customer: { id: 'cust-1', name: 'Acme Corp' },
      project: { id: 'proj-1', name: 'Platform Revamp' },
      payments: [],
      credit_notes: [],
    };
    mockState.payment.payments = [];
    mockState.creditNote.creditNotes = [];

    mockAuthUser = { groups: ['ar_admin'] };

    const { rerender } = render(
      <MemoryRouter initialEntries={['/invoices/draft-invoice-1']}>
        <Routes>
          <Route path="/invoices/:invoiceId" element={<InvoiceDetail />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lock Invoice' })).toBeInTheDocument();

    mockAuthUser = { groups: ['engineering'] };

    rerender(
      <MemoryRouter initialEntries={['/invoices/draft-invoice-1']}>
        <Routes>
          <Route path="/invoices/:invoiceId" element={<InvoiceDetail />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lock Invoice' })).not.toBeInTheDocument();
  });

  it('shows the edit action in invoice list for unlocked open invoices', async () => {
    const user = userEvent.setup();

    mockState.invoice.invoices = [
      {
        id: 'open-unlocked-1',
        invoice_number: 'INV-SUB-001',
        invoice_date: '2026-03-01',
        customer_id: 'cust-1',
        project_id: 'proj-1',
        customer: { id: 'cust-1', name: 'Acme Corp' },
        project: { id: 'proj-1', name: 'Platform Revamp' },
        total_amount: 1000,
        outstanding_amount: 250,
        gross_revenue: 850,
        month: 'March',
        year: 2026,
        division: 'Aziro India',
        status: 'open',
        is_locked: false,
        currency: 'USD',
        created_at: '2026-03-02T00:00:00Z',
      },
    ];

    renderWithRouter(<InvoiceList />, '/invoices/list');

    await user.click(screen.getByRole('button', { name: 'Open menu' }));

    expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
  });

  it('hides the edit action in invoice list for locked invoices', async () => {
    const user = userEvent.setup();

    mockState.invoice.invoices = [
      {
        id: 'open-locked-1',
        invoice_number: 'INV-SUB-LOCK-001',
        invoice_date: '2026-03-01',
        customer_id: 'cust-1',
        project_id: 'proj-1',
        customer: { id: 'cust-1', name: 'Acme Corp' },
        project: { id: 'proj-1', name: 'Platform Revamp' },
        total_amount: 1000,
        outstanding_amount: 250,
        gross_revenue: 850,
        month: 'March',
        year: 2026,
        division: 'Aziro India',
        status: 'open',
        is_locked: true,
        currency: 'USD',
        created_at: '2026-03-02T00:00:00Z',
      },
    ];

    renderWithRouter(<InvoiceList />, '/invoices/list');

    await user.click(screen.getByRole('button', { name: 'Open menu' }));

    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('opens the unlock dialog for locked invoices for AR admins', async () => {
    const user = userEvent.setup();

    mockState.invoice.currentInvoice = {
      id: 'locked-invoice-1',
      invoice_number: 'INV-LOCK-001',
      is_locked: true,
      invoice_date: '2026-03-12T00:00:00Z',
      customer_id: 'cust-1',
      project_id: 'proj-1',
      month: '2026-03',
      currency: 'USD',
      gross_revenue: 1000,
      reimbursement_amount: 0,
      gst_amount: 180,
      total_amount: 1180,
      total_invoice_value: 1180,
      received_amount: 0,
      outstanding_amount: 1180,
      status: 'draft',
      customer: { id: 'cust-1', name: 'Acme Corp' },
      project: { id: 'proj-1', name: 'Platform Revamp' },
      payments: [],
      credit_notes: [],
    };
    mockState.payment.payments = [];
    mockState.creditNote.creditNotes = [];

    render(
      <MemoryRouter initialEntries={['/invoices/locked-invoice-1']}>
        <Routes>
          <Route path="/invoices/:invoiceId" element={<InvoiceDetail />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Unlock Invoice' }));

    expect(screen.getByRole('heading', { name: 'Unlock Invoice' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('INV-LOCK-001')).toBeInTheDocument();
    expect(screen.getAllByRole('textbox').length).toBeGreaterThan(0);
  });

  it('pre-populates invoice edit month and date fields with input-safe values', () => {
    mockState.invoice.currentInvoice = {
      id: 'edit-invoice-1',
      invoice_number: 'INV-EDIT-001',
      is_locked: false,
      customer_id: 'cust-1',
      project_id: 'proj-1',
      invoice_month: '2026-03',
      invoice_date: '2026-03-12T00:00:00Z',
      invoiced_until: '2026-03-31T00:00:00Z',
      num_resources: 3,
      currency: 'USD',
      gross_revenue: 1000,
      reimbursement_amount: 50,
      gst_amount: 189,
      status: 'draft',
      customer: { id: 'cust-1', name: 'Acme Corp' },
      project: { id: 'proj-1', name: 'Platform Revamp' },
    };

    render(
      <MemoryRouter initialEntries={['/invoices/edit-invoice-1/edit']}>
        <Routes>
          <Route path="/invoices/:invoiceId/edit" element={<InvoiceEdit />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByLabelText(/service month/i)).toHaveValue('2026-03');
    expect(screen.getByLabelText(/invoice date/i)).toHaveValue('2026-03-12');
    expect(screen.getByLabelText(/invoiced until/i)).toHaveValue('2026-03-31');
  });

  it('redirects locked invoices away from the edit route', () => {
    mockState.invoice.currentInvoice = {
      id: 'locked-edit-invoice-1',
      invoice_number: 'INV-LOCKED-EDIT-001',
      is_locked: true,
      customer_id: 'cust-1',
      project_id: 'proj-1',
      invoice_month: '2026-03',
      invoice_date: '2026-03-12T00:00:00Z',
      invoiced_until: '2026-03-31T00:00:00Z',
      num_resources: 3,
      currency: 'USD',
      gross_revenue: 1000,
      reimbursement_amount: 50,
      gst_amount: 189,
      status: 'open',
      customer: { id: 'cust-1', name: 'Acme Corp' },
      project: { id: 'proj-1', name: 'Platform Revamp' },
    };

    render(
      <MemoryRouter initialEntries={['/invoices/locked-edit-invoice-1/edit']}>
        <Routes>
          <Route path="/invoices/:invoiceId/edit" element={<InvoiceEdit />} />
        </Routes>
      </MemoryRouter>
    );

    expect(mockNavigate).toHaveBeenCalledWith('/invoices/locked-edit-invoice-1', {
      replace: true,
    });
  });

  it('renders revenue report route shell and summary cards', () => {
    renderWithRouter(<RevenueReport />, '/invoice-reports/revenue');

    expect(screen.getByRole('heading', { name: 'Revenue Analysis' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to reports/i })).toHaveAttribute(
      'href',
      '/invoice-reports'
    );
    expect(screen.getByText('Total Revenue')).toBeInTheDocument();
    expect(screen.getByText('Data Points')).toBeInTheDocument();
  });

  it('renders division revenue report route shell and total section', () => {
    renderWithRouter(<DivisionRevenueReport />, '/invoice-reports/division-revenue');

    expect(
      screen.getByRole('heading', { name: 'Month on Month Revenue Report' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to reports/i })).toHaveAttribute(
      'href',
      '/invoice-reports'
    );
    expect(screen.getByText('Grand Total Revenue')).toBeInTheDocument();
  });

  it('renders customer revenue report route shell and summary cards', () => {
    renderWithRouter(<CustomerRevenueReport />, '/invoice-reports/customer-revenue');

    expect(screen.getByRole('heading', { name: 'Customer Revenue Report' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to reports/i })).toHaveAttribute(
      'href',
      '/invoice-reports'
    );
    expect(screen.getByText('Customers Shown')).toBeInTheDocument();
    expect(screen.getByText('Month Range')).toBeInTheDocument();
  });

  it('renders project revenue report route shell and summary cards', () => {
    renderWithRouter(<ProjectRevenueReport />, '/invoice-reports/project-revenue');

    expect(screen.getByRole('heading', { name: 'Project Revenue Report' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to reports/i })).toHaveAttribute(
      'href',
      '/invoice-reports'
    );
    expect(screen.getByText('Projects Shown')).toBeInTheDocument();
    expect(screen.getByText('Month Range')).toBeInTheDocument();
  });

  it('renders payment trends route shell and summary cards', () => {
    renderWithRouter(<PaymentTrends />, '/invoice-reports/payment-trends');

    expect(screen.getByRole('heading', { name: 'Payment Trends' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to reports/i })).toHaveAttribute(
      'href',
      '/invoice-reports'
    );
    expect(screen.getByText('Total Payments')).toBeInTheDocument();
    expect(screen.getAllByText('Average Payment').length).toBeGreaterThan(0);
  });
});
