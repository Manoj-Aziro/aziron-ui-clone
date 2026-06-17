import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PremiumTrendChart } from '../PremiumTrendChart';

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

// Stub recharts so the chart subtree renders deterministically in jsdom and we
// can assert that the expected pieces are wired up. ResponsiveContainer renders
// children so that the LineChart and friends are exercised.
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children, width, height }) => (
    <div data-testid="responsive-container" data-width={width} data-height={height}>
      {children}
    </div>
  ),
  LineChart: ({ children, data }) => (
    <div data-testid="line-chart" data-length={Array.isArray(data) ? data.length : 'none'}>
      {children}
    </div>
  ),
  CartesianGrid: (props) => (
    <div data-testid="cartesian-grid" data-stroke={props.stroke} />
  ),
  XAxis: (props) => <div data-testid="x-axis" data-key={props.dataKey} />,
  YAxis: (props) => (
    <div data-testid="y-axis" data-formatted={props.tickFormatter?.(42)} />
  ),
  Tooltip: (props) => (
    <div
      data-testid="tooltip"
      data-formatted={JSON.stringify(props.formatter?.(99))}
    />
  ),
  Line: (props) => <div data-testid="line" data-key={props.dataKey} />,
}));

const SAMPLE_DATA = [
  { label: 'B1', cost: 120 },
  { label: 'B2', cost: 140 },
  { label: 'B3', cost: 110 },
];

describe('PremiumTrendChart', () => {
  it('renders the loading skeleton state and no chart when isLoading is true', () => {
    render(<PremiumTrendChart data={SAMPLE_DATA} isLoading />);

    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByTestId('line-chart')).not.toBeInTheDocument();
    expect(screen.queryByText('Premium trend by batch')).not.toBeInTheDocument();
  });

  it('renders the chart with header text when not loading', () => {
    render(<PremiumTrendChart data={SAMPLE_DATA} isLoading={false} />);

    expect(screen.queryByTestId('skeleton')).not.toBeInTheDocument();
    expect(screen.getByText('Premium trend by batch')).toBeInTheDocument();
    expect(
      screen.getByText(/Last 7 batches · amounts in ₹ thousands/),
    ).toBeInTheDocument();
  });

  it('passes the data array through to the LineChart', () => {
    render(<PremiumTrendChart data={SAMPLE_DATA} />);

    const chart = screen.getByTestId('line-chart');
    expect(chart).toBeInTheDocument();
    expect(chart).toHaveAttribute('data-length', String(SAMPLE_DATA.length));
  });

  it('wires up axes, grid, tooltip and line with the expected keys', () => {
    render(<PremiumTrendChart data={SAMPLE_DATA} />);

    expect(screen.getByTestId('responsive-container')).toHaveAttribute('data-height', '180');
    expect(screen.getByTestId('cartesian-grid')).toBeInTheDocument();
    expect(screen.getByTestId('x-axis')).toHaveAttribute('data-key', 'label');
    expect(screen.getByTestId('line')).toHaveAttribute('data-key', 'cost');
  });

  it('formats Y-axis ticks as ₹ thousands', () => {
    render(<PremiumTrendChart data={SAMPLE_DATA} />);

    expect(screen.getByTestId('y-axis')).toHaveAttribute('data-formatted', '₹42k');
  });

  it('formats tooltip values with label', () => {
    render(<PremiumTrendChart data={SAMPLE_DATA} />);

    expect(screen.getByTestId('tooltip')).toHaveAttribute(
      'data-formatted',
      JSON.stringify(['₹99k', 'Estimated premium']),
    );
  });

  it('renders without crashing when data is undefined', () => {
    render(<PremiumTrendChart />);

    expect(screen.getByTestId('line-chart')).toHaveAttribute('data-length', 'none');
    expect(screen.getByText('Premium trend by batch')).toBeInTheDocument();
  });
});
