import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import KpiSparkline from '../KpiSparkline';

// Stub recharts to passthrough divs so the chart renders without a real SVG layout engine.
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div data-testid="responsive">{children}</div>,
  AreaChart: ({ children }) => <div data-testid="area-chart">{children}</div>,
  Area: (props) => <div data-testid="area" data-stroke={props.stroke} data-fill={props.fill} />,
}));

const ZERO_DATA = [{ count: 0 }, { count: 0 }];
const POPULATED_DATA = [{ count: 1 }, { count: 4 }, { count: 2 }];

describe('KpiSparkline', () => {
  it('renders populated sparkline content without relying on debug logs', () => {
    const { getByTestId } = render(<KpiSparkline data={POPULATED_DATA} />);

    expect(getByTestId('responsive')).toBeInTheDocument();
    expect(getByTestId('area-chart')).toBeInTheDocument();
    expect(getByTestId('area')).toBeInTheDocument();
  });

  it('renders nothing when data is undefined', () => {
    const { container } = render(<KpiSparkline data={undefined} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when every point has a zero/falsy count', () => {
    const { container } = render(<KpiSparkline data={ZERO_DATA} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders the chart when at least one point has a count', () => {
    const { getByTestId } = render(<KpiSparkline data={POPULATED_DATA} />);
    expect(getByTestId('responsive')).toBeInTheDocument();
    expect(getByTestId('area-chart')).toBeInTheDocument();
    const area = getByTestId('area');
    // Defaults: color = #4468AE used for stroke and gradient fill url.
    expect(area).toHaveAttribute('data-stroke', '#4468AE');
    expect(area).toHaveAttribute('data-fill', 'url(#kpi-spark-4468AE)');
  });

  it('honors custom color and height props', () => {
    const { getByTestId, container } = render(
      <KpiSparkline data={POPULATED_DATA} color="#ff0000" height={64} />
    );
    const area = getByTestId('area');
    expect(area).toHaveAttribute('data-stroke', '#ff0000');
    expect(area).toHaveAttribute('data-fill', 'url(#kpi-spark-ff0000)');
    // Outer wrapper carries the height style.
    expect(container.firstChild).toHaveStyle({ height: '64px' });
  });
});
