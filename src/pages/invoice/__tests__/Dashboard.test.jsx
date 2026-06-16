import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  navigate: vi.fn(),
  setCurrency: vi.fn(),
  state: {
    report: { dashboard: null, loading: false },
    invoice: { invoices: [] },
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
}));

vi.mock('@/hooks/useCurrencyPreference', () => ({
  useCurrencyPreference: () => ['USD', mocks.setCurrency],
}));

vi.mock('@/redux/slices/reportSlice', () => ({
  fetchDashboardReport: vi.fn((p) => ({ type: 'report/fetchDashboard', payload: p })),
}));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoices: vi.fn((p) => ({ type: 'invoice/fetch', payload: p })),
}));

vi.mock('@/services/invoiceApiService', () => ({
  getCurrencySymbol: () => '$',
}));

vi.mock('recharts', async () => {
  const React = await import('react');
  const Passthrough = ({ children }) => <div data-testid="chart">{children}</div>;
  return {
    LineChart: Passthrough,
    Line: () => null,
    BarChart: Passthrough,
    Bar: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: ({ content }) => (
      <div data-testid="tooltip">
        {React.isValidElement(content)
          ? [
              React.cloneElement(content, {
                key: 'active',
                active: true,
                label: 'Jan',
                payload: [{ name: 'Revenue', value: 1000, color: '#fff' }],
              }),
              React.cloneElement(content, {
                key: 'inactive',
                active: false,
                payload: [],
              }),
            ]
          : null}
      </div>
    ),
    ResponsiveContainer: Passthrough,
    Legend: () => null,
  };
});

vi.mock('@/components/invoice/CurrencySelector', () => ({
  CurrencySelector: ({ value, onChange }) => (
    <button data-testid="currency-selector" onClick={() => onChange('EUR')}>
      {value}
    </button>
  ),
}));

vi.mock('@/components/invoice/DatePicker', () => ({
  DatePicker: ({ onChange }) => (
    <button data-testid="date-picker" onClick={() => onChange(new Date('2026-01-01'))}>
      pick
    </button>
  ),
}));

vi.mock('@/components/invoice/InvoiceStatusBadge', () => ({
  InvoiceStatusBadge: ({ status }) => <span>{status}</span>,
}));

vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount }) => <span>{amount}</span>,
}));

vi.mock('@/components/invoice/DateDisplay', () => ({
  DateDisplay: ({ date }) => <span>{date}</span>,
}));

import Dashboard from '../Dashboard';

describe('Invoice Dashboard page', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.navigate.mockClear();
    mocks.setCurrency.mockClear();
    mocks.state = {
      report: { dashboard: null, loading: false },
      invoice: { invoices: [] },
    };
  });

  it('renders loading skeleton state', () => {
    mocks.state.report.loading = true;
    render(<Dashboard />);
    expect(screen.getByText('dashboard.title')).toBeInTheDocument();
  });

  it('renders empty state with no data', () => {
    render(<Dashboard />);
    expect(screen.getByText('dashboard.recentInvoices.empty.title')).toBeInTheDocument();
    expect(screen.getByText('dashboard.charts.revenueTrend.noData')).toBeInTheDocument();
  });

  it('renders revenue line chart and aging bar chart with data', () => {
    mocks.state.report.dashboard = {
      data: {
        currency: 'USD',
        stats: {
          total_invoices: 12,
          total_value: 5000,
          total_outstanding: 1000,
          total_reimbursement: 200,
          collection_rate: 75.5,
        },
        revenue_trend: [{ month: 'Jan', revenue: 1000 }],
        aging_summary: [{ bucket: '0-30', amount: 500 }],
      },
    };
    render(<Dashboard />);
    expect(screen.getAllByTestId('chart').length).toBeGreaterThan(0);
  });

  it('renders division bar chart when no revenue trend', () => {
    mocks.state.report.dashboard = {
      data: {
        currency: 'USD',
        revenue_by_division: { DivA: 1000, DivB: 2000 },
      },
    };
    render(<Dashboard />);
    expect(screen.getByText('dashboard.charts.revenueTrend.byDivision')).toBeInTheDocument();
  });

  it('renders recent invoice rows and navigates on click', () => {
    mocks.state.invoice.invoices = [
      {
        id: 'inv-1',
        invoice_number: 'INV-1',
        invoice_date: '2026-01-01',
        customer: { name: 'Acme' },
        total_amount: 600,
        outstanding_amount: 500,
        currency: 'USD',
        status: 'finalized',
      },
    ];
    render(<Dashboard />);
    fireEvent.click(screen.getByText('INV-1').closest('tr'));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/inv-1');
  });

  it('navigates to invoice list via view all', () => {
    render(<Dashboard />);
    fireEvent.click(screen.getByText('dashboard.recentInvoices.viewAll'));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/list');
  });

  it('applies date filters and clears them', () => {
    render(<Dashboard />);
    const pickers = screen.getAllByTestId('date-picker');
    fireEvent.click(pickers[0]);
    expect(screen.getByText('dashboard.filters.clearDates')).toBeInTheDocument();
    fireEvent.click(screen.getByText('dashboard.filters.clearDates'));
  });

  it('changes currency', () => {
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('currency-selector'));
    expect(mocks.setCurrency).toHaveBeenCalledWith('EUR');
  });

  it('renders an invoice row without an id and unknown customer name', () => {
    mocks.state.invoice.invoices = [
      {
        invoice_number: 'INV-NOID',
        invoice_date: '2026-02-01',
        customer: null,
        total_amount: 100,
        outstanding_amount: 50,
        currency: 'USD',
        status: 'draft',
      },
    ];
    render(<Dashboard />);
    const row = screen.getByText('INV-NOID').closest('tr');
    fireEvent.click(row);
    expect(mocks.navigate).not.toHaveBeenCalledWith(expect.stringContaining('/invoices/INV'));
    expect(screen.getByText('invoice-common:common.unknown')).toBeInTheDocument();
  });

  it('applies the end date filter and renders selected period label', () => {
    mocks.state.report.dashboard = {
      data: { stats: { total_reimbursement: 300 } },
    };
    render(<Dashboard />);
    const pickers = screen.getAllByTestId('date-picker');
    fireEvent.click(pickers[1]);
    expect(screen.getByText('dashboard.filters.clearDates')).toBeInTheDocument();
  });

  it('handles non-finite numeric stats via toNumber fallback', () => {
    mocks.state.report.dashboard = {
      stats: {
        total_invoices: 'not-a-number',
        total_value: undefined,
        collection_rate: NaN,
      },
    };
    render(<Dashboard />);
    expect(screen.getByText('dashboard.title')).toBeInTheDocument();
  });
});
