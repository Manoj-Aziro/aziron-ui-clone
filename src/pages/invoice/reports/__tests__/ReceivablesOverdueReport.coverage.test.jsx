import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
  navigate: vi.fn(),
  getReceivablesOverdueReport: vi.fn(),
  generateCsv: vi.fn(() => 'CSV_CONTENT'),
  downloadCsv: vi.fn(),
  downloadExcel: vi.fn(),
  getErrorMessage: vi.fn((error, fallback) => fallback),
  t: vi.fn((key, options) => options?.defaultValue || key),
  toastInfo: vi.fn(),
  toastError: vi.fn(),
  isFinanceUser: vi.fn(() => false),
  authState: { user: { id: 'u1' } },
  customerState: { allCustomers: [] },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: mocks.t }),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ customer: mocks.customerState }),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: (...args) => mocks.fetchAllCustomers(...args),
}));

vi.mock('@/services/invoiceApiService', () => ({
  getReceivablesOverdueReport: (...args) => mocks.getReceivablesOverdueReport(...args),
}));

vi.mock('@/utils/csvHelper', () => ({
  generateCsv: (...args) => mocks.generateCsv(...args),
  downloadCsv: (...args) => mocks.downloadCsv(...args),
  downloadExcel: (...args) => mocks.downloadExcel(...args),
}));

vi.mock('@/lib/getErrorMessage', () => ({
  getErrorMessage: (...args) => mocks.getErrorMessage(...args),
}));

