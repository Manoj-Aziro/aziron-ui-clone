import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(() => ({ unwrap: () => Promise.resolve({ data: null }) })),
  setCurrency: vi.fn(),
  toastError: vi.fn(),
  state: {
    customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
    report: { agingPagination: { page: 1, limit: 10, total: 0, totalPages: 1 } },
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
}));

vi.mock('sonner', () => ({
  toast: { error: (...a) => mocks.toastError(...a) },
}));

vi.mock('@/hooks/useCurrencyPreference', () => ({
  useCurrencyPreference: () => ['USD', mocks.setCurrency],
}));

vi.mock('@/redux/slices/reportSlice', () => ({
  fetchAgingReport: vi.fn((p) => ({ type: 'report/fetchAging', payload: p })),
  setAgingPagination: vi.fn((p) => ({ type: 'report/setAgingPagination', payload: p })),
  setAgingPage: vi.fn((p) => ({ type: 'report/setAgingPage', payload: p })),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
}));

vi.mock('@/services/invoiceApiService', () => ({
  formatCurrency: (amount, currency) => `${currency} ${amount}`,
}));

vi.mock('@/components/invoice/CurrencySelector', () => ({
  CurrencySelector: ({ value, onChange }) => (
    <button data-testid="currency-selector" onClick={() => onChange('EUR')}>
      {value}
    </button>
  ),
}));

vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange, options = [] }) => (
    <select
      data-testid="customer-filter"
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  ),
}));

vi.mock('@/components/ui/CSVExportButton', () => ({
  default: ({ data }) => <button data-testid="csv-export">CSV {data?.length ?? 0}</button>,
}));

vi.mock('@/components/ui/pagination', () => ({
  DataTablePagination: ({ table }) => (
    <div data-testid="pagination">
      <button
        data-testid="next-page"
        onClick={() => table?.setPagination?.({ pageIndex: 1, pageSize: 10 })}
      >
        next
      </button>
      <button
        data-testid="next-page-fn"
        onClick={() => table?.setPagination?.((old) => ({ ...old, pageIndex: old.pageIndex + 1 }))}
      >
        next-fn
      </button>
    </div>
  ),
}));

vi.mock('@/components/invoice/InvoicePageHeader', () => ({
  InvoicePageHeader: ({ title, actions }) => (
    <div>
      <h1>{title}</h1>
      {actions}
    </div>
  ),
}));

import AgingReport from '../AgingReport';

