import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({
  CheckCircle2: () => <svg />,
  User: () => <svg />,
  Workflow: () => <svg />,
  Wrench: () => <svg />,
}));

vi.mock('../cycle-metrics/CycleBatchNotice', () => ({
  default: ({ title }) => <div data-testid="batch-notice">{title}</div>,
}));
vi.mock('../cycle-metrics/CycleMetricsGrid', () => ({
  default: ({ metrics }) => <div data-testid="metrics-grid">{metrics.length}</div>,
}));
vi.mock('../cycle-metrics/CycleTimeline', () => ({
  default: ({ monthLabel, steps }) => (
    <div data-testid="timeline">
      {monthLabel}:{steps.length}
    </div>
  ),
}));
vi.mock('../cycle-metrics/CurrentBatchQueue', () => ({
  default: ({ employees }) => <div data-testid="batch-queue">{employees.length}</div>,
}));
vi.mock('../cycle-metrics/NextCycleBanner', () => ({
  default: ({ title }) => <div data-testid="next-banner">{title}</div>,
}));

import InsuranceCycleMetricsSection from '../InsuranceCycleMetricsSection';

describe('InsuranceCycleMetricsSection', () => {
  it('renders all subsections with their static data', () => {
    render(<InsuranceCycleMetricsSection />);
    expect(screen.getByTestId('metrics-grid')).toHaveTextContent('4');
    expect(screen.getByTestId('batch-notice')).toHaveTextContent('Batch Processing Logic');
    expect(screen.getByTestId('timeline')).toHaveTextContent('May 2026:6');
    expect(screen.getByTestId('batch-queue')).toHaveTextContent('5');
    expect(screen.getByTestId('next-banner')).toHaveTextContent('Next: Cycle 2');
  });
});
