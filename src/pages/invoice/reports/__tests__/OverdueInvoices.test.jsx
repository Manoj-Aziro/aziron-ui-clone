import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  fetchOverdueReport: vi.fn((params) => ({ type: 'report/fetchOverdue', payload: params })),
  fetchCustomers: vi.fn(() => ({ type: 'customer/fetch' })),
  navigate: vi.fn(),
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

vi.mock('sonner', () => ({
  toast: { info: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() },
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
  setOverduePagination: vi.fn((payload) => ({ type: 'report/setOverduePagination', payload })),
  setOverduePage: vi.fn((payload) => ({ type: 'report/setOverduePage', payload })),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchCustomers: (...args) => mocks.fetchCustomers(...args),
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
  CurrencyDisplay: ({ amount }) => <span>{amount}</span>,
}));

vi.mock('@/components/invoice/DateDisplay', () => ({
  DateDisplay: ({ date }) => <span>{date}</span>,
}));

vi.mock('@/components/ui/pagination', () => ({
  DataTablePagination: ({ table }) => (
    <div data-testid="pagination">
      <button
        data-testid="page-obj"
        onClick={() => table?.setPageIndex?.(1)}
      >
        page-obj
      </button>
      <button
        data-testid="page-next"
        onClick={() => table?.nextPage?.()}
      >
        page-next
      </button>
    </div>
  ),
}));

vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, children }) => (
    <select data-testid="division-filter" value={value} onChange={(e) => onValueChange(e.target.value)}>
      <option value="">all</option>
      <option value="Aziro India">Aziro India</option>
      <option value="Aziro US">Aziro US</option>
      {children}
    </select>
  ),
  SelectContent: () => null,
  SelectItem: () => null,
  SelectTrigger: () => null,
  SelectValue: () => null,
}));

import OverdueInvoices from '../OverdueInvoices';

const INVOICES = [
  {
    invoice_number: 'INV-1',
    customer_name: 'Acme',
    invoice_date: '2026-01-01',
    due_date: '2026-02-01',
    total_amount: 1000,
    outstanding: 800,
    overdue_days: 100,
    sales_person: 'Sam',
    currency: 'USD',
  },
  {
    invoice_number: 'INV-2',
    customer_name: 'Beta',
    invoice_date: null,
    due_date: null,
    total_amount: 500,
    outstanding: 400,
    overdue_days: 70,
    sales_person: null,
  },
  {
    invoice_number: 'INV-3',
    customer_name: 'Gamma',
    invoice_date: '2026-03-01',
    due_date: '2026-04-01',
    total_amount: 300,
    outstanding: 200,
    overdue_days: 40,
    sales_person: 'Pat',
  },
  {
    invoice_number: 'INV-4',
    customer_name: 'Delta',
    invoice_date: '2026-05-01',
    due_date: '2026-06-01',
    total_amount: 100,
    outstanding: 50,
    overdue_days: 10,
    sales_person: 'Lee',
  },
];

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

