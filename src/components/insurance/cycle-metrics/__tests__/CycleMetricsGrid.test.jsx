import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../CycleMetricCard', () => ({
  default: ({ label, value }) => (
    <div data-testid="metric-card">
      {label}:{value}
    </div>
  ),
}));

import CycleMetricsGrid from '../CycleMetricsGrid';

function Icon() {
  return <svg />;
}

describe('CycleMetricsGrid', () => {
  it('renders a card for each metric', () => {
    const metrics = [
      { id: 'a', icon: Icon, label: 'A', value: '1', subtitle: 's' },
      { id: 'b', icon: Icon, label: 'B', value: '2', subtitle: 's', trend: '5%' },
    ];
    render(<CycleMetricsGrid metrics={metrics} />);
    expect(screen.getAllByTestId('metric-card')).toHaveLength(2);
    expect(screen.getByText('CYCLE METRICS')).toBeInTheDocument();
  });

  it('renders no cards for an empty metrics list', () => {
    render(<CycleMetricsGrid metrics={[]} />);
    expect(screen.queryAllByTestId('metric-card')).toHaveLength(0);
  });
});
