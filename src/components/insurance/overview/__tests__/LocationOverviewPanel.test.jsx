import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, className }) => <div className={className}>{children}</div>,
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (p) => <div data-testid="skeleton" className={p.className} />,
}));

vi.mock('./LocationStatusTooltip', () => ({ default: () => <div /> }), { virtual: true });
vi.mock('../LocationStatusTooltip', () => ({ default: () => <div data-testid="tooltip" /> }));

vi.mock('../../common/data', () => ({
  CHART: { tick: '#000' },
  STATUS_STACK: {
    completed: { label: 'Completed', fill: '#0a0' },
    pending: { label: 'Pending', fill: '#fa0' },
    missed: { label: 'Missed', fill: '#f00' },
  },
}));

// Recharts stubs that invoke `content` render-prop children so the inner
// label components (LocationSegmentLabel / LocationBarTotalLabel) execute.
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div data-testid="rc">{children}</div>,
  BarChart: ({ children }) => <div data-testid="bar-chart">{children}</div>,
  Bar: ({ children }) => <div data-testid="bar">{children}</div>,
  XAxis: () => <div />,
  YAxis: () => <div />,
  Tooltip: ({ content }) => <div data-testid="tip">{content}</div>,
  LabelList: ({ content, dataKey }) => {
    const El = content?.type;
    if (!El) return <div data-testid="label-list" />;
    return (
      <div data-testid="label-list">
        {/* truthy value + wide bar -> renders the label text */}
        <El x={0} y={0} width={40} height={20} value={5} dataKey={dataKey} />
        {/* falsy value -> early return null (count/total === 0) */}
        <El x={0} y={0} width={40} height={20} value={0} dataKey={dataKey} />
        {/* value < 2 -> early return null for segment labels */}
        <El x={0} y={0} width={40} height={20} value={1} dataKey={dataKey} />
        {/* narrow bar (width < 22) -> early return null for segment labels */}
        <El x={0} y={0} width={10} height={20} value={5} dataKey={dataKey} />
        {/* pending segment colour branch */}
        <El x={0} y={0} width={40} height={20} value={3} dataKey="pending" />
        {/* coordinates fall back to 0 when x/y/width/height are undefined */}
        <El value={4} dataKey={dataKey} />
      </div>
    );
  },
}));

import LocationOverviewPanel from '../LocationOverviewPanel';

const data = [
  { short: 'NYC', total: 10, completed: 5, pending: 3, missed: 2 },
  { short: 'SFO', total: 8, completed: 6, pending: 1, missed: 1 },
];

describe('LocationOverviewPanel', () => {
  it('renders loading skeletons', () => {
    render(<LocationOverviewPanel isLoading data={[]} />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it('renders empty state when no data', () => {
    render(<LocationOverviewPanel data={[]} />);
    expect(screen.getByText('No employees match this filter.')).toBeInTheDocument();
  });

  it('renders the chart with legend entries when data present', () => {
    render(<LocationOverviewPanel data={data} subtitle="Custom subtitle" />);
    expect(screen.getByText('Location overview')).toBeInTheDocument();
    expect(screen.getByText('Custom subtitle')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.getByText('Missed')).toBeInTheDocument();
    expect(screen.getByTestId('bar-chart')).toBeInTheDocument();
  });
});
