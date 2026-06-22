import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';

import RadarWidget from '../RadarWidget';

// Helper to read the rendered <svg> for assertions about geometry/series.
function getSvg(container) {
  return container.querySelector('svg');
}

describe('RadarWidget', () => {
  it('renders "No data" when there are fewer than 3 axes', () => {
    const widget = { config: {} };
    const rows = [
      { axis: 'A', value: 1 },
      { axis: 'B', value: 2 },
    ];
    render(<RadarWidget widget={widget} rows={rows} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders "No data" when rows are empty and widget has no data', () => {
    render(<RadarWidget widget={{ config: {} }} rows={[]} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders "No data" when no series keys can be resolved (no numeric column)', () => {
    // 3 axes but the only other field is non-numeric, so seriesKeys ends up empty.
    const rows = [
      { axis: 'A', label: 'x' },
      { axis: 'B', label: 'y' },
      { axis: 'C', label: 'z' },
    ];
    render(<RadarWidget widget={{ config: {} }} rows={rows} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders a radar chart with default axis/value keys', () => {
    const rows = [
      { axis: 'Speed', value: 10 },
      { axis: 'Power', value: 20 },
      { axis: 'Agility', value: 30 },
    ];
    const { container } = render(<RadarWidget widget={{ config: {} }} rows={rows} />);

    const svg = getSvg(container);
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('role', 'img');
    expect(svg).toHaveAttribute('viewBox', '0 0 360 360');

    // 5 grid rings rendered as polygons + 1 series polygon = 6 polygons.
    expect(container.querySelectorAll('polygon')).toHaveLength(6);

    // One spoke line per axis.
    expect(container.querySelectorAll('line')).toHaveLength(3);

    // Axis labels rendered as <text>.
    expect(screen.getByText('Speed')).toBeInTheDocument();
    expect(screen.getByText('Power')).toBeInTheDocument();
    expect(screen.getByText('Agility')).toBeInTheDocument();

    // One data dot per axis for the single series.
    expect(container.querySelectorAll('circle')).toHaveLength(3);

    // Dot tooltips include series key, axis and value.
    expect(container.querySelector('title').textContent).toContain('Speed: 10');
  });

  it('does not render a legend for a single series', () => {
    const rows = [
      { axis: 'A', value: 1 },
      { axis: 'B', value: 2 },
      { axis: 'C', value: 3 },
    ];
    const { container } = render(<RadarWidget widget={{ config: {} }} rows={rows} />);
    // Legend swatches use rounded-sm class; should be absent for single series.
    expect(container.querySelector('.rounded-sm')).toBeNull();
  });

  it('renders a legend when there are multiple series via cfg.seriesKeys', () => {
    const rows = [
      { axis: 'A', s1: 1, s2: 4 },
      { axis: 'B', s1: 2, s2: 5 },
      { axis: 'C', s1: 3, s2: 6 },
    ];
    const widget = { config: { seriesKeys: ['s1', 's2'] } };
    const { container } = render(<RadarWidget widget={widget} rows={rows} />);

    // Two series polygons + 5 rings = 7 polygons.
    expect(container.querySelectorAll('polygon')).toHaveLength(7);
    // 3 axes * 2 series = 6 dots.
    expect(container.querySelectorAll('circle')).toHaveLength(6);

    // Legend rendered with one entry per series key (text appears in legend span).
    const legendS1 = screen.getAllByText('s1');
    const legendS2 = screen.getAllByText('s2');
    expect(legendS1.length).toBeGreaterThanOrEqual(1);
    expect(legendS2.length).toBeGreaterThanOrEqual(1);

    // Legend swatches present.
    expect(container.querySelectorAll('.rounded-sm').length).toBe(2);
  });

  it('filters out non-string and empty seriesKeys from config', () => {
    const rows = [
      { axis: 'A', s1: 1 },
      { axis: 'B', s1: 2 },
      { axis: 'C', s1: 3 },
    ];
    // seriesKeys contains an empty string, a number and null; only 's1' survives.
    const widget = { config: { seriesKeys: ['', 42, null, 's1'] } };
    const { container } = render(<RadarWidget widget={widget} rows={rows} />);

    // Single valid series => 5 rings + 1 series polygon = 6.
    expect(container.querySelectorAll('polygon')).toHaveLength(6);
    // Single series => no legend.
    expect(container.querySelector('.rounded-sm')).toBeNull();
  });

  it('uses custom axisKey and valueKey from config', () => {
    const rows = [
      { metric: 'CPU', amount: 5 },
      { metric: 'RAM', amount: 8 },
      { metric: 'Disk', amount: 2 },
    ];
    const widget = { config: { axisKey: 'metric', valueKey: 'amount' } };
    render(<RadarWidget widget={widget} rows={rows} />);

    expect(screen.getByText('CPU')).toBeInTheDocument();
    expect(screen.getByText('RAM')).toBeInTheDocument();
    expect(screen.getByText('Disk')).toBeInTheDocument();
  });

  it('auto-detects a numeric series key when valueKey is absent', () => {
    // No "value" key present, so it picks the first numeric, non-axis column.
    const rows = [
      { axis: 'A', score: 10, name: 'foo' },
      { axis: 'B', score: 20, name: 'bar' },
      { axis: 'C', score: 30, name: 'baz' },
    ];
    const { container } = render(<RadarWidget widget={{ config: {} }} rows={rows} />);

    // Series resolved => dots present.
    expect(container.querySelectorAll('circle')).toHaveLength(3);
    // Tooltip uses the auto-detected key "score".
    expect(container.querySelector('title').textContent).toContain('score');
  });

  it('falls back to widget.data when rows is not an array', () => {
    const widget = {
      config: {},
      data: [
        { axis: 'A', value: 1 },
        { axis: 'B', value: 2 },
        { axis: 'C', value: 3 },
      ],
    };
    const { container } = render(<RadarWidget widget={widget} rows={undefined} />);
    expect(getSvg(container)).toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('skips invalid rows (null, non-objects, missing axis label) and dedupes axes', () => {
    const rows = [
      null,
      'not-an-object',
      42,
      { value: 5 }, // missing axis label -> skipped
      { axis: 'A', value: 1 },
      { axis: 'A', value: 99 }, // duplicate axis -> dedup, last value wins in map
      { axis: 'B', value: 2 },
      { axis: 'C', value: 3 },
    ];
    const { container } = render(<RadarWidget widget={{ config: {} }} rows={rows} />);

    // Three unique axes despite the noise.
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();
    expect(screen.getByText('C')).toBeInTheDocument();
    expect(container.querySelectorAll('circle')).toHaveLength(3);

    // Dedup: last row for axis A (99) is used in the value map / tooltip.
    const titles = Array.from(container.querySelectorAll('title')).map((t) => t.textContent);
    expect(titles.some((t) => t.includes('A: 99'))).toBe(true);
  });

  it('coerces non-finite numeric values to 0', () => {
    const rows = [
      { axis: 'A', value: 'abc' }, // NaN -> 0
      { axis: 'B', value: 50 },
      { axis: 'C', value: 25 },
    ];
    const { container } = render(<RadarWidget widget={{ config: {} }} rows={rows} />);
    const titles = Array.from(container.querySelectorAll('title')).map((t) => t.textContent);
    // Non-finite value rendered as 0 in the tooltip.
    expect(titles.some((t) => t.includes('A: 0'))).toBe(true);
  });

  it('handles maxValue <= 0 (all zero values) without crashing', () => {
    const rows = [
      { axis: 'A', value: 0 },
      { axis: 'B', value: 0 },
      { axis: 'C', value: 0 },
    ];
    const { container } = render(<RadarWidget widget={{ config: {} }} rows={rows} />);
    // Chart still renders; series polygon collapses to center but exists.
    expect(getSvg(container)).toBeInTheDocument();
    expect(container.querySelectorAll('circle')).toHaveLength(3);
  });

  it('renders middle text anchor for the top axis (lx near center)', () => {
    // First axis is at the top (angle -90deg) so its label anchor is "middle".
    const rows = [
      { axis: 'Top', value: 1 },
      { axis: 'Right', value: 2 },
      { axis: 'Left', value: 3 },
    ];
    const { container } = render(<RadarWidget widget={{ config: {} }} rows={rows} />);
    const topText = Array.from(container.querySelectorAll('text')).find(
      (t) => t.textContent === 'Top'
    );
    expect(topText).toHaveAttribute('text-anchor', 'middle');
  });
});
