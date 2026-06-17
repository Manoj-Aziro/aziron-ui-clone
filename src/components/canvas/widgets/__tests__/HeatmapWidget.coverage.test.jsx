import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import HeatmapWidget from '../HeatmapWidget';

const makeRow = (x, y, value) => ({ x, y, value });

describe('HeatmapWidget', () => {
  it('renders "No data" when rows is empty', () => {
    render(<HeatmapWidget widget={{ config: {} }} rows={[]} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Heatmap' })).not.toBeInTheDocument();
  });

  it('renders "No data" when rows is not an array and widget.data missing', () => {
    render(<HeatmapWidget widget={{}} rows={undefined} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders "No data" when rows contain only null/invalid entries', () => {
    render(
      <HeatmapWidget
        widget={{ config: {} }}
        rows={[null, 42, 'str', { x: null, y: 'a', value: 1 }, { x: 'a', y: null, value: 1 }]}
      />
    );
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders an svg heatmap with cells and axis labels for valid data', () => {
    const rows = [
      makeRow('Mon', 'A', 1),
      makeRow('Mon', 'B', 5),
      makeRow('Tue', 'A', 3),
      makeRow('Tue', 'B', 9),
    ];
    const { container } = render(<HeatmapWidget widget={{ config: {} }} rows={rows} />);

    const svg = screen.getByRole('img', { name: 'Heatmap' });
    expect(svg).toBeInTheDocument();

    // One <rect> per valid cell.
    const rects = container.querySelectorAll('rect');
    expect(rects.length).toBe(4);

    // <title> tooltip rendered for each cell with "x / y: value".
    expect(container.querySelector('title').textContent).toBe('Mon / A: 1');

    // Axis labels rendered for both x and y values.
    expect(screen.getByText('Mon')).toBeInTheDocument();
    expect(screen.getByText('Tue')).toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();

    // Color derived via lerp (non-zero span) produces an rgb() fill.
    const fills = Array.from(rects).map((r) => r.getAttribute('fill'));
    expect(fills.every((f) => f.startsWith('rgb('))).toBe(true);
    // Distinct values -> at least two distinct colors.
    expect(new Set(fills).size).toBeGreaterThan(1);
  });

  it('uses custom xKey/yKey/valueKey from widget.config', () => {
    const rows = [
      { day: 'Mon', metric: 'cpu', amount: 10 },
      { day: 'Tue', metric: 'cpu', amount: 20 },
    ];
    render(
      <HeatmapWidget
        widget={{ config: { xKey: 'day', yKey: 'metric', valueKey: 'amount' } }}
        rows={rows}
      />
    );
    expect(screen.getByText('Mon')).toBeInTheDocument();
    expect(screen.getByText('Tue')).toBeInTheDocument();
    expect(screen.getByText('cpu')).toBeInTheDocument();
  });

  it('falls back to widget.data when rows is not provided', () => {
    const data = [makeRow('X1', 'Y1', 2), makeRow('X2', 'Y1', 4)];
    const { container } = render(<HeatmapWidget widget={{ config: {}, data }} />);
    expect(screen.getByRole('img', { name: 'Heatmap' })).toBeInTheDocument();
    expect(container.querySelectorAll('rect').length).toBe(2);
  });

  it('skips cells with non-finite values but keeps axis categories', () => {
    const rows = [
      makeRow('Mon', 'A', 5),
      makeRow('Tue', 'B', 'not-a-number'),
    ];
    const { container } = render(<HeatmapWidget widget={{ config: {} }} rows={rows} />);
    // Only the finite-value cell is drawn.
    expect(container.querySelectorAll('rect').length).toBe(1);
    // But both axis categories were registered.
    expect(screen.getByText('Mon')).toBeInTheDocument();
    expect(screen.getByText('Tue')).toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();
  });

  it('uses a single color when all values are equal (span === 0)', () => {
    const rows = [makeRow('Mon', 'A', 7), makeRow('Tue', 'A', 7)];
    const { container } = render(<HeatmapWidget widget={{ config: {} }} rows={rows} />);
    const fills = Array.from(container.querySelectorAll('rect')).map((r) =>
      r.getAttribute('fill')
    );
    expect(new Set(fills).size).toBe(1);
    // span === 0 -> t = 1 -> fully HIGH color.
    expect(fills[0]).toBe('rgb(96, 80, 220)');
  });

  it('rotates x-axis labels when there are more than 8 x values', () => {
    const rows = Array.from({ length: 10 }, (_, i) => makeRow(`x${i}`, 'A', i));
    const { container } = render(<HeatmapWidget widget={{ config: {} }} rows={rows} />);
    expect(container.querySelectorAll('rect').length).toBe(10);

    // Rotated labels carry a translate(...) rotate(-45) transform.
    const rotated = Array.from(container.querySelectorAll('text')).filter((t) =>
      (t.getAttribute('transform') || '').includes('rotate(-45)')
    );
    expect(rotated.length).toBeGreaterThan(0);
  });

  it('does not rotate x-axis labels when there are 8 or fewer x values', () => {
    const rows = Array.from({ length: 5 }, (_, i) => makeRow(`x${i}`, 'A', i));
    const { container } = render(<HeatmapWidget widget={{ config: {} }} rows={rows} />);
    const rotated = Array.from(container.querySelectorAll('text')).filter((t) =>
      (t.getAttribute('transform') || '').includes('rotate(-45)')
    );
    expect(rotated.length).toBe(0);
  });

  it('samples y-axis labels (everyY) when there are many y values', () => {
    // 33 y values -> everyY = ceil(33/16) = 3 -> ~11 labels rendered.
    const rows = Array.from({ length: 33 }, (_, i) => makeRow('Mon', `y${i}`, i));
    const { container } = render(<HeatmapWidget widget={{ config: {} }} rows={rows} />);
    expect(container.querySelectorAll('rect').length).toBe(33);

    // Only every 3rd y label is rendered (y0, y3, y6, ...). y1/y2 are skipped.
    expect(screen.getByText('y0')).toBeInTheDocument();
    expect(screen.queryByText('y1')).not.toBeInTheDocument();
    expect(screen.queryByText('y2')).not.toBeInTheDocument();
    expect(screen.getByText('y3')).toBeInTheDocument();
  });

  it('handles uppercase hex and shorthand-less hex via lerpColor without crashing', () => {
    // Different values across a small range to exercise lerpColor clamp path.
    const rows = [
      makeRow('A', 'r1', -100),
      makeRow('B', 'r1', 1000),
      makeRow('C', 'r1', 0),
    ];
    const { container } = render(<HeatmapWidget widget={{ config: {} }} rows={rows} />);
    const fills = Array.from(container.querySelectorAll('rect')).map((r) =>
      r.getAttribute('fill')
    );
    // All valid rgb() strings within channel bounds.
    fills.forEach((f) => {
      const m = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(f);
      expect(m).not.toBeNull();
      [1, 2, 3].forEach((idx) => {
        const c = Number(m[idx]);
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThanOrEqual(255);
      });
    });
  });
});
