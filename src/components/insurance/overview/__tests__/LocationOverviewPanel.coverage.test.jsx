import { render, screen, within } from '@testing-library/react';
import { cloneElement, isValidElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import LocationOverviewPanel from '../LocationOverviewPanel';
import { STATUS_STACK } from '../../common/data';

// Stub the skeleton so the loading state is easy to count.
vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, className }) => (
    <div data-testid="card" className={className}>
      {children}
    </div>
  ),
}));

vi.mock('../LocationStatusTooltip', () => ({
  default: () => <div data-testid="location-status-tooltip" />,
}));

// Stub recharts so the chart subtree renders deterministically in jsdom.
// Crucially, the LabelList mock invokes its `content` element with a set of
// label props passed down through a global registry, so the internal
// LocationSegmentLabel / LocationBarTotalLabel render functions are exercised
// across their branches.
const labelProbe = { props: [] };

vi.mock('recharts', () => {
  const ResponsiveContainer = ({ children, width, height }) => (
    <div data-testid="responsive-container" data-width={width} data-height={height}>
      {children}
    </div>
  );
  const BarChart = ({ children, data, layout }) => (
    <div
      data-testid="bar-chart"
      data-layout={layout}
      data-length={Array.isArray(data) ? data.length : 'none'}
      data-trailmax={Array.isArray(data) && data.length ? data[0]._trackTrail : ''}
    >
      {children}
    </div>
  );
  const Bar = ({ children, dataKey, fill }) => (
    <div data-testid={`bar-${dataKey}`} data-fill={fill}>
      {children}
    </div>
  );
  const XAxis = (props) => <div data-testid="x-axis" data-domain={JSON.stringify(props.domain)} />;
  const YAxis = (props) => (
    <div data-testid="y-axis" data-key={props.dataKey} data-width={props.width} />
  );
  const Tooltip = ({ content }) => <div data-testid="tooltip">{content}</div>;
  const LabelList = ({ content, dataKey }) => {
    if (!isValidElement(content)) return <div data-testid={`labellist-${dataKey}`} />;
    const cases = labelProbe.props.length
      ? labelProbe.props
      : [{ x: 0, y: 0, width: 30, height: 22, value: 5 }];
    return (
      <div data-testid={`labellist-${dataKey}`}>
        {cases.map((p, i) => (
          <span key={i} data-testid={`label-${dataKey}-${i}`}>
            {cloneElement(content, { dataKey, ...p })}
          </span>
        ))}
      </div>
    );
  };
  return { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, LabelList };
});

const SAMPLE = [
  { location: 'Bangalore', short: 'BLR', total: 10, completed: 6, pending: 3, missed: 1 },
  { location: 'Chennai', short: 'MAA', total: 4, completed: 2, pending: 1, missed: 1 },
];

