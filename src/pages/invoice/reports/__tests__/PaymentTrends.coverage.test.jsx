import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  fetchPaymentTrendsReport: vi.fn((params) => ({
    type: 'report/fetchPaymentTrends',
    payload: params,
  })),
  toastInfo: vi.fn(),
  // mutable redux state used by useSelector
  state: {
    report: { paymentTrends: null, loading: false },
  },
  // captured props from mocked children
  tooltipContent: null,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k, o) => (o && o.defaultValue ? o.defaultValue : k) }),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('@/redux/slices/reportSlice', () => ({
  fetchPaymentTrendsReport: (...args) => mocks.fetchPaymentTrendsReport(...args),
}));

vi.mock('sonner', () => ({
  toast: { info: (...args) => mocks.toastInfo(...args) },
}));

vi.mock('@/services/invoiceApiService', () => ({
  formatCurrency: (amount, currency = 'INR') => `${currency} ${Number(amount).toFixed(2)}`,
}));

// Mock recharts so the chart subtree renders cheaply but still mounts the
// custom Tooltip content element so we can exercise CustomTooltip.
vi.mock('recharts', () => {
  const React = require('react');
  const Passthrough = ({ children }) => <div>{children}</div>;
  return {
    ResponsiveContainer: ({ children }) => <div data-testid="chart">{children}</div>,
    LineChart: ({ children }) => <div data-testid="line-chart">{children}</div>,
    Line: () => <div data-testid="line" />,
    XAxis: () => <div data-testid="x-axis" />,
    YAxis: ({ tickFormatter }) => (
      <div data-testid="y-axis">{tickFormatter ? tickFormatter(2000) : null}</div>
    ),
    CartesianGrid: () => <div data-testid="grid" />,
    // Capture the custom tooltip element so the test can render it directly.
    Tooltip: ({ content }) => {
      mocks.tooltipContent = content;
      return <div data-testid="tooltip">{content}</div>;
    },
    Legend: () => <div data-testid="legend" />,
    Passthrough,
  };
});

vi.mock('@/components/invoice/InvoicePageHeader', () => ({
  InvoicePageHeader: ({ title, description, actions, backHref, backLabel }) => (
    <div data-testid="page-header">
      <h1>{title}</h1>
      <p>{description}</p>
      <a href={backHref}>{backLabel}</a>
      <div>{actions}</div>
    </div>
  ),
}));

vi.mock('@/components/invoice/InvoiceFilterCard', () => ({
  InvoiceFilterCard: ({ actions, children }) => (
    <div data-testid="filter-card">
      <div>{children}</div>
      <div data-testid="filter-actions">{actions}</div>
    </div>
  ),
}));

vi.mock('@/components/invoice/reports/ReportMetricCards', () => ({
  ReportMetricCards: ({ items }) => (
    <div data-testid="metric-cards">
      {items.map((item) => (
        <div key={item.label} data-testid="metric-card">
          <span data-testid="metric-label">{item.label}</span>
          <span data-testid="metric-value">{item.value}</span>
        </div>
      ))}
    </div>
  ),
}));

import PaymentTrends from '../PaymentTrends';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.state = {
    report: { paymentTrends: null, loading: false },
  };
  mocks.tooltipContent = null;
});

afterEach(() => {
  vi.restoreAllMocks();
});

const trendRows = [
  { period: 'Jan 2026', total_payments: 4, total_amount: 4000 },
  { period: 'Feb 2026', total_payments: 0, total_amount: 0 },
  { period: 'Mar 2026', total_payments: 2, total_amount: 1000 },
];

