import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import InsuranceCycleCard from '../InsuranceCycleCard';

// Stub the lucide-react icon to a tiny element so we can assert it renders.
vi.mock('lucide-react', () => ({
  Zap: (props) => <svg data-testid="zap-icon" {...props} />,
}));

const baseCycle = {
  title: 'Q3 2026 Renewal',
  dateRange: 'Jul 1 - Sep 30',
  cutoffDate: 'Sep 15',
  daysToProgram: 12,
  inBatch: 340,
};

describe('InsuranceCycleCard', () => {
  it('renders the static header content and LIVE badge', () => {
    render(<InsuranceCycleCard cycle={baseCycle} completion={{ percentage: 75 }} />);

    expect(screen.getByText('Current Active Cycle')).toBeInTheDocument();
    expect(screen.getByText('LIVE')).toBeInTheDocument();
    expect(screen.getByTestId('zap-icon')).toBeInTheDocument();
  });

  it('renders cycle title, date range and cutoff date', () => {
    render(<InsuranceCycleCard cycle={baseCycle} completion={{ percentage: 75 }} />);

    expect(screen.getByText('Q3 2026 Renewal')).toBeInTheDocument();
    // dateRange + cutoff date are rendered around static text.
    expect(
      screen.getByText(/Jul 1 - Sep 30 · Processing begins on cutoff:/),
    ).toBeInTheDocument();
    expect(screen.getByText('Sep 15')).toBeInTheDocument();
  });

  it('renders the stats values with their labels', () => {
    render(<InsuranceCycleCard cycle={baseCycle} completion={{ percentage: 75 }} />);

    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('day to cutoff')).toBeInTheDocument();
    expect(screen.getByText('340')).toBeInTheDocument();
    expect(screen.getByText('in this batch')).toBeInTheDocument();
  });

  it('renders the completion percentage and sets the progress bar width', () => {
    const { container } = render(
      <InsuranceCycleCard cycle={baseCycle} completion={{ percentage: 75 }} />,
    );

    expect(screen.getByText('Cycle completion')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();

    const bar = container.querySelector('div[style]');
    expect(bar).not.toBeNull();
    expect(bar).toHaveStyle({ width: '75%' });
  });

  it('handles a zero percentage completion edge case', () => {
    const { container } = render(
      <InsuranceCycleCard cycle={baseCycle} completion={{ percentage: 0 }} />,
    );

    expect(screen.getByText('0%')).toBeInTheDocument();
    const bar = container.querySelector('div[style]');
    expect(bar).toHaveStyle({ width: '0%' });
  });

  it('handles a 100 percent completion edge case', () => {
    const { container } = render(
      <InsuranceCycleCard cycle={baseCycle} completion={{ percentage: 100 }} />,
    );

    expect(screen.getByText('100%')).toBeInTheDocument();
    const bar = container.querySelector('div[style]');
    expect(bar).toHaveStyle({ width: '100%' });
  });
});
