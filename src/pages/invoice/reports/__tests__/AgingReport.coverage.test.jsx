import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  fetchAgingReport: vi.fn((params) => ({ type: 'report/fetchAging', payload: params })),
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
  setAgingPagination: vi.fn((payload) => ({ type: 'report/setAgingPagination', payload })),
  setAgingPage: vi.fn((payload) => ({ type: 'report/setAgingPage', payload })),
  toastError: vi.fn(),
  // mutable state used by useSelector
  state: {
    customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
    report: { agingPagination: { page: 1, limit: 50, total: 0, totalPages: 1 } },
  },
  // value returned by dispatch(fetchAgingReport(...)).unwrap()
  unwrapResult: { data: null },
  unwrapShouldReject: false,
  // captured props from mocked children
  csvData: null,
  currencyOnChange: null,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k, o) => (o && o.defaultValue ? o.defaultValue : k) }),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('@/redux/slices/reportSlice', () => ({
  fetchAgingReport: (...args) => mocks.fetchAgingReport(...args),
  setAgingPagination: (...args) => mocks.setAgingPagination(...args),
  setAgingPage: (...args) => mocks.setAgingPage(...args),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: (...args) => mocks.fetchAllCustomers(...args),
}));

vi.mock('sonner', () => ({
  toast: { error: (...args) => mocks.toastError(...args) },
}));

// Currency preference hook: simple stateful stub
vi.mock('@/hooks/useCurrencyPreference', () => {
  return {
    useCurrencyPreference: (def) => {
      const React = require('react');
      return React.useState(def || 'USD');
    },
  };
});

vi.mock('@/services/invoiceApiService', () => ({
  formatCurrency: (amount, currency = 'USD') => `${currency} ${Number(amount).toFixed(2)}`,
}));

