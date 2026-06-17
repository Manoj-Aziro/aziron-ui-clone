import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import DependentDonutChart from '../DependentDonutChar';

// Mock heavy children so this suite focuses on DependentDonutChart logic
// (subtitle memo, total reduce, loading + empty/non-empty branches).
vi.mock('../DonutChat', () => ({
  default: ({ data }) => (
    <div data-testid="donut-chart" data-len={data.length} />
  ),
}));

vi.mock('../DependentDonutLegend', () => ({
  default: ({ data, total }) => (
    <div data-testid="donut-legend" data-len={data.length} data-total={total} />
  ),
}));

const sampleData = [
  { name: 'Employee', value: 50, color: '#4f46e5' },
  { name: 'Spouse', value: 30, color: '#10b981' },
  { name: 'Children', value: 20, color: '#f59e0b' },
];

describe('DependentDonutChart', () => {
  it('renders loading skeleton when isLoading is true', () => {
    const { container } = render(
      <DependentDonutChart
        data={[]}
        filterMode="range"
        fromDate="Jan 2026"
        toDate="Mar 2026"
        isLoading
      />,
    );
    // Loading branch: title text is not rendered, but skeletons are.
    expect(screen.queryByText('Dependents by type')).not.toBeInTheDocument();
    expect(screen.queryByTestId('donut-chart')).not.toBeInTheDocument();
    // 4 legend skeleton rows are produced by Array.from({ length: 4 }).
    const rows = container.querySelectorAll('.flex.items-center.gap-2');
    expect(rows.length).toBe(4);
  });

  it('renders chart + legend for range mode with data', () => {
    render(
      <DependentDonutChart
        data={sampleData}
        filterMode="range"
        fromDate="Jan 2026"
        toDate="Mar 2026"
        isLoading={false}
      />,
    );
    expect(screen.getByText('Dependents by type')).toBeInTheDocument();
    // range subtitle uses "fromDate – toDate"
    expect(screen.getByText(/Enrolled only · Jan 2026 – Mar 2026/)).toBeInTheDocument();

    const chart = screen.getByTestId('donut-chart');
    expect(chart).toHaveAttribute('data-len', '3');

    const legend = screen.getByTestId('donut-legend');
    expect(legend).toHaveAttribute('data-len', '3');
    // total = 50 + 30 + 20 = 100
    expect(legend).toHaveAttribute('data-total', '100');
  });

  it('renders batch subtitle with formatted month/year when filterMode is batch', () => {
    render(
      <DependentDonutChart
        data={sampleData}
        filterMode="batch"
        batch={{ label: 'Batch A', batchMonth: '2026-03-15' }}
        fromDate="Jan 2026"
        toDate="Mar 2026"
        isLoading={false}
      />,
    );
    // formatMonthYear('2026-03-15') -> "Mar 2026"
    expect(
      screen.getByText(/Enrolled only · Batch A · Mar 2026/),
    ).toBeInTheDocument();
  });

  it('falls back to range subtitle in batch mode when batch is missing', () => {
    render(
      <DependentDonutChart
        data={sampleData}
        filterMode="batch"
        batch={null}
        fromDate="Jan 2026"
        toDate="Mar 2026"
        isLoading={false}
      />,
    );
    // filterMode is batch but batch is falsy -> range subtitle branch
    expect(screen.getByText(/Enrolled only · Jan 2026 – Mar 2026/)).toBeInTheDocument();
  });

  it('shows empty state with "period" wording when data is empty in range mode', () => {
    render(
      <DependentDonutChart
        data={[]}
        filterMode="range"
        fromDate="Jan 2026"
        toDate="Mar 2026"
        isLoading={false}
      />,
    );
    expect(screen.queryByTestId('donut-legend')).not.toBeInTheDocument();
    expect(
      screen.getByText('No enrolled dependents in this period.'),
    ).toBeInTheDocument();
  });

  it('shows empty state with "batch" wording when data is empty in batch mode', () => {
    render(
      <DependentDonutChart
        data={[]}
        filterMode="batch"
        batch={{ label: 'Batch A', batchMonth: '2026-03-15' }}
        fromDate="Jan 2026"
        toDate="Mar 2026"
        isLoading={false}
      />,
    );
    expect(
      screen.getByText('No enrolled dependents in this batch.'),
    ).toBeInTheDocument();
  });

  it('empty subtitle when batchMonth is falsy (formatMonthYear returns empty string)', () => {
    render(
      <DependentDonutChart
        data={sampleData}
        filterMode="batch"
        batch={{ label: 'Batch X', batchMonth: '' }}
        fromDate="Jan 2026"
        toDate="Mar 2026"
        isLoading={false}
      />,
    );
    // formatMonthYear('') -> '' so subtitle ends with "Batch X · "
    expect(screen.getByText(/Enrolled only · Batch X ·/)).toBeInTheDocument();
  });

  it('returns the raw value as string when batchMonth is an invalid date', () => {
    render(
      <DependentDonutChart
        data={sampleData}
        filterMode="batch"
        batch={{ label: 'Batch Y', batchMonth: 'not-a-date' }}
        fromDate="Jan 2026"
        toDate="Mar 2026"
        isLoading={false}
      />,
    );
    // Number.isNaN(date.getTime()) -> true, returns String(value)
    expect(screen.getByText(/Enrolled only · Batch Y · not-a-date/)).toBeInTheDocument();
  });
});
