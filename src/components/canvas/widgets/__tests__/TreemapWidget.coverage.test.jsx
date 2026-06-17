import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import TreemapWidget from '../TreemapWidget';

const makeRow = (name, value, group) => ({ name, value, group });

describe('TreemapWidget', () => {
  it('renders "No data" when rows is an empty array', () => {
    render(<TreemapWidget widget={{ config: {} }} rows={[]} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('renders "No data" when rows is not an array and widget.data missing', () => {
    render(<TreemapWidget widget={{}} rows={undefined} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders "No data" when all values are zero/negative/non-finite', () => {
    const rows = [
      makeRow('a', 0),
      makeRow('b', -5),
      makeRow('c', 'not-a-number'),
      makeRow('d', NaN),
      null,
    ];
    render(<TreemapWidget widget={{ config: {} }} rows={rows} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders an svg treemap with one rect + title per positive-value leaf', () => {
    const rows = [makeRow('Alpha', 100), makeRow('Beta', 50), makeRow('Gamma', 25)];
    const { container } = render(<TreemapWidget widget={{ config: {} }} rows={rows} />);

    const svg = screen.getByRole('img');
    expect(svg).toBeInTheDocument();
    expect(svg.getAttribute('viewBox')).toBe('0 0 640 320');

    // One rect for each leaf (label clip rects only appear inside labeled leaves,
    // so count the leaf <g> groups instead for the leaf count).
    const titles = container.querySelectorAll('title');
    expect(titles.length).toBe(3);

    // Title text is "name: value".
    const titleTexts = Array.from(titles).map((t) => t.textContent);
    expect(titleTexts).toContain('Alpha: 100');
    expect(titleTexts).toContain('Beta: 50');
    expect(titleTexts).toContain('Gamma: 25');
  });

  it('filters out non-positive rows but keeps the positive ones', () => {
    const rows = [makeRow('Keep', 10), makeRow('Drop', 0), makeRow('AlsoDrop', -3)];
    const { container } = render(<TreemapWidget widget={{ config: {} }} rows={rows} />);
    const titles = Array.from(container.querySelectorAll('title')).map((t) => t.textContent);
    expect(titles).toEqual(['Keep: 10']);
  });

  it('falls back to widget.data when rows is not provided', () => {
    const data = [makeRow('FromData', 7), makeRow('Other', 3)];
    const { container } = render(<TreemapWidget widget={{ config: {}, data }} />);
    expect(screen.getByRole('img')).toBeInTheDocument();
    const titles = Array.from(container.querySelectorAll('title')).map((t) => t.textContent);
    expect(titles).toContain('FromData: 7');
    expect(titles).toContain('Other: 3');
  });

  it('uses custom nameKey/valueKey from widget.config', () => {
    const rows = [
      { label: 'CPU', amount: 80 },
      { label: 'MEM', amount: 40 },
    ];
    const { container } = render(
      <TreemapWidget widget={{ config: { nameKey: 'label', valueKey: 'amount' } }} rows={rows} />
    );
    const titles = Array.from(container.querySelectorAll('title')).map((t) => t.textContent);
    expect(titles).toContain('CPU: 80');
    expect(titles).toContain('MEM: 40');
  });

  it('colors leaves by group when groupKey is set (same group -> same fill)', () => {
    const rows = [
      makeRow('A1', 50, 'G1'),
      makeRow('A2', 40, 'G1'),
      makeRow('B1', 30, 'G2'),
    ];
    const { container } = render(
      <TreemapWidget widget={{ config: { groupKey: 'group' } }} rows={rows} />
    );
    const rects = container.querySelectorAll('g[transform] > rect');
    // Map each leaf's title -> fill.
    const byName = {};
    container.querySelectorAll('g[transform]').forEach((g) => {
      const titleEl = g.querySelector('title');
      const rect = g.querySelector('rect');
      if (titleEl && rect) {
        const name = titleEl.textContent.split(':')[0];
        byName[name] = rect.getAttribute('fill');
      }
    });
    // Two leaves in G1 share one color; G2 leaf differs.
    expect(byName.A1).toBe(byName.A2);
    expect(byName.B1).not.toBe(byName.A1);
    expect(rects.length).toBe(3);
  });

  it('handles null group values when groupKey is set (treated as empty-string group)', () => {
    const rows = [
      { name: 'HasGroup', value: 60, group: 'X' },
      { name: 'NoGroup', value: 40 }, // group undefined -> coerced to ''
    ];
    const { container } = render(
      <TreemapWidget widget={{ config: { groupKey: 'group' } }} rows={rows} />
    );
    const byName = {};
    container.querySelectorAll('g[transform]').forEach((g) => {
      const titleEl = g.querySelector('title');
      const rect = g.querySelector('rect');
      if (titleEl && rect) {
        byName[titleEl.textContent.split(':')[0]] = rect.getAttribute('fill');
      }
    });
    expect(byName.HasGroup).toBeDefined();
    expect(byName.NoGroup).toBeDefined();
    expect(byName.HasGroup).not.toBe(byName.NoGroup);
  });

  it('colors by value rank (PALETTE) when groupKey is not set', () => {
    const rows = [
      makeRow('Big', 100),
      makeRow('Mid', 50),
      makeRow('Small', 10),
    ];
    const { container } = render(<TreemapWidget widget={{ config: {} }} rows={rows} />);
    const fills = Array.from(container.querySelectorAll('g[transform] > rect')).map((r) =>
      r.getAttribute('fill')
    );
    // First palette color is for the largest value.
    expect(fills).toContain('#6050DC');
    // Distinct values -> distinct ranks -> distinct colors.
    expect(new Set(fills).size).toBeGreaterThan(1);
  });

  it('renders labels (name + formatted value) for large leaves and exercises k-format', () => {
    // A single dominant leaf will get a large box (> 40 wide, > 24 tall) and a value >= 1000.
    const rows = [makeRow('Dominant', 5000), makeRow('Tiny', 1)];
    const { container } = render(<TreemapWidget widget={{ config: {} }} rows={rows} />);

    // Label text for the big leaf.
    expect(screen.getByText('Dominant')).toBeInTheDocument();
    // fmt(5000) -> "5.0k"
    expect(screen.getByText('5.0k')).toBeInTheDocument();

    // A clipPath is rendered for labeled leaves.
    expect(container.querySelector('clipPath')).not.toBeNull();
  });

  it('formats sub-1000 values without the k suffix in labels', () => {
    const rows = [makeRow('Solo', 250)];
    render(<TreemapWidget widget={{ config: {} }} rows={rows} />);
    // Single leaf fills the whole 640x320 area -> label shown.
    expect(screen.getByText('Solo')).toBeInTheDocument();
    expect(screen.getByText('250')).toBeInTheDocument();
  });

  it('does not render labels for leaves too small to show them', () => {
    // Many tiny equal leaves -> every box is below the 40x24 label threshold,
    // so the showLabel branch is false and no clipPath/label group is emitted.
    const rows = Array.from({ length: 200 }, (_, i) => makeRow(`n${i}`, 1));
    const { container } = render(<TreemapWidget widget={{ config: {} }} rows={rows} />);
    // All leaves are drawn (one <title> tooltip each) ...
    expect(container.querySelectorAll('title').length).toBe(200);
    // ... but none are large enough for a label clip (compare counts, not nodes,
    // to avoid chai's SVG-node inspector tripping on jsdom elements).
    expect(container.querySelectorAll('clipPath').length).toBe(0);
  });

  it('coerces null/undefined name and value defensively in leaf output', () => {
    const rows = [
      { name: null, value: 300 },
      { value: 100 }, // name undefined
    ];
    const { container } = render(<TreemapWidget widget={{ config: {} }} rows={rows} />);
    const titles = Array.from(container.querySelectorAll('title')).map((t) => t.textContent);
    // name == null -> '' so title is ": 300".
    expect(titles).toContain(': 300');
    expect(titles).toContain(': 100');
  });
});
