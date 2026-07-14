import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  fetchRevenueReport: vi.fn((params) => ({ type: 'report/fetchRevenue', payload: params })),
  toastInfo: vi.fn(),
  state: {
    report: { revenue: null, loading: false },
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k, opts) => (opts ? `${k}:${JSON.stringify(opts)}` : k) }),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('sonner', () => ({
  toast: { info: (...a) => mocks.toastInfo(...a) },
}));

vi.mock('@/redux/slices/reportSlice', () => ({
  fetchRevenueReport: (...args) => mocks.fetchRevenueReport(...args),
}));

// Passthrough recharts; render Tooltip content fn to exercise CustomTooltip
vi.mock('recharts', () => {
  const Pass = ({ children }) => <div>{children}</div>;
  // content is a React element <CustomTooltip />; clone with active props to exercise it.
  const Tooltip = ({ content }) => {
    if (content && typeof content === 'object') {
      const Comp = content.type;
      return (
        <div data-testid="tooltip">
          <Comp active label="Jan" payload={[{ value: 1000, payload: { total_invoices: 4 } }]} />
        </div>
      );
    }
    return <div data-testid="tooltip" />;
  };
  return {
    BarChart: Pass,
    Bar: Pass,
    LineChart: Pass,
    Line: Pass,
    XAxis: Pass,
    YAxis: Pass,
    CartesianGrid: Pass,
    Tooltip,
    ResponsiveContainer: Pass,
    Legend: Pass,
  };
});

// Native select so group_by can be changed in jsdom (covers division/team header + BarChart).
vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, children }) => (
    <select
      data-testid="group-by-select"
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
    >
      {children}
    </select>
  ),
  SelectContent: ({ children }) => <>{children}</>,
  SelectItem: ({ value, children }) => <option value={value}>{children}</option>,
  SelectTrigger: () => null,
  SelectValue: () => null,
}));

vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount }) => <span>{amount}</span>,
}));

vi.mock('@/components/invoice/InvoicePageHeader', () => ({
  InvoicePageHeader: ({ title, actions }) => (
    <div>
      <h1>{title}</h1>
      {actions}
    </div>
  ),
}));

import RevenueReport from '../RevenueReport';

const monthData = {
  data: [
    { period: 'Jan', total_revenue: 1000, total_invoices: 4 },
    { period: 'Feb', total_revenue: 2000, total_invoices: 6 },
  ],
};

describe('RevenueReport', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.fetchRevenueReport.mockClear();
    mocks.toastInfo.mockClear();
    mocks.state = { report: { revenue: null, loading: false } };
  });

  it('renders loading skeletons', () => {
    mocks.state = { report: { revenue: null, loading: true } };
    const { container } = render(<RevenueReport />);
    expect(container.querySelectorAll('.space-y-6').length).toBeGreaterThan(0);
  });

  it('renders the empty state when there is no data', () => {
    render(<RevenueReport />);
    expect(screen.getByText('revenue.emptyTitle')).toBeInTheDocument();
    expect(mocks.fetchRevenueReport).toHaveBeenCalled();
  });

  it('renders the line chart and breakdown table for month grouping', () => {
    mocks.state = { report: { revenue: monthData, loading: false } };
    render(<RevenueReport />);
    expect(screen.getByText('revenue.revenueTrend')).toBeInTheDocument();
    expect(screen.getByText('revenue.revenueBreakdown')).toBeInTheDocument();
    // Tooltip content fn executed -> revenue text rendered
    expect(screen.getByText(/Revenue:/)).toBeInTheDocument();
    expect(screen.getAllByText('Jan').length).toBeGreaterThan(0);
  });

  it('renders the bar chart when grouping by division', () => {
    mocks.state = {
      report: {
        revenue: [{ period: 'D1', total_revenue: 500, total_invoices: 2 }],
        loading: false,
      },
    };
    render(<RevenueReport />);
    fireEvent.change(screen.getByTestId('group-by-select'), { target: { value: 'division' } });
    expect(screen.getAllByText('revenue.division').length).toBeGreaterThan(0);
    expect(screen.getAllByText('D1').length).toBeGreaterThan(0);
  });

  it('renders the team grouping header', () => {
    mocks.state = {
      report: {
        revenue: [{ period: 'T1', total_revenue: 100, total_invoices: 1 }],
        loading: false,
      },
    };
    render(<RevenueReport />);
    fireEvent.change(screen.getByTestId('group-by-select'), { target: { value: 'team' } });
    expect(screen.getAllByText('revenue.team').length).toBeGreaterThan(0);
  });

  it('applies, clears and exports filters', () => {
    mocks.state = { report: { revenue: monthData, loading: false } };
    render(<RevenueReport />);
    fireEvent.click(screen.getByText('common.apply'));
    fireEvent.click(screen.getByText('common.clear'));
    fireEvent.click(screen.getByText('common.exportCsv'));
    expect(mocks.toastInfo).toHaveBeenCalledWith('revenue.exportComingSoon');
    expect(mocks.fetchRevenueReport).toHaveBeenCalledTimes(3); // mount + apply + clear
  });

  it('updates date filters', () => {
    render(<RevenueReport />);
    const dateInputs = document.querySelectorAll('input[type="date"]');
    expect(dateInputs).toHaveLength(2);
    fireEvent.change(dateInputs[0], { target: { value: '2026-01-01' } });
    fireEvent.change(dateInputs[1], { target: { value: '2026-02-01' } });
    expect(dateInputs[0].value).toBe('2026-01-01');
  });

  it('handles revenue payload that is a bare array', async () => {
    mocks.state = {
      report: {
        revenue: [{ period: 'Mar', total_revenue: 300, total_invoices: 1 }],
        loading: false,
      },
    };
    render(<RevenueReport />);
    await waitFor(() => expect(screen.getByText('Mar')).toBeInTheDocument());
  });
});
