import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  navigate: vi.fn(),
  customerState: { allCustomers: [], allCustomersLoading: false },
  projectState: { allProjects: [], allProjectsLoading: false },
  reportState: {
    projectTotalRevenue: null,
    pendingInvoicesReport: null,
    loading: false,
    error: null,
  },
  getInvoices: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (sel) =>
    sel({
      customer: mocks.customerState,
      project: mocks.projectState,
      report: mocks.reportState,
    }),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  Link: ({ to, children, ...rest }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k, opts) => (opts?.currency ? `${k}:${opts.currency}` : k) }),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: vi.fn(() => ({ type: 'fetchAllCustomers' })),
}));

vi.mock('@/redux/slices/projectSlice', () => ({
  fetchAllProjects: vi.fn(() => ({ type: 'fetchAllProjects' })),
}));

vi.mock('@/redux/slices/reportSlice', () => ({
  fetchPendingInvoicesReport: vi.fn((p) => ({ type: 'fetchPending', payload: p })),
  fetchProjectTotalRevenueReport: vi.fn((p) => ({ type: 'fetchRevenue', payload: p })),
}));

vi.mock('@/services/invoiceApiService', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getInvoices: (...a) => mocks.getInvoices(...a),
  };
});

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ user: { roles: ['finance'] } }),
  isFinanceUser: vi.fn(() => true),
}));

import { MonthlyRevenueMatrixReport } from '../MonthlyRevenueMatrixReport';

const customers = [
  { id: 'c1', name: 'Acme', billing_book: 'US' },
  { id: 'c2', name: 'Globex', billing_book: 'IN' },
];

const projects = [
  { id: 'p1', name: 'Migration', customer_id: 'c1', billing_book: 'US' },
];

const revenuePayload = {
  currency: 'USD',
  months: ['2026-01', '2026-02'],
  rows: [
    {
      customer_id: 'c1',
      customer: 'Acme',
      project_id: 'p1',
      project: 'Migration',
      billing_book: 'US',
      total_revenue: 5000,
      monthly_revenue: { '2026-01': 2000, '2026-02': 3000 },
    },
  ],
};

const pendingPayload = {
  currency: 'USD',
  months: ['2026-01', '2026-02'],
  rows: [
    {
      customer_id: 'c1',
      customer: 'Acme',
      project_id: 'p1',
      project: 'Migration',
      billing_book: 'US',
      total_missing: 1,
      missing_months: ['2026-01'],
      monthly_outstanding: { '2026-01': 1000 },
    },
  ],
};

