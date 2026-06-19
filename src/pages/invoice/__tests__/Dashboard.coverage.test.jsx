import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { cloneElement, isValidElement } from 'react';

// --- i18n: return defaultValue when provided, else the key ---
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => (opts && opts.defaultValue) || key,
  }),
}));

// --- redux: control useSelector / useDispatch ---
let mockState = {};
const mockDispatch = vi.fn();
vi.mock('react-redux', () => ({
  useSelector: (selector) => selector(mockState),
  useDispatch: () => mockDispatch,
}));

// --- router ---
const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

// --- redux thunks: identity action creators we can detect ---
vi.mock('@/redux/slices/reportSlice', () => ({
  fetchDashboardReport: vi.fn((params) => ({ type: 'report/fetch', payload: params })),
}));
vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoices: vi.fn((params) => ({ type: 'invoice/fetch', payload: params })),
}));

// --- currency preference hook: controllable [value, setter] ---
const mockSetCurrency = vi.fn();
let mockCurrencyValue = 'USD';
vi.mock('@/hooks/useCurrencyPreference', () => ({
  useCurrencyPreference: () => [mockCurrencyValue, mockSetCurrency],
}));

// --- invoice service: map currency to symbol ---
vi.mock('@/services/invoiceApiService', () => ({
  getCurrencySymbol: (currency) => (currency === 'INR' ? '₹' : '$'),
}));

// --- CurrencySelector stub: exposes a button to invoke onChange ---
vi.mock('@/components/invoice/CurrencySelector', () => ({
  CurrencySelector: ({ value, onChange }) => (
    <div data-testid="currency-selector" data-value={value}>
      <button data-testid="currency-change" onClick={() => onChange('INR')}>
        change-currency
      </button>
    </div>
  ),
}));

// --- DatePicker stub: exposes buttons to set the date via onChange ---
vi.mock('@/components/invoice/DatePicker', () => ({
  DatePicker: ({ value, onChange, placeholder }) => (
    <div data-testid="date-picker" data-placeholder={placeholder}>
      <span data-testid="date-value">{value ? value.toISOString() : ''}</span>
      <button
        data-testid={`date-set-${placeholder}`}
        onClick={() => onChange(new Date('2024-03-15T00:00:00Z'))}
      >
        set
      </button>
    </div>
  ),
}));

// --- recharts stub. Tooltip clones its `content` element with active payload so
//     the DashboardTooltip component body actually executes. ---
vi.mock('recharts', () => {
  const Box =
    (testid) =>
    ({ children, data }) => (
      <div data-testid={testid} data-rows={Array.isArray(data) ? data.length : ''}>
        {children}
      </div>
    );
  const Leaf =
    (testid) =>
    ({ dataKey, name }) => <div data-testid={testid} data-key={dataKey} data-name={name} />;
  const Tooltip = ({ content }) => {
    const payload = [
      { name: 'Revenue', value: 1500, color: '#111' },
      { name: 'NoValue', value: 0, color: '#222' },
    ];
    if (isValidElement(content)) {
      return (
        <div data-testid="tooltip">
          {cloneElement(content, { active: true, payload, label: 'Jan' })}
        </div>
      );
    }
    return <div data-testid="tooltip" />;
  };
  return {
    ResponsiveContainer: Box('responsive-container'),
    LineChart: Box('line-chart'),
    BarChart: Box('bar-chart'),
    CartesianGrid: Box('cartesian-grid'),
    XAxis: ({ dataKey }) => <div data-testid="x-axis" data-key={dataKey} />,
    YAxis: ({ tickFormatter }) => (
      <div
        data-testid="y-axis"
        data-fmt={typeof tickFormatter === 'function' ? tickFormatter(2000) : ''}
      />
    ),
    Tooltip,
    Legend: Box('legend'),
    Line: Leaf('line-series'),
    Bar: Leaf('bar-series'),
  };
});

// --- lightweight ui stubs (pass-throughs) ---
vi.mock('@/components/invoice/InvoiceStatusBadge', () => ({
  InvoiceStatusBadge: ({ status }) => <span data-testid="status-badge">{status}</span>,
}));
vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount, currency }) => (
    <span data-testid="currency-display">
      {currency}:{String(amount)}
    </span>
  ),
}));
vi.mock('@/components/invoice/DateDisplay', () => ({
  DateDisplay: ({ date }) => <span data-testid="date-display">{String(date)}</span>,
}));

