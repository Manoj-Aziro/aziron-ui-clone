import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import DonutChart from '../DonutChat';

// Mock recharts with tiny deterministic stubs so we can assert what data/props
// the chart receives without depending on real SVG/measurement in jsdom.
vi.mock('recharts', () => {
  const ResponsiveContainer = ({ children }) => (
    <div data-testid="responsive-container">{children}</div>
  );
  const PieChart = ({ children }) => <div data-testid="pie-chart">{children}</div>;
  const Pie = ({ children, data, dataKey, innerRadius, outerRadius }) => (
    <div
      data-testid="pie"
      data-rowcount={Array.isArray(data) ? String(data.length) : ''}
      data-datakey={dataKey ?? ''}
      data-innerradius={String(innerRadius ?? '')}
      data-outerradius={String(outerRadius ?? '')}
    >
      {children}
    </div>
  );
  const Cell = ({ fill }) => <div data-testid="cell" data-fill={fill ?? ''} />;
  return { ResponsiveContainer, PieChart, Pie, Cell };
});

const sampleData = [
  { name: 'Employee', value: 50, color: '#4f46e5' },
  { name: 'Spouse', value: 30, color: '#10b981' },
  { name: 'Children', value: 20, color: '#f59e0b' },
];

describe('DonutChart', () => {
  it('renders the populated chart with the summed total', () => {
    render(<DonutChart data={sampleData} />);
    // total = 50 + 30 + 20 = 100
    expect(screen.getByText('100')).toBeInTheDocument();
    expect(screen.getByText('total dependents')).toBeInTheDocument();
  });

  it('passes the full data array to the Pie when total > 0', () => {
    render(<DonutChart data={sampleData} />);
    const pie = screen.getByTestId('pie');
    expect(pie).toHaveAttribute('data-rowcount', '3');
    expect(pie).toHaveAttribute('data-datakey', 'value');
    expect(pie).toHaveAttribute('data-innerradius', '52');
    expect(pie).toHaveAttribute('data-outerradius', '68');
  });

  it('renders one Cell per data entry with its color', () => {
    render(<DonutChart data={sampleData} />);
    const cells = screen.getAllByTestId('cell');
    expect(cells).toHaveLength(3);
    expect(cells[0]).toHaveAttribute('data-fill', '#4f46e5');
    expect(cells[1]).toHaveAttribute('data-fill', '#10b981');
    expect(cells[2]).toHaveAttribute('data-fill', '#f59e0b');
  });

  it('renders the empty/zero state when the total is 0', () => {
    const zeroData = [
      { name: 'Employee', value: 0, color: '#4f46e5' },
      { name: 'Spouse', value: 0, color: '#10b981' },
    ];
    render(<DonutChart data={zeroData} />);
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('total dependents')).toBeInTheDocument();
  });

  it('uses a single placeholder slice with the muted fill in the empty state', () => {
    render(<DonutChart data={[{ name: 'Employee', value: 0, color: '#4f46e5' }]} />);
    const pie = screen.getByTestId('pie');
    // placeholder data is [{ name: 'empty', value: 1 }]
    expect(pie).toHaveAttribute('data-rowcount', '1');
    const cell = screen.getByTestId('cell');
    expect(cell).toHaveAttribute('data-fill', 'var(--muted)');
  });

  it('treats an empty data array as the zero state', () => {
    render(<DonutChart data={[]} />);
    expect(screen.getByText('0')).toBeInTheDocument();
    // empty state still renders exactly one placeholder cell
    expect(screen.getAllByTestId('cell')).toHaveLength(1);
  });

  it('handles a single populated entry', () => {
    render(<DonutChart data={[{ name: 'Solo', value: 7, color: '#000000' }]} />);
    expect(screen.getByText('7')).toBeInTheDocument();
    const cells = screen.getAllByTestId('cell');
    expect(cells).toHaveLength(1);
    expect(cells[0]).toHaveAttribute('data-fill', '#000000');
  });

  it('applies the fixed 160x160 wrapper size in both states', () => {
    const { container: populated } = render(<DonutChart data={sampleData} />);
    const popWrapper = populated.firstChild;
    expect(popWrapper.style.width).toBe('160px');
    expect(popWrapper.style.height).toBe('160px');

    const { container: empty } = render(<DonutChart data={[]} />);
    const emptyWrapper = empty.firstChild;
    expect(emptyWrapper.style.width).toBe('160px');
    expect(emptyWrapper.style.height).toBe('160px');
  });

  it('renders the responsive container and pie chart wrappers', () => {
    render(<DonutChart data={sampleData} />);
    const responsive = screen.getByTestId('responsive-container');
    expect(within(responsive).getByTestId('pie-chart')).toBeInTheDocument();
  });
});
