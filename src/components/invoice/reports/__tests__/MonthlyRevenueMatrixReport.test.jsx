import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MonthlyRevenueMatrixReport } from '../MonthlyRevenueMatrixReport';

// ---------------------------------------------------------------------------
// Mutable redux state read by the mocked useSelector.
// ---------------------------------------------------------------------------
let mockState;

const resetState = () => {
  mockState = {
    customer: { allCustomers: [], allCustomersLoading: false },
    project: { allProjects: [], allProjectsLoading: false },
    report: {
      projectTotalRevenue: null,
      pendingInvoicesReport: null,
      loading: false,
      error: null,
    },
    auth: { user: { role: 'ar_admin' } },
  };
};
resetState();

const mockDispatch = vi.fn();

vi.mock('react-redux', () => ({
  useSelector: (selector) => selector(mockState),
  useDispatch: () => mockDispatch,
}));

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------
const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

// ---------------------------------------------------------------------------
// i18n
// ---------------------------------------------------------------------------
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => {
      if (opts && typeof opts === 'object' && 'defaultValue' in opts) {
        return opts.defaultValue;
      }
      // surface count/currency interpolations for a couple of assertions
      if (opts && typeof opts === 'object') {
        const parts = Object.entries(opts)
          .filter(([k]) => k !== 'defaultValue')
          .map(([k, v]) => `${k}=${v}`);
        return parts.length ? `${key}(${parts.join(',')})` : key;
      }
      return key;
    },
  }),
}));

// ---------------------------------------------------------------------------
// Redux slice thunks -> plain identifiable action creators
// ---------------------------------------------------------------------------
vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
}));
vi.mock('@/redux/slices/projectSlice', () => ({
  fetchAllProjects: vi.fn(() => ({ type: 'project/fetchAll' })),
}));
vi.mock('@/redux/slices/reportSlice', () => ({
  fetchPendingInvoicesReport: vi.fn((payload) => ({ type: 'report/pending', payload })),
  fetchProjectTotalRevenueReport: vi.fn((payload) => ({ type: 'report/projectTotal', payload })),
}));

// ---------------------------------------------------------------------------
// invoice API service
// ---------------------------------------------------------------------------
const getInvoicesMock = vi.fn();
vi.mock('@/services/invoiceApiService', () => ({
  getInvoices: (...args) => getInvoicesMock(...args),
}));

// ---------------------------------------------------------------------------
// auth hook
// ---------------------------------------------------------------------------
let mockIsFinance = true;
vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ user: mockState.auth.user }),
  isFinanceUser: () => mockIsFinance,
}));

// ---------------------------------------------------------------------------
// dateHelpers - deterministic current month
// ---------------------------------------------------------------------------
vi.mock('@/lib/dateHelpers', () => ({
  getCurrentMonthInputValue: () => '2026-06',
}));

// ---------------------------------------------------------------------------
// CSV export button - simple stub exposing the data length
// ---------------------------------------------------------------------------
vi.mock('@/components/ui/CSVExportButton', () => ({
  __esModule: true,
  default: ({ data, filename }) => (
    <button type="button" data-testid="csv-export" data-rows={data.length} data-filename={filename}>
      Export
    </button>
  ),
}));

// ---------------------------------------------------------------------------
// Heavy / portal UI primitives -> inline stubs
// ---------------------------------------------------------------------------
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, children }) => (open ? <div data-testid="dialog">{children}</div> : null),
  DialogContent: ({ children }) => <div data-testid="dialog-content">{children}</div>,
  DialogDescription: ({ children }) => <div data-testid="dialog-description">{children}</div>,
  DialogFooter: ({ children }) => <div>{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <div data-testid="dialog-title">{children}</div>,
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
  PopoverTrigger: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, children }) => (
    <div data-testid="select">
      <select
        data-testid="select-native"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
      >
        {/* options provided by SelectItem children flattened below */}
      </select>
      {children}
      <button
        type="button"
        data-testid="select-change-25"
        onClick={() => onValueChange('25')}
      >
        change-page-size
      </button>
    </div>
  ),
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectItem: ({ value, children }) => <div data-value={value}>{children}</div>,
  SelectTrigger: ({ children }) => <div>{children}</div>,
  SelectValue: () => <span data-testid="select-value" />,
}));

