import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import DependentDonutLegend from '../DependentDonutLegend';

const sampleData = [
  { name: 'Employee', value: 50, color: '#4f46e5' },
  { name: 'Spouse', value: 30, color: '#10b981' },
  { name: 'Children', value: 20, color: '#f59e0b' },
];

describe('DependentDonutLegend', () => {
  it('returns null when data array is empty', () => {
    const { container } = render(<DependentDonutLegend data={[]} total={0} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders a row for each data item', () => {
    render(<DependentDonutLegend data={sampleData} total={100} />);
    expect(screen.getByText('Employee')).toBeInTheDocument();
    expect(screen.getByText('Spouse')).toBeInTheDocument();
    expect(screen.getByText('Children')).toBeInTheDocument();
  });

  it('renders the value for each item', () => {
    render(<DependentDonutLegend data={sampleData} total={100} />);
    expect(screen.getByText('50')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.getByText('20')).toBeInTheDocument();
  });

  it('renders a colored dot for each item', () => {
    const { container } = render(<DependentDonutLegend data={sampleData} total={100} />);
    // jsdom serializes backgroundColor as background-color in the style attribute
    const dots = container.querySelectorAll('span[style*="background-color"]');
    expect(dots.length).toBe(sampleData.length);
  });

  it('renders all items with correct color styles', () => {
    const { container } = render(<DependentDonutLegend data={sampleData} total={100} />);
    const dots = container.querySelectorAll('span[style*="background-color"]');
    expect(dots[0]).toBeInTheDocument();
    // jsdom converts hex #4f46e5 → rgb(79, 70, 229)
    expect(dots[0].style.backgroundColor).toBe('rgb(79, 70, 229)');
  });

  it('sets progress bar width proportional to total', () => {
    const { container } = render(<DependentDonutLegend data={sampleData} total={100} />);
    const bars = container.querySelectorAll('div[style*="width"]');
    // Employee = 50/100 = 50%, first bar
    expect(bars[0].style.width).toBe('50%');
  });

  it('handles a single data item without crashing', () => {
    const single = [{ name: 'Employee', value: 10, color: '#000' }];
    render(<DependentDonutLegend data={single} total={10} />);
    expect(screen.getByText('Employee')).toBeInTheDocument();
  });

  it('renders zero-width bars when total is 0', () => {
    const zeroData = [
      { name: 'Employee', value: 0, color: '#4f46e5' },
      { name: 'Spouse', value: 0, color: '#10b981' },
    ];
    const { container } = render(<DependentDonutLegend data={zeroData} total={0} />);
    const bars = container.querySelectorAll('div[style*="width"]');
    expect(bars[0].style.width).toBe('0%');
    expect(bars[1].style.width).toBe('0%');
  });
});
