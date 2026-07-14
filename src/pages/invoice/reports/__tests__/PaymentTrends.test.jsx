import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  fetchPaymentTrendsReport: vi.fn((params) => ({
    type: 'report/fetchPaymentTrends',
    payload: params,
  })),
  toastInfo: vi.fn(),
  state: {
    report: { paymentTrends: null, loading: false },
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('sonner', () => ({
  toast: { info: (...a) => mocks.toastInfo(...a) },
}));

vi.mock('@/redux/slices/reportSlice', () => ({
  fetchPaymentTrendsReport: (...args) => mocks.fetchPaymentTrendsReport(...args),
}));

vi.mock('recharts', () => {
  const Pass = ({ children }) => <div>{children}</div>;
  const Tooltip = ({ content }) => {
    if (content && typeof content === 'object') {
      const Comp = content.type;
      return (
        <div data-testid="tooltip">
          <Comp
            active
            label="Jan"
            payload={[{ payload: { total_amount: 5000, total_payments: 3 } }]}
          />
        </div>
      );
    }
    return <div data-testid="tooltip" />;
  };
  return {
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

import PaymentTrends from '../PaymentTrends';

const trendData = {
  data: [
    { period: 'Jan', total_payments: 3, total_amount: 5000 },
    { period: 'Feb', total_payments: 0, total_amount: 0 },
  ],
};

describe('PaymentTrends', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.fetchPaymentTrendsReport.mockClear();
    mocks.toastInfo.mockClear();
    mocks.state = { report: { paymentTrends: null, loading: false } };
  });

  it('renders loading skeletons', () => {
    mocks.state = { report: { paymentTrends: null, loading: true } };
    const { container } = render(<PaymentTrends />);
    expect(container.querySelector('.h-12')).toBeTruthy();
  });

  it('renders empty state with no data and fetches on mount', () => {
    render(<PaymentTrends />);
    expect(screen.getByText('paymentTrends.emptyTitle')).toBeInTheDocument();
    expect(mocks.fetchPaymentTrendsReport).toHaveBeenCalledWith({ months: 12 });
  });

  it('renders the chart, table and tooltip for populated data', () => {
    mocks.state = { report: { paymentTrends: trendData, loading: false } };
    render(<PaymentTrends />);
    expect(screen.getByText('paymentTrends.paymentTrend')).toBeInTheDocument();
    expect(screen.getByText('paymentTrends.monthlyBreakdown')).toBeInTheDocument();
    expect(screen.getByText(/Amount:/)).toBeInTheDocument();
    expect(screen.getAllByText('Jan').length).toBeGreaterThan(0);
  });

  it('handles a bare-array payload', () => {
    mocks.state = {
      report: {
        paymentTrends: [{ period: 'Mar', total_payments: 1, total_amount: 100 }],
        loading: false,
      },
    };
    render(<PaymentTrends />);
    expect(screen.getAllByText('Mar').length).toBeGreaterThan(0);
  });

  it('applies, clears and exports filters', () => {
    mocks.state = { report: { paymentTrends: trendData, loading: false } };
    render(<PaymentTrends />);
    fireEvent.click(screen.getByText('common.applyFilters'));
    fireEvent.click(screen.getByText('common.clear'));
    fireEvent.click(screen.getByText('common.exportCsv'));
    expect(mocks.toastInfo).toHaveBeenCalledWith('paymentTrends.exportComingSoon');
    expect(mocks.fetchPaymentTrendsReport).toHaveBeenCalledTimes(3); // mount + apply + clear
  });

  it('updates date filters', () => {
    render(<PaymentTrends />);
    const dateInputs = document.querySelectorAll('input[type="date"]');
    expect(dateInputs).toHaveLength(2);
    fireEvent.change(dateInputs[0], { target: { value: '2026-01-01' } });
    fireEvent.change(dateInputs[1], { target: { value: '2026-02-01' } });
    expect(dateInputs[0].value).toBe('2026-01-01');
  });
});
