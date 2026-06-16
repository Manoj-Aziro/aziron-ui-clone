import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import CycleMetricCard from '../CycleMetricCard';

function Icon() {
  return <svg data-testid="metric-icon" />;
}

describe('CycleMetricCard', () => {
  it('renders label, value and subtitle', () => {
    render(
      <CycleMetricCard icon={Icon} label="Volume" value="12" subtitle="queued" />
    );
    expect(screen.getByText('Volume')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('queued')).toBeInTheDocument();
    expect(screen.getByTestId('metric-icon')).toBeInTheDocument();
  });

  it('renders the trend when provided', () => {
    render(
      <CycleMetricCard icon={Icon} label="Delta" value="18" subtitle="prev" trend="33%" />
    );
    expect(screen.getByText('33%')).toBeInTheDocument();
  });

  it('omits the trend when not provided', () => {
    render(<CycleMetricCard icon={Icon} label="X" value="1" subtitle="s" />);
    expect(screen.queryByText('33%')).not.toBeInTheDocument();
  });
});