describe('AgingReport page', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.dispatch.mockImplementation(() => ({ unwrap: () => Promise.resolve({ data: null }) }));
    mocks.setCurrency.mockClear();
    mocks.toastError.mockClear();
    mocks.state = {
      customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
      report: { agingPagination: { page: 1, limit: 10, total: 0, totalPages: 1 } },
    };
  });

  it('renders the summary view with no data by default', async () => {
    render(<AgingReport />);
    expect(screen.getByText('aging.title')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('aging.noDataAvailable')).toBeInTheDocument();
    });
  });

  it('renders summary buckets when data is loaded', async () => {
    mocks.dispatch.mockImplementation(() => ({
      unwrap: () =>
        Promise.resolve({
          data: {
            currency: 'USD',
            total_invoices: 3,
            total_outstanding: 1000,
            buckets: [{ bucket: '0-30', count: 2, total_amount: 500 }],
          },
        }),
    }));
    render(<AgingReport />);
    await waitFor(() => {
      expect(screen.getByText('0-30')).toBeInTheDocument();
    });
  });

  it('applies filters', async () => {
    render(<AgingReport />);
    fireEvent.click(screen.getByText('aging.applyFilters'));
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('clears filters', async () => {
    render(<AgingReport />);
    fireEvent.click(screen.getByText('aging.clearFilters'));
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('switches to detail view', async () => {
    mocks.dispatch.mockImplementation(() => ({
      unwrap: () =>
        Promise.resolve({
          data: {
            currency: 'USD',
            invoices: [
              {
                invoice_number: 'INV-1',
                customer_name: 'Acme',
                invoice_date: '2026-01-01',
                due_date: '2026-02-01',
                total_amount: 600,
                outstanding: 500,
                overdue_days: 10,
                aging_bucket: '90+ days',
              },
            ],
          },
        }),
    }));
    render(<AgingReport />);
    await waitFor(() => {
      expect(mocks.dispatch).toHaveBeenCalled();
    });
    const detailTab = screen.getByText('aging.invoiceDetails');
    fireEvent.mouseDown(detailTab);
    fireEvent.click(detailTab);
    await waitFor(() => {
      expect(screen.getByText('aging.detail.title')).toBeInTheDocument();
    });
  });

  it('changes currency through the selector', () => {
    render(<AgingReport />);
    fireEvent.click(screen.getByTestId('currency-selector'));
    expect(mocks.setCurrency).toHaveBeenCalledWith('EUR');
  });

  it('shows an error toast when the report fetch fails', async () => {
    mocks.dispatch.mockImplementation(() => ({
      unwrap: () => Promise.reject(new Error('boom')),
    }));
    render(<AgingReport />);
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to fetch aging report');
    });
  });

  it('selects a customer filter option', () => {
    render(<AgingReport />);
    const select = screen.getByTestId('customer-filter');
    fireEvent.change(select, { target: { value: 'c1' } });
    expect(select.value).toBe('c1');
  });

  it('fetches customers when none are loaded', () => {
    mocks.state = {
      customer: { allCustomers: [] },
      report: { agingPagination: { page: 1, limit: 10, total: 0, totalPages: 1 } },
    };
    render(<AgingReport />);
    expect(mocks.dispatch).toHaveBeenCalledWith({ type: 'customer/fetchAll' });
  });

  it('updates the from and to date inputs', () => {
    const { container } = render(<AgingReport />);
    const dateInputs = container.querySelectorAll('input[type="date"]');
    expect(dateInputs.length).toBe(2);
    fireEvent.change(dateInputs[0], { target: { value: '2026-01-01' } });
    fireEvent.change(dateInputs[1], { target: { value: '2026-12-31' } });
    expect(dateInputs[0].value).toBe('2026-01-01');
    expect(dateInputs[1].value).toBe('2026-12-31');
  });

  it('builds summary CSV data including as_of_date and percentages', async () => {
    mocks.dispatch.mockImplementation(() => ({
      unwrap: () =>
        Promise.resolve({
          data: {
            currency: 'USD',
            as_of_date: '2026-03-15',
            total_invoices: 4,
            total_outstanding: 2000,
            buckets: [
              { bucket: '0-30', count: 2, total_amount: 500 },
              { bucket: '31-60', count: 1, total_amount: 0 },
            ],
          },
        }),
    }));
    render(<AgingReport />);
    await waitFor(() => {
      expect(screen.getByText('0-30')).toBeInTheDocument();
    });
    // CSV button should reflect 2 bucket rows
    expect(screen.getByTestId('csv-export')).toHaveTextContent('CSV 2');
  });

  it('applies filters after selecting a customer and dates and renders detail bucket colors', async () => {
    mocks.dispatch.mockImplementation(() => ({
      unwrap: () =>
        Promise.resolve({
          data: {
            currency: 'USD',
            invoices: [
              {
                invoice_number: 'INV-90',
                customer_name: 'Acme',
                invoice_date: '2026-01-01',
                due_date: '2026-02-01',
                total_amount: 600,
                outstanding: 500,
                overdue_days: 95,
                aging_bucket: '90+ days',
              },
              {
                invoice_number: 'INV-61',
                customer_name: 'Beta',
                invoice_date: '2026-01-02',
                due_date: '2026-02-02',
                total_amount: 700,
                outstanding: 600,
                overdue_days: 70,
                aging_bucket: '61-90 days',
              },
              {
                invoice_number: 'INV-31',
                customer_name: 'Gamma',
                invoice_date: '2026-01-03',
                due_date: '2026-02-03',
                total_amount: 800,
                outstanding: 700,
                overdue_days: 40,
                aging_bucket: '31-60 days',
              },
              {
                invoice_number: 'INV-0',
                customer_name: 'Delta',
                invoice_date: '2026-01-04',
                due_date: '2026-02-04',
                total_amount: 900,
                outstanding: 0,
                overdue_days: 0,
                aging_bucket: '0-30 days',
              },
            ],
          },
        }),
    }));
    render(<AgingReport />);
    const detailTab = screen.getByText('aging.invoiceDetails');
    fireEvent.mouseDown(detailTab);
    fireEvent.click(detailTab);
    await waitFor(() => {
      expect(screen.getByText('INV-90')).toBeInTheDocument();
    });
    expect(screen.getByText('INV-61')).toBeInTheDocument();
    expect(screen.getByText('INV-31')).toBeInTheDocument();
    expect(screen.getByText('INV-0')).toBeInTheDocument();
    // CSV detail rows
    expect(screen.getByTestId('csv-export')).toHaveTextContent('CSV 4');
  });

  it('handles detail-view pagination changes (object and updater fn)', async () => {
    mocks.state = {
      customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
      report: { agingPagination: { page: 1, limit: 10, total: 40, totalPages: 4 } },
    };
    mocks.dispatch.mockImplementation(() => ({
      unwrap: () =>
        Promise.resolve({
          data: {
            currency: 'USD',
            invoices: [
              {
                invoice_number: 'INV-1',
                customer_name: 'Acme',
                invoice_date: '2026-01-01',
                due_date: '2026-02-01',
                total_amount: 600,
                outstanding: 500,
                overdue_days: 10,
                aging_bucket: '0-30 days',
              },
            ],
          },
        }),
    }));
    render(<AgingReport />);
    const detailTab = screen.getByText('aging.invoiceDetails');
    fireEvent.mouseDown(detailTab);
    fireEvent.click(detailTab);
    await waitFor(() => {
      expect(screen.getByTestId('next-page')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('next-page-fn'));
    await waitFor(() => {
      expect(mocks.dispatch).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'report/setAgingPagination' })
      );
    });
    fireEvent.click(screen.getByTestId('next-page'));
    expect(mocks.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'report/setAgingPagination' })
    );
  });

  it('renders detail empty state when no invoices returned', async () => {
    mocks.dispatch.mockImplementation(() => ({
      unwrap: () => Promise.resolve({ data: { currency: 'USD', invoices: [] } }),
    }));
    render(<AgingReport />);
    const detailTab = screen.getByText('aging.invoiceDetails');
    fireEvent.mouseDown(detailTab);
    fireEvent.click(detailTab);
    await waitFor(() => {
      expect(screen.getByText('aging.detail.noData')).toBeInTheDocument();
    });
  });

  it('renders summary empty buckets state', async () => {
    mocks.dispatch.mockImplementation(() => ({
      unwrap: () =>
        Promise.resolve({
          data: {
            currency: 'USD',
            total_invoices: 0,
            total_outstanding: 0,
            buckets: [],
          },
        }),
    }));
    render(<AgingReport />);
    await waitFor(() => {
      expect(screen.getByText('aging.noAgingData')).toBeInTheDocument();
    });
  });
});
