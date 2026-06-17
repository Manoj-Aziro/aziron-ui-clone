import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div data-testid="rc">{children}</div>,
  PieChart: ({ children }) => <div data-testid="pie-chart">{children}</div>,
  Pie: ({ children }) => <div data-testid="pie">{children}</div>,
  Cell: () => <div data-testid="cell" />,
}));

import DonutChart from '../DonutChat';

describe('DonutChart', () => {
  it('renders empty state when total is zero', () => {
    render(<DonutChart data={[{ name: 'Spouse', value: 0, color: '#1' }]} />);
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('total dependents')).toBeInTheDocument();
  });

  it('renders the populated donut with the total in the center', () => {
    render(
      <DonutChart
        data={[
          { name: 'Spouse', value: 3, color: '#1' },
          { name: 'Children', value: 5, color: '#2' },
        ]}
      />
    );
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(screen.getAllByTestId('cell').length).toBe(2);
  });
});