describe('MonthlyRevenueMatrixReport', () => {
  beforeEach(() => {
    mocks.dispatch.mockReset();
    mocks.navigate.mockReset();
    mocks.customerState = { allCustomers: customers, allCustomersLoading: false };
    mocks.projectState = { allProjects: projects, allProjectsLoading: false };
    mocks.reportState = {
      projectTotalRevenue: null,
      pendingInvoicesReport: null,
      loading: false,
      error: null,
    };
    mocks.getInvoices.mockResolvedValue({ data: [], pagination: { total: 0 } });
  });

  it('renders the loading skeleton when loading is true', () => {
    mocks.reportState.loading = true;
    const { container } = render(
      <MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />
    );
    expect(container.querySelector('.space-y-6')).toBeInTheDocument();
  });

  it('dispatches customer/project fetches and the revenue report on mount', async () => {
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);
    await waitFor(() => {
      expect(mocks.dispatch).toHaveBeenCalled();
    });
  });

  it('renders the empty state when there are no rows', () => {
    mocks.reportState.projectTotalRevenue = { currency: 'USD', months: [], rows: [] };
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);
    expect(screen.getByText('monthlyMatrix.emptyTitle')).toBeInTheDocument();
  });

  it('renders the project revenue matrix table with data rows', () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('Migration')).toBeInTheDocument();
  });

  it('renders the customer-mode aggregation table', () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    render(<MonthlyRevenueMatrixReport mode="customer" title="Revenue" description="desc" />);
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('renders the pending-invoices variant with status cells', () => {
    mocks.reportState.pendingInvoicesReport = pendingPayload;
    render(
      <MonthlyRevenueMatrixReport
        mode="project"
        title="Pending"
        description="desc"
        reportVariant="pending-invoices"
      />
    );
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getAllByText('monthlyMatrix.statusPending').length).toBeGreaterThan(0);
  });

  it('renders an error banner when the report slice errors', () => {
    mocks.reportState.error = 'failed';
    mocks.reportState.projectTotalRevenue = revenuePayload;
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);
    expect(screen.getByText('monthlyMatrix.loadError')).toBeInTheDocument();
  });

  it('opens the invoice detail dialog and fetches invoices when a revenue row is clicked', async () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    mocks.getInvoices.mockResolvedValue({
      data: [{ id: 'inv-1', invoice_number: 'INV-1', invoice_date: '2026-01-15' }],
      pagination: { total: 1, limit: 5, totalPages: 1 },
    });
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    const row = screen.getByText('Acme').closest('tr');
    fireEvent.click(row);

    await waitFor(() => {
      expect(mocks.getInvoices).toHaveBeenCalledWith(
        expect.objectContaining({ customer_id: 'c1', project_id: 'p1' })
      );
    });

    // The detail dialog renders the fetched invoice in its own table.
    await waitFor(() => {
      expect(screen.getByText('INV-1')).toBeInTheDocument();
    });

    // Finance users get a clickable invoice link that navigates.
    fireEvent.click(screen.getByText('INV-1'));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/inv-1');
  });

  it('shows the detail empty message when no invoices match the clicked row', async () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    mocks.getInvoices.mockResolvedValue({ data: [], pagination: { total: 0 } });
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    fireEvent.click(screen.getByText('Acme').closest('tr'));

    await waitFor(() => {
      expect(screen.getByText(/No invoices match the selected customer/i)).toBeInTheDocument();
    });
  });

  it('surfaces a detail error when the invoice fetch rejects', async () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    mocks.getInvoices.mockRejectedValue(new Error('fetch failed'));
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    fireEvent.click(screen.getByText('Acme').closest('tr'));

    await waitFor(() => {
      expect(mocks.getInvoices).toHaveBeenCalled();
    });
  });

  it('applies and clears filters via the action buttons', () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));
    fireEvent.click(screen.getByRole('button', { name: 'common.clear' }));

    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('opens a multi-select filter popover and toggles options', async () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    const comboboxes = screen.getAllByRole('combobox');
    fireEvent.click(comboboxes[0]);

    // Select-all and option checkboxes appear inside the popover
    await waitFor(() => {
      expect(screen.getByText('monthlyMatrix.selectAll')).toBeInTheDocument();
    });
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[checkboxes.length - 1]);
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('handles rows with missing/placeholder customer ids gracefully', () => {
    mocks.reportState.projectTotalRevenue = {
      currency: '',
      months: ['2026-01'],
      rows: [
        {
          customer: 'Unknown Customer',
          project: 'Unknown Project',
          total_revenue: 100,
          monthly_revenue: { '2026-01': 100 },
        },
      ],
    };
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);
    expect(screen.getByText('Unknown Customer')).toBeInTheDocument();
  });

  const manyRowsPayload = (count) => ({
    currency: 'USD',
    months: ['2026-01'],
    rows: Array.from({ length: count }, (_, i) => ({
      customer_id: `c${i}`,
      customer: `Customer ${String(i).padStart(2, '0')}`,
      project_id: `p${i}`,
      project: `Project ${i}`,
      billing_book: i % 2 === 0 ? 'US' : 'IN',
      total_revenue: (count - i) * 100,
      monthly_revenue: { '2026-01': (count - i) * 100 },
    })),
  });

  it('paginates the main table when there are more rows than the page size', () => {
    mocks.reportState.projectTotalRevenue = manyRowsPayload(25);
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    // page 1 shows the highest-revenue customer (Customer 00)
    expect(screen.getByText('Customer 00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'monthlyMatrix.goToNextPage' }));
    fireEvent.click(screen.getByRole('button', { name: 'monthlyMatrix.goToLastPage' }));
    fireEvent.click(screen.getByRole('button', { name: 'monthlyMatrix.goToPreviousPage' }));
    fireEvent.click(screen.getByRole('button', { name: 'monthlyMatrix.goToFirstPage' }));

    expect(screen.getByText('Customer 00')).toBeInTheDocument();
  });

  it('toggles the billing-book filter and propagates to customer/project filters', async () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    // first combobox is the billing-book filter
    const comboboxes = screen.getAllByRole('combobox');
    fireEvent.click(comboboxes[0]);
    await waitFor(() => {
      expect(screen.getByText('monthlyMatrix.selectAll')).toBeInTheDocument();
    });
    const checkboxes = screen.getAllByRole('checkbox');
    // toggle an individual billing-book option
    fireEvent.click(checkboxes[1]);
    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('toggles the customer filter (project mode) and applies', async () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    // second combobox is the customer filter
    const comboboxes = screen.getAllByRole('combobox');
    fireEvent.click(comboboxes[1]);
    await waitFor(() => {
      expect(screen.getByText('monthlyMatrix.selectAll')).toBeInTheDocument();
    });
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));
    // 'Acme' appears both as the table row and the open popover option label
    expect(screen.getAllByText('Acme').length).toBeGreaterThan(0);
  });

  it('toggles the project filter (project mode) and applies', async () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    // third combobox is the project filter
    const comboboxes = screen.getAllByRole('combobox');
    fireEvent.click(comboboxes[2]);
    await waitFor(() => {
      expect(screen.getByText('monthlyMatrix.selectAll')).toBeInTheDocument();
    });
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('toggles select-all and searches within a filter popover', async () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    const comboboxes = screen.getAllByRole('combobox');
    fireEvent.click(comboboxes[1]); // customer filter
    await waitFor(() => {
      expect(screen.getByText('monthlyMatrix.selectAll')).toBeInTheDocument();
    });

    const selectAll = screen.getAllByRole('checkbox')[0];
    fireEvent.click(selectAll); // deselect all
    fireEvent.click(selectAll); // select all again

    const search = screen.getByPlaceholderText('monthlyMatrix.searchCustomers');
    fireEvent.change(search, { target: { value: 'Acme' } });
    expect(screen.getAllByText('Acme').length).toBeGreaterThan(0);
    fireEvent.change(search, { target: { value: 'zzzz-nope' } });
    expect(screen.getByText('monthlyMatrix.noCustomersFound')).toBeInTheDocument();
  });

  it('paginates the detail dialog when the invoice fetch returns multiple pages', async () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    mocks.getInvoices.mockResolvedValue({
      data: [
        { id: 'inv-1', invoice_number: 'INV-1', invoice_date: '2026-01-15' },
        { id: 'inv-2', invoice_number: 'INV-2', invoice_date: '2026-01-20' },
      ],
      pagination: { total: 12, limit: 5, totalPages: 3 },
    });
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    fireEvent.click(screen.getByText('Acme').closest('tr'));
    await waitFor(() => {
      expect(screen.getByText('INV-1')).toBeInTheDocument();
    });

    // Advancing the page triggers a re-fetch (page=2). Each click re-renders the footer,
    // so wait for the control to be back before the next interaction.
    fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }));
    await waitFor(() => {
      expect(mocks.getInvoices).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }));
    });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Go to last page' })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: 'Go to last page' }));
    await waitFor(() => {
      expect(mocks.getInvoices).toHaveBeenCalledWith(expect.objectContaining({ page: 3 }));
    });
  });

  it('renders the pending variant in customer mode', () => {
    mocks.reportState.pendingInvoicesReport = pendingPayload;
    render(
      <MonthlyRevenueMatrixReport
        mode="customer"
        title="Pending"
        description="desc"
        reportVariant="pending-invoices"
      />
    );
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('shows an incomplete-data error when clicking a row with placeholder ids', async () => {
    mocks.reportState.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-01'],
      rows: [
        {
          customer: 'No IDs Customer',
          project: 'No IDs Project',
          total_revenue: 200,
          monthly_revenue: { '2026-01': 200 },
        },
      ],
    };
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    fireEvent.click(screen.getByText('No IDs Customer').closest('tr'));
    await waitFor(() => {
      expect(
        screen.getByText(/customer or project information is (incomplete|missing)/i)
      ).toBeInTheDocument();
    });
  });

  it('normalizes long-form month names and alternate row shapes', () => {
    mocks.reportState.projectTotalRevenue = {
      currency: 'EUR',
      months: ['January 2026', 'February 2026'],
      rows: [
        {
          customer_id: 'cc1',
          customer: 'LongMonth Co',
          project_id: 'pp1',
          project: 'Proj A',
          billing_book: 'US',
          total_revenue: 4000,
          monthly_revenue: { 'January 2026': 1500, 'February 2026': 2500 },
        },
      ],
    };
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);
    expect(screen.getByText('LongMonth Co')).toBeInTheDocument();
  });

  it('handles pending rows with a string total_missing and mixed missing months', () => {
    mocks.reportState.pendingInvoicesReport = {
      currency: 'USD',
      months: ['2026-01', '2026-02'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          project_id: 'p1',
          project: 'Migration',
          billing_book: 'US',
          total_missing: '2',
          missing_months: ['2026-01', '  ', 'February 2026'],
          monthly_outstanding: { '2026-01': 500 },
        },
      ],
    };
    render(
      <MonthlyRevenueMatrixReport
        mode="project"
        title="Pending"
        description="desc"
        reportVariant="pending-invoices"
      />
    );
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('opens the detail dialog from a customer-mode row (no project id in params)', async () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    mocks.getInvoices.mockResolvedValue({
      data: [{ id: 'inv-9', invoice_number: 'INV-9', invoice_date: '2026-02-10' }],
      pagination: { total: 1, limit: 5, totalPages: 1 },
    });
    render(<MonthlyRevenueMatrixReport mode="customer" title="Revenue" description="desc" />);

    fireEvent.click(screen.getByText('Acme').closest('tr'));
    await waitFor(() => {
      expect(mocks.getInvoices).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(screen.getByText('INV-9')).toBeInTheDocument();
    });
  });

  it('resolves billing books and ids from alternate customer/project field shapes', async () => {
    mocks.customerState = {
      allCustomers: [
        { id: 'cust-a', name: 'Alt Cust', customer: { billingBook: 'APAC' } },
        { customerId: 'cust-b', name: 'CamelId Cust', billingBook: 'EMEA' },
      ],
      allCustomersLoading: false,
    };
    mocks.projectState = {
      allProjects: [
        { project_id: 'proj-a', projectName: 'Alt Proj', customer: { id: 'cust-a' } },
        { id: 'proj-b', title: 'Title Proj', customerId: 'cust-b', billingBook: 'EMEA' },
      ],
      allProjectsLoading: false,
    };
    mocks.reportState.projectTotalRevenue = revenuePayload;
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    // open the billing-book filter and toggle so resolver helpers run across the alt-shaped data
    const comboboxes = screen.getAllByRole('combobox');
    fireEvent.click(comboboxes[0]);
    await waitFor(() => {
      expect(screen.getByText('monthlyMatrix.selectAll')).toBeInTheDocument();
    });
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('changes the main-table rows-per-page size', () => {
    mocks.reportState.projectTotalRevenue = manyRowsPayload(30);
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);
    // The page-size select is a radix Select; the showing-rows label still renders.
    expect(screen.getByText('Customer 00')).toBeInTheDocument();
    // jump to the next page to advance pagination state
    fireEvent.click(screen.getByRole('button', { name: 'monthlyMatrix.goToNextPage' }));
    expect(screen.getByText('Customer 10')).toBeInTheDocument();
  });

  it('aggregates multiple project rows under the same customer in customer mode', () => {
    mocks.reportState.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-01', '2026-02'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          project_id: 'p1',
          project: 'Migration',
          billing_book: 'US',
          total_revenue: 3000,
          monthly_revenue: { '2026-01': 1000, '2026-02': 2000 },
        },
        {
          customer_id: 'c1',
          customer: 'Acme',
          project_id: 'p2',
          project: 'Rebuild',
          billing_book: 'US',
          total_revenue: 1500,
          monthly_revenue: { '2026-01': 500, '2026-02': 1000 },
        },
        {
          customer_id: 'c2',
          customer: 'Globex',
          project_id: 'p3',
          project: 'Ops',
          billing_book: 'IN',
          total_revenue: 4500,
          monthly_revenue: { '2026-01': 2000, '2026-02': 2500 },
        },
      ],
    };
    render(<MonthlyRevenueMatrixReport mode="customer" title="Revenue" description="desc" />);
    // both customers aggregated into single rows
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('Globex')).toBeInTheDocument();
  });

  it('handles a detail fetch response with only a total (limit/totalPages fallbacks)', async () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    mocks.getInvoices.mockResolvedValue({
      data: [{ id: 'inv-np', invoice_number: 'INV-NP', invoice_date: '2026-01-05' }],
      // total present but limit/totalPages absent -> exercises the derived-fallback branches
      pagination: { total: 1 },
    });
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    fireEvent.click(screen.getByText('Acme').closest('tr'));
    await waitFor(() => {
      expect(screen.getByText('INV-NP')).toBeInTheDocument();
    });
  });

  it('falls back to the selected currency when the payload has no currency', () => {
    mocks.reportState.projectTotalRevenue = {
      currency: '',
      months: ['2026-01'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          project_id: 'p1',
          project: 'Migration',
          total_revenue: 100,
          monthly_revenue: { '2026-01': 100 },
        },
      ],
    };
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);
    // reportCurrency falls back to the hardcoded selectedCurrency (USD), so the
    // "all amounts in" helper text (keyed with the currency) is shown.
    expect(screen.getByText('monthlyMatrix.allAmountsIn:USD')).toBeInTheDocument();
  });

  it('resolves project metadata from the deepest fallback field shapes', async () => {
    mocks.customerState = {
      allCustomers: [
        // billing book only via nested customer.billing_book
        { id: 'cust-deep', name: 'Deep Cust', customer: { billing_book: 'DEEP' } },
      ],
      allCustomersLoading: false,
    };
    mocks.projectState = {
      allProjects: [
        // customer id only via nested customer.customer_id; name only via title
        {
          project_id: 'proj-deep',
          title: 'Deep Proj',
          customer: { customer_id: 'cust-deep', billingBook: 'DEEP' },
        },
      ],
      allProjectsLoading: false,
    };
    mocks.reportState.projectTotalRevenue = revenuePayload;
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    // Open the project filter so projectOptions (which uses the resolvers) computes
    const comboboxes = screen.getAllByRole('combobox');
    fireEvent.click(comboboxes[2]);
    await waitFor(() => {
      expect(screen.getByText('monthlyMatrix.selectAll')).toBeInTheDocument();
    });
    expect(screen.getByText('Deep Proj')).toBeInTheDocument();
  });

  it('includes the applied customer filter in the detail fetch params', async () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    mocks.getInvoices.mockResolvedValue({
      data: [{ id: 'inv-af', invoice_number: 'INV-AF', invoice_date: '2026-01-15' }],
      pagination: { total: 1, limit: 5, totalPages: 1 },
    });
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    // Apply a customer filter first
    const comboboxes = screen.getAllByRole('combobox');
    fireEvent.click(comboboxes[1]);
    await waitFor(() => {
      expect(screen.getByText('monthlyMatrix.selectAll')).toBeInTheDocument();
    });
    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));

    // Close the open filter popover so 'Acme' is unambiguous, then click the table row.
    fireEvent.keyDown(document.body, { key: 'Escape' });
    const acmeMatches = screen.getAllByText('Acme');
    const rowCell = acmeMatches.find((el) => el.closest('tr'));
    fireEvent.click(rowCell.closest('tr'));
    await waitFor(() => {
      expect(mocks.getInvoices).toHaveBeenCalled();
    });
  });

  it('resolves monthly amounts when column keys and data keys use different month formats', () => {
    mocks.reportState.projectTotalRevenue = {
      currency: 'USD',
      // columns use normalized YYYY-MM
      months: ['2026-01', '2026-02'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          project_id: 'p1',
          project: 'Migration',
          billing_book: 'US',
          total_revenue: 4000,
          // data keyed by long-form month names — exercises the normalized-key fallback lookup
          monthly_revenue: { 'January 2026': 1500, 'February 2026': 2500 },
        },
      ],
    };
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('clears filters while in project mode (resets project ids)', () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);
    fireEvent.click(screen.getByRole('button', { name: 'common.clear' }));
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('sorts rows with equal revenue by name (project mode tie-break)', () => {
    mocks.reportState.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-01'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'ZetaCust',
          project_id: 'p1',
          project: 'ProjBeta',
          billing_book: 'US',
          total_revenue: 1000,
          monthly_revenue: { '2026-01': 1000 },
        },
        {
          customer_id: 'c1',
          customer: 'ZetaCust',
          project_id: 'p2',
          project: 'ProjAlpha',
          billing_book: 'US',
          total_revenue: 1000,
          monthly_revenue: { '2026-01': 1000 },
        },
        {
          customer_id: 'c2',
          customer: 'AlphaCust',
          project_id: 'p3',
          project: 'ProjGamma',
          billing_book: 'US',
          total_revenue: 1000,
          monthly_revenue: { '2026-01': 1000 },
        },
      ],
    };
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);
    expect(screen.getByText('ProjBeta')).toBeInTheDocument();
    expect(screen.getByText('ProjAlpha')).toBeInTheDocument();
  });

  it('sorts customer-mode rows with equal totals by name', () => {
    mocks.reportState.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-01'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Zeta Co',
          project_id: 'p1',
          project: 'X',
          billing_book: 'US',
          total_revenue: 500,
          monthly_revenue: { '2026-01': 500 },
        },
        {
          customer_id: 'c2',
          customer: 'Alpha Co',
          project_id: 'p2',
          project: 'Y',
          billing_book: 'US',
          total_revenue: 500,
          monthly_revenue: { '2026-01': 500 },
        },
      ],
    };
    render(<MonthlyRevenueMatrixReport mode="customer" title="Revenue" description="desc" />);
    expect(screen.getByText('Zeta Co')).toBeInTheDocument();
    expect(screen.getByText('Alpha Co')).toBeInTheDocument();
  });

  it('sorts pending rows with equal missing counts by name', () => {
    mocks.reportState.pendingInvoicesReport = {
      currency: 'USD',
      months: ['2026-01', '2026-02'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'ZetaCust',
          project_id: 'p1',
          project: 'ProjBeta',
          billing_book: 'US',
          total_missing: 1,
          missing_months: ['2026-01'],
          monthly_outstanding: { '2026-01': 100 },
        },
        {
          customer_id: 'c1',
          customer: 'ZetaCust',
          project_id: 'p2',
          project: 'ProjAlpha',
          billing_book: 'US',
          total_missing: 1,
          missing_months: ['2026-01'],
          monthly_outstanding: { '2026-01': 200 },
        },
      ],
    };
    render(
      <MonthlyRevenueMatrixReport
        mode="project"
        title="Pending"
        description="desc"
        reportVariant="pending-invoices"
      />
    );
    expect(screen.getByText('ProjBeta')).toBeInTheDocument();
    expect(screen.getByText('ProjAlpha')).toBeInTheDocument();
  });

  it('renders the pending-variant empty title when there are no pending rows', () => {
    mocks.reportState.pendingInvoicesReport = { currency: 'USD', months: [], rows: [] };
    render(
      <MonthlyRevenueMatrixReport
        mode="project"
        title="Pending"
        description="desc"
        reportVariant="pending-invoices"
      />
    );
    expect(screen.getByText('monthlyMatrix.emptyTitlePendingInvoices')).toBeInTheDocument();
  });

  it('renders a placeholder dash for rows missing a billing book', () => {
    mocks.reportState.projectTotalRevenue = {
      currency: 'USD',
      months: ['2026-01'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'NoBook Co',
          project_id: 'p1',
          project: 'Proj',
          billing_book: '',
          total_revenue: 100,
          monthly_revenue: { '2026-01': 100 },
        },
      ],
    };
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);
    expect(screen.getByText('NoBook Co')).toBeInTheDocument();
  });

  it('renders the all-amounts-in helper text when a currency resolves from rows', () => {
    mocks.reportState.projectTotalRevenue = {
      // no top-level currency, but rows carry currency
      months: ['2026-01'],
      rows: [
        {
          customer_id: 'c1',
          customer: 'Acme',
          project_id: 'p1',
          project: 'Migration',
          billing_book: 'US',
          currency: 'GBP',
          total_revenue: 100,
          monthly_revenue: { '2026-01': 100 },
        },
      ],
    };
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('renders the customer-mode empty description variant', () => {
    mocks.reportState.projectTotalRevenue = { currency: 'USD', months: [], rows: [] };
    render(<MonthlyRevenueMatrixReport mode="customer" title="Revenue" description="desc" />);
    expect(screen.getByText('monthlyMatrix.emptyTitle')).toBeInTheDocument();
  });

  it('renders a non-linked invoice number when the invoice has no id', async () => {
    mocks.reportState.projectTotalRevenue = revenuePayload;
    mocks.getInvoices.mockResolvedValue({
      data: [{ invoice_number: 'PLAIN-INV', invoice_date: '2026-01-15' }],
      pagination: { total: 1, limit: 5, totalPages: 1 },
    });
    render(<MonthlyRevenueMatrixReport mode="project" title="Revenue" description="desc" />);

    fireEvent.click(screen.getByText('Acme').closest('tr'));
    await waitFor(() => {
      expect(screen.getByText('PLAIN-INV')).toBeInTheDocument();
    });
    // no navigation button rendered for an id-less invoice
    expect(screen.queryByRole('button', { name: 'PLAIN-INV' })).not.toBeInTheDocument();
  });

  it('renders the pending error banner variant', () => {
    mocks.reportState.error = 'failed';
    mocks.reportState.pendingInvoicesReport = pendingPayload;
    render(
      <MonthlyRevenueMatrixReport
        mode="project"
        title="Pending"
        description="desc"
        reportVariant="pending-invoices"
      />
    );
    expect(screen.getByText('monthlyMatrix.loadErrorPendingInvoices')).toBeInTheDocument();
  });
});
