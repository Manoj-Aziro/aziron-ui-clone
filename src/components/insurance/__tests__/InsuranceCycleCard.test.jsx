import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({ Zap: () => <svg data-testid="zap-icon" /> }));

import InsuranceCycleCard from '../InsuranceCycleCard';

const cycle = {
  title: 'Open Enrollment 2026',
  dateRange: 'May 1 – May 15',
  cutoffDate: 'May 15',
  daysToProgram: 1,
  inBatch: 12,
};

describe('InsuranceCycleCard', () => {
  it('renders cycle details and completion percentage', () => {
    render(<InsuranceCycleCard cycle={cycle} completion={{ percentage: 67 }} />);
    expect(screen.getByText('Open Enrollment 2026')).toBeInTheDocument();
    expect(screen.getByText(/May 1 – May 15/)).toBeInTheDocument();
    expect(screen.getByText('May 15')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('67%')).toBeInTheDocument();
    expect(screen.getByText('LIVE')).toBeInTheDocument();
    expect(screen.getByTestId('zap-icon')).toBeInTheDocument();
  });
});
