import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(() => ({ type: 'thunk' })),
  navigate: vi.fn(),
  t: vi.fn((k) => k),
  user: { roles: ['finance'] },
  getReceivablesOverdueReport: vi.fn(),
  state: {
    customer: {
      allCustomers: [
        { id: 'c1', name: 'Acme', billing_book: 'BOOK_A' },
        { id: 'c2', name: 'Globex', billing_book: 'BOOK_B' },
      ],
    },
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: mocks.t }),
}));

vi.mock('sonner', () => ({
  toast: { info: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ user: mocks.user }),
  isFinanceUser: () => true,
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
}));

vi.mock('@/services/invoiceApiService', () => ({
  getReceivablesOverdueReport: (...args) => mocks.getReceivablesOverdueReport(...args),
}));

vi.mock('@/utils/csvHelper', () => ({
  generateCsv: vi.fn(() => 'csv'),
  downloadCsv: vi.fn(),
  downloadExcel: vi.fn(),
}));

vi.mock('@/lib/getErrorMessage', () => ({
  getErrorMessage: (e, fb) => fb,
}));

vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount }) => <span>{amount}</span>,
}));

vi.mock('@/components/invoice/DateDisplay', () => ({
  DateDisplay: ({ date }) => <span>{date}</span>,
}));

vi.mock('@/components/invoice/InvoicePageHeader', () => ({
  InvoicePageHeader: ({ title, actions }) => (
    <div>
      <h1>{title}</h1>
      {actions}
    </div>
  ),
}));

vi.mock('@/components/ui/pagination', () => ({
  DataTablePagination: () => <div data-testid="pagination" />,
}));

import ReceivablesOverdueReport from '../ReceivablesOverdueReport';

const overdueRow = {
  invoice_no: 'INV-1',
  invoice_id: 'id-1',
  invoice_date: '2026-01-01',
  customer: 'Acme',
  project: 'Proj A',
  amount: 1000,
  outstanding: 500,
  currency: 'USD',
  credit_period: 30,
  due_date: '2026-02-01',
  overdue_by: 12,
};

