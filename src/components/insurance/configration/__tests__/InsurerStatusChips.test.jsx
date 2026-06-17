import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { InsurerStatusChips } from '../InsurerStatusChips';

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.flat().filter(Boolean).join(' '),
}));

vi.mock('lucide-react', () => ({
  CheckCircle2: () => <span data-testid="check-icon" />,
  AlertCircle: () => <span data-testid="alert-icon" />,
}));

describe('InsurerStatusChips', () => {
  const baseData = {
    is_active: true,
    expiry_date: '2099-12-31',
  };

  it('renders "Coverage active" chip when policy is active', () => {
    render(<InsurerStatusChips data={baseData} />);
    expect(screen.getByText('Coverage active')).toBeInTheDocument();
  });

  it('renders "Coverage inactive" chip when policy is not active', () => {
    render(<InsurerStatusChips data={{ ...baseData, is_active: false }} />);
    expect(screen.getByText('Coverage inactive')).toBeInTheDocument();
  });

  it('shows "Valid through {date}" when policy has not expired', () => {
    render(<InsurerStatusChips data={{ ...baseData, expiry_date: '2099-12-31' }} />);
    expect(screen.getByText(/Valid through 31 Dec 2099/)).toBeInTheDocument();
  });

  it('shows "Expired {date}" when policy has expired', () => {
    render(<InsurerStatusChips data={{ ...baseData, expiry_date: '2000-01-01' }} />);
    expect(screen.getByText(/Expired 1 Jan 2000/)).toBeInTheDocument();
  });

  it('renders two chips in total', () => {
    const { container } = render(<InsurerStatusChips data={baseData} />);
    // The wrapper div contains 2 chip spans (coverage status + expiry status)
    const chips = container.querySelectorAll('div.flex-wrap > span');
    expect(chips).toHaveLength(2);
    expect(screen.getByText(/Coverage (active|inactive)/)).toBeInTheDocument();
    expect(screen.getByText(/Valid through|Expired/)).toBeInTheDocument();
  });
});