vi.mock('@/components/invoice/CurrencySelector', () => ({
  CurrencySelector: ({ value, onChange }) => {
    mocks.currencyOnChange = onChange;
    return (
      <select
        data-testid="currency-selector"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="USD">USD</option>
        <option value="INR">INR</option>
      </select>
    );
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

vi.mock('@/components/ui/CSVExportButton', () => ({
  default: ({ data, filename }) => {
    mocks.csvData = data;
    return (
      <button type="button" data-testid="csv-export" data-filename={filename}>
        export {data.length}
      </button>
    );
  },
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

vi.mock('@/components/ui/pagination', () => ({
  // Expose buttons that drive react-table's pagination handlers so the
  // setPagination updater (function form) in DetailView is exercised.
  DataTablePagination: ({ table }) => (
    <div data-testid="pagination">
      <button type="button" data-testid="next-page" onClick={() => table.nextPage()}>
        next
      </button>
      <button
        type="button"
        data-testid="set-page-size"
        onClick={() => table.setPageSize(25)}
      >
        size
      </button>
    </div>
  ),
}));

// Deterministic Tabs stub: render the content for the currently selected value,
// expose triggers as buttons that call onValueChange.
vi.mock('@/components/ui/tabs', () => {
  const React = require('react');
  const ValueCtx = React.createContext('summary');
  const ChangeCtx = React.createContext(() => {});
  const Tabs = ({ value, onValueChange, children }) => (
    <ValueCtx.Provider value={value}>
      <ChangeCtx.Provider value={onValueChange}>
        <div data-testid="tabs">{children}</div>
      </ChangeCtx.Provider>
    </ValueCtx.Provider>
  );
  const TabsList = ({ children }) => <div role="tablist">{children}</div>;
  const TabsTrigger = ({ value, children }) => {
    const onValueChange = React.useContext(ChangeCtx);
    return (
      <button type="button" role="tab" onClick={() => onValueChange(value)}>
        {children}
      </button>
    );
  };
  const TabsContent = ({ value, children }) => {
    const current = React.useContext(ValueCtx);
    return current === value ? <div role="tabpanel">{children}</div> : null;
  };
  return { Tabs, TabsList, TabsTrigger, TabsContent };
});

import AgingReport from '../AgingReport';

// helper: make dispatch return a thenable-with-unwrap for fetchAgingReport actions
function configureDispatch() {
  mocks.dispatch.mockImplementation((action) => {
    if (action && action.type === 'report/fetchAging') {
      return {
        unwrap: () =>
          mocks.unwrapShouldReject
            ? Promise.reject(new Error('boom'))
            : Promise.resolve(mocks.unwrapResult),
      };
    }
    return action;
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.state = {
    customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
    report: { agingPagination: { page: 1, limit: 50, total: 0, totalPages: 1 } },
  };
  mocks.unwrapResult = { data: null };
  mocks.unwrapShouldReject = false;
  mocks.csvData = null;
  mocks.currencyOnChange = null;
  configureDispatch();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const summaryData = {
  currency: 'USD',
  total_invoices: 12,
  total_outstanding: 1000,
  as_of_date: '2026-06-01',
  buckets: [
    { bucket: 'Current', count: 3, total_amount: 500 },
    { bucket: '31-60', count: 2, total_amount: 250 },
    { bucket: '61-90 days', count: 1, total_amount: 0 },
  ],
};

const detailData = {
  currency: 'INR',
  invoices: [
    {
      invoice_number: 'INV-1',
      customer_name: 'Acme',
      invoice_date: '2026-01-01',
      due_date: '2026-02-01',
      total_amount: 100,
      outstanding: 80,
      overdue_days: 45,
      aging_bucket: '31-60 days',
    },
    {
      invoice_number: 'INV-2',
      customer_name: 'Beta',
      invoice_date: '2026-03-01',
      due_date: '2026-04-01',
      total_amount: 200,
      outstanding: 0,
      overdue_days: 0,
      aging_bucket: '90+ days',
    },
    {
      invoice_number: 'INV-3',
      customer_name: 'Gamma',
      invoice_date: '2026-04-01',
      due_date: '2026-05-01',
      total_amount: 300,
      outstanding: 150,
      overdue_days: 75,
      aging_bucket: '61-90 days',
    },
    {
      invoice_number: 'INV-4',
      customer_name: 'Delta',
      invoice_date: '2026-05-01',
      due_date: '2026-06-01',
      total_amount: 400,
      outstanding: 400,
      overdue_days: 5,
      aging_bucket: 'Current',
    },
  ],
};

describe('AgingReport', () => {
  it('renders header, dispatches fetchAllCustomers when none and triggers initial report fetch', async () => {
    mocks.state.customer.allCustomers = [];

    render(<AgingReport />);

    expect(screen.getByTestId('page-header')).toBeInTheDocument();
    // fetchAllCustomers dispatched because no customers
    expect(mocks.fetchAllCustomers).toHaveBeenCalled();

    // initial report fetch happens (summary view, no detail params)
    await waitFor(() => {
      expect(mocks.fetchAgingReport).toHaveBeenCalledTimes(1);
    });
    expect(mocks.fetchAgingReport).toHaveBeenLastCalledWith(
      expect.objectContaining({ currency: 'USD' })
    );
    // no detail-only params on summary fetch
    expect(mocks.fetchAgingReport.mock.calls[0][0]).not.toHaveProperty('include_details');
  });

  it('does not fetch customers when customers already loaded', async () => {
    render(<AgingReport />);
    expect(mocks.fetchAllCustomers).not.toHaveBeenCalled();
    await waitFor(() => expect(mocks.fetchAgingReport).toHaveBeenCalled());
  });

  it('shows error toast when fetch rejects', async () => {
    mocks.unwrapShouldReject = true;
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(<AgingReport />);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to fetch aging report');
    });
    expect(errSpy).toHaveBeenCalled();
  });

  it('renders summary buckets with computed percentages and renders csv summary rows', async () => {
    mocks.unwrapResult = { data: summaryData };

    render(<AgingReport />);

    await waitFor(() => expect(screen.getByText('Current')).toBeInTheDocument());

    // total invoices card
    expect(screen.getByText('12')).toBeInTheDocument();
    // formatted outstanding via mocked formatCurrency
    expect(screen.getByText('USD 1000.00')).toBeInTheDocument();

    // percentage: 500/1000*100 = 50.0
    expect(screen.getByText('50.0%')).toBeInTheDocument();
    // 250/1000 = 25.0
    expect(screen.getByText('25.0%')).toBeInTheDocument();
    // 0/1000 -> 0.0
    expect(screen.getByText('0.0%')).toBeInTheDocument();

    // csv export contains 3 summary rows
    await waitFor(() => expect(mocks.csvData).not.toBeNull());
    expect(mocks.csvData).toHaveLength(3);
    expect(mocks.csvData[0]).toMatchObject({
      'Aging Bucket': 'Current',
      'Invoice Count': 3,
      Currency: 'USD',
    });
    expect(mocks.csvData[0]['As Of Date']).toBeTruthy();
  });

  it('renders summary empty-buckets row when buckets are empty and zero outstanding', async () => {
    mocks.unwrapResult = {
      data: { currency: 'USD', total_invoices: 0, total_outstanding: 0, buckets: [] },
    };

    render(<AgingReport />);

    await waitFor(() => expect(screen.getByText('aging.noAgingData')).toBeInTheDocument());
    // csv falls back to [] for summary with empty buckets
    expect(mocks.csvData).toEqual([]);
  });

  it('renders summary no-data card when report is null', async () => {
    mocks.unwrapResult = { data: null };

    render(<AgingReport />);

    await waitFor(() =>
      expect(screen.getByText('aging.noDataAvailable')).toBeInTheDocument()
    );
  });

  it('updates customer and date filters and applies them (summary mode)', async () => {
    mocks.unwrapResult = { data: summaryData };
    render(<AgingReport />);
    await waitFor(() => expect(mocks.fetchAgingReport).toHaveBeenCalled());

    fireEvent.change(screen.getByTestId('customer-filter'), { target: { value: 'c1' } });

    const dateInputs = document.querySelectorAll('input[type="date"]');
    expect(dateInputs).toHaveLength(2);
    fireEvent.change(dateInputs[0], { target: { value: '2026-01-01' } });
    fireEvent.change(dateInputs[1], { target: { value: '2026-03-31' } });

    mocks.fetchAgingReport.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /aging.applyFilters/i }));

    // setAgingPage(1) called on apply
    expect(mocks.setAgingPage).toHaveBeenCalledWith(1);
    await waitFor(() => expect(mocks.fetchAgingReport).toHaveBeenCalled());
    expect(mocks.fetchAgingReport).toHaveBeenLastCalledWith(
      expect.objectContaining({
        currency: 'USD',
        customer_id: 'c1',
        date_from: '2026-01-01',
        date_to: '2026-03-31',
      })
    );
  });

  it('clears filters in summary mode resetting params', async () => {
    mocks.unwrapResult = { data: summaryData };
    render(<AgingReport />);
    await waitFor(() => expect(mocks.fetchAgingReport).toHaveBeenCalled());

    fireEvent.change(screen.getByTestId('customer-filter'), { target: { value: 'c1' } });

    mocks.fetchAgingReport.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /aging.clearFilters/i }));

    expect(mocks.setAgingPage).toHaveBeenCalledWith(1);
    await waitFor(() => expect(mocks.fetchAgingReport).toHaveBeenCalled());
    const lastParams = mocks.fetchAgingReport.mock.calls.at(-1)[0];
    expect(lastParams).not.toHaveProperty('customer_id');
    expect(lastParams.currency).toBe('USD');
  });

  it('changes currency via selector and refetches with the new currency', async () => {
    mocks.unwrapResult = { data: summaryData };
    render(<AgingReport />);
    await waitFor(() => expect(mocks.fetchAgingReport).toHaveBeenCalled());

    mocks.fetchAgingReport.mockClear();
    fireEvent.change(screen.getByTestId('currency-selector'), { target: { value: 'INR' } });

    await waitFor(() => expect(mocks.fetchAgingReport).toHaveBeenCalled());
    expect(mocks.fetchAgingReport).toHaveBeenLastCalledWith(
      expect.objectContaining({ currency: 'INR' })
    );
  });

  it('switches to detail view: sends detail params, renders rows and bucket badges', async () => {
    // initial summary fetch returns summary, then detail fetch returns detail
    mocks.dispatch.mockImplementation((action) => {
      if (action && action.type === 'report/fetchAging') {
        const isDetail = action.payload && action.payload.include_details === 'true';
        return {
          unwrap: () =>
            Promise.resolve({ data: isDetail ? detailData : summaryData }),
        };
      }
      return action;
    });

    render(<AgingReport />);
    await waitFor(() => expect(mocks.fetchAgingReport).toHaveBeenCalled());

    mocks.fetchAgingReport.mockClear();
    fireEvent.click(screen.getByRole('tab', { name: /aging.invoiceDetails/i }));

    await waitFor(() =>
      expect(mocks.fetchAgingReport).toHaveBeenCalledWith(
        expect.objectContaining({ include_details: 'true', page: 1, limit: 50 })
      )
    );

    // detail rows render
    await waitFor(() => expect(screen.getByText('INV-1')).toBeInTheDocument());
    expect(screen.getByText('INV-2')).toBeInTheDocument();
    // "Acme" appears both in the customer filter option and the table cell
    expect(screen.getAllByText('Acme').length).toBeGreaterThan(1);
    expect(screen.getByText('Beta')).toBeInTheDocument();

    // all aging bucket badge branches rendered
    expect(screen.getByText('31-60 days')).toBeInTheDocument();
    expect(screen.getByText('90+ days')).toBeInTheDocument();
    expect(screen.getByText('61-90 days')).toBeInTheDocument();
    expect(screen.getByText('Current')).toBeInTheDocument();

    // csv data is detail-shaped now
    await waitFor(() => expect(mocks.csvData).toHaveLength(4));
    expect(mocks.csvData[0]).toMatchObject({
      'Invoice Number': 'INV-1',
      Customer: 'Acme',
      'Overdue Days': 45,
      'Aging Bucket': '31-60 days',
      Currency: 'INR',
    });
  });

  it('detail view shows no-data card when no invoices', async () => {
    mocks.dispatch.mockImplementation((action) => {
      if (action && action.type === 'report/fetchAging') {
        const isDetail = action.payload && action.payload.include_details === 'true';
        return {
          unwrap: () =>
            Promise.resolve({ data: isDetail ? { currency: 'USD', invoices: [] } : summaryData }),
        };
      }
      return action;
    });

    render(<AgingReport />);
    await waitFor(() => expect(mocks.fetchAgingReport).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('tab', { name: /aging.invoiceDetails/i }));

    await waitFor(() => expect(screen.getByText('aging.detail.noData')).toBeInTheDocument());
    // csv empty for detail mode with no invoices
    expect(mocks.csvData).toEqual([]);
  });

  it('applies filters in detail mode resetting pagination page to 1', async () => {
    mocks.dispatch.mockImplementation((action) => {
      if (action && action.type === 'report/fetchAging') {
        const isDetail = action.payload && action.payload.include_details === 'true';
        return {
          unwrap: () => Promise.resolve({ data: isDetail ? detailData : summaryData }),
        };
      }
      return action;
    });
    mocks.state.report.agingPagination = { page: 3, limit: 50, total: 100, totalPages: 2 };

    render(<AgingReport />);
    await waitFor(() => expect(mocks.fetchAgingReport).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('tab', { name: /aging.invoiceDetails/i }));
    await waitFor(() => expect(screen.getByText('INV-1')).toBeInTheDocument());

    mocks.fetchAgingReport.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /aging.applyFilters/i }));

    expect(mocks.setAgingPage).toHaveBeenCalledWith(1);
    await waitFor(() =>
      expect(mocks.fetchAgingReport).toHaveBeenCalledWith(
        expect.objectContaining({ include_details: 'true', page: 1 })
      )
    );
  });

  it('exercises detail pagination handlers (page + page size) via setPagination', async () => {
    mocks.dispatch.mockImplementation((action) => {
      if (action && action.type === 'report/fetchAging') {
        const isDetail = action.payload && action.payload.include_details === 'true';
        return {
          unwrap: () => Promise.resolve({ data: isDetail ? detailData : summaryData }),
        };
      }
      return action;
    });
    // page 1 of 3 so nextPage() advances to page 2
    mocks.state.report.agingPagination = { page: 1, limit: 50, total: 150, totalPages: 3 };

    render(<AgingReport />);
    await waitFor(() => expect(mocks.fetchAgingReport).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('tab', { name: /aging.invoiceDetails/i }));
    await waitFor(() => expect(screen.getByText('INV-1')).toBeInTheDocument());

    mocks.fetchAgingReport.mockClear();
    // function-form updater: nextPage -> pageIndex 1 -> page 2
    fireEvent.click(screen.getByTestId('next-page'));

    await waitFor(() =>
      expect(mocks.setAgingPagination).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2, limit: 50 })
      )
    );
    expect(mocks.fetchAgingReport).toHaveBeenCalledWith(
      expect.objectContaining({ include_details: 'true', page: 2, limit: 50 })
    );

    // changing page size also routes through setPagination updater
    mocks.setAgingPagination.mockClear();
    fireEvent.click(screen.getByTestId('set-page-size'));
    await waitFor(() =>
      expect(mocks.setAgingPagination).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 25 })
      )
    );
  });

  it('clears filters in detail mode resetting pagination page to 1', async () => {
    mocks.dispatch.mockImplementation((action) => {
      if (action && action.type === 'report/fetchAging') {
        const isDetail = action.payload && action.payload.include_details === 'true';
        return {
          unwrap: () => Promise.resolve({ data: isDetail ? detailData : summaryData }),
        };
      }
      return action;
    });
    mocks.state.report.agingPagination = { page: 2, limit: 50, total: 100, totalPages: 2 };

    render(<AgingReport />);
    await waitFor(() => expect(mocks.fetchAgingReport).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('tab', { name: /aging.invoiceDetails/i }));
    await waitFor(() => expect(screen.getByText('INV-1')).toBeInTheDocument());

    mocks.fetchAgingReport.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /aging.clearFilters/i }));

    expect(mocks.setAgingPage).toHaveBeenCalledWith(1);
    await waitFor(() =>
      expect(mocks.fetchAgingReport).toHaveBeenCalledWith(
        expect.objectContaining({ include_details: 'true', page: 1 })
      )
    );
  });
});