describe('PaymentTrends', () => {
  it('dispatches the default 12-month fetch on mount', () => {
    render(<PaymentTrends />);
    expect(mocks.fetchPaymentTrendsReport).toHaveBeenCalledWith({ months: 12 });
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('renders the loading skeletons when loading is true', () => {
    mocks.state.report.loading = true;
    const { container } = render(<PaymentTrends />);
    // Loading branch returns only skeletons, no page header.
    expect(screen.queryByTestId('page-header')).toBeNull();
    expect(container.querySelectorAll('.h-12, .h-32, .h-96').length).toBeGreaterThan(0);
  });

  it('renders the empty state when there is no trend data', () => {
    mocks.state.report.paymentTrends = { data: [] };
    render(<PaymentTrends />);
    expect(screen.getByText('paymentTrends.emptyTitle')).toBeInTheDocument();
    expect(screen.getByText('paymentTrends.emptyDescription')).toBeInTheDocument();
    // Chart/table not rendered in empty branch.
    expect(screen.queryByTestId('chart')).toBeNull();
  });

  it('renders metrics, chart and table when data is provided via { data: [...] }', () => {
    mocks.state.report.paymentTrends = { data: trendRows };
    render(<PaymentTrends />);

    // Header + actions
    expect(screen.getByText('paymentTrends.title')).toBeInTheDocument();
    expect(screen.getByText('common.exportCsv')).toBeInTheDocument();

    // Metric cards: totals computed from rows
    const cards = screen.getAllByTestId('metric-card');
    expect(cards).toHaveLength(3);
    // total payments = 4 + 0 + 2 = 6
    expect(within(cards[0]).getByTestId('metric-value')).toHaveTextContent('6');
    // total amount = 4000 + 0 + 1000 = 5000 -> formatted with locale string
    expect(within(cards[1]).getByTestId('metric-value')).toHaveTextContent('5,000');
    // average payment = 5000 / 6 ~= 833.33
    expect(within(cards[2]).getByTestId('metric-value').textContent).toContain('₹');

    // Chart subtree present
    expect(screen.getByTestId('chart')).toBeInTheDocument();
    expect(screen.getByTestId('y-axis')).toHaveTextContent('₹2K');

    // Table rows: one period rendered in a cell
    expect(screen.getByText('Jan 2026')).toBeInTheDocument();
    expect(screen.getByText('Mar 2026')).toBeInTheDocument();
    // CurrencyDisplay -> formatCurrency stub renders INR amounts
    expect(screen.getAllByText(/INR /).length).toBeGreaterThan(0);
  });

  it('accepts a bare array as paymentTrends (second branch of trendsData)', () => {
    mocks.state.report.paymentTrends = trendRows;
    render(<PaymentTrends />);
    expect(screen.getByText('Jan 2026')).toBeInTheDocument();
    const cards = screen.getAllByTestId('metric-card');
    expect(within(cards[0]).getByTestId('metric-value')).toHaveTextContent('6');
  });

  it('falls back to empty array when paymentTrends shape is unrecognized', () => {
    mocks.state.report.paymentTrends = { foo: 'bar' };
    render(<PaymentTrends />);
    // No data -> empty state
    expect(screen.getByText('paymentTrends.emptyTitle')).toBeInTheDocument();
    const cards = screen.getAllByTestId('metric-card');
    // averagePayment branch where totalPayments === 0
    expect(within(cards[0]).getByTestId('metric-value')).toHaveTextContent('0');
  });

  it('renders the CustomTooltip with active payload and null when inactive', () => {
    mocks.state.report.paymentTrends = { data: trendRows };
    render(<PaymentTrends />);
    const CustomTooltip = mocks.tooltipContent.type;
    const payload = [{ payload: { total_amount: 4000, total_payments: 4 } }];

    const { container, rerender } = render(
      <CustomTooltip active payload={payload} label="Jan 2026" />
    );
    expect(container).toHaveTextContent('Jan 2026');
    expect(container).toHaveTextContent('Amount:');
    expect(container).toHaveTextContent('4,000');
    expect(container).toHaveTextContent('4 payment(s)');

    // Inactive -> renders nothing
    rerender(<CustomTooltip active={false} payload={payload} label="Jan 2026" />);
    expect(container).toBeEmptyDOMElement();

    // Active but empty payload -> renders nothing
    rerender(<CustomTooltip active payload={[]} label="Jan 2026" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('updates date filters and dispatches on apply', () => {
    mocks.state.report.paymentTrends = { data: trendRows };
    const { container } = render(<PaymentTrends />);
    mocks.fetchPaymentTrendsReport.mockClear();

    const dateInputs = container.querySelectorAll('input[type="date"]');
    expect(dateInputs).toHaveLength(2);

    fireEvent.change(dateInputs[0], { target: { value: '2026-01-01' } });
    fireEvent.change(dateInputs[1], { target: { value: '2026-03-31' } });

    expect(dateInputs[0].value).toBe('2026-01-01');
    expect(dateInputs[1].value).toBe('2026-03-31');

    fireEvent.click(screen.getByText('common.applyFilters'));
    expect(mocks.fetchPaymentTrendsReport).toHaveBeenCalledWith({
      date_from: '2026-01-01',
      date_to: '2026-03-31',
    });
  });

  it('clears filters and re-fetches the default 12-month window', () => {
    mocks.state.report.paymentTrends = { data: trendRows };
    const { container } = render(<PaymentTrends />);

    const dateInputs = container.querySelectorAll('input[type="date"]');
    fireEvent.change(dateInputs[0], { target: { value: '2026-01-01' } });
    expect(dateInputs[0].value).toBe('2026-01-01');

    mocks.fetchPaymentTrendsReport.mockClear();
    fireEvent.click(screen.getByText('common.clear'));

    expect(mocks.fetchPaymentTrendsReport).toHaveBeenCalledWith({ months: 12 });
    // Inputs reset back to empty
    expect(container.querySelectorAll('input[type="date"]')[0].value).toBe('');
  });

  it('shows a toast when export is clicked', () => {
    mocks.state.report.paymentTrends = { data: trendRows };
    render(<PaymentTrends />);
    fireEvent.click(screen.getByText('common.exportCsv'));
    expect(mocks.toastInfo).toHaveBeenCalledWith('paymentTrends.exportComingSoon');
  });
});
