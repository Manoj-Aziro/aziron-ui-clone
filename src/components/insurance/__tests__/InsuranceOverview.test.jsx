import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../InsuranceCycleCard', () => ({
  default: (p) => (
    <div data-testid="cycle-card">
      {p.cycle?.title} · {p.completion?.percentage}
    </div>
  ),
}));

vi.mock('../InsuranceCycleMetricsSection', () => ({
  default: () => <div data-testid="metrics-section" />,
}));

import InsuranceOverview from '../InsuranceOverview';

describe('InsuranceOverview', () => {
  it('renders the cycle card with mock data and the metrics section', () => {
    render(<InsuranceOverview />);
    expect(screen.getByTestId('cycle-card')).toHaveTextContent('Cycle 1 — May 2026');
    expect(screen.getByTestId('cycle-card')).toHaveTextContent('67');
    expect(screen.getByTestId('metrics-section')).toBeInTheDocument();
  });
});