describe('LocationOverviewPanel', () => {
  beforeEach(() => {
    labelProbe.props = [];
  });

  it('renders the loading skeleton state and no chart when isLoading is true', () => {
    render(<LocationOverviewPanel data={SAMPLE} isLoading />);

    // 2 header skeletons + 1 chart skeleton + 3 legend skeleton pairs (2 each)
    expect(screen.getAllByTestId('skeleton').length).toBe(2 + 1 + 3 * 2);
    expect(screen.queryByTestId('bar-chart')).not.toBeInTheDocument();
    expect(screen.queryByText('Location overview')).not.toBeInTheDocument();
  });

  it('renders the empty state with default subtitle when data is empty', () => {
    render(<LocationOverviewPanel data={[]} />);

    expect(screen.getByText('Location overview')).toBeInTheDocument();
    expect(screen.getByText('No employees match this filter.')).toBeInTheDocument();
    expect(
      screen.getByText('Enrollment status and premium by location · Q1 2026 Batch')
    ).toBeInTheDocument();
    expect(screen.queryByTestId('bar-chart')).not.toBeInTheDocument();
  });

  it('renders the empty state with a custom subtitle', () => {
    render(<LocationOverviewPanel data={[]} subtitle="Custom subtitle here" />);

    expect(screen.getByText('Custom subtitle here')).toBeInTheDocument();
    expect(screen.getByText('No employees match this filter.')).toBeInTheDocument();
  });

  it('falls back to empty state when data prop is omitted (default [])', () => {
    render(<LocationOverviewPanel />);
    expect(screen.getByText('No employees match this filter.')).toBeInTheDocument();
  });

  it('renders the chart and legend when data is provided', () => {
    render(<LocationOverviewPanel data={SAMPLE} />);

    expect(screen.getByTestId('bar-chart')).toBeInTheDocument();
    expect(screen.getByTestId('bar-chart')).toHaveAttribute('data-layout', 'vertical');
    expect(screen.getByTestId('bar-chart')).toHaveAttribute('data-length', String(SAMPLE.length));

    expect(screen.getByText('Location overview')).toBeInTheDocument();
    // Default subtitle in chart mode
    expect(
      screen.getByText('Enrollment status and premium by location · Q1 2026 Batch')
    ).toBeInTheDocument();

    // All four bars wired up with the expected stack keys.
    expect(screen.getByTestId('bar-completed')).toHaveAttribute(
      'data-fill',
      STATUS_STACK.completed.fill
    );
    expect(screen.getByTestId('bar-pending')).toHaveAttribute(
      'data-fill',
      STATUS_STACK.pending.fill
    );
    expect(screen.getByTestId('bar-missed')).toHaveAttribute('data-fill', STATUS_STACK.missed.fill);
    expect(screen.getByTestId('bar-_trackTrail')).toBeInTheDocument();
  });

  it('renders one legend entry per STATUS_STACK status', () => {
    render(<LocationOverviewPanel data={SAMPLE} />);

    Object.values(STATUS_STACK).forEach(({ label }) => {
      // label text appears in the legend
      expect(screen.getAllByText(label).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('computes the X axis domain from the max total (ceil of max*1.1)', () => {
    render(<LocationOverviewPanel data={SAMPLE} />);
    // maxTotal = 10 -> ceil(10 * 1.1) = 11
    expect(screen.getByTestId('x-axis')).toHaveAttribute('data-domain', JSON.stringify([0, 11]));
  });

  it('computes _trackTrail as maxTotal - total for each row', () => {
    render(<LocationOverviewPanel data={SAMPLE} />);
    // first row total 10, maxTotal 10 -> trail 0
    expect(screen.getByTestId('bar-chart')).toHaveAttribute('data-trailmax', '0');
  });

  it('wires the tooltip content to the LocationStatusTooltip', () => {
    render(<LocationOverviewPanel data={SAMPLE} />);
    expect(screen.getByTestId('location-status-tooltip')).toBeInTheDocument();
  });

  it('exercises the segment label render branches', () => {
    // Provide a set of label prop cases covering every branch:
    //  - normal visible segment (count>=2, width>=22) -> renders text
    //  - count 0 / falsy -> null
    //  - count 1 (< 2) -> null
    //  - width < 22 -> null
    //  - pending dataKey path uses dark fill (covered separately per Bar)
    labelProbe.props = [
      { x: 5, y: 5, width: 40, height: 22, value: 7 }, // visible
      { x: 0, y: 0, width: 40, height: 22, value: 0 }, // null (falsy)
      { x: 0, y: 0, width: 40, height: 22, value: 1 }, // null (<2)
      { x: 0, y: 0, width: 10, height: 22, value: 9 }, // null (width<22)
      { x: undefined, y: undefined, width: undefined, height: undefined, value: 6 }, // null (width<22 via ?? 0)
    ];

    render(<LocationOverviewPanel data={SAMPLE} />);

    // The 'completed' segment label list rendered the visible count of 7.
    const completedLabels = screen.getByTestId('labellist-completed');
    expect(within(completedLabels).getByText('7')).toBeInTheDocument();
    // Falsy/too-small cases produced no extra numbers.
    expect(within(completedLabels).queryByText('1')).not.toBeInTheDocument();
    expect(within(completedLabels).queryByText('9')).not.toBeInTheDocument();

    // Pending uses the dark fill (#422006); verify the pending label text element fill.
    const pendingLabels = screen.getByTestId('labellist-pending');
    const pendingText = within(pendingLabels).getByText('7');
    expect(pendingText).toHaveAttribute('fill', '#422006');

    // Non-pending (completed) uses white fill.
    const completedText = within(completedLabels).getByText('7');
    expect(completedText).toHaveAttribute('fill', '#ffffff');
  });

  it('exercises the bar total label render branches', () => {
    labelProbe.props = [
      { x: 10, y: 10, width: 50, height: 22, value: 12 }, // visible total
      { x: 0, y: 0, width: 0, height: 0, value: 0 }, // null (falsy total)
      { x: undefined, y: undefined, width: undefined, height: undefined, value: 8 }, // visible with nullish coords
    ];

    render(<LocationOverviewPanel data={SAMPLE} />);

    const totalLabels = screen.getByTestId('labellist-total');
    expect(within(totalLabels).getByText('12')).toBeInTheDocument();
    expect(within(totalLabels).getByText('8')).toBeInTheDocument();
    // Falsy total value produced no '0' text element.
    expect(within(totalLabels).queryByText('0')).not.toBeInTheDocument();
  });

  it('uses a minimum chart height of 160 for small datasets', () => {
    render(<LocationOverviewPanel data={[SAMPLE[0]]} />);
    // 1 row -> max(160, 48) = 160
    expect(screen.getByTestId('responsive-container')).toHaveAttribute('data-height', '160');
  });

  it('grows the chart height for larger datasets', () => {
    const big = Array.from({ length: 5 }, (_, i) => ({
      location: `L${i}`,
      short: `S${i}`,
      total: i + 1,
      completed: i,
      pending: 1,
      missed: 0,
    }));
    render(<LocationOverviewPanel data={big} />);
    // 5 rows -> max(160, 240) = 240
    expect(screen.getByTestId('responsive-container')).toHaveAttribute('data-height', '240');
  });
});
