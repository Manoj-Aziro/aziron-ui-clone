import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  MetricRenderer,
  MetricsRenderer,
  ProgressRenderer,
  SkeletonRenderer,
  SpinnerRenderer,
  StatRenderer,
} from '../metrics';

describe('MetricsRenderer', () => {
  it('renders title and a list of metrics with units', () => {
    const element = {
      props: {
        title: 'System Metrics',
        metrics: [
          { label: 'CPU', value: 42, unit: '%' },
          { label: 'Memory', value: 8, unit: 'GB' },
        ],
      },
    };
    render(<MetricsRenderer element={element} />);

    expect(screen.getByText('System Metrics')).toBeInTheDocument();
    expect(screen.getByText('CPU')).toBeInTheDocument();
    // value + unit combined into a single node "42 %"
    expect(screen.getByText('42', { exact: false }).textContent).toContain('42 %');
    expect(screen.getByText('Memory')).toBeInTheDocument();
    expect(screen.getByText('8', { exact: false }).textContent).toContain('8 GB');
  });

  it('omits the title when not provided and renders metric without unit', () => {
    const element = {
      props: {
        metrics: [{ label: 'Requests', value: 100 }],
      },
    };
    render(<MetricsRenderer element={element} />);

    expect(screen.queryByText('System Metrics')).not.toBeInTheDocument();
    expect(screen.getByText('Requests')).toBeInTheDocument();
    // Without a unit, the value node is just "100"
    expect(screen.getByText('100').textContent).toBe('100');
  });

  it('handles missing metrics array gracefully (defaults to empty)', () => {
    const { container } = render(<MetricsRenderer element={{ props: {} }} />);
    // grid container exists but has no metric cards
    const grid = container.querySelector('.grid');
    expect(grid).toBeInTheDocument();
    expect(grid.children.length).toBe(0);
  });

  it('handles a missing/empty element by falling back to empty props', () => {
    const { container } = render(<MetricsRenderer element={undefined} />);
    expect(container.querySelector('.grid')).toBeInTheDocument();
  });

  it('coerces nullish metric labels/values to empty strings', () => {
    const element = {
      props: {
        metrics: [{ label: null, value: undefined }],
      },
    };
    const { container } = render(<MetricsRenderer element={element} />);
    // One card rendered even though label/value are nullish
    const cards = container.querySelectorAll('.grid > div');
    expect(cards.length).toBe(1);
  });
});

describe('MetricRenderer', () => {
  it('renders label, value and unit', () => {
    const element = { props: { label: 'Latency', value: 120, unit: 'ms' } };
    render(<MetricRenderer element={element} />);

    expect(screen.getByText('Latency')).toBeInTheDocument();
    expect(screen.getByText('120', { exact: false }).textContent).toContain('120 ms');
  });

  it('renders value without unit branch', () => {
    const element = { props: { label: 'Count', value: 7 } };
    render(<MetricRenderer element={element} />);

    expect(screen.getByText('Count')).toBeInTheDocument();
    expect(screen.getByText('7').textContent).toBe('7');
  });

  it('handles empty props', () => {
    const { container } = render(<MetricRenderer element={{}} />);
    expect(container.querySelector('.rounded-md')).toBeInTheDocument();
  });
});

describe('StatRenderer', () => {
  it('renders label, value and trend', () => {
    const element = { props: { label: 'Sales', value: 999, trend: '+5%' } };
    render(<StatRenderer element={element} />);

    expect(screen.getByText('Sales')).toBeInTheDocument();
    expect(screen.getByText('999')).toBeInTheDocument();
    expect(screen.getByText('+5%')).toBeInTheDocument();
  });

  it('falls back to title when label is absent and omits trend', () => {
    const element = { props: { title: 'Revenue', value: 12 } };
    render(<StatRenderer element={element} />);

    expect(screen.getByText('Revenue')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    // No trend node present
    expect(screen.queryByText('+5%')).not.toBeInTheDocument();
  });

  it('handles empty props', () => {
    const { container } = render(<StatRenderer element={{ props: {} }} />);
    expect(container.querySelector('.rounded-md')).toBeInTheDocument();
  });
});

describe('ProgressRenderer', () => {
  it('renders a label and clamps a normal value into the bar width', () => {
    const element = { props: { label: 'Upload', value: 55 } };
    const { container } = render(<ProgressRenderer element={element} />);

    expect(screen.getByText('Upload')).toBeInTheDocument();
    const bar = container.querySelector('.bg-primary');
    expect(bar).toHaveStyle({ width: '55%' });
  });

  it('clamps values above 100 down to 100', () => {
    const { container } = render(<ProgressRenderer element={{ props: { value: 250 } }} />);
    const bar = container.querySelector('.bg-primary');
    expect(bar).toHaveStyle({ width: '100%' });
  });

  it('clamps negative values up to 0', () => {
    const { container } = render(<ProgressRenderer element={{ props: { value: -10 } }} />);
    const bar = container.querySelector('.bg-primary');
    expect(bar).toHaveStyle({ width: '0%' });
  });

  it('defaults to 0 when value is missing', () => {
    const { container } = render(<ProgressRenderer element={{ props: {} }} />);
    const bar = container.querySelector('.bg-primary');
    expect(bar).toHaveStyle({ width: '0%' });
    // No label rendered
    expect(container.querySelector('.text-muted-foreground')).toBeNull();
  });

  it('falls back to 0 width for non-finite values', () => {
    const { container } = render(<ProgressRenderer element={{ props: { value: 'abc' } }} />);
    const bar = container.querySelector('.bg-primary');
    expect(bar).toHaveStyle({ width: '0%' });
  });
});

describe('SpinnerRenderer', () => {
  it('renders an animated spinner element', () => {
    const { container } = render(<SpinnerRenderer />);
    const spinner = container.querySelector('.animate-spin');
    expect(spinner).toBeInTheDocument();
  });
});

describe('SkeletonRenderer', () => {
  it('uses provided width and height', () => {
    const element = { props: { width: '200px', height: '2rem' } };
    const { container } = render(<SkeletonRenderer element={element} />);
    const skeleton = container.querySelector('.animate-pulse');
    expect(skeleton).toHaveStyle({ width: '200px', height: '2rem' });
  });

  it('falls back to default width and height', () => {
    const { container } = render(<SkeletonRenderer element={{ props: {} }} />);
    const skeleton = container.querySelector('.animate-pulse');
    expect(skeleton).toHaveStyle({ width: '100%', height: '1rem' });
  });
});
