import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import SummaryCard from '../SummaryCard';

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.flat().filter(Boolean).join(' '),
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, className }) => (
    <div data-testid="summary-card" className={className}>
      {children}
    </div>
  ),
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

const activeBatch = {
  label: 'Batch 4',
  dateRange: 'Apr 1 – May 18, 2026',
  batchMonth: '2026-04',
  status: 'active',
  totalPremium: 500000,
};

const completedBatch = { ...activeBatch, status: 'completed' };
const upcomingBatch = { ...activeBatch, status: 'upcoming' };

const defaultProps = {
  filterMode: 'batch',
  batch: activeBatch,
  fromDate: '2026-04-01',
  toDate: '2026-05-18',
  rangePremium: 300000,
  perfPct: 72,
  isLoading: false,
};

describe('SummaryCard', () => {
  it('shows skeleton elements when isLoading is true', () => {
    render(<SummaryCard {...defaultProps} isLoading />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
    expect(screen.queryByText('Batch summary')).not.toBeInTheDocument();
  });

  it('shows "Batch summary" label in batch mode', () => {
    render(<SummaryCard {...defaultProps} />);
    expect(screen.getByText('Batch summary')).toBeInTheDocument();
  });

  it('shows "Date range summary" label in date mode', () => {
    render(<SummaryCard {...defaultProps} filterMode="date" batch={null} />);
    expect(screen.getByText('Date range summary')).toBeInTheDocument();
  });

  it('shows batch label in batch mode', () => {
    render(<SummaryCard {...defaultProps} />);
    expect(screen.getByText('Batch 4')).toBeInTheDocument();
  });

  it('shows "Custom date range" heading in date mode', () => {
    render(<SummaryCard {...defaultProps} filterMode="date" batch={null} />);
    expect(screen.getByText('Custom date range')).toBeInTheDocument();
  });

  it('shows batch month-year in batch mode', () => {
    render(<SummaryCard {...defaultProps} />);
    expect(screen.getByText('Apr 2026')).toBeInTheDocument();
  });

  it('shows from–to date range in date mode', () => {
    render(<SummaryCard {...defaultProps} filterMode="date" batch={null} />);
    expect(screen.getByText('2026-04-01 – 2026-05-18')).toBeInTheDocument();
  });

  it('shows "Active" status badge for active batch', () => {
    render(<SummaryCard {...defaultProps} />);
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('shows "Completed" status badge for completed batch', () => {
    render(<SummaryCard {...defaultProps} batch={completedBatch} />);
    expect(screen.getByText('Completed')).toBeInTheDocument();
  });

  it('shows "Upcoming" status badge for non-active/non-completed batch', () => {
    render(<SummaryCard {...defaultProps} batch={upcomingBatch} />);
    expect(screen.getByText('Upcoming')).toBeInTheDocument();
  });

  it('shows "Custom range" badge in date mode', () => {
    render(<SummaryCard {...defaultProps} filterMode="date" batch={null} />);
    expect(screen.getByText('Custom range')).toBeInTheDocument();
  });

  it('renders formatted batch totalPremium in batch mode', () => {
    render(<SummaryCard {...defaultProps} />);
    // fmtCurrency(500000, { exact: true }) → ₹5,00,000
    expect(screen.getByText('₹5,00,000')).toBeInTheDocument();
  });

  it('renders formatted rangePremium in date mode', () => {
    render(<SummaryCard {...defaultProps} filterMode="date" batch={null} rangePremium={300000} />);
    // fmtCurrency(300000, { exact: true }) → ₹3,00,000
    expect(screen.getByText('₹3,00,000')).toBeInTheDocument();
  });

  it('renders enrollment completion percentage', () => {
    render(<SummaryCard {...defaultProps} perfPct={72} />);
    expect(screen.getByText('72% complete')).toBeInTheDocument();
  });

  it('renders "Total premium" label', () => {
    render(<SummaryCard {...defaultProps} />);
    expect(screen.getByText('Total premium')).toBeInTheDocument();
  });
});
