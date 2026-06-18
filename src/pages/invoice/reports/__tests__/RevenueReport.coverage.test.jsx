import { cloneElement, isValidElement } from 'react';
import { fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn((action) => action),
  fetchRevenueReport: vi.fn((params) => ({ type: 'report/fetchRevenue', payload: params })),
  toastInfo: vi.fn(),
  state: { report: { revenue: null, loading: false } },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k, opts) => opts?.defaultValue ?? k }),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('@/redux/slices/reportSlice', () => ({
  fetchRevenueReport: (...args) => mocks.fetchRevenueReport(...args),
}));

vi.mock('sonner', () => ({
  toast: { info: (...args) => mocks.toastInfo(...args) },
}));

// Recharts: render lightweight stubs and exercise the CustomTooltip + tickFormatter.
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
    // payload shape mirrors what CustomTooltip reads: value + payload.total_invoices
    const payload = [{ value: 1500, payload: { total_invoices: 3 } }];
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

// Render the Select content inline so group_by changes are easy to drive.
vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, children }) => (
    <div data-testid="select" data-value={value}>
      <button type="button" data-testid="set-month" onClick={() => onValueChange('month')}>
        month
      </button>
      <button type="button" data-testid="set-division" onClick={() => onValueChange('division')}>
        division
      </button>
      <button type="button" data-testid="set-team" onClick={() => onValueChange('team')}>
        team
      </button>
      {children}
    </div>
  ),
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectItem: ({ children }) => <div>{children}</div>,
  SelectTrigger: ({ children }) => <div>{children}</div>,
  SelectValue: () => <span data-testid="select-value" />,
}));

vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount, currency }) => (
    <span data-testid="currency">
      {amount}-{currency}
    </span>
  ),
}));

import RevenueReport from '../RevenueReport';

const render = (ui) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

const setState = (overrides = {}) => {
  mocks.state = {
    report: { revenue: null, loading: false, ...(overrides.report || {}) },
  };
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.dispatch.mockImplementation((action) => action);
  setState({});
});

afterEach(() => {
  setState({});
});

describe('RevenueReport - loading & mount', () => {
  it('renders skeleton placeholders while loading and skips the page body', () => {
    setState({ report: { loading: true } });
    render(<RevenueReport />);

    expect(screen.queryByTestId('invoice-page-heading')).toBeNull();
    expect(screen.queryByTestId('select')).toBeNull();
  });

  it('dispatches the initial revenue fetch on mount with default filters', async () => {
    render(<RevenueReport />);

    await waitFor(() => expect(mocks.fetchRevenueReport).toHaveBeenCalled());
    expect(mocks.fetchRevenueReport).toHaveBeenCalledWith({
      date_from: '',
      date_to: '',
      group_by: 'month',
    });
  });
});

describe('RevenueReport - empty state', () => {
  it('shows the empty card and metric cards when there is no data', () => {
    render(<RevenueReport />);

    expect(screen.getByTestId('invoice-page-heading')).toHaveTextContent('revenue.title');
    expect(screen.getByText('revenue.emptyTitle')).toBeInTheDocument();
    expect(screen.getByText('revenue.emptyDescription')).toBeInTheDocument();

    // Metric cards still render with zero/empty aggregates.
    expect(screen.getByText('revenue.totalRevenue')).toBeInTheDocument();
    expect(screen.getByText('revenue.dataPoints')).toBeInTheDocument();
    // totalRevenue and averageRevenue both render ₹0 when there is no data.
    expect(screen.getAllByText('₹0').length).toBeGreaterThan(0);
  });

  it('treats a non-array, non-object revenue payload as empty', () => {
    setState({ report: { revenue: 42 } });
    render(<RevenueReport />);
    expect(screen.getByText('revenue.emptyTitle')).toBeInTheDocument();
  });
});