describe('ReceivablesOverdueReport', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.navigate.mockClear();
    mocks.t.mockClear();
    mocks.user = { roles: ['finance'] };
    mocks.getReceivablesOverdueReport.mockReset();
    mocks.getReceivablesOverdueReport.mockResolvedValue({
      data: { overdue_invoices: [overdueRow] },
      pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
    });
  });

  it('renders the report with a data row', async () => {
    render(<ReceivablesOverdueReport />);
    expect(await screen.findByText('receivables.title')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('INV-1')).toBeTruthy());
  });

  it('renders empty state when no rows returned', async () => {
    mocks.getReceivablesOverdueReport.mockResolvedValue({
      data: { overdue_invoices: [] },
      pagination: { page: 1, limit: 25, total: 0, totalPages: 1 },
    });
    render(<ReceivablesOverdueReport />);
    expect(await screen.findByText('receivables.emptyTitle')).toBeTruthy();
  });

  it('shows error message when fetch rejects', async () => {
    mocks.getReceivablesOverdueReport.mockRejectedValue(new Error('boom'));
    render(<ReceivablesOverdueReport />);
    expect(await screen.findByText('common.errorLoadingData')).toBeTruthy();
  });

  it('exports CSV via the export button', async () => {
    render(<ReceivablesOverdueReport />);
    await screen.findByText('receivables.title');
    const exportBtn = screen.getByRole('button', { name: /Export CSV/ });
    fireEvent.click(exportBtn);
    await waitFor(() => expect(mocks.getReceivablesOverdueReport).toHaveBeenCalled());
  });

  it('exports Excel via the export button', async () => {
    const csvHelper = await import('@/utils/csvHelper');
    render(<ReceivablesOverdueReport />);
    await screen.findByText('receivables.title');
    fireEvent.click(screen.getByRole('button', { name: /Export Excel/ }));
    await waitFor(() =>
      expect(csvHelper.downloadExcel).toHaveBeenCalledWith(expect.any(Array), 'receivables.xlsx')
    );
  });

  it('applies and clears filters', async () => {
    render(<ReceivablesOverdueReport />);
    await screen.findByText('receivables.title');
    fireEvent.click(screen.getByRole('button', { name: 'common.applyFilter' }));
    fireEvent.click(screen.getByRole('button', { name: 'common.clear' }));
    expect(mocks.getReceivablesOverdueReport).toHaveBeenCalled();
  });

  it('includes overdue bucket in the request payload', async () => {
    render(<ReceivablesOverdueReport />);
    await screen.findByText('receivables.title');

    const overdueBucketTrigger = screen.getByRole('button', {
      name: 'receivables.overdueBucket',
    });
    fireEvent.click(overdueBucketTrigger);
    fireEvent.click(await screen.findByRole('button', { name: 'receivables.overdueBucketOver60' }));
    expect(overdueBucketTrigger.textContent).toContain('receivables.overdueBucketOver60');
    fireEvent.click(screen.getByRole('button', { name: 'common.applyFilter' }));

    await waitFor(() =>
      expect(mocks.getReceivablesOverdueReport).toHaveBeenLastCalledWith(
        expect.objectContaining({ overdue_bucket: 'over_60' })
      )
    );
  });

  it('opens a filter dropdown and toggles options', async () => {
    render(<ReceivablesOverdueReport />);
    await screen.findByText('receivables.title');
    fireEvent.click(screen.getByRole('button', { name: /receivables\.allBillingBooks/ }));
    // search box appears
    const searchBox = await screen.findByPlaceholderText('receivables.searchBillingBooks');
    fireEvent.change(searchBox, { target: { value: 'BOOK' } });
    // select-all checkbox + first option checkbox
    const selectAll = screen.getByLabelText('Select all options');
    fireEvent.click(selectAll);
    fireEvent.click(selectAll);
    const checkboxes = screen.getAllByRole('checkbox');
    if (checkboxes.length > 1) {
      fireEvent.click(checkboxes[1]);
    }
    expect(searchBox).toBeTruthy();
  });

  it('shows export info toast when there are no rows to export', async () => {
    const { toast } = await import('sonner');
    mocks.getReceivablesOverdueReport.mockResolvedValue({
      data: { overdue_invoices: [] },
      pagination: { page: 1, limit: 25, total: 0, totalPages: 1 },
    });
    render(<ReceivablesOverdueReport />);
    await screen.findByText('receivables.emptyTitle');
    fireEvent.click(screen.getByRole('button', { name: /Export CSV/ }));
    await waitFor(() => expect(toast.info).toHaveBeenCalled());
  });

  it('navigates to invoice detail when finance user clicks invoice number', async () => {
    mocks.user = { roles: ['finance'] };
    render(<ReceivablesOverdueReport />);
    const invoiceBtn = await screen.findByRole('button', { name: 'INV-1' });
    fireEvent.click(invoiceBtn);
    expect(mocks.navigate).toHaveBeenCalledWith(expect.stringContaining('/invoices/'));
  });

  it('renders rows using alternate field names and no invoice id (plain span)', async () => {
    mocks.getReceivablesOverdueReport.mockResolvedValue({
      data: {
        overdue_invoices: [
          {
            // no invoice_id / resolvable id -> plain span branch
            invoice_number: 'INV-ALT',
            invoiceDate: '2026-03-01',
            customer_name: 'AltCust',
            project_name: 'AltProj',
            total_amount: 2000,
            outstanding_amount: 1500,
            currency_code: 'EUR',
            credit_days: 45,
            dueDate: '2026-04-01',
            overdue_days: 7,
          },
        ],
      },
      pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
    });
    render(<ReceivablesOverdueReport />);
    await waitFor(() => expect(screen.getByText('INV-ALT')).toBeTruthy());
    expect(screen.getByText('AltCust')).toBeTruthy();
    expect(screen.getByText('AltProj')).toBeTruthy();
  });

  it('renders missing-field rows with dash fallbacks', async () => {
    mocks.getReceivablesOverdueReport.mockResolvedValue({
      data: {
        overdue_invoices: [
          {
            invoice_id: 'id-x',
            // missing invoice_no/number, dates, customer, project, credit period
            amount: 0,
            outstanding: 0,
            currency: 'USD',
          },
        ],
      },
      pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
    });
    render(<ReceivablesOverdueReport />);
    await screen.findByText('receivables.title');
    // dashes appear for date/credit-period cells
    await waitFor(() => expect(screen.getAllByText('-').length).toBeGreaterThan(0));
  });

  it('renders invoice number as plain span for non-finance user', async () => {
    mocks.user = { roles: ['viewer'] };
    const auth = await import('@/hooks/use-auth');
    auth.isFinanceUser = () => false;
    render(<ReceivablesOverdueReport />);
    await waitFor(() => expect(screen.getByText('INV-1')).toBeTruthy());
    // No button for the invoice number this time
    expect(screen.queryByRole('button', { name: 'INV-1' })).toBeNull();
    auth.isFinanceUser = () => true;
  });

  it('exports CSV successfully when rows exist', async () => {
    const csvHelper = await import('@/utils/csvHelper');
    render(<ReceivablesOverdueReport />);
    await screen.findByText('receivables.title');
    fireEvent.click(screen.getByRole('button', { name: /Export CSV/ }));
    await waitFor(() => expect(csvHelper.generateCsv).toHaveBeenCalled());
    expect(csvHelper.downloadCsv).toHaveBeenCalledWith('csv', 'receivables.csv');
  });

  it('shows error toast when export fetch rejects', async () => {
    const { toast } = await import('sonner');
    render(<ReceivablesOverdueReport />);
    await screen.findByText('receivables.title');
    // First load resolved; make the export call reject
    mocks.getReceivablesOverdueReport.mockRejectedValueOnce(new Error('export-fail'));
    fireEvent.click(screen.getByRole('button', { name: /Export CSV/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });

  it('shows summary cards when a single customer filter is applied', async () => {
    mocks.state.customer.allCustomers = [{ id: 'c1', name: 'Acme', billing_book: 'BOOK_A' }];
    render(<ReceivablesOverdueReport />);
    await screen.findByText('receivables.title');
    fireEvent.click(screen.getByRole('button', { name: /receivables\.allCustomers/ }));
    const selectAll = await screen.findByLabelText('Select all options');
    // Click Select All first to clear the implicit-all state so a single
    // explicit selection registers (length === 1).
    fireEvent.click(selectAll);
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    fireEvent.click(screen.getByRole('button', { name: 'common.applyFilter' }));
    await waitFor(() => expect(screen.queryByText(/receivables.totalRevenue/)).toBeTruthy());
  });

  it('handles pagination changes through the table', async () => {
    mocks.getReceivablesOverdueReport.mockResolvedValue({
      data: { overdue_invoices: [overdueRow] },
      pagination: { page: 1, limit: 25, total: 100, totalPages: 4 },
    });
    render(<ReceivablesOverdueReport />);
    await screen.findByText('receivables.title');
    await waitFor(() => expect(screen.getByText('INV-1')).toBeTruthy());
    expect(mocks.getReceivablesOverdueReport).toHaveBeenCalled();
  });

  it('falls back to data array shape (no overdue_invoices wrapper)', async () => {
    mocks.getReceivablesOverdueReport.mockResolvedValue({
      data: [overdueRow],
      pagination: { page: 2, limit: 25, total: 30, totalPages: 2 },
    });
    render(<ReceivablesOverdueReport />);
    await waitFor(() => expect(screen.getByText('INV-1')).toBeTruthy());
  });

  it('handles response with no pagination meta (derives totals)', async () => {
    mocks.getReceivablesOverdueReport.mockResolvedValue({
      data: { overdue_invoices: [overdueRow] },
    });
    render(<ReceivablesOverdueReport />);
    await waitFor(() => expect(screen.getByText('INV-1')).toBeTruthy());
  });

  it('shows filtered empty description after applying a customer filter', async () => {
    mocks.state.customer.allCustomers = [{ id: 'c1', name: 'Acme', billing_book: 'BOOK_A' }];
    mocks.getReceivablesOverdueReport.mockResolvedValue({
      data: { overdue_invoices: [] },
      pagination: { page: 1, limit: 25, total: 0, totalPages: 1 },
    });
    render(<ReceivablesOverdueReport />);
    await screen.findByText('receivables.emptyTitle');
    fireEvent.click(screen.getByRole('button', { name: /receivables\.allCustomers/ }));
    const checkboxes = await screen.findAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    fireEvent.click(screen.getByRole('button', { name: 'common.applyFilter' }));
    await waitFor(() => {
      const desc =
        screen.queryByText('receivables.emptyDescriptionFiltered') ||
        screen.queryByText('receivables.emptyDescription');
      expect(desc).toBeTruthy();
    });
  });
});
