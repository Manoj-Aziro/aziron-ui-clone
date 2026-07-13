import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ReportMetricCards } from '../ReportMetricCards';

describe('ReportMetricCards', () => {
  it('renders a single metric card (1-column grid branch)', () => {
    render(<ReportMetricCards items={[{ label: 'Total', value: 5 }]} />);
    expect(screen.getByText('Total')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('renders two cards (2-column grid branch)', () => {
    render(
      <ReportMetricCards
        items={[
          { label: 'A', value: 1 },
          { label: 'B', value: 2 },
        ]}
      />
    );
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();
  });

  it('renders three cards (3-column grid branch)', () => {
    render(
      <ReportMetricCards
        items={[
          { label: 'A', value: 1 },
          { label: 'B', value: 2 },
          { label: 'C', value: 3 },
        ]}
      />
    );
    expect(screen.getByText('C')).toBeInTheDocument();
  });

  it('renders four+ cards (auto-fit branch) and helper text', () => {
    render(
      <ReportMetricCards
        items={[
          { label: 'A', value: 1, helperText: 'helper-a' },
          { label: 'B', value: 2 },
          { label: 'C', value: 3 },
          { label: 'D', value: 4 },
        ]}
      />
    );
    expect(screen.getByText('helper-a')).toBeInTheDocument();
    expect(screen.getByText('D')).toBeInTheDocument();
  });

  it('renders nothing for an empty list without throwing', () => {
    const { container } = render(<ReportMetricCards items={[]} />);
    expect(container.querySelector('.grid')).toBeInTheDocument();
  });
});
