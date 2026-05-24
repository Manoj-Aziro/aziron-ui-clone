import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DependentCostTable } from '../DependentCostTable';

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

const sampleRows = [
  { key: 'employee', type: 'Employee (Self)', count: 10, premium: 50000 },
  { key: 'spouse', type: 'Spouse', count: 5, premium: 25000 },
  { key: 'father', type: 'Father', count: 2, premium: 10000 },
  { key: 'mother', type: 'Mother', count: 1, premium: 0 },
  { key: 'children', type: 'Children', count: 0, premium: 0 },
];

const sampleTotals = { type: 'Total', key: 'total', count: 18, premium: 85000 };

describe('DependentCostTable', () => {
  it('shows skeleton rows when isLoading is true', () => {
    render(
      <DependentCostTable
        rows={[]}
        totals={{ type: 'Total', count: 0, premium: 0 }}
        subtitle="Batch 4"
        isLoading
      />
    );
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
    expect(screen.queryByText('Premium by dependent type')).not.toBeInTheDocument();
  });

  it('renders the section heading when not loading', () => {
    render(
      <DependentCostTable rows={sampleRows} totals={sampleTotals} subtitle="Batch 4" />
    );
    expect(screen.getByText('Premium by dependent type')).toBeInTheDocument();
  });

  it('renders the subtitle', () => {
    render(
      <DependentCostTable rows={sampleRows} totals={sampleTotals} subtitle="Batch 4" />
    );
    expect(screen.getByText(/Batch 4/)).toBeInTheDocument();
  });

  it('renders column headers: Dependent type, Count, Premium', () => {
    render(
      <DependentCostTable rows={sampleRows} totals={sampleTotals} subtitle="Batch 4" />
    );
    expect(screen.getByText('Dependent type')).toBeInTheDocument();
    expect(screen.getByText('Count')).toBeInTheDocument();
    expect(screen.getByText('Premium')).toBeInTheDocument();
  });

  it('renders a row for each dependent type', () => {
    render(
      <DependentCostTable rows={sampleRows} totals={sampleTotals} subtitle="Batch 4" />
    );
    expect(screen.getByText('Employee (Self)')).toBeInTheDocument();
    expect(screen.getByText('Spouse')).toBeInTheDocument();
    expect(screen.getByText('Father')).toBeInTheDocument();
    expect(screen.getByText('Mother')).toBeInTheDocument();
    expect(screen.getByText('Children')).toBeInTheDocument();
  });

  it('shows "—" for rows with zero premium', () => {
    render(
      <DependentCostTable rows={sampleRows} totals={sampleTotals} subtitle="Batch 4" />
    );
    // Mother and Children have premium=0, expect at least one "—"
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(1);
  });

  it('renders the totals row with type label', () => {
    render(
      <DependentCostTable rows={sampleRows} totals={sampleTotals} subtitle="Batch 4" />
    );
    expect(screen.getByText('Total')).toBeInTheDocument();
  });

  it('renders the total count', () => {
    render(
      <DependentCostTable rows={sampleRows} totals={sampleTotals} subtitle="Batch 4" />
    );
    expect(screen.getByText('18')).toBeInTheDocument();
  });
});
