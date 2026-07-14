import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({
  CheckCircle2: () => <svg data-testid="icon-check" />,
  Circle: () => <svg data-testid="icon-circle" />,
  Play: () => <svg data-testid="icon-play" />,
}));

import CycleTimeline from '../CycleTimeline';

const steps = [
  {
    id: 's1',
    date: 'May 1',
    title: 'Opens',
    primarySub: 'a',
    secondarySub: 'b',
    status: 'complete',
  },
  { id: 's2', date: 'May 7', title: 'Mid', primarySub: 'c', secondarySub: 'd', status: 'current' },
  {
    id: 's3',
    date: 'May 15',
    title: 'Cutoff',
    primarySub: 'e',
    secondarySub: 'f',
    status: 'warning',
  },
  { id: 's4', date: 'May 31', title: 'End', primarySub: 'g', secondarySub: 'h', status: 'unknown' },
];

describe('CycleTimeline', () => {
  it('renders the month label heading and all step titles', () => {
    render(<CycleTimeline monthLabel="May 2026" steps={steps} />);
    expect(screen.getByText(/May 2026 - Processing Timeline/)).toBeInTheDocument();
    expect(screen.getByText('Opens')).toBeInTheDocument();
    expect(screen.getByText('Mid')).toBeInTheDocument();
    expect(screen.getByText('Cutoff')).toBeInTheDocument();
    expect(screen.getByText('End')).toBeInTheDocument();
  });

  it('falls back to upcoming style for unknown statuses', () => {
    render(<CycleTimeline monthLabel="June 2026" steps={steps} />);
    // unknown status renders a Circle dot (upcoming fallback)
    expect(screen.getAllByTestId('icon-circle').length).toBeGreaterThan(0);
  });

  it('handles a single-step timeline', () => {
    render(
      <CycleTimeline
        monthLabel="X"
        steps={[
          {
            id: 'only',
            date: 'd',
            title: 'Only',
            primarySub: 'p',
            secondarySub: 's',
            status: 'complete',
          },
        ]}
      />
    );
    expect(screen.getByText('Only')).toBeInTheDocument();
  });
});
