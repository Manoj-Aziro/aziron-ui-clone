import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (p) => <div data-testid="skeleton" className={p.className} />,
}));

vi.mock('../../common/data', () => ({
  CHART: { grid: '#eee', tick: '#000', tooltipBorder: '#ccc', primary: '#0a0' },
}));

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div data-testid="rc">{children}</div>,
  LineChart: ({ children }) => <div data-testid="line-chart">{children}</div>,
  CartesianGrid: () => <div />,
  XAxis: () => <div />,
  YAxis: ({ tickFormatter }) => <div data-testid="yaxis">{tickFormatter?.(5)}</div>,
  Tooltip: ({ formatter }) => <div data-testid="tooltip">{formatter?.(10)?.join?.(' ')}</div>,
  Line: () => <div data-testid="line" />,
}));

import { PremiumTrendChart } from '../PremiumTrendChart';

const DATA = [
  { label: 'Apr', cost: 100 },
  { label: 'May', cost: 120 },
];

describe('PremiumTrendChart', () => {
  it('renders loading skeletons', () => {
    render(<PremiumTrendChart data={[]} isLoading />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('line-chart')).not.toBeInTheDocument();
  });

  it('renders the chart with axis and tooltip formatters when data present', () => {
    render(<PremiumTrendChart data={DATA} isLoading={false} />);
    expect(screen.getByText('Premium trend by batch')).toBeInTheDocument();
    expect(screen.getByTestId('line-chart')).toBeInTheDocument();
    expect(screen.getByTestId('yaxis')).toHaveTextContent('₹5k');
    expect(screen.getByTestId('tooltip')).toHaveTextContent('₹10k Estimated premium');
  });
});