import Dashboard from '@/pages/invoice/Dashboard';
import { fetchDashboardReport } from '@/redux/slices/reportSlice';
import { fetchInvoices } from '@/redux/slices/invoiceSlice';

const setState = ({ report = {}, invoice = {} } = {}) => {
  mockState = {
    report: { dashboard: null, loading: false, ...report },
    invoice: { invoices: [], ...invoice },
  };
};

const baseInvoice = (over = {}) => ({
  id: 'inv-1',
  invoice_number: 'INV-001',
  invoice_date: '2024-03-01',
  customer: { name: 'Acme Corp' },
  total_amount: 1000,
  outstanding_amount: 250,
  currency: 'USD',
  status: 'paid',
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockCurrencyValue = 'USD';
  setState();
});

describe('Dashboard', () => {
  it('dispatches both fetches on mount with the base currency param', () => {
    setState();
    render(<Dashboard />);

    expect(fetchDashboardReport).toHaveBeenCalledWith({ currency: 'USD' });
    expect(fetchInvoices).toHaveBeenCalledWith({ limit: 10, sort: '-created_at' });
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'report/fetch',
      payload: { currency: 'USD' },
    });
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'invoice/fetch',
      payload: { limit: 10, sort: '-created_at' },
    });
  });

  it('renders the loading skeleton state', () => {
    setState({ report: { loading: true } });
    const { container } = render(<Dashboard />);

    expect(screen.getByText('dashboard.title')).toBeInTheDocument();
    expect(screen.getByText('dashboard.subtitle')).toBeInTheDocument();
    expect(container.querySelectorAll('.rounded-lg.border').length).toBeGreaterThanOrEqual(7);
    expect(screen.queryByTestId('currency-selector')).not.toBeInTheDocument();
  });

  it('renders stats from the legacy dashboard shape and shows empty charts/table', () => {
    setState({
      report: {
        dashboard: {
          stats: {
            total_invoices: 12,
            total_value: 50000,
            total_outstanding: 1200,
            total_reimbursement: 300,
            collection_rate: 87.654,
          },
          currency: 'USD',
        },
      },
      invoice: { invoices: [] },
    });
    render(<Dashboard />);

    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('$50,000')).toBeInTheDocument();
    expect(screen.getByText('$1,200')).toBeInTheDocument();
    expect(screen.getByText('$300')).toBeInTheDocument();
    expect(screen.getByText('87.7%')).toBeInTheDocument();

    expect(screen.getByText('dashboard.charts.revenueTrend.noData')).toBeInTheDocument();
    expect(screen.getByText('dashboard.charts.aging.noData')).toBeInTheDocument();
    expect(screen.getByText('dashboard.charts.revenueTrend.byDivision')).toBeInTheDocument();
    expect(screen.getByText('dashboard.recentInvoices.empty.title')).toBeInTheDocument();
  });

  it('renders revenue trend line chart and aging bar chart with data; tooltip executes', () => {
    setState({
      report: {
        dashboard: {
          data: {
            stats: { total_invoices: 5 },
            currency: 'INR',
            revenue_trend: [
              { month: 'Jan', revenue: 1000 },
              { month: 'Feb', revenue: 2000 },
            ],
            aging_summary: [
              { bucket: '0-30', amount: 500 },
              { bucket: '31-60', amount: 800 },
            ],
          },
        },
      },
    });
    render(<Dashboard />);

    expect(screen.getByTestId('line-chart')).toBeInTheDocument();
    expect(screen.getByText('dashboard.charts.revenueTrend.last6Months')).toBeInTheDocument();
    expect(screen.getAllByTestId('bar-chart').length).toBeGreaterThanOrEqual(1);

    const tooltips = screen.getAllByTestId('tooltip');
    expect(tooltips.length).toBeGreaterThan(0);
    expect(within(tooltips[0]).getAllByText(/Jan/).length).toBeGreaterThan(0);
    expect(within(tooltips[0]).getByText(/Revenue:/)).toBeInTheDocument();
  });

  it('falls back to revenue_by_division bar chart when no revenue_trend', () => {
    setState({
      report: {
        dashboard: {
          data: {
            stats: {},
            revenue_by_division: { Alpha: 1000, Beta: 'not-a-number' },
          },
        },
      },
    });
    render(<Dashboard />);

    expect(screen.getByText('dashboard.charts.revenueTrend.byDivision')).toBeInTheDocument();
    expect(screen.queryByTestId('line-chart')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('bar-chart').length).toBeGreaterThanOrEqual(1);
  });

  it('reads total_value via total_invoice_value alias and uses currency fallback', () => {
    setState({
      report: {
        dashboard: {
          stats: { total_invoice_value: 7500 },
        },
      },
    });
    render(<Dashboard />);
    expect(screen.getByText('$7,500')).toBeInTheDocument();
  });

  it('renders recent invoices table and navigates on row click', () => {
    setState({
      invoice: {
        invoices: [
          baseInvoice({ id: 'inv-1', invoice_number: 'INV-001' }),
          baseInvoice({ id: 'inv-2', invoice_number: 'INV-002', customer: null }),
        ],
      },
    });
    render(<Dashboard />);

    expect(screen.getByText('INV-001')).toBeInTheDocument();
    expect(screen.getByText('INV-002')).toBeInTheDocument();
    expect(screen.getByText('invoice-common:common.unknown')).toBeInTheDocument();

    fireEvent.click(screen.getByText('INV-001').closest('tr'));
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/inv-1');
  });

  it('does not navigate when invoice has no resolvable id', () => {
    setState({
      invoice: {
        invoices: [baseInvoice({ id: undefined, invoice_id: undefined, invoice_number: 'NOID' })],
      },
    });
    render(<Dashboard />);

    fireEvent.click(screen.getByText('NOID').closest('tr'));
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('limits recent invoices to 10 rows', () => {
    const many = Array.from({ length: 15 }).map((_, i) =>
      baseInvoice({ id: `inv-${i}`, invoice_number: `INV-${i}` })
    );
    setState({ invoice: { invoices: many } });
    render(<Dashboard />);

    expect(screen.getAllByTestId('status-badge').length).toBe(10);
  });

  it('"View all" button navigates to the invoice list', () => {
    setState({ invoice: { invoices: [baseInvoice()] } });
    render(<Dashboard />);

    fireEvent.click(screen.getByText('dashboard.recentInvoices.viewAll'));
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/list');
  });

  it('changing the currency calls the preference setter', () => {
    setState();
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('currency-change'));
    expect(mockSetCurrency).toHaveBeenCalledWith('INR');
  });

  it('setting a start date adds date_from, shows clear button, and uses selectedPeriod label', () => {
    setState();
    render(<Dashboard />);

    expect(screen.queryByText('dashboard.filters.clearDates')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('date-set-dashboard.filters.startDatePlaceholder'));

    expect(fetchDashboardReport).toHaveBeenCalledWith({
      currency: 'USD',
      date_from: '2024-03-15',
    });
    expect(screen.getByText('dashboard.stats.selectedPeriod')).toBeInTheDocument();
    expect(screen.getByText('dashboard.filters.clearDates')).toBeInTheDocument();
  });

  it('setting an end date adds date_to to the report params', () => {
    setState();
    render(<Dashboard />);

    fireEvent.click(screen.getByTestId('date-set-dashboard.filters.endDatePlaceholder'));
    expect(fetchDashboardReport).toHaveBeenCalledWith({
      currency: 'USD',
      date_to: '2024-03-15',
    });
  });

  it('clear-dates button resets both dates', () => {
    setState();
    render(<Dashboard />);

    fireEvent.click(screen.getByTestId('date-set-dashboard.filters.startDatePlaceholder'));
    const clearBtn = screen.getByText('dashboard.filters.clearDates');
    fireEvent.click(clearBtn);

    expect(screen.queryByText('dashboard.filters.clearDates')).not.toBeInTheDocument();
  });

  it('coerces non-finite stat values to zero', () => {
    setState({
      report: {
        dashboard: {
          stats: {
            total_invoices: 'abc',
            total_value: undefined,
            total_outstanding: null,
            total_reimbursement: NaN,
            collection_rate: 'oops',
          },
        },
      },
    });
    render(<Dashboard />);

    expect(screen.getAllByText('0').length).toBeGreaterThan(0);
    expect(screen.getByText('0.0%')).toBeInTheDocument();
  });
});
