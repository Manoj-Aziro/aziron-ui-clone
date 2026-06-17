import { render, screen, within } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ReportMetricCards } from '../ReportMetricCards';

describe('ReportMetricCards', () => {
  it('renders a single card with grid-template-columns repeat(1, 1fr)', () => {
    const { container } = render(
      <ReportMetricCards items={[{ label: 'Total', value: '100' }]} />
    );
    const grid = container.querySelector('div.grid');
    expect(grid).toBeInTheDocument();
    expect(grid).toHaveStyle({ gridTemplateColumns: 'repeat(1, 1fr)' });
    expect(screen.getByText('Total')).toBeInTheDocument();
    expect(screen.getByText('100')).toBeInTheDocument();
  });

  it('renders two cards with grid-template-columns repeat(2, 1fr)', () => {
    const { container } = render(
      <ReportMetricCards
        items={[
          { label: 'A', value: '1' },
          { label: 'B', value: '2' },
        ]}
      />
    );
    const grid = container.querySelector('div.grid');
    expect(grid).toHaveStyle({ gridTemplateColumns: 'repeat(2, 1fr)' });
    expect(grid.children).toHaveLength(2);
  });

  it('renders three cards with grid-template-columns repeat(3, 1fr)', () => {
    const { container } = render(
      <ReportMetricCards
        items={[
          { label: 'A', value: '1' },
          { label: 'B', value: '2' },
          { label: 'C', value: '3' },
        ]}
      />
    );
    const grid = container.querySelector('div.grid');
    expect(grid).toHaveStyle({ gridTemplateColumns: 'repeat(3, 1fr)' });
    expect(grid.children).toHaveLength(3);
  });

  it('renders four+ cards with auto-fit minmax(240px, 1fr)', () => {
    const { container } = render(
      <ReportMetricCards
        items={[
          { label: 'A', value: '1' },
          { label: 'B', value: '2' },
          { label: 'C', value: '3' },
          { label: 'D', value: '4' },
        ]}
      />
    );
    const grid = container.querySelector('div.grid');
    expect(grid).toHaveStyle({
      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    });
    expect(grid.children).toHaveLength(4);
  });

  it('renders empty grid when items is an empty array', () => {
    const { container } = render(<ReportMetricCards items={[]} />);
    const grid = container.querySelector('div.grid');
    expect(grid).toBeInTheDocument();
    expect(grid.children).toHaveLength(0);
  });

  it('renders helperText when provided', () => {
    render(
      <ReportMetricCards
        items={[{ label: 'Revenue', value: '$5,000', helperText: 'vs last month' }]}
      />
    );
    expect(screen.getByText('vs last month')).toBeInTheDocument();
  });

  it('does not render a helper paragraph when helperText is absent', () => {
    const { container } = render(
      <ReportMetricCards items={[{ label: 'Revenue', value: '$5,000' }]} />
    );
    const card = container.querySelector('div.grid > div');
    // card has label + value paragraphs, but no helper paragraph
    const paragraphs = within(card).getAllByText(/Revenue|\$5,000/);
    expect(paragraphs).toHaveLength(2);
    expect(card.querySelectorAll('p')).toHaveLength(2);
  });

  it('renders ReactNode values (not only strings)', () => {
    render(
      <ReportMetricCards
        items={[{ label: 'Custom', value: <span data-testid="node-value">42</span> }]}
      />
    );
    expect(screen.getByTestId('node-value')).toHaveTextContent('42');
  });

  it('applies expected card styling classes', () => {
    const { container } = render(
      <ReportMetricCards items={[{ label: 'L', value: 'V' }]} />
    );
    const card = container.querySelector('div.grid > div');
    expect(card).toHaveClass('rounded-lg', 'border', 'bg-card', 'p-6');
  });
});
