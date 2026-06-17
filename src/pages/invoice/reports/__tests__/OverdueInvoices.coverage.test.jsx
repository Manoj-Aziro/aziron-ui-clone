import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Complementary coverage cases for OverdueInvoices. The sibling
// OverdueInvoices.test.jsx only covers the as_on_date apply path; these tests
// exercise loading, filters (customer/division/min_days), clear, apply when not
// on page 1, export toast, table cell rendering (all column branches), summary
// totals, empty-state variants, pagination updater and back navigation.

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  fetchOverdueReport: vi.fn((params) => ({ type: 'report/fetchOverdue', payload: params })),
  fetchCustomers: vi.fn(() => ({ type: 'customer/fetch' })),
  setOverduePagination: vi.fn((payload) => ({ type: 'report/setOverduePagination', payload })),
  setOverduePage: vi.fn((payload) => ({ type: 'report/setOverduePage', payload })),
  navigate: vi.fn(),
  toastInfo: vi.fn(),
  state: {
    report: {
      overdue: null,
      loading: false,
      overduePagination: { page: 1, limit: 50, total: 0, totalPages: 1 },
    },
    customer: {
      customers: [{ id: 'c1', name: 'Acme' }],
    },
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k, fb) => fb ?? k }),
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

vi.mock('@/redux/slices/reportSlice', () => ({
  fetchOverdueReport: (...args) => mocks.fetchOverdueReport(...args),
  setOverduePagination: (...args) => mocks.setOverduePagination(...args),
  setOverduePage: (...args) => mocks.setOverduePage(...args),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchCustomers: (...args) => mocks.fetchCustomers(...args),
}));

vi.mock('sonner', () => ({
  toast: {
    info: (...args) => mocks.toastInfo(...args),
  },
}));

vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange, options }) => (
    <select
      data-testid="customer-filter"
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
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

vi.mock('@/components/ui/pagination', () => ({
  DataTablePagination: ({ table }) => (
    <div data-testid="pagination">
      <button type="button" onClick={() => table.setPageIndex(2)}>
        go-page-3
      </button>
      <button
        type="button"
        onClick={() => table.setPagination({ pageIndex: 4, pageSize: 25 })}
      >
        set-pagination-object
      </button>
    </div>
  ),
}));

import OverdueInvoices from '../OverdueInvoices';

const baseState = () => ({
  report: {
    overdue: null,
    loading: false,
    overduePagination: { page: 1, limit: 50, total: 0, totalPages: 1 },
  },
  customer: {
    customers: [{ id: 'c1', name: 'Acme' }],
  },
});

beforeEach(() => {
  mocks.state = baseState();
});

const sampleRows = [
  {
    invoice_number: 'INV-001',
    customer_name: 'Acme',
    invoice_date: '2026-01-01',
    due_date: '2026-02-01',
    total_amount: 1000,
    outstanding: 800,
    overdue_days: 100, // > 90 -> red bold
    sales_person: 'Alice',
    currency: 'USD',
  },
  {
    invoice_number: 'INV-002',
    customer_name: 'Beta',
    invoice_date: '2026-01-05',
    due_date: '2026-02-05',
    total_amount: 500,
    outstanding: 200,
    overdue_days: 70, // > 60 -> orange
    sales_person: 'Bob',
    currency: 'INR',
  },
  {
    invoice_number: 'INV-003',
    customer_name: 'Gamma',
    invoice_date: '2026-01-10',
    due_date: '2026-02-10',
    total_amount: 300,
    outstanding: 100,
    overdue_days: 40, // > 30 -> yellow
    sales_person: 'Carol',
    currency: 'INR',
  },
  {
    // Missing dates / sales person to hit the '-' fallback branches and
    // missing currency to hit the 'INR' default.
    invoice_number: 'INV-004',
    customer_name: 'Delta',
    invoice_date: null,
    due_date: null,
    total_amount: 50,
    outstanding: 25,
    overdue_days: 10, // <= 30 -> foreground
    sales_person: '',
  },
];

describe('OverdueInvoices coverage', () => {
  it('renders the loading skeleton while loading', () => {
    mocks.state.report.loading = true;
    const { container } = render(<OverdueInvoices />);

    expect(screen.queryByRole('button', { name: 'overdue.applyFilters' })).toBeNull();
    expect(container.querySelectorAll('section')).toHaveLength(1);
    expect(mocks.fetchCustomers).toHaveBeenCalled();
  });

  it('fetches customers and overdue report on mount with page/limit params', () => {
    render(<OverdueInvoices />);

    expect(mocks.fetchCustomers).toHaveBeenCalledTimes(1);
    expect(mocks.fetchOverdueReport).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 50, as_on_date: expect.any(String) })
    );
  });

  it('navigates back to reports when the back button is clicked', () => {
    render(<OverdueInvoices />);
    fireEvent.click(screen.getByRole('button', { name: /backToReports/i }));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoice-reports');
  });

  it('shows an info toast when export is clicked', () => {
    render(<OverdueInvoices />);
    fireEvent.click(screen.getByRole('button', { name: 'common.exportCsv' }));
    expect(mocks.toastInfo).toHaveBeenCalledWith('overdue.exportComingSoon');
  });

  it('shows the unfiltered empty description when no filters and no rows', () => {
    render(<OverdueInvoices />);
    expect(screen.getByText('overdue.emptyTitle')).toBeInTheDocument();
    expect(screen.getByText('overdue.emptyDescription')).toBeInTheDocument();
    expect(screen.queryByText('overdue.emptyDescriptionFiltered')).toBeNull();
  });

  it('shows the filtered empty description after a customer filter is set with no rows', () => {
    render(<OverdueInvoices />);
    fireEvent.change(screen.getByTestId('customer-filter'), { target: { value: 'c1' } });
    expect(screen.getByText('overdue.emptyDescriptionFiltered')).toBeInTheDocument();
  });

  it('shows the filtered empty description when min_days is set', () => {
    render(<OverdueInvoices />);
    const minDays = document.querySelector('input[type="number"]');
    fireEvent.change(minDays, { target: { value: '15' } });
    expect(screen.getByText('overdue.emptyDescriptionFiltered')).toBeInTheDocument();
  });

  it('coerces an invalid min_days entry to 0 (keeps unfiltered empty description)', () => {
    render(<OverdueInvoices />);
    const minDays = document.querySelector('input[type="number"]');
    fireEvent.change(minDays, { target: { value: 'abc' } });
    expect(screen.getByText('overdue.emptyDescription')).toBeInTheDocument();
  });

  it('renders the division filter section', () => {
    render(<OverdueInvoices />);
    expect(screen.getByText('overdue.division')).toBeInTheDocument();
  });

  it('updates the as_on_date filter via the date input change handler', () => {
    render(<OverdueInvoices />);
    const dateInput = document.querySelector('input[type="date"]');
    fireEvent.change(dateInput, { target: { value: '2026-03-15' } });
    // Changing as_on_date away from the default flips to the filtered empty desc.
    expect(screen.getByText('overdue.emptyDescriptionFiltered')).toBeInTheDocument();
    expect(dateInput.value).toBe('2026-03-15');
  });

  // NOTE: line 289 (division Select onValueChange) is the only uncovered line.
  // The shadcn/Radix <Select> portals its option list and relies on real
  // pointer events (PointerEvent + hasPointerCapture) that jsdom does not
  // implement, so the listbox never opens under fireEvent.click and the
  // onValueChange handler cannot be triggered from a test. Skipped accordingly.
  it.skip('selects a division through the Radix select trigger (jsdom cannot open Radix portal)', () => {
    render(<OverdueInvoices />);
    const trigger = screen.getByRole('combobox');
    fireEvent.click(trigger);
    const option = screen.getByText('Aziro India');
    fireEvent.click(option);
    expect(screen.getByText('overdue.emptyDescriptionFiltered')).toBeInTheDocument();
  });

  it('renders all table cells including day-color branches, dashes and currency fallback', () => {
    mocks.state.report.overdue = { overdue_invoices: sampleRows };
    mocks.state.report.overduePagination = { page: 1, limit: 50, total: 4, totalPages: 1 };

    render(<OverdueInvoices />);

    expect(screen.getByText('INV-001')).toBeInTheDocument();
    expect(screen.getByText('INV-004')).toBeInTheDocument();

    const d100 = screen.getByText('100');
    expect(d100.className).toContain('text-red-600');
    expect(screen.getByText('70').className).toContain('text-orange-600');
    expect(screen.getByText('40').className).toContain('text-yellow-600');
    expect(screen.getByText('10').className).toContain('text-foreground');

    const dashes = screen.getAllByText('-');
    expect(dashes.length).toBeGreaterThan(0);

    const currencyCells = screen.getAllByTestId('currency');
    expect(currencyCells.some((c) => c.textContent.startsWith('INR:'))).toBe(true);
    expect(currencyCells.some((c) => c.textContent.startsWith('USD:'))).toBe(true);

    expect(screen.getByTestId('pagination')).toBeInTheDocument();
  });

  it('computes summary totals (total amount + average overdue days)', () => {
    mocks.state.report.overdue = { overdue_invoices: sampleRows };
    mocks.state.report.overduePagination = { page: 1, limit: 50, total: 4, totalPages: 1 };

    render(<OverdueInvoices />);

    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText(`₹${(1125).toLocaleString()}`)).toBeInTheDocument();
    expect(screen.getByText('55')).toBeInTheDocument();
  });

  it('supports overdue being a plain array shape', () => {
    mocks.state.report.overdue = [sampleRows[0]];
    mocks.state.report.overduePagination = { page: 1, limit: 50, total: 1, totalPages: 1 };

    render(<OverdueInvoices />);
    expect(screen.getByText('INV-001')).toBeInTheDocument();
  });

  it('apply with page already 1 dispatches fetch immediately', () => {
    render(<OverdueInvoices />);
    mocks.fetchOverdueReport.mockClear();
    mocks.setOverduePage.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'overdue.applyFilters' }));

    expect(mocks.fetchOverdueReport).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 50 })
    );
    expect(mocks.setOverduePage).not.toHaveBeenCalled();
  });

  it('apply when not on page 1 resets to page 1 instead of fetching directly', () => {
    mocks.state.report.overduePagination = { page: 3, limit: 50, total: 0, totalPages: 5 };
    render(<OverdueInvoices />);
    mocks.fetchOverdueReport.mockClear();
    mocks.setOverduePage.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'overdue.applyFilters' }));

    expect(mocks.setOverduePage).toHaveBeenCalledWith(1);
    expect(mocks.fetchOverdueReport).not.toHaveBeenCalled();
  });

  it('clear filters with page already 1 dispatches a fresh fetch', () => {
    render(<OverdueInvoices />);
    fireEvent.change(screen.getByTestId('customer-filter'), { target: { value: 'c1' } });
    mocks.fetchOverdueReport.mockClear();
    mocks.setOverduePage.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'overdue.clear' }));

    expect(mocks.fetchOverdueReport).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 50 })
    );
    expect(mocks.setOverduePage).not.toHaveBeenCalled();
  });

  it('clear filters when not on page 1 resets to page 1', () => {
    mocks.state.report.overduePagination = { page: 2, limit: 50, total: 0, totalPages: 5 };
    render(<OverdueInvoices />);
    mocks.fetchOverdueReport.mockClear();
    mocks.setOverduePage.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'overdue.clear' }));

    expect(mocks.setOverduePage).toHaveBeenCalledWith(1);
    expect(mocks.fetchOverdueReport).not.toHaveBeenCalled();
  });

  it('dispatches setOverduePagination through the function-updater path', () => {
    mocks.state.report.overdue = { overdue_invoices: sampleRows };
    mocks.state.report.overduePagination = { page: 1, limit: 50, total: 200, totalPages: 4 };
    render(<OverdueInvoices />);

    mocks.setOverduePagination.mockClear();
    fireEvent.click(screen.getByText('go-page-3'));

    expect(mocks.setOverduePagination).toHaveBeenCalledWith(
      expect.objectContaining({ page: 3, limit: 50 })
    );
  });

  it('dispatches setOverduePagination through the object-updater path', () => {
    mocks.state.report.overdue = { overdue_invoices: sampleRows };
    mocks.state.report.overduePagination = { page: 1, limit: 50, total: 200, totalPages: 10 };
    render(<OverdueInvoices />);

    mocks.setOverduePagination.mockClear();
    fireEvent.click(screen.getByText('set-pagination-object'));

    expect(mocks.setOverduePagination).toHaveBeenCalledWith(
      expect.objectContaining({ page: 5, limit: 25 })
    );
  });

  it('renders the table header cells from the column definitions', () => {
    mocks.state.report.overdue = { overdue_invoices: [sampleRows[0]] };
    mocks.state.report.overduePagination = { page: 1, limit: 50, total: 1, totalPages: 1 };

    render(<OverdueInvoices />);
    const table = screen.getByRole('table');
    expect(within(table).getByText('overdue.invoiceNumber')).toBeInTheDocument();
    expect(within(table).getByText('overdue.outstanding')).toBeInTheDocument();
    expect(within(table).getByText('overdue.daysOverdue')).toBeInTheDocument();
    expect(within(table).getByText('overdue.salesPerson')).toBeInTheDocument();
  });
});
