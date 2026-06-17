import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (p) => <div data-testid="skeleton" {...p} />,
}));

vi.mock('lucide-react', () => ({
  Building2: () => <span data-testid="building" />,
  TrendingUp: () => <span data-testid="up" />,
  TrendingDown: () => <span data-testid="down" />,
}));

vi.mock('../../common/utils', () => ({
  fmtCurrency: (n) => `₹${n}`,
}));

import { LocationCostTable } from '../LocationCostTable';

const ROWS = [
  { location: 'Bangalore', employees: 100, enrolled: 80, cost: 200000, prev: 150000 },
  { location: 'Chennai', employees: 50, enrolled: 0, cost: 100000, prev: 120000 },
  { location: 'Pune', employees: 0, enrolled: 0, cost: 0, prev: 0 },
];

describe('LocationCostTable', () => {
  it('renders loading skeletons', () => {
    render(<LocationCostTable rows={[]} showWarning={false} isLoading />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it('renders header and rows when populated', () => {
    render(<LocationCostTable rows={ROWS} showWarning={false} isLoading={false} />);
    expect(screen.getByText('Premium by location')).toBeInTheDocument();
    expect(screen.getByText('Bangalore')).toBeInTheDocument();
    expect(screen.getByText('Chennai')).toBeInTheDocument();
  });

  it('shows positive delta with up icon', () => {
    render(<LocationCostTable rows={[ROWS[0]]} showWarning={false} isLoading={false} />);
    // 200000 vs 150000 = +33%
    expect(screen.getByText(/33%/)).toBeInTheDocument();
    expect(screen.getByTestId('up')).toBeInTheDocument();
  });

  it('shows negative delta with down icon', () => {
    render(<LocationCostTable rows={[ROWS[1]]} showWarning={false} isLoading={false} />);
    expect(screen.getByTestId('down')).toBeInTheDocument();
  });

  it('shows dash for delta when prev is zero', () => {
    render(<LocationCostTable rows={[ROWS[2]]} showWarning={false} isLoading={false} />);
    // deltaPct null -> dash, avgPremium null -> dash
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('renders warning banner when showWarning true', () => {
    render(<LocationCostTable rows={ROWS} showWarning isLoading={false} />);
    expect(screen.getByText(/No employees match your filter/)).toBeInTheDocument();
  });

  it('does not render warning when showWarning false', () => {
    render(<LocationCostTable rows={ROWS} showWarning={false} isLoading={false} />);
    expect(screen.queryByText(/No employees match your filter/)).not.toBeInTheDocument();
  });

  it('renders empty body when no rows', () => {
    render(<LocationCostTable rows={[]} showWarning={false} isLoading={false} />);
    expect(screen.getByText('Premium by location')).toBeInTheDocument();
    expect(screen.queryByText('Bangalore')).not.toBeInTheDocument();
  });
});
