import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { LocationCostTable } from '../LocationCostTable';

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    Building2: (props) => <svg data-testid="icon-building" {...props} />,
    TrendingUp: (props) => <svg data-testid="icon-up" {...props} />,
    TrendingDown: (props) => <svg data-testid="icon-down" {...props} />,
  };
});

const HEADERS = [
  'Location',
  'Employees',
  'Enrolled',
  'Enrollment rate',
  'Premium',
  'Change vs prior period',
  'Avg premium per enrolled',
];

describe('LocationCostTable', () => {
  it('renders skeleton state when isLoading is true and hides real header copy', () => {
    render(<LocationCostTable rows={[]} isLoading />);

    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
    // 5 rows x (1 location + 6 cells) = 35 cell skeletons + 2 header skeletons = 37
    expect(screen.getAllByTestId('skeleton').length).toBe(37);
    // The descriptive header text is only in the non-loading branch.
    expect(screen.queryByText('Premium by location')).not.toBeInTheDocument();
    // Column headers are still rendered in the loading branch.
    HEADERS.forEach((h) => expect(screen.getByText(h)).toBeInTheDocument());
  });

  it('renders heading, subtitle and column headers when not loading', () => {
    render(<LocationCostTable rows={[]} />);

    expect(screen.getByText('Premium by location')).toBeInTheDocument();
    expect(screen.getByText('Headcount, enrollment, and premium')).toBeInTheDocument();
    HEADERS.forEach((h) => expect(screen.getByText(h)).toBeInTheDocument());
    expect(screen.queryByTestId('skeleton')).not.toBeInTheDocument();
  });

  it('shows the filter warning when showWarning is true', () => {
    render(<LocationCostTable rows={[]} showWarning />);
    expect(
      screen.getByText('No employees match your filter. Showing company-wide baseline data.')
    ).toBeInTheDocument();
  });

  it('hides the filter warning when showWarning is false', () => {
    render(<LocationCostTable rows={[]} showWarning={false} />);
    expect(
      screen.queryByText('No employees match your filter. Showing company-wide baseline data.')
    ).not.toBeInTheDocument();
  });

  it('renders a row with a positive delta (TrendingUp + "+" prefix)', () => {
    const rows = [
      { location: 'Bangalore', employees: 100, enrolled: 80, cost: 120000, prev: 100000 },
    ];
    render(<LocationCostTable rows={rows} />);

    const row = screen.getByText('Bangalore').closest('tr');
    expect(row).toBeTruthy();
    const cell = within(row);

    // delta = 20000, deltaPct = round(20000/100000*100) = 20 -> positive branch
    expect(cell.getByTestId('icon-up')).toBeInTheDocument();
    expect(cell.queryByTestId('icon-down')).not.toBeInTheDocument();
    expect(within(row).getByText(/\+/)).toBeInTheDocument();
    expect(within(row).getByText(/20%/)).toBeInTheDocument();

    // enrollmentRate = round(80/100*100) = 80
    expect(cell.getByText('80%')).toBeInTheDocument();
    expect(cell.getByText('100')).toBeInTheDocument(); // employees
    expect(cell.getByText('80')).toBeInTheDocument(); // enrolled

    // cost 120000 -> ₹1.20L ; avgPremium = round(120000/80) = 1500 -> ₹2k? round(1500/1000)=2 -> ₹2k
    expect(cell.getByText('₹1.20L')).toBeInTheDocument();
    expect(cell.getByText('₹2k')).toBeInTheDocument();
  });

  it('renders a row with a negative delta (TrendingDown, no "+" prefix)', () => {
    const rows = [
      { location: 'Chennai', employees: 50, enrolled: 25, cost: 80000, prev: 100000 },
    ];
    render(<LocationCostTable rows={rows} />);

    const row = screen.getByText('Chennai').closest('tr');
    const cell = within(row);

    // delta = -20000, deltaPct = round(-20000/100000*100) = -20 -> negative branch
    expect(cell.getByTestId('icon-down')).toBeInTheDocument();
    expect(cell.queryByTestId('icon-up')).not.toBeInTheDocument();
    expect(within(row).getByText(/-20%/)).toBeInTheDocument();

    // enrollmentRate = round(25/50*100) = 50
    expect(cell.getByText('50%')).toBeInTheDocument();
  });

  it('renders a row with prev = 0 so deltaPct is null (shows em dash for change)', () => {
    const rows = [
      { location: 'Pune', employees: 10, enrolled: 5, cost: 50000, prev: 0 },
    ];
    render(<LocationCostTable rows={rows} />);

    const row = screen.getByText('Pune').closest('tr');
    const cell = within(row);

    // deltaPct null -> trend icons absent, change cell shows em dash.
    expect(cell.queryByTestId('icon-up')).not.toBeInTheDocument();
    expect(cell.queryByTestId('icon-down')).not.toBeInTheDocument();
    expect(cell.getAllByText('—').length).toBeGreaterThanOrEqual(1);
  });

  it('handles employees = 0 (enrollmentRate 0) and enrolled = 0 (avgPremium null -> em dash)', () => {
    const rows = [
      { location: 'Remote', employees: 0, enrolled: 0, cost: 0, prev: 0 },
    ];
    render(<LocationCostTable rows={rows} />);

    const row = screen.getByText('Remote').closest('tr');
    const cell = within(row);

    // enrollmentRate branch: d.employees falsy -> 0
    expect(cell.getByText('0%')).toBeInTheDocument();
    // avgPremium branch: d.enrolled falsy -> null -> em dash (plus deltaPct null em dash)
    expect(cell.getAllByText('—').length).toBe(2);
    // cost 0 -> ₹0
    expect(cell.getByText('₹0')).toBeInTheDocument();
  });

  it('renders multiple rows, one per location', () => {
    const rows = [
      { location: 'Bangalore', employees: 100, enrolled: 80, cost: 120000, prev: 100000 },
      { location: 'Chennai', employees: 50, enrolled: 25, cost: 80000, prev: 100000 },
      { location: 'Pune', employees: 10, enrolled: 5, cost: 50000, prev: 0 },
    ];
    render(<LocationCostTable rows={rows} />);

    expect(screen.getByText('Bangalore')).toBeInTheDocument();
    expect(screen.getByText('Chennai')).toBeInTheDocument();
    expect(screen.getByText('Pune')).toBeInTheDocument();
    // one Building2 icon per data row
    expect(screen.getAllByTestId('icon-building').length).toBe(3);
  });
});
