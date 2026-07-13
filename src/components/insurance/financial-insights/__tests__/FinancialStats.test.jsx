import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { FinancialStats } from '../FinancialStats';

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    DollarSign: () => <span data-testid="dollar-icon" />,
    Users: () => <span data-testid="users-icon" />,
    BarChart2: () => <span data-testid="barchart-icon" />,
  };
});

const defaultProps = {
  totalPremium: 500000,
  avgCostPerEmp: 10000,
  utilizationPct: 75,
  totalEnrolled: 50,
  totalEmployees: 67,
  isLoading: false,
};

describe('FinancialStats', () => {
  it('renders three skeleton cards when isLoading is true', () => {
    render(<FinancialStats {...defaultProps} isLoading />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText('Total Premium')).not.toBeInTheDocument();
  });

  it('renders "Total Premium" stat card', () => {
    render(<FinancialStats {...defaultProps} />);
    expect(screen.getByText('Total Premium')).toBeInTheDocument();
  });

  it('renders the formatted total premium value', () => {
    render(<FinancialStats {...defaultProps} />);
    // fmtCurrency(500000, { exact: true }) = ₹5,00,000 (en-IN grouping)
    expect(screen.getByText('₹5,00,000')).toBeInTheDocument();
  });

  it('renders "Average premium per enrolled employee" stat card', () => {
    render(<FinancialStats {...defaultProps} />);
    expect(screen.getByText(/average premium per enrolled employee/i)).toBeInTheDocument();
  });

  it('renders "Enrollment rate" stat card', () => {
    render(<FinancialStats {...defaultProps} />);
    expect(screen.getByText('Enrollment rate')).toBeInTheDocument();
  });

  it('renders the utilization percentage', () => {
    render(<FinancialStats {...defaultProps} />);
    expect(screen.getByText('75%')).toBeInTheDocument();
  });

  it('renders enrolled-of-total employee count', () => {
    render(<FinancialStats {...defaultProps} />);
    expect(screen.getAllByText('50 of 67 employees enrolled').length).toBeGreaterThanOrEqual(1);
  });

  it('renders all three icons', () => {
    render(<FinancialStats {...defaultProps} />);
    expect(screen.getByTestId('dollar-icon')).toBeInTheDocument();
    expect(screen.getByTestId('users-icon')).toBeInTheDocument();
    expect(screen.getByTestId('barchart-icon')).toBeInTheDocument();
  });
});