describe('RevenueReport - data: month (LineChart)', () => {
  const revenue = {
    data: [
      { period: 'Jan', total_revenue: 1000, total_invoices: 7 },
      { period: 'Feb', total_revenue: 3000, total_invoices: 5 },
    ],
  };

  it('renders LineChart, table rows, tooltip, axis formatter and aggregates for month grouping', () => {
    setState({ report: { revenue } });
    render(<RevenueReport />);

    // Month grouping -> LineChart (not BarChart)
    expect(screen.getByTestId('line-chart')).toHaveAttribute('data-rows', '2');
    expect(screen.queryByTestId('bar-chart')).toBeNull();

    // YAxis tickFormatter exercised: 2000 -> ₹2K
    expect(screen.getByTestId('y-axis')).toHaveAttribute('data-fmt', '₹2K');

    // CustomTooltip rendered with active payload (value 1500 -> 1,500, 3 invoices)
    const tooltip = screen.getByTestId('tooltip');
    expect(tooltip).toHaveTextContent('₹1,500');
    expect(tooltip).toHaveTextContent('3 invoice(s)');

    // Table rows present (period labels). 'Jan' also appears in the tooltip mock label,
    // so allow multiple matches.
    expect(screen.getAllByText('Jan').length).toBeGreaterThan(0);
    expect(screen.getByText('Feb')).toBeInTheDocument();

    // Aggregate metrics: total 4000, average 2000
    expect(screen.getByText('₹4,000')).toBeInTheDocument();
    expect(screen.getByText('₹2,000')).toBeInTheDocument();
    // data points (= revenueData.length = 2) and the invoice-count cells (7, 5)
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();

    // Percentage cells: 1000/4000 = 25.0%, 3000/4000 = 75.0%
    expect(screen.getByText('25.0%')).toBeInTheDocument();
    expect(screen.getByText('75.0%')).toBeInTheDocument();

    // Header for month grouping
    expect(screen.getAllByText('revenue.month').length).toBeGreaterThan(0);
  });
});

describe('RevenueReport - data: bare array & division (BarChart)', () => {
  it('accepts a bare array payload and renders a BarChart when grouped by division', () => {
    const revenue = [{ period: 'Sales', total_revenue: 500, total_invoices: 1 }];
    setState({ report: { revenue } });
    render(<RevenueReport />);

    // Switch group_by to division -> BarChart branch
    fireEvent.click(screen.getByTestId('set-division'));

    expect(screen.getByTestId('bar-chart')).toHaveAttribute('data-rows', '1');
    expect(screen.queryByTestId('line-chart')).toBeNull();

    // Division header label appears for the period column
    expect(screen.getAllByText('revenue.division').length).toBeGreaterThan(0);
  });

  it('renders BarChart and team header when grouped by team', () => {
    const revenue = [{ period: 'Alpha', total_revenue: 800, total_invoices: 4 }];
    setState({ report: { revenue } });
    render(<RevenueReport />);

    fireEvent.click(screen.getByTestId('set-team'));

    expect(screen.getByTestId('bar-chart')).toBeInTheDocument();
    expect(screen.getAllByText('revenue.team').length).toBeGreaterThan(0);
  });
});

describe('RevenueReport - filter actions', () => {
  it('updates date inputs and dispatches fetch on Apply', () => {
    render(<RevenueReport />);
    mocks.fetchRevenueReport.mockClear();

    const dateInputs = document.querySelectorAll('input[type="date"]');
    fireEvent.change(dateInputs[0], { target: { value: '2026-01-01' } });
    fireEvent.change(dateInputs[1], { target: { value: '2026-06-30' } });

    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));

    expect(mocks.fetchRevenueReport).toHaveBeenLastCalledWith({
      date_from: '2026-01-01',
      date_to: '2026-06-30',
      group_by: 'month',
    });
  });

  it('resets to defaults and dispatches fetch on Clear', () => {
    render(<RevenueReport />);

    // Change a filter first so Clear is observable.
    const dateInputs = document.querySelectorAll('input[type="date"]');
    fireEvent.change(dateInputs[0], { target: { value: '2026-01-01' } });

    mocks.fetchRevenueReport.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'common.clear' }));

    expect(mocks.fetchRevenueReport).toHaveBeenLastCalledWith({
      date_from: '',
      date_to: '',
      group_by: 'month',
    });

    // Date input back to empty.
    const after = document.querySelectorAll('input[type="date"]');
    expect(after[0]).toHaveValue('');
  });

  it('triggers a coming-soon toast on Export', () => {
    render(<RevenueReport />);
    fireEvent.click(screen.getByRole('button', { name: /common.exportCsv/ }));
    expect(mocks.toastInfo).toHaveBeenCalledWith('revenue.exportComingSoon');
  });
});

describe('RevenueReport - percentage edge branch', () => {
  it('renders 0.0% percentages when total revenue is zero', () => {
    const revenue = {
      data: [
        { period: 'A', total_revenue: 0, total_invoices: 0 },
        { period: 'B', total_revenue: 0, total_invoices: 0 },
      ],
    };
    setState({ report: { revenue } });
    render(<RevenueReport />);

    // totalRevenue === 0 -> percentage branch yields 0 -> "0.0%"
    expect(screen.getAllByText('0.0%').length).toBe(2);
  });
});
