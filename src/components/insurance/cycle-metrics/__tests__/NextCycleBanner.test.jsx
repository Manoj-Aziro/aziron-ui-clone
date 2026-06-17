import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({ ArrowRight: () => <svg data-testid="arrow-icon" /> }));

import NextCycleBanner from '../NextCycleBanner';

describe('NextCycleBanner', () => {
  it('renders title, date range and opens-on info', () => {
    render(
      <NextCycleBanner
        title="Next: Cycle 2"
        dateRange="May 15 → May 31"
        opensOn="May 15, 2026"
      />
    );
    expect(screen.getByText('Next: Cycle 2')).toBeInTheDocument();
    expect(screen.getByText(/May 15 → May 31/)).toBeInTheDocument();
    expect(screen.getByText(/Opens May 15, 2026/)).toBeInTheDocument();
    expect(screen.getByText('Upcoming')).toBeInTheDocument();
    expect(screen.getByTestId('arrow-icon')).toBeInTheDocument();
  });
});
