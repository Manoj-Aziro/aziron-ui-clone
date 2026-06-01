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
    expiryDate: '2099-12-31',
    tpaName: 'Star Health',
  };

  it('always renders the "Policy in force" chip', () => {
    render(<InsurerStatusChips data={baseData} />);
    expect(screen.getByText('Policy in force')).toBeInTheDocument();
  });

  it('shows "Renews {date}" when policy has not expired', () => {
    render(<InsurerStatusChips data={{ ...baseData, expiryDate: '2099-06-01' }} />);
    expect(screen.getByText(/Renews/)).toBeInTheDocument();
  });

  it('shows "Expired {date}" when policy has expired', () => {
    render(<InsurerStatusChips data={{ ...baseData, expiryDate: '2000-01-01' }} />);
    expect(screen.getByText(/Expired/)).toBeInTheDocument();
  });

  it('shows TPA name when tpaName is provided', () => {
    render(<InsurerStatusChips data={baseData} />);
    expect(screen.getByText('TPA: Star Health')).toBeInTheDocument();
  });

  it('shows "No TPA on file" when tpaName is absent', () => {
    render(<InsurerStatusChips data={{ ...baseData, tpaName: '' }} />);
    expect(screen.getByText('No TPA on file')).toBeInTheDocument();
  });

  it('renders three chips in total', () => {
    const { container } = render(<InsurerStatusChips data={baseData} />);
    // The wrapper div contains 3 chip spans
    const chips = container.querySelectorAll('div.flex-wrap > span');
    expect(chips).toHaveLength(3);
    expect(screen.getByText('Policy in force')).toBeInTheDocument();
    expect(screen.getByText(/Renews|Expired/)).toBeInTheDocument();
    expect(screen.getByText(/TPA:|No TPA/)).toBeInTheDocument();
  });
});
