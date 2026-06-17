import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

// Stub lucide-react icons so the METRICS icon references resolve to simple elements.
vi.mock('lucide-react', () => ({
  CheckCircle2: () => <span data-testid="icon-CheckCircle2" />,
  User: () => <span data-testid="icon-User" />,
  Workflow: () => <span data-testid="icon-Workflow" />,
  Wrench: () => <span data-testid="icon-Wrench" />,
}));

// Stub child components: they capture the props passed by the target so we can
// assert the target wires data through correctly without depending on their impl.
vi.mock('../cycle-metrics/CycleMetricsGrid', () => ({
  default: ({ metrics }) => (
    <div data-testid="metrics-grid" data-count={metrics.length}>
      {metrics.map((m) => (
        <div key={m.id} data-testid={`metric-${m.id}`}>
          {m.label}|{m.value}|{m.subtitle}|{m.trend ?? ''}
        </div>
      ))}
    </div>
  ),
}));

vi.mock('../cycle-metrics/CycleBatchNotice', () => ({
  default: ({ title, message }) => (
    <div data-testid="batch-notice">
      <span data-testid="notice-title">{title}</span>
      <span data-testid="notice-message">{message}</span>
    </div>
  ),
}));

vi.mock('../cycle-metrics/CycleTimeline', () => ({
  default: ({ monthLabel, steps }) => (
    <div data-testid="timeline" data-month={monthLabel} data-steps={steps.length}>
      {steps.map((s) => (
        <div key={s.id} data-testid={`step-${s.id}`}>
          {s.title}|{s.status}
        </div>
      ))}
    </div>
  ),
}));

vi.mock('../cycle-metrics/CurrentBatchQueue', () => ({
  default: ({ employees, processingDate }) => (
    <div data-testid="batch-queue" data-date={processingDate} data-count={employees.length}>
      {employees.map((e) => (
        <div key={e.id} data-testid={`emp-${e.id}`}>
          {e.name}|{e.status}|{e.estCost}
        </div>
      ))}
    </div>
  ),
}));

vi.mock('../cycle-metrics/NextCycleBanner', () => ({
  default: ({ title, dateRange, opensOn }) => (
    <div data-testid="next-banner" data-title={title} data-range={dateRange} data-opens={opensOn} />
  ),
}));

import InsuranceCycleMetricsSection from '../InsuranceCycleMetricsSection';

describe('InsuranceCycleMetricsSection', () => {
  it('renders all child sections', () => {
    render(<InsuranceCycleMetricsSection />);
    expect(screen.getByTestId('metrics-grid')).toBeInTheDocument();
    expect(screen.getByTestId('batch-notice')).toBeInTheDocument();
    expect(screen.getByTestId('timeline')).toBeInTheDocument();
    expect(screen.getByTestId('batch-queue')).toBeInTheDocument();
    expect(screen.getByTestId('next-banner')).toBeInTheDocument();
  });

  it('passes the four metrics with expected values to the grid', () => {
    render(<InsuranceCycleMetricsSection />);
    const grid = screen.getByTestId('metrics-grid');
    expect(grid).toHaveAttribute('data-count', '4');

    expect(within(grid).getByTestId('metric-volume')).toHaveTextContent(
      'Current Cycle Volume|12|Submissions queued|',
    );
    expect(within(grid).getByTestId('metric-delta')).toHaveTextContent(
      'vs Previous Cycle|18|Apr C2 submissions|33%',
    );
    expect(within(grid).getByTestId('metric-completion')).toHaveTextContent(
      'Cycle Completion|67%|Of expected submissions|',
    );
    expect(within(grid).getByTestId('metric-cost')).toHaveTextContent(
      'Est. Cycle Cost|$284k|Projected insurance cost|',
    );
  });

  it('passes title and message to the batch notice', () => {
    render(<InsuranceCycleMetricsSection />);
    expect(screen.getByTestId('notice-title')).toHaveTextContent('Batch Processing Logic');
    expect(screen.getByTestId('notice-message')).toHaveTextContent(
      /All submissions received between May 1 - May 15 are batched together/,
    );
  });

  it('passes month label and all timeline steps with statuses', () => {
    render(<InsuranceCycleMetricsSection />);
    const timeline = screen.getByTestId('timeline');
    expect(timeline).toHaveAttribute('data-month', 'May 2026');
    expect(timeline).toHaveAttribute('data-steps', '6');

    expect(within(timeline).getByTestId('step-c1-open')).toHaveTextContent('C1 Opens|complete');
    expect(within(timeline).getByTestId('step-mid-cycle')).toHaveTextContent('Mid-Cycle|complete');
    expect(within(timeline).getByTestId('step-today')).toHaveTextContent('Today|current');
    expect(within(timeline).getByTestId('step-cutoff')).toHaveTextContent('C1 Cutoff|warning');
    expect(within(timeline).getByTestId('step-c2-open')).toHaveTextContent('C2 Opens|upcoming');
    expect(within(timeline).getByTestId('step-month-end')).toHaveTextContent('C2 Cutoff|upcoming');
  });

  it('passes employees and processing date to the batch queue', () => {
    render(<InsuranceCycleMetricsSection />);
    const queue = screen.getByTestId('batch-queue');
    expect(queue).toHaveAttribute('data-date', 'May 15, 2026');
    expect(queue).toHaveAttribute('data-count', '5');

    expect(within(queue).getByTestId('emp-1')).toHaveTextContent(
      'Carla Ruiz|Under Clarification|$610',
    );
    expect(within(queue).getByTestId('emp-2')).toHaveTextContent('David Chen|Submitted|$340');
    expect(within(queue).getByTestId('emp-5')).toHaveTextContent('Olivia Nguyen|Submitted|$340');
  });

  it('passes title, date range, and opens-on to the next cycle banner', () => {
    render(<InsuranceCycleMetricsSection />);
    const banner = screen.getByTestId('next-banner');
    expect(banner).toHaveAttribute('data-title', 'Next: Cycle 2 — May 2026');
    expect(banner).toHaveAttribute('data-range', 'May 15 → May 31');
    expect(banner).toHaveAttribute('data-opens', 'May 15, 2026');
  });
});