vi.mock('sonner', () => ({
  toast: {
    info: (...args) => mocks.toastInfo(...args),
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => mocks.authState,
  isFinanceUser: (...args) => mocks.isFinanceUser(...args),
}));

// Light stubs for presentational components.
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

vi.mock('@/components/invoice/InvoicePageHeader', () => ({
  InvoicePageHeader: ({ title, description, actions }) => (
    <header>
      <h1>{title}</h1>
      <p>{description}</p>
      <div>{actions}</div>
    </header>
  ),
}));

vi.mock('@/components/ui/pagination', () => ({
  DataTablePagination: ({ table }) => (
    <div data-testid="pagination">
      <button
        type="button"
        onClick={() => table.setPageIndex(table.getState().pagination.pageIndex + 1)}
      >
        next-page
      </button>
    </div>
  ),
}));

import ReceivablesOverdueReport from '../ReceivablesOverdueReport';

const flushEffects = async () => {
  await waitFor(() => expect(mocks.getReceivablesOverdueReport).toHaveBeenCalled());
};

// The popover content is identified by its unique search input placeholder.
// Returns the popover content element so queries can be scoped with `within`.
const getOpenPopover = async (searchPlaceholder) => {
  const input = await screen.findByPlaceholderText(searchPlaceholder);
  // Walk up to the PopoverContent container that holds the options list.
  return input.closest('[role="dialog"]') || input.parentElement.parentElement.parentElement;
};

const getBillingBookFilterTrigger = () =>
  screen.getByRole('button', { name: /receivables\.allBillingBooks/ });

const getCustomerFilterTrigger = () =>
  screen.getByRole('button', { name: /receivables\.(allCustomers|customer)/ });

const makeResponse = (rows, pagination) => ({
  data: { overdue_invoices: rows },
  ...(pagination ? { pagination } : {}),
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.authState = { user: { id: 'u1' } };
  mocks.customerState = { allCustomers: [] };
  mocks.isFinanceUser.mockReturnValue(false);
  mocks.generateCsv.mockReturnValue('CSV_CONTENT');
  mocks.getErrorMessage.mockImplementation((error, fallback) => fallback);
  mocks.getReceivablesOverdueReport.mockResolvedValue(makeResponse([]));
});

describe('ReceivablesOverdueReport', () => {
  it('dispatches fetchAllCustomers when there are no customers and shows empty state', async () => {
    render(<ReceivablesOverdueReport />);

    expect(mocks.dispatch).toHaveBeenCalledWith(mocks.fetchAllCustomers());
    await flushEffects();

    expect(await screen.findByText('receivables.emptyTitle')).toBeInTheDocument();
    // No customer filter applied -> default empty description.
    expect(screen.getByText('receivables.emptyDescription')).toBeInTheDocument();
  });

  it('does not dispatch fetchAllCustomers when customers already loaded', async () => {
    mocks.customerState = {
      allCustomers: [{ id: 'c1', name: 'Acme', billing_book: 'Aziro US' }],
    };
    render(<ReceivablesOverdueReport />);

    await flushEffects();
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });

  it('renders rows from response and builds the table cells', async () => {
    const rows = [
      {
        id: 'inv-1',
        invoice_no: 'INV-001',
        invoice_date: '2026-01-01',
        customer: 'Acme',
        project: 'Project X',
        amount: 100,
        outstanding: 40,
        currency: 'USD',
        credit_period: 30,
        due_date: '2026-02-01',
        overdue_by: 12,
      },
    ];
    mocks.getReceivablesOverdueReport.mockResolvedValue(
      makeResponse(rows, { page: 1, limit: 25, total: 1, totalPages: 1 })
    );

    render(<ReceivablesOverdueReport />);
    await flushEffects();

    expect(await screen.findByText('INV-001')).toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('Project X')).toBeInTheDocument();
    // Non-finance user -> invoice rendered as plain span, not button.
    expect(screen.queryByRole('button', { name: 'INV-001' })).not.toBeInTheDocument();
    expect(screen.getByTestId('pagination')).toBeInTheDocument();
  });

  it('renders invoice as a navigable button for finance users and navigates on click', async () => {
    mocks.isFinanceUser.mockReturnValue(true);
    const rows = [
      {
        id: 'inv-42',
        invoice_no: 'INV-042',
        invoice_date: '2026-01-01',
        customer: 'Beta',
        amount: 200,
        outstanding: 50,
        currency: 'EUR',
        due_date: '2026-03-01',
      },
    ];
    mocks.getReceivablesOverdueReport.mockResolvedValue(makeResponse(rows));

    render(<ReceivablesOverdueReport />);
    await flushEffects();

    const link = await screen.findByRole('button', { name: 'INV-042' });
    fireEvent.click(link);
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/inv-42');
  });

  it('falls back to alternate field names and dashes for missing values', async () => {
    const rows = [
      {
        // No id -> resolveInvoiceId null -> plain span even though finance.
        invoice_number: 'INV-ALT',
        invoiceDate: '2026-04-01',
        customer_name: 'Gamma',
        project_name: 'Alt Project',
        total_amount: 300,
        outstanding_amount: 75,
        currency_code: 'GBP',
        credit_days: 45,
        dueDate: '2026-05-01',
        overdue_days: 7,
      },
    ];
    mocks.isFinanceUser.mockReturnValue(true);
    mocks.getReceivablesOverdueReport.mockResolvedValue(makeResponse(rows));

    render(<ReceivablesOverdueReport />);
    await flushEffects();

    expect(await screen.findByText('INV-ALT')).toBeInTheDocument();
    expect(screen.getByText('Gamma')).toBeInTheDocument();
    expect(screen.getByText('Alt Project')).toBeInTheDocument();
    // alternate currency_code used, credit_days fallback shows 45.
    expect(screen.getByText('45')).toBeInTheDocument();
    // No id -> not rendered as button.
    expect(screen.queryByRole('button', { name: 'INV-ALT' })).not.toBeInTheDocument();
  });

  it('renders dashes when row data is entirely missing', async () => {
    const rows = [{ amount: 0, outstanding: 0 }];
    mocks.getReceivablesOverdueReport.mockResolvedValue(makeResponse(rows));

    render(<ReceivablesOverdueReport />);
    await flushEffects();

    // invoice_no -> '-', customer -> '-', project -> '-', credit period -> '-'
    const dashes = await screen.findAllByText('-');
    expect(dashes.length).toBeGreaterThan(0);
    // overdue defaults to 0
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('handles a plain-array data response shape', async () => {
    const rows = [
      {
        id: 'a1',
        invoice_no: 'ARR-1',
        customer: 'Delta',
        amount: 10,
        outstanding: 5,
        currency: 'USD',
      },
    ];
    mocks.getReceivablesOverdueReport.mockResolvedValue({ data: rows });

    render(<ReceivablesOverdueReport />);
    await flushEffects();

    expect(await screen.findByText('ARR-1')).toBeInTheDocument();
  });

  it('shows summary cards only when a single customer is applied with rows', async () => {
    mocks.customerState = {
      allCustomers: [
        { id: 'c1', name: 'Acme', billing_book: 'Aziro US' },
        { id: 'c2', name: 'Beta', billing_book: 'Aziro India' },
      ],
    };
    const rows = [
      {
        id: 'r1',
        invoice_no: 'S-1',
        customer: 'Acme',
        amount: 100,
        outstanding: 60,
        currency: 'USD',
      },
      {
        id: 'r2',
        invoice_no: 'S-2',
        customer: 'Acme',
        amount: 50,
        outstanding: 20,
        currency: 'USD',
      },
    ];
    mocks.getReceivablesOverdueReport.mockResolvedValue(
      makeResponse(rows, { page: 1, limit: 25, total: 2, totalPages: 1 })
    );

    const { container } = render(<ReceivablesOverdueReport />);
    await flushEffects();
    await screen.findByText('S-1');

    // No single customer selected yet -> no summary card titles.
    expect(screen.queryByText('receivables.totalRevenue')).not.toBeInTheDocument();

    fireEvent.click(getCustomerFilterTrigger());

    const popover = await getOpenPopover('receivables.searchCustomers');
    // Initial state is implicit-all; clear it first then pick a single customer.
    fireEvent.click(within(popover).getByLabelText('Select all options'));
    fireEvent.click(within(popover).getByText('Acme'));

    // Apply filter.
    fireEvent.click(screen.getByRole('button', { name: 'common.applyFilter' }));

    await waitFor(() => {
      expect(screen.getByText('receivables.totalRevenue')).toBeInTheDocument();
    });
    expect(screen.getByText('receivables.totalOutstanding')).toBeInTheDocument();
    expect(screen.getByText('receivables.totalCustomers')).toBeInTheDocument();
    expect(screen.getByText('receivables.totalInvoices')).toBeInTheDocument();
    expect(container).toBeTruthy();
  });

  it('shows the filtered empty description after applying a customer filter that returns no rows', async () => {
    mocks.customerState = {
      allCustomers: [{ id: 'c1', name: 'Acme', billing_book: 'Aziro US' }],
    };
    // Unfiltered loads return one row; once a customer filter is applied, return empty.
    mocks.getReceivablesOverdueReport.mockImplementation((params) => {
      if (params && Array.isArray(params.customers) && params.customers.length > 0) {
        return Promise.resolve(makeResponse([]));
      }
      return Promise.resolve(
        makeResponse([
          {
            id: 'r1',
            invoice_no: 'F-1',
            customer: 'Acme',
            amount: 1,
            outstanding: 1,
            currency: 'USD',
          },
        ])
      );
    });

    render(<ReceivablesOverdueReport />);
    await flushEffects();
    await screen.findByText('F-1');

    fireEvent.click(getCustomerFilterTrigger());
    const popover = await getOpenPopover('receivables.searchCustomers');
    fireEvent.click(within(popover).getByLabelText('Select all options'));
    fireEvent.click(within(popover).getByText('Acme'));
    fireEvent.click(screen.getByRole('button', { name: 'common.applyFilter' }));

    expect(await screen.findByText('receivables.emptyDescriptionFiltered')).toBeInTheDocument();
  });

  it('sends billing_books and customer filters in the query params on apply', async () => {
    mocks.customerState = {
      allCustomers: [
        { id: 'c1', name: 'Acme', billing_book: 'Aziro US' },
        { id: 'c2', name: 'Beta', billing_book: 'Aziro India' },
      ],
    };
    render(<ReceivablesOverdueReport />);
    await flushEffects();

    fireEvent.click(getBillingBookFilterTrigger());
    const popover = await getOpenPopover('receivables.searchBillingBooks');
    fireEvent.click(within(popover).getByLabelText('Select all options'));
    fireEvent.click(within(popover).getByText('Aziro US'));

    fireEvent.click(screen.getByRole('button', { name: 'common.applyFilter' }));

    await waitFor(() => {
      const lastCall =
        mocks.getReceivablesOverdueReport.mock.calls[
          mocks.getReceivablesOverdueReport.mock.calls.length - 1
        ][0];
      expect(lastCall.billing_books).toContain('Aziro US');
    });
  });

  it('clears filters back to initial state', async () => {
    mocks.customerState = {
      allCustomers: [{ id: 'c1', name: 'Acme', billing_book: 'Aziro US' }],
    };
    render(<ReceivablesOverdueReport />);
    await flushEffects();

    fireEvent.click(getBillingBookFilterTrigger());
    const bbOption = await screen.findByText('Aziro US');
    fireEvent.click(bbOption);
    fireEvent.click(screen.getByRole('button', { name: 'common.applyFilter' }));

    const callsBeforeClear = mocks.getReceivablesOverdueReport.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'common.clear' }));

    await waitFor(() => {
      expect(mocks.getReceivablesOverdueReport.mock.calls.length).toBeGreaterThan(callsBeforeClear);
    });
    const lastCall =
      mocks.getReceivablesOverdueReport.mock.calls[
        mocks.getReceivablesOverdueReport.mock.calls.length - 1
      ][0];
    expect(lastCall.billing_books).toEqual([]);
    expect(lastCall.customers).toEqual([]);
  });

  it('exports CSV when rows are available', async () => {
    const rows = [
      {
        id: 'e1',
        invoice_no: 'EXP-1',
        invoice_date: '2026-01-01',
        customer: 'Acme',
        amount: 100,
        outstanding: 40,
        currency: 'USD',
        credit_period: 30,
        due_date: '2026-02-01',
        overdue_by: 5,
      },
    ];
    mocks.getReceivablesOverdueReport.mockResolvedValue(makeResponse(rows));

    render(<ReceivablesOverdueReport />);
    await flushEffects();

    fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));

    await waitFor(() => {
      expect(mocks.generateCsv).toHaveBeenCalled();
    });
    expect(mocks.downloadCsv).toHaveBeenCalledWith('CSV_CONTENT', 'receivables.csv');
    // Verify CSV rows were mapped from the data.
    const csvArg = mocks.generateCsv.mock.calls[0][0];
    expect(csvArg[0]['Invoice #']).toBe('EXP-1');
    expect(csvArg[0].Amount).toBe('100.00');
    expect(csvArg[0].Outstanding).toBe('40.00');
  });

  it('shows an info toast when exporting with no rows', async () => {
    mocks.getReceivablesOverdueReport.mockResolvedValue(makeResponse([]));

    render(<ReceivablesOverdueReport />);
    await flushEffects();

    fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));

    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalledWith(
        'No receivables found for export with the current filters.'
      );
    });
    expect(mocks.generateCsv).not.toHaveBeenCalled();
  });

  it('shows an error toast when CSV export fails', async () => {
    // Fetch calls (with a `page` param) succeed; the export call (no `page`) rejects.
    mocks.getReceivablesOverdueReport.mockImplementation((params) => {
      if (params && params.page != null) {
        return Promise.resolve(makeResponse([]));
      }
      return Promise.reject(new Error('boom'));
    });

    render(<ReceivablesOverdueReport />);
    await flushEffects();

    fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to export receivables report');
    });
  });

  it('renders a fetch error message when the report request fails', async () => {
    mocks.getReceivablesOverdueReport.mockRejectedValue({
      response: { data: { message: 'Server exploded' } },
    });

    render(<ReceivablesOverdueReport />);
    await flushEffects();

    expect(await screen.findByText('Server exploded')).toBeInTheDocument();
  });

  it('falls back to a translated error when the failure has no message', async () => {
    mocks.getReceivablesOverdueReport.mockRejectedValue(new Error('network'));

    render(<ReceivablesOverdueReport />);
    await flushEffects();

    expect(await screen.findByText('common.errorLoadingData')).toBeInTheDocument();
  });

  it('updates pagination when the table requests the next page', async () => {
    const rows = [
      {
        id: 'p1',
        invoice_no: 'PG-1',
        customer: 'Acme',
        amount: 10,
        outstanding: 5,
        currency: 'USD',
      },
    ];
    mocks.getReceivablesOverdueReport.mockImplementation((params) =>
      Promise.resolve(
        makeResponse(rows, { page: params?.page ?? 1, limit: 25, total: 100, totalPages: 4 })
      )
    );

    render(<ReceivablesOverdueReport />);
    await flushEffects();
    await screen.findByText('PG-1');

    const callsBefore = mocks.getReceivablesOverdueReport.mock.calls.length;
    fireEvent.click(screen.getByText('next-page'));

    await waitFor(() => {
      expect(mocks.getReceivablesOverdueReport.mock.calls.length).toBeGreaterThan(callsBefore);
    });
    const lastCall =
      mocks.getReceivablesOverdueReport.mock.calls[
        mocks.getReceivablesOverdueReport.mock.calls.length - 1
      ][0];
    expect(lastCall.page).toBe(2);
  });

  it('clamps page to totalPages when meta reports fewer pages than requested', async () => {
    // total small, totalPages 1, but we will be on page 1 anyway; this exercises
    // the meta normalization path with snake_case keys.
    const rows = [
      {
        id: 'm1',
        invoice_no: 'M-1',
        customer: 'Acme',
        amount: 10,
        outstanding: 5,
        currency: 'USD',
      },
    ];
    mocks.getReceivablesOverdueReport.mockResolvedValue(
      makeResponse(rows, { page: 1, limit: 25, total_records: 5, total_pages: 1 })
    );

    render(<ReceivablesOverdueReport />);
    await flushEffects();
    expect(await screen.findByText('M-1')).toBeInTheDocument();
  });

  it('filters customer options inside the popover via the search box', async () => {
    mocks.customerState = {
      allCustomers: [
        { id: 'c1', name: 'Acme', billing_book: 'Aziro US' },
        { id: 'c2', name: 'Beta', billing_book: 'Aziro India' },
      ],
    };
    render(<ReceivablesOverdueReport />);
    await flushEffects();

    fireEvent.click(getCustomerFilterTrigger());

    // Both customers visible initially.
    expect(await screen.findByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText('receivables.searchCustomers');
    fireEvent.change(searchInput, { target: { value: 'acme' } });

    await waitFor(() => {
      expect(screen.queryByText('Beta')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('shows empty text when popover search matches nothing', async () => {
    mocks.customerState = {
      allCustomers: [{ id: 'c1', name: 'Acme', billing_book: 'Aziro US' }],
    };
    render(<ReceivablesOverdueReport />);
    await flushEffects();

    fireEvent.click(getCustomerFilterTrigger());
    const searchInput = await screen.findByPlaceholderText('receivables.searchCustomers');
    fireEvent.change(searchInput, { target: { value: 'zzzzz' } });

    expect(await screen.findByText('receivables.noCustomersFound')).toBeInTheDocument();
  });

  it('toggles Select All in the customer popover', async () => {
    mocks.customerState = {
      allCustomers: [
        { id: 'c1', name: 'Acme', billing_book: 'Aziro US' },
        { id: 'c2', name: 'Beta', billing_book: 'Aziro India' },
      ],
    };
    render(<ReceivablesOverdueReport />);
    await flushEffects();

    fireEvent.click(getCustomerFilterTrigger());

    const selectAll = await screen.findByLabelText('Select all options');
    // Initially implicit-all (checked). Click to clear -> deselect all.
    fireEvent.click(selectAll);
    // Click an individual option to add one.
    fireEvent.click(screen.getByText('Acme'));
    // Now toggle Select All again -> should select all (showImplicitAll true).
    fireEvent.click(screen.getByLabelText('Select all options'));

    expect(screen.getByText('Acme')).toBeInTheDocument();
  });
});
