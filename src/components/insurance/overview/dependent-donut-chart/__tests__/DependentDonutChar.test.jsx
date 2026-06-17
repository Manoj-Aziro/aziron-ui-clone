import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (p) => <div data-testid="skeleton" className={p.className} />,
}));

vi.mock('../DependentDonutLegend', () => ({
  default: ({ total }) => <div data-testid="legend">total:{total}</div>,
}));

vi.mock('../DonutChat', () => ({
  default: ({ data }) => <div data-testid="donut">{data.length}</div>,
}));

import DependentDonutChart from '../DependentDonutChar';

const data = [
  { name: 'Spouse', value: 3, color: '#1' },
  { name: 'Children', value: 2, color: '#2' },
];

describe('DependentDonutChart', () => {
  it('renders loading skeletons', () => {
    render(<DependentDonutChart data={data} filterMode="batch" isLoading />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it('renders batch subtitle and legend when data has values', () => {
    render(
      <DependentDonutChart
        data={data}
        filterMode="batch"
        batch={{ label: 'Batch 1', batchMonth: '2026-06-01' }}
      />
    );
    expect(screen.getByText('Dependents by type')).toBeInTheDocument();
    expect(screen.getByText(/Batch 1/)).toBeInTheDocument();
    expect(screen.getByTestId('legend')).toHaveTextContent('total:5');
    expect(screen.getByTestId('donut')).toBeInTheDocument();
  });

  it('renders range subtitle when not batch mode', () => {
    render(
      <DependentDonutChart
        data={data}
        filterMode="range"
        fromDate="2026-04-01"
        toDate="2026-04-30"
      />
    );
    expect(screen.getByText(/2026-04-01 – 2026-04-30/)).toBeInTheDocument();
  });

  it('renders empty message when data list is empty', () => {
    render(<DependentDonutChart data={[]} filterMode="batch" />);
    expect(screen.getByText(/No enrolled dependents in this batch/)).toBeInTheDocument();
  });

  it('renders period empty message in range mode', () => {
    render(<DependentDonutChart data={[]} filterMode="range" />);
    expect(screen.getByText(/No enrolled dependents in this period/)).toBeInTheDocument();
  });

  it('handles an invalid batchMonth gracefully', () => {
    render(
      <DependentDonutChart
        data={data}
        filterMode="batch"
        batch={{ label: 'Batch 2', batchMonth: 'bad-date' }}
      />
    );
    expect(screen.getByText(/Batch 2/)).toBeInTheDocument();
  });
});