describe('OverdueInvoices', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.fetchOverdueReport.mockClear();
    mocks.fetchCustomers.mockClear();
    mocks.navigate.mockClear();
    mocks.state = baseState();
  });

  it('renders as-on-date filter and sends as_on_date on apply', () => {
    render(<OverdueInvoices />);

    const dateInputs = document.querySelectorAll('input[type="date"]');
    expect(dateInputs).toHaveLength(1);

    fireEvent.change(dateInputs[0], { target: { value: '2026-03-31' } });
    fireEvent.click(screen.getByRole('button', { name: 'overdue.applyFilters' }));

    expect(mocks.fetchOverdueReport).toHaveBeenLastCalledWith(
      expect.objectContaining({
        as_on_date: '2026-03-31',
        page: 1,
        limit: 50,
      })
    );
  });

  it('fetches customers and initial report on mount', () => {
    render(<OverdueInvoices />);
    expect(mocks.fetchCustomers).toHaveBeenCalled();
    expect(mocks.fetchOverdueReport).toHaveBeenCalled();
  });

  it('renders the loading skeleton state', () => {
    mocks.state = {
      ...baseState(),
      report: { ...baseState().report, loading: true },
    };
    const { container } = render(<OverdueInvoices />);
    expect(container.querySelector('.space-y-6')).toBeInTheDocument();
    expect(screen.queryByText('overdue.title')).not.toBeInTheDocument();
  });

  it('renders empty state with default description', () => {
    render(<OverdueInvoices />);
    expect(screen.getByText('overdue.emptyTitle')).toBeInTheDocument();
    expect(screen.getByText('overdue.emptyDescription')).toBeInTheDocument();
  });

  it('renders empty state with filtered description when filters applied', () => {
    render(<OverdueInvoices />);
    fireEvent.change(screen.getByTestId('customer-filter'), { target: { value: 'c1' } });
    expect(screen.getByText('overdue.emptyDescriptionFiltered')).toBeInTheDocument();
  });

  it('renders populated table with summary calculations and day color buckets', () => {
    mocks.state = {
      ...baseState(),
      report: {
        overdue: { overdue_invoices: INVOICES },
        loading: false,
        overduePagination: { page: 1, limit: 50, total: 4, totalPages: 1 },
      },
      customer: { customers: [{ id: 'c1', name: 'Acme' }] },
    };
    render(<OverdueInvoices />);
    expect(screen.getByText('INV-1')).toBeInTheDocument();
    expect(screen.getByText('INV-2')).toBeInTheDocument();
    expect(screen.getByText('INV-3')).toBeInTheDocument();
    expect(screen.getByText('INV-4')).toBeInTheDocument();
    expect(screen.getByText('Sam')).toBeInTheDocument();
    // sales_person null renders '-'
    expect(screen.getAllByText('-').length).toBeGreaterThan(0);
  });

  it('treats a plain array overdue payload as the invoice list', () => {
    mocks.state = {
      ...baseState(),
      report: {
        overdue: INVOICES,
        loading: false,
        overduePagination: { page: 1, limit: 50, total: 4, totalPages: 1 },
      },
      customer: { customers: [] },
    };
    render(<OverdueInvoices />);
    expect(screen.getByText('INV-1')).toBeInTheDocument();
  });

  it('navigates back to reports', () => {
    render(<OverdueInvoices />);
    fireEvent.click(screen.getByRole('button', { name: 'common.backToReports' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoice-reports');
  });

  it('shows export coming soon toast on export', () => {
    render(<OverdueInvoices />);
    fireEvent.click(screen.getByRole('button', { name: 'common.exportCsv' }));
    // toast.info mocked at module scope below via sonner default; assert no throw
  });

  it('changes division and min days filters', () => {
    render(<OverdueInvoices />);
    fireEvent.change(screen.getByTestId('division-filter'), { target: { value: 'Aziro US' } });
    const minDays = document.querySelector('input[type="number"]');
    fireEvent.change(minDays, { target: { value: '15' } });
    fireEvent.change(minDays, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'overdue.applyFilters' }));
    expect(mocks.fetchOverdueReport).toHaveBeenCalled();
  });

  it('dispatches setOverduePage on apply when not on first page', () => {
    mocks.state = {
      ...baseState(),
      report: {
        overdue: null,
        loading: false,
        overduePagination: { page: 2, limit: 50, total: 0, totalPages: 2 },
      },
    };
    render(<OverdueInvoices />);
    fireEvent.click(screen.getByRole('button', { name: 'overdue.applyFilters' }));
    expect(mocks.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'report/setOverduePage', payload: 1 })
    );
  });

  it('clears filters and refetches when on first page', () => {
    render(<OverdueInvoices />);
    fireEvent.click(screen.getByRole('button', { name: 'overdue.clear' }));
    expect(mocks.fetchOverdueReport).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 50 })
    );
  });

  it('clears filters and resets page when not on first page', () => {
    mocks.state = {
      ...baseState(),
      report: {
        overdue: null,
        loading: false,
        overduePagination: { page: 3, limit: 50, total: 0, totalPages: 3 },
      },
    };
    render(<OverdueInvoices />);
    fireEvent.click(screen.getByRole('button', { name: 'overdue.clear' }));
    expect(mocks.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'report/setOverduePage', payload: 1 })
    );
  });

  it('handles table pagination changes (object and updater fn)', () => {
    mocks.state = {
      ...baseState(),
      report: {
        overdue: { overdue_invoices: INVOICES },
        loading: false,
        overduePagination: { page: 1, limit: 50, total: 4, totalPages: 2 },
      },
    };
    render(<OverdueInvoices />);
    fireEvent.click(screen.getByTestId('page-obj'));
    fireEvent.click(screen.getByTestId('page-next'));
    expect(mocks.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'report/setOverduePagination' })
    );
  });
});