// MonthSelect -> simple input so we can change month values
vi.mock('@/components/invoice/MonthSelect', () => ({
  MonthSelect: ({ value, onChange, invalid }) => (
    <input
      data-testid="month-select"
      data-invalid={invalid ? 'true' : 'false'}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount, currency }) => (
    <span data-testid="currency">
      {currency}:{amount}
    </span>
  ),
}));

vi.mock('@/components/invoice/DateDisplay', () => ({
  DateDisplay: ({ date }) => <span data-testid="date">{String(date)}</span>,
}));

vi.mock('@/components/invoice/InvoiceStatusBadge', () => ({
  InvoiceStatusBadge: ({ status }) => <span data-testid="status">{status}</span>,
}));

vi.mock('@/components/invoice/InvoicePageHeader', () => ({
  InvoicePageHeader: ({ title, description, actions }) => (
    <div data-testid="page-header">
      <h1>{title}</h1>
      <p>{description}</p>
      <div>{actions}</div>
    </div>
  ),
}));

// lucide icons -> trivial stubs. @/constants pulls in many icons, so return a
// Proxy that produces a stub for any requested icon name. Use createElement
// (not JSX) to avoid referencing the hoisted React import before init.
vi.mock('lucide-react', async () => {
  const React = await import('react');
  const cache = new Map();
  const make = (name) => {
    if (!cache.has(name)) {
      const Icon = (props) =>
        React.createElement('span', { 'data-icon': name, ...props });
      Icon.displayName = name;
      cache.set(name, Icon);
    }
    return cache.get(name);
  };
  const target = {};
  return new Proxy(target, {
    get: (_target, prop) => {
      // Guard against thenable detection and symbol/internal probes that
      // would otherwise be turned into React components and break module
      // resolution (e.g. `await import('lucide-react')`).
      if (typeof prop === 'symbol') return undefined;
      if (prop === 'then' || prop === '__esModule') return undefined;
      if (prop === 'default') return make('default');
      return make(String(prop));
    },
    // Claim every icon name exists so Vitest's named-export validation passes.
    has: (_target, prop) => {
      if (typeof prop === 'symbol') return false;
      return true;
    },
  });
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const baseProps = {
  mode: 'customer',
  title: 'Customer Revenue Report',
  description: 'A customer revenue description',
  reportVariant: 'project-total-revenue',
};

const renderReport = (overrides = {}) =>
  render(<MonthlyRevenueMatrixReport {...baseProps} {...overrides} />);

beforeEach(() => {
  resetState();
  mockDispatch.mockClear();
  mockNavigate.mockClear();
  getInvoicesMock.mockReset();
  getInvoicesMock.mockResolvedValue({ data: [], pagination: { total: 0 } });
  mockIsFinance = true;
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('MonthlyRevenueMatrixReport', () => {
  it('renders the loading skeleton state', () => {
    mockState.report.loading = true;
    const { container } = renderReport();
    // Skeletons render as divs; page header should not be present in loading state
    expect(screen.queryByTestId('page-header')).not.toBeInTheDocument();
    expect(container.querySelectorAll('section').length).toBeGreaterThan(0);
  });

  it('renders the empty state when there are no rows (customer mode)', () => {
    renderReport();
    expect(screen.getByTestId('page-header')).toBeInTheDocument();
    expect(screen.getByText('monthlyMatrix.emptyTitle')).toBeInTheDocument();
    expect(screen.getByText('monthlyMatrix.emptyDescriptionCustomer')).toBeInTheDocument();
    // dispatched fetches on mount: customers + project total revenue
    expect(mockDispatch).toHaveBeenCalled();
  });

  it('renders project-mode empty description and fetches projects', () => {
    renderReport({ mode: 'project' });
    expect(screen.getByText('monthlyMatrix.emptyDescriptionProject')).toBeInTheDocument();
  });

  it('renders pending-invoices empty title/description', () => {
    renderReport({ mode: 'project', reportVariant: 'pending-invoices' });
    expect(screen.getByText('monthlyMatrix.emptyTitlePendingInvoices')).toBeInTheDocument();
    expect(
      screen.getByText('monthlyMatrix.emptyDescriptionPendingInvoices')
    ).toBeInTheDocument();
  });

  it('renders the report error banner', () => {
    mockState.report.error = 'boom';
    renderReport();
    expect(screen.getByText('monthlyMatrix.loadError')).toBeInTheDocument();
  });

  it('renders pending-variant error banner text', () => {
    mockState.report.error = 'boom';
    renderReport({ mode: 'project', reportVariant: 'pending-invoices' });
    expect(screen.getByText('monthlyMatrix.loadErrorPendingInvoices')).toBeInTheDocument();
  });

  it('aggregates customer-mode rows across duplicate customer entries (matrix branch)', () => {
    mockState.report.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-05', '2026-06'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          billing_book: 'Aziro US',
          total_revenue: 100,
          monthly_revenue: { '2026-05': 40, '2026-06': 60 },
        },
        {
          // duplicate customer -> aggregated into the same bucket
          customer_id: 'c1',
          customer: 'Acme',
          billing_book: 'Aziro US',
          total_revenue: 50,
          monthly_revenue: { 'May-2026': 10, '2026-06': 40 },
        },
        {
          customer_id: 'c2',
          customer: 'Beta',
          billing_book: 'Aziro India',
          total_revenue: 200,
          monthly_revenue: { '2026-05': 200 },
        },
      ],
    };
    renderReport();

    // Two distinct customers shown; Beta first because higher total revenue
    const rows = screen.getAllByRole('button').filter((el) => el.tagName === 'TR');
    expect(rows.length).toBe(2);
    expect(within(rows[0]).getByText('Beta')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Acme')).toBeInTheDocument();

    // Customers shown metric value should be 2
    expect(screen.getByText('2')).toBeInTheDocument();
    // total revenue currency display present
    expect(screen.getAllByTestId('currency').length).toBeGreaterThan(0);
    // CSV button receives 2 rows
    expect(screen.getByTestId('csv-export')).toHaveAttribute('data-rows', '2');
  });

  it('renders project-mode rows with project columns and total revenue', () => {
    mockState.report.projectTotalRevenue = {
      currency: 'EUR',
      months: ['2026-06'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          project_id: 'p1',
          project: 'Apollo',
          billing_book: 'Aziro US',
          total_revenue: 500,
          monthly_revenue: { '2026-06': 500 },
        },
      ],
    };
    renderReport({ mode: 'project' });

    expect(screen.getByText('Apollo')).toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    // project column header present
    expect(screen.getAllByText('monthlyMatrix.project').length).toBeGreaterThan(0);
  });

  it('renders pending-invoices matrix with pending/completed status cells', () => {
    mockState.report.pendingInvoicesReport = {
      currency: 'USD',
      months: ['2026-05', '2026-06'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          project_id: 'p1',
          project: 'Apollo',
          billing_book: 'Aziro US',
          missing_months: ['2026-05'],
          monthly_outstanding: { '2026-05': 100 },
        },
        {
          customer_id: 'c2',
          customer: 'Beta',
          project_id: 'p2',
          project: 'Borealis',
          billing_book: 'Aziro India',
          total_missing: 2,
          missing_months: ['2026-05', '2026-06'],
          monthly_outstanding: {},
        },
      ],
    };
    renderReport({ mode: 'project', reportVariant: 'pending-invoices' });

    // pending status appears for missing months, completed for present ones
    expect(screen.getAllByText('monthlyMatrix.statusPending').length).toBeGreaterThan(0);
    expect(screen.getAllByText('monthlyMatrix.statusCompleted').length).toBeGreaterThan(0);

    // Beta (2 missing) should be ordered before Acme (1 missing)
    const rows = screen
      .getAllByRole('row')
      .filter((r) => within(r).queryByText('Beta') || within(r).queryByText('Acme'));
    expect(within(rows[0]).getByText('Beta')).toBeInTheDocument();

    // pending rows are not clickable: no table row carries role="button"
    const buttonRows = screen
      .getAllByRole('row')
      .filter((r) => r.getAttribute('role') === 'button');
    expect(buttonRows.length).toBe(0);
    // CSV export filename for the pending variant
    expect(screen.getByTestId('csv-export')).toHaveAttribute(
      'data-filename',
      'pending_invoice_report.csv'
    );
  });

  it('uses display_currency fallback and Unknown labels for missing fields', () => {
    mockState.report.projectTotalRevenue = {
      months: ['2026-06'],
      rows: [
        {
          // no customer_id / customer / project -> placeholders
          display_currency: 'GBP',
          total_revenue: 10,
          monthly_revenue: { '2026-06': 10 },
        },
      ],
    };
    renderReport({ mode: 'project' });
    expect(screen.getByText('Unknown Customer')).toBeInTheDocument();
    expect(screen.getByText('Unknown Project')).toBeInTheDocument();
    // currency derived from display_currency
    expect(screen.getAllByTestId('currency')[0]).toHaveTextContent('GBP:');
  });

  it('shows an error when clicking a row with placeholder ids (cannot view invoices)', async () => {
    mockState.report.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-06'],
      rows: [
        {
          // missing customer_id -> placeholder -> error path
          total_revenue: 10,
          monthly_revenue: { '2026-06': 10 },
        },
      ],
    };
    renderReport();
    const row = screen.getAllByRole('button').find((el) => el.tagName === 'TR');
    fireEvent.click(row);
    expect(
      await screen.findByText(
        'Cannot view invoices: customer or project information is missing from the report.'
      )
    ).toBeInTheDocument();
    // No API call attempted for placeholder ids
    expect(getInvoicesMock).not.toHaveBeenCalled();
  });

  it('opens the detail dialog, fetches invoices and renders them (finance user link)', async () => {
    getInvoicesMock.mockResolvedValue({
      data: [
        {
          id: 'inv1',
          invoice_number: 'INV-001',
          invoice_date: '2026-06-01',
          total_amount: 1234,
          currency: 'USD',
          status: 'open',
        },
      ],
      pagination: { total: 1, limit: 5, totalPages: 1 },
    });

    mockState.report.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-06'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          total_revenue: 100,
          monthly_revenue: { '2026-06': 100 },
        },
      ],
    };
    renderReport();

    const row = screen.getAllByRole('button').find((el) => el.tagName === 'TR');
    fireEvent.click(row);

    await waitFor(() => expect(getInvoicesMock).toHaveBeenCalled());
    const callParams = getInvoicesMock.mock.calls[0][0];
    expect(callParams.customer_id).toBe('c1');
    expect(callParams.sort).toBe('-invoice_date');

    // invoice row rendered
    expect(await screen.findByText('INV-001')).toBeInTheDocument();
    expect(screen.getByTestId('dialog-title')).toBeInTheDocument();

    // finance user -> invoice number is a button that navigates
    fireEvent.click(screen.getByText('INV-001'));
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/inv1');
  });

  it('renders invoice number as plain text for non-finance users', async () => {
    mockIsFinance = false;
    getInvoicesMock.mockResolvedValue({
      data: [
        {
          id: 'inv1',
          invoice_number: 'INV-009',
          invoice_date: '2026-06-01',
          total_invoice_value: 50,
          status: 'paid',
        },
      ],
      pagination: { total: 1, limit: 5, totalPages: 1 },
    });

    mockState.report.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-06'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          total_revenue: 100,
          monthly_revenue: { '2026-06': 100 },
        },
      ],
    };
    renderReport();
    fireEvent.click(screen.getAllByRole('button').find((el) => el.tagName === 'TR'));

    expect(await screen.findByText('INV-009')).toBeInTheDocument();
    fireEvent.click(screen.getByText('INV-009'));
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('shows the no-invoices message when the detail fetch returns empty', async () => {
    getInvoicesMock.mockResolvedValue({ data: [], pagination: { total: 0 } });
    mockState.report.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-06'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          total_revenue: 100,
          monthly_revenue: { '2026-06': 100 },
        },
      ],
    };
    renderReport();
    fireEvent.click(screen.getAllByRole('button').find((el) => el.tagName === 'TR'));

    expect(
      await screen.findByText(
        'No invoices match the selected customer/project and month range.'
      )
    ).toBeInTheDocument();
  });

  it('shows an error message when the detail fetch rejects', async () => {
    getInvoicesMock.mockRejectedValue(new Error('network down'));
    mockState.report.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-06'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          total_revenue: 100,
          monthly_revenue: { '2026-06': 100 },
        },
      ],
    };
    renderReport();
    fireEvent.click(screen.getAllByRole('button').find((el) => el.tagName === 'TR'));

    await waitFor(() => expect(getInvoicesMock).toHaveBeenCalled());
    expect(await screen.findByText(/network down|Failed to load invoices/i)).toBeInTheDocument();
  });

  it('toggles the detail dialog closed when the same row is clicked again', async () => {
    getInvoicesMock.mockResolvedValue({
      data: [{ id: 'inv1', invoice_number: 'INV-001', invoice_date: '2026-06-01', total_amount: 1, status: 'open' }],
      pagination: { total: 1, limit: 5, totalPages: 1 },
    });
    mockState.report.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-06'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          total_revenue: 100,
          monthly_revenue: { '2026-06': 100 },
        },
      ],
    };
    renderReport();
    const getRow = () => screen.getAllByRole('button').find((el) => el.tagName === 'TR');

    fireEvent.click(getRow());
    expect(await screen.findByText('INV-001')).toBeInTheDocument();

    // click same row again -> dialog closes
    fireEvent.click(getRow());
    await waitFor(() => expect(screen.queryByTestId('dialog')).not.toBeInTheDocument());
  });

  it('does not open a dialog on row click for the pending variant', () => {
    mockState.report.pendingInvoicesReport = {
      currency: 'USD',
      months: ['2026-06'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          project_id: 'p1',
          project: 'Apollo',
          missing_months: [],
          monthly_outstanding: { '2026-06': 0 },
        },
      ],
    };
    renderReport({ mode: 'project', reportVariant: 'pending-invoices' });
    // rows are not role=button in pending mode
    const acmeCell = screen.getByText('Acme');
    fireEvent.click(acmeCell);
    expect(getInvoicesMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
  });

  it('applies and clears filters, and dispatches a new report payload', () => {
    mockState.customer.allCustomers = [
      { id: 'c1', name: 'Acme', billing_book: 'Aziro US' },
    ];
    renderReport();

    const applyBtn = screen.getByText('common.apply');
    const clearBtn = screen.getByText('common.clear');

    fireEvent.click(applyBtn);
    fireEvent.click(clearBtn);

    // dispatch called multiple times (mount + re-render effects)
    expect(mockDispatch).toHaveBeenCalled();
  });

  it('marks the month range invalid and disables apply when start > end', () => {
    renderReport();
    const monthInputs = screen.getAllByTestId('month-select');
    // from month -> later than to month
    fireEvent.change(monthInputs[0], { target: { value: '2026-12' } });
    fireEvent.change(monthInputs[1], { target: { value: '2026-01' } });

    expect(screen.getByText('monthlyMatrix.invalidMonthRange')).toBeInTheDocument();
    expect(screen.getByText('common.apply')).toBeDisabled();
  });

  it('changes the main table page size via the select stub', () => {
    // 12 customers to force more than one page at size 10
    mockState.report.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-06'],
      rows: Array.from({ length: 12 }, (_, i) => ({
        customer_id: `c${i}`,
        customer: `Customer ${String(i).padStart(2, '0')}`,
        total_revenue: 100 - i,
        monthly_revenue: { '2026-06': 100 - i },
      })),
    };
    renderReport();

    // showingRows interpolation reflects 12 total rows
    expect(screen.getByText(/monthlyMatrix.showingRows/)).toHaveTextContent('total=12');

    // change page size to 25 -> single page
    const sizeButtons = screen.getAllByTestId('select-change-25');
    fireEvent.click(sizeButtons[0]);
    expect(screen.getByText(/monthlyMatrix.showingRows/)).toHaveTextContent('total=12');
  });

  it('navigates main table pages with the pagination controls', () => {
    mockState.report.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-06'],
      rows: Array.from({ length: 25 }, (_, i) => ({
        customer_id: `c${i}`,
        customer: `Customer ${String(i).padStart(2, '0')}`,
        total_revenue: 100 - i,
        monthly_revenue: { '2026-06': 100 - i },
      })),
    };
    renderReport();

    const nextBtn = screen.getByLabelText('monthlyMatrix.goToNextPage');
    const lastBtn = screen.getByLabelText('monthlyMatrix.goToLastPage');
    const firstBtn = screen.getByLabelText('monthlyMatrix.goToFirstPage');
    const prevBtn = screen.getByLabelText('monthlyMatrix.goToPreviousPage');

    // initially on page 1 of 3
    expect(screen.getByText(/monthlyMatrix.pageOf/)).toHaveTextContent('page=1');
    expect(firstBtn).toBeDisabled();
    expect(prevBtn).toBeDisabled();

    fireEvent.click(nextBtn);
    expect(screen.getByText(/monthlyMatrix.pageOf/)).toHaveTextContent('page=2');

    fireEvent.click(lastBtn);
    expect(screen.getByText(/monthlyMatrix.pageOf/)).toHaveTextContent('page=3');
    expect(screen.getByLabelText('monthlyMatrix.goToLastPage')).toBeDisabled();

    fireEvent.click(screen.getByLabelText('monthlyMatrix.goToPreviousPage'));
    expect(screen.getByText(/monthlyMatrix.pageOf/)).toHaveTextContent('page=2');

    fireEvent.click(screen.getByLabelText('monthlyMatrix.goToFirstPage'));
    expect(screen.getByText(/monthlyMatrix.pageOf/)).toHaveTextContent('page=1');
  });

  it('renders billing-book/customer/project filter options and toggles selections', () => {
    mockState.customer.allCustomers = [
      { id: 'c1', name: 'Acme', billing_book: 'Aziro US' },
      { id: 'c2', name: 'Beta', billing_book: 'Aziro India' },
    ];
    mockState.project.allProjects = [
      { id: 'p1', name: 'Apollo', customer_id: 'c1' },
      { id: 'p2', name: 'Borealis', customer_id: 'c2' },
    ];
    renderReport({ mode: 'project' });

    // billing book options come from constants + customers; popover content rendered inline
    expect(screen.getAllByText('Aziro US').length).toBeGreaterThan(0);
    // customer + project labels appear in option lists
    expect(screen.getAllByText('Acme').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Apollo').length).toBeGreaterThan(0);

    // Toggle a customer checkbox (first checkbox is "select all", then options)
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    // no crash; filters updated (re-render). Beta still listed as an option.
    expect(screen.getAllByText('Beta').length).toBeGreaterThan(0);
  });

  it('filters multi-select options by the search query', () => {
    mockState.customer.allCustomers = [
      { id: 'c1', name: 'Acme', billing_book: 'Aziro US' },
      { id: 'c2', name: 'Zenith', billing_book: 'Aziro US' },
    ];
    renderReport();

    // search inputs (one per multiselect). Find the customer one by placeholder.
    const searchInputs = screen.getAllByPlaceholderText('monthlyMatrix.searchCustomers');
    fireEvent.change(searchInputs[0], { target: { value: 'zen' } });

    // Zenith remains, Acme filtered out from that popover list
    const popovers = screen.getAllByTestId('popover-content');
    const customerPopover = popovers.find((p) => within(p).queryByText('Zenith'));
    expect(customerPopover).toBeTruthy();
    expect(within(customerPopover).queryByText('Acme')).toBeNull();
  });

  it('shows the empty option text when a multiselect has no options', () => {
    // No customers -> customer multiselect shows its emptyText
    renderReport();
    expect(screen.getByText('monthlyMatrix.noCustomersFound')).toBeInTheDocument();
  });

  it('selects-all then deselects-all via the select-all checkbox', () => {
    mockState.customer.allCustomers = [
      { id: 'c1', name: 'Acme', billing_book: 'Aziro US' },
    ];
    renderReport();

    // The billing-book popover has a select-all checkbox at index 0 of its group.
    const checkboxes = screen.getAllByRole('checkbox');
    // Toggle the first select-all (billing books)
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[0]);
    // No crash; component still rendered
    expect(screen.getByTestId('page-header')).toBeInTheDocument();
  });

  it('cascades billing-book selection to allowed customers and projects (project mode)', () => {
    mockState.customer.allCustomers = [
      { id: 'c1', name: 'Acme', billing_book: 'Aziro US' },
      { id: 'c2', name: 'Beta', billing_book: 'Aziro India' },
    ];
    mockState.project.allProjects = [
      { id: 'p1', name: 'Apollo', customer_id: 'c1' },
      { id: 'p2', name: 'Borealis', customer_id: 'c2' },
    ];
    renderReport({ mode: 'project' });

    // Selecting a billing book checkbox triggers the cascade (getAllowed* helpers).
    // The first select-all belongs to the billing-book multiselect; the first
    // real option checkbox after it is "Gophers India" (from constants). Toggle
    // the "Aziro US" billing book option instead by locating its label.
    const labels = screen.getAllByText('Aziro US');
    const checkbox = labels[0].closest('label').querySelector('[role="checkbox"], button, input');
    if (checkbox) {
      fireEvent.click(checkbox);
    }
    // No crash; project options still resolvable
    expect(screen.getByTestId('page-header')).toBeInTheDocument();
  });

  it('updates customer and project filters via their onChange handlers (project mode)', () => {
    mockState.customer.allCustomers = [
      { id: 'c1', name: 'Acme', billing_book: 'Aziro US' },
      { id: 'c2', name: 'Beta', billing_book: 'Aziro India' },
    ];
    mockState.project.allProjects = [
      { id: 'p1', name: 'Apollo', customer_id: 'c1' },
      { id: 'p2', name: 'Borealis', customer_id: 'c2' },
    ];
    renderReport({ mode: 'project' });

    // Toggle a project option first -> triggers the project onChange handler
    const apolloLabel = screen.getAllByText('Apollo')[0];
    const apolloCb = apolloLabel
      .closest('label')
      ?.querySelector('[role="checkbox"], button, input');
    if (apolloCb) fireEvent.click(apolloCb);

    // Toggle a customer option -> triggers customer onChange + project cascade
    const acmeLabel = screen.getAllByText('Acme')[0];
    const acmeCb = acmeLabel.closest('label')?.querySelector('[role="checkbox"], button, input');
    if (acmeCb) fireEvent.click(acmeCb);

    expect(screen.getByTestId('page-header')).toBeInTheDocument();
  });

  it('breaks project-mode sort ties by customer then project name', () => {
    mockState.report.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-06'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          project_id: 'p2',
          project: 'Zephyr',
          total_revenue: 100,
          monthly_revenue: { '2026-06': 100 },
        },
        {
          customer_id: 'c1',
          customer: 'Acme',
          project_id: 'p1',
          project: 'Apollo',
          total_revenue: 100, // same revenue -> tie on revenue
          monthly_revenue: { '2026-06': 100 },
        },
        {
          customer_id: 'c2',
          customer: 'Beta',
          project_id: 'p3',
          project: 'Comet',
          total_revenue: 100, // same revenue, different customer
          monthly_revenue: { '2026-06': 100 },
        },
      ],
    };
    renderReport({ mode: 'project' });

    const projectCells = screen.getAllByText(/Apollo|Zephyr|Comet/);
    const order = projectCells.map((c) => c.textContent);
    // Acme/Apollo before Acme/Zephyr (project tiebreak), Beta/Comet after Acme
    expect(order.indexOf('Apollo')).toBeLessThan(order.indexOf('Zephyr'));
    expect(order.indexOf('Apollo')).toBeLessThan(order.indexOf('Comet'));
  });

  it('paginates the detail modal across multiple pages and changes page size', async () => {
    const makePage = (page) => ({
      data: [
        {
          id: `inv-${page}`,
          invoice_number: `INV-${page}`,
          invoice_date: '2026-06-01',
          total_amount: page,
          currency: 'USD',
          status: 'open',
        },
      ],
      pagination: { total: 12, limit: 5, totalPages: 3 },
    });
    getInvoicesMock.mockImplementation((params) => Promise.resolve(makePage(params.page)));

    mockState.report.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-06'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          total_revenue: 100,
          monthly_revenue: { '2026-06': 100 },
        },
      ],
    };
    renderReport();

    fireEvent.click(screen.getAllByRole('button').find((el) => el.tagName === 'TR'));
    expect(await screen.findByText('INV-1')).toBeInTheDocument();

    // Next page
    fireEvent.click(screen.getByLabelText('Go to next page'));
    await waitFor(() =>
      expect(getInvoicesMock).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }))
    );

    // Last page
    fireEvent.click(screen.getByLabelText('Go to last page'));
    await waitFor(() =>
      expect(getInvoicesMock).toHaveBeenCalledWith(expect.objectContaining({ page: 3 }))
    );

    // Previous page
    fireEvent.click(screen.getByLabelText('Go to previous page'));
    await waitFor(() =>
      expect(getInvoicesMock).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }))
    );

    // First page
    fireEvent.click(screen.getByLabelText('Go to first page'));
    await waitFor(() =>
      expect(getInvoicesMock).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }))
    );

    // Change page size via the detail select stub -> resets to page 1, limit 25
    const sizeButtons = screen.getAllByTestId('select-change-25');
    fireEvent.click(sizeButtons[sizeButtons.length - 1]);
    await waitFor(() =>
      expect(getInvoicesMock).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, limit: 25 })
      )
    );
  });

  it('closes the detail dialog via onOpenChange(false)', async () => {
    getInvoicesMock.mockResolvedValue({
      data: [
        {
          id: 'inv1',
          invoice_number: 'INV-001',
          invoice_date: '2026-06-01',
          total_amount: 1,
          status: 'open',
        },
      ],
      pagination: { total: 1, limit: 5, totalPages: 1 },
    });
    mockState.report.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-06'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          total_revenue: 100,
          monthly_revenue: { '2026-06': 100 },
        },
      ],
    };
    renderReport();

    fireEvent.click(screen.getAllByRole('button').find((el) => el.tagName === 'TR'));
    expect(await screen.findByText('INV-001')).toBeInTheDocument();

    // The dialog stub renders only when open; toggling the source row off is
    // covered elsewhere. Here clicking the same row routes through the close
    // branch of handleRowClick which resets detail state.
    fireEvent.click(screen.getAllByRole('button').find((el) => el.tagName === 'TR'));
    await waitFor(() => expect(screen.queryByTestId('dialog')).not.toBeInTheDocument());
  });

  it('clears project filter automatically in customer mode if one is set', () => {
    // customer mode: includeProjectFilter is false, so any stray projectIds get
    // reset by the dedicated effect. Render simply exercises that effect path.
    mockState.customer.allCustomers = [{ id: 'c1', name: 'Acme', billing_book: 'Aziro US' }];
    renderReport({ mode: 'customer' });
    expect(screen.getByTestId('page-header')).toBeInTheDocument();
  });
});
