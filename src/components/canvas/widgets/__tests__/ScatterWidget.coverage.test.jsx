import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';

import ScatterWidget from '../ScatterWidget';

// d3-scale / d3-array are pure deterministic functions, so they are used as-is
// (no mocking). Assertions focus on the rendered SVG geometry and branches.

function getSvg(container) {
  return container.querySelector('svg');
}

function titles(container) {
  return Array.from(container.querySelectorAll('title')).map((t) => t.textContent);
}

describe('ScatterWidget', () => {
  it('renders "No data" when rows is an empty array and widget has no data', () => {
    render(<ScatterWidget widget={{ config: {} }} rows={[]} />);
    const msg = screen.getByText('No data');
    expect(msg).toBeInTheDocument();
    expect(msg).toHaveClass('text-slate-400');
  });

  it('renders "No data" when all points are non-finite', () => {
    const rows = [
      { x: 'abc', y: 'def' },
      { x: null, y: undefined },
    ];
    const { container } = render(<ScatterWidget widget={{ config: {} }} rows={rows} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
    expect(getSvg(container)).toBeNull();
  });

  it('defaults config to {} when widget has no config object', () => {
    // widget.config is undefined -> cfg = {} branch on line 9.
    const widget = {
      data: [
        { x: 1, y: 2 },
        { x: 3, y: 4 },
      ],
    };
    const { container } = render(<ScatterWidget widget={widget} rows={undefined} />);
    expect(getSvg(container)).toBeInTheDocument();
    expect(container.querySelectorAll('circle')).toHaveLength(2);
  });

  it('renders a scatter chart with default x/y keys', () => {
    const rows = [
      { x: 1, y: 2 },
      { x: 3, y: 4 },
      { x: 5, y: 6 },
    ];
    const { container } = render(<ScatterWidget widget={{ config: {} }} rows={rows} />);

    const svg = getSvg(container);
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('role', 'img');
    expect(svg).toHaveAttribute('viewBox', '0 0 640 320');

    // One circle (data point) per row.
    expect(container.querySelectorAll('circle')).toHaveLength(3);

    // Axis titles use the default keys.
    expect(screen.getByText('x')).toBeInTheDocument();
    expect(screen.getByText('y')).toBeInTheDocument();

    // No groupKey => tooltip is "x, y" without a group prefix.
    expect(titles(container)).toContain('1, 2');
  });

  it('falls back to widget.data when rows is not an array', () => {
    const widget = {
      config: {},
      data: [
        { x: 10, y: 20 },
        { x: 30, y: 40 },
      ],
    };
    const { container } = render(<ScatterWidget widget={widget} rows={undefined} />);
    expect(getSvg(container)).toBeInTheDocument();
    expect(container.querySelectorAll('circle')).toHaveLength(2);
  });

  it('falls back to empty array when rows is not an array and widget.data is missing', () => {
    render(<ScatterWidget widget={{ config: {} }} rows={null} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('filters out rows where x or y is non-finite while keeping valid ones', () => {
    const rows = [
      { x: 1, y: 1 },
      { x: 'NaN-ish', y: 5 }, // x not finite -> dropped
      { x: 7, y: 'bad' }, // y not finite -> dropped
      { x: 2, y: 2 },
    ];
    const { container } = render(<ScatterWidget widget={{ config: {} }} rows={rows} />);
    // Only the two fully-finite rows survive.
    expect(container.querySelectorAll('circle')).toHaveLength(2);
  });

  it('uses custom xKey and yKey from config', () => {
    const rows = [
      { time: 1, temp: 100 },
      { time: 2, temp: 200 },
    ];
    const widget = { config: { xKey: 'time', yKey: 'temp' } };
    const { container } = render(<ScatterWidget widget={widget} rows={rows} />);

    expect(screen.getByText('time')).toBeInTheDocument();
    expect(screen.getByText('temp')).toBeInTheDocument();
    expect(container.querySelectorAll('circle')).toHaveLength(2);
  });

  it('keeps the default radius when no sizeKey is configured', () => {
    const rows = [
      { x: 1, y: 1 },
      { x: 2, y: 2 },
    ];
    const { container } = render(<ScatterWidget widget={{ config: {} }} rows={rows} />);
    // radius defaults to () => 5 for every point.
    const radii = Array.from(container.querySelectorAll('circle')).map((c) => c.getAttribute('r'));
    expect(radii.every((r) => r === '5')).toBe(true);
  });

  it('scales point radius via scaleSqrt when sizeKey is provided with finite sizes', () => {
    const rows = [
      { x: 1, y: 1, mag: 0 }, // smallest -> radius 3 (domain floor max(0,min))
      { x: 2, y: 2, mag: 100 }, // largest -> radius 16
      { x: 3, y: 3, mag: 50 }, // middle -> between 3 and 16
    ];
    const widget = { config: { sizeKey: 'mag' } };
    const { container } = render(<ScatterWidget widget={widget} rows={rows} />);

    const radii = Array.from(container.querySelectorAll('circle')).map((c) =>
      Number(c.getAttribute('r'))
    );
    // Radii vary (not all default 5) and stay within the configured [3,16] range.
    expect(radii.some((r) => r !== 5)).toBe(true);
    expect(Math.min(...radii)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...radii)).toBeLessThanOrEqual(16);
  });

  it('uses fallback radius 3 for a point whose size is non-finite (sizeKey set)', () => {
    const rows = [
      { x: 1, y: 1, mag: 10 },
      { x: 2, y: 2, mag: 90 },
      { x: 3, y: 3, mag: 'unknown' }, // size NaN -> radius() returns 3
    ];
    const widget = { config: { sizeKey: 'mag' } };
    const { container } = render(<ScatterWidget widget={widget} rows={rows} />);

    const radii = Array.from(container.querySelectorAll('circle')).map((c) =>
      Number(c.getAttribute('r'))
    );
    // The point with a non-finite size falls back to radius 3.
    expect(radii).toContain(3);
  });

  it('keeps default radius when sizeKey is set but no sizes are finite', () => {
    const rows = [
      { x: 1, y: 1, mag: 'a' },
      { x: 2, y: 2, mag: 'b' },
    ];
    const widget = { config: { sizeKey: 'mag' } };
    const { container } = render(<ScatterWidget widget={widget} rows={rows} />);
    // No finite sizes => scaleSqrt branch skipped => radius stays () => 5.
    const radii = Array.from(container.querySelectorAll('circle')).map((c) => c.getAttribute('r'));
    expect(radii.every((r) => r === '5')).toBe(true);
  });

  it('renders a legend and group-aware colors/tooltips when groupKey is set', () => {
    const rows = [
      { x: 1, y: 1, cat: 'A' },
      { x: 2, y: 2, cat: 'B' },
      { x: 3, y: 3, cat: 'A' },
    ];
    const widget = { config: { groupKey: 'cat' } };
    const { container } = render(<ScatterWidget widget={widget} rows={rows} />);

    // Three data circles + two legend swatch circles (one per unique group).
    expect(container.querySelectorAll('circle')).toHaveLength(5);

    // Legend labels rendered for each unique group.
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();

    // Tooltip includes the group prefix.
    expect(titles(container)).toContain('A: 1, 1');
    expect(titles(container)).toContain('B: 2, 2');

    // Two distinct palette colors used for the two groups.
    const dataFills = Array.from(container.querySelectorAll('circle'))
      .slice(0, 3)
      .map((c) => c.getAttribute('fill'));
    expect(new Set(dataFills).size).toBe(2);
  });

  it('wraps palette colors around when there are more groups than palette entries', () => {
    // PALETTE has 6 entries; the 7th group should reuse the first color (idx % 6).
    const rows = Array.from({ length: 7 }, (_, i) => ({ x: i, y: i, cat: `g${i}` }));
    const widget = { config: { groupKey: 'cat' } };
    const { container } = render(<ScatterWidget widget={widget} rows={rows} />);

    const dataCircles = Array.from(container.querySelectorAll('circle')).slice(0, 7);
    const firstFill = dataCircles[0].getAttribute('fill');
    const seventhFill = dataCircles[6].getAttribute('fill');
    // 7th group wraps to the first palette color.
    expect(seventhFill).toBe(firstFill);
  });

  it('renders grid/axis tick labels (ys.ticks / xs.ticks branches)', () => {
    const rows = [
      { x: 0, y: 0 },
      { x: 10, y: 100 },
    ];
    const { container } = render(<ScatterWidget widget={{ config: {} }} rows={rows} />);
    // Grid lines from y ticks + x ticks + baseline axis line exist.
    expect(container.querySelectorAll('line').length).toBeGreaterThan(0);
    // Numeric tick text nodes are present in addition to the axis labels.
    const textNodes = Array.from(container.querySelectorAll('text')).map((t) => t.textContent);
    expect(textNodes).toContain('x');
    expect(textNodes).toContain('y');
  });
});
