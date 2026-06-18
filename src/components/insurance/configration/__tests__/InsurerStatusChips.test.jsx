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
  // The component reads snake_case keys (data.expiry_date, data.is_active),
  // matching the shape passed by its real caller (InsurerSection.jsx).
  const baseData = {
    expiry_date: '2099-12-31',
    is_active: true,
  };

  it('shows "Coverage active" when the policy is active', () => {
    render(<InsurerStatusChips data={baseData} />);
    expect(screen.getByText('Coverage active')).toBeInTheDocument();
  });

  it('shows "Coverage inactive" when the policy is not active', () => {
    render(<InsurerStatusChips data={{ ...baseData, is_active: false }} />);
    expect(screen.getByText('Coverage inactive')).toBeInTheDocument();
  });

  it('shows "Valid through {date}" when the policy has not expired', () => {
    render(<InsurerStatusChips data={{ ...baseData, expiry_date: '2099-06-01' }} />);
    expect(screen.getByText(/Valid through/)).toBeInTheDocument();
  });

  it('shows "Expired {date}" when the policy has expired', () => {
    render(<InsurerStatusChips data={{ ...baseData, expiry_date: '2000-01-01' }} />);
    expect(screen.getByText(/Expired/)).toBeInTheDocument();
  });

  it('renders two chips in total', () => {
    const { container } = render(<InsurerStatusChips data={baseData} />);
    // The wrapper div contains 2 chip spans (coverage status + expiry status).
    const chips = container.querySelectorAll('div.flex-wrap > span');
    expect(chips).toHaveLength(2);
    expect(screen.getByText(/Coverage (active|inactive)/)).toBeInTheDocument();
    expect(screen.getByText(/Valid through|Expired/)).toBeInTheDocument();
  });
});
