import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import KpiWidget from '../KpiWidget';

describe('KpiWidget', () => {
  it('renders the widget title when provided', () => {
    render(
      <KpiWidget
        widget={{ title: 'My KPIs' }}
        rows={[{ label: 'Revenue', value: 100 }]}
      />
    );
    expect(screen.getByText('My KPIs')).toBeInTheDocument();
  });

  it('does not render a title element when no title is provided', () => {
    const { container } = render(
      <KpiWidget widget={{}} rows={[{ label: 'Revenue', value: 100 }]} />
    );
    // The label and value render but there is no separate title paragraph.
    expect(screen.getByText('Revenue')).toBeInTheDocument();
    expect(container.querySelectorAll('p.mb-3')).toHaveLength(0);
  });

  it('shows "No data" when there are no usable tiles (empty rows)', () => {
    render(<KpiWidget widget={{ title: 'Empty' }} rows={[]} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('shows "No data" when all values are null/undefined/empty', () => {
    render(
      <KpiWidget
        widget={{}}
        rows={[
          { label: 'A', value: null },
          { label: 'B', value: undefined },
          { label: 'C', value: '' },
        ]}
      />
    );
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('falls back to widget.data when rows is not an array', () => {
    render(
      <KpiWidget
        widget={{ data: [{ label: 'FromData', value: 42 }] }}
        rows={undefined}
      />
    );
    expect(screen.getByText('FromData')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('defaults to empty array when neither rows nor widget.data is an array', () => {
    render(<KpiWidget widget={{}} rows={undefined} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('uses default keys (label/value/delta) and falls back to "—" for missing label', () => {
    render(<KpiWidget widget={{}} rows={[{ value: 7 }]} />);
    // Label missing -> em dash; value renders.
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
  });

  it('formats currency values with $ unit', () => {
    render(
      <KpiWidget
        widget={{ config: { unit: '$' } }}
        rows={[{ label: 'Sales', value: 1234567 }]}
      />
    );
    // Use locale-aware expected string to avoid environment grouping differences.
    expect(screen.getByText(`$${(1234567).toLocaleString()}`)).toBeInTheDocument();
  });

  it('formats percent values with % unit', () => {
    render(
      <KpiWidget
        widget={{ config: { unit: '%' } }}
        rows={[{ label: 'Rate', value: 95 }]}
      />
    );
    expect(screen.getByText('95%')).toBeInTheDocument();
  });

  it('formats values with an arbitrary unit suffix', () => {
    render(
      <KpiWidget
        widget={{ config: { unit: 'kg' } }}
        rows={[{ label: 'Weight', value: 12000 }]}
      />
    );
    expect(screen.getByText('12,000 kg')).toBeInTheDocument();
  });

  it('formats plain numeric values with locale formatting when no unit', () => {
    render(<KpiWidget widget={{}} rows={[{ label: 'Count', value: 1000 }]} />);
    expect(screen.getByText('1,000')).toBeInTheDocument();
  });

  it('renders non-finite numeric strings as the raw string', () => {
    render(<KpiWidget widget={{}} rows={[{ label: 'Text', value: 'N/A' }]} />);
    expect(screen.getByText('N/A')).toBeInTheDocument();
  });

  it('renders a positive delta with upward indicator', () => {
    render(
      <KpiWidget
        widget={{}}
        rows={[{ label: 'Growth', value: 50, delta: 12 }]}
      />
    );
    const delta = screen.getByText(/▲/);
    expect(delta).toBeInTheDocument();
    expect(delta.textContent).toContain('+');
    expect(delta.textContent).toContain('12');
    expect(delta.className).toContain('text-emerald-600');
  });

  it('renders a negative delta with downward indicator', () => {
    render(
      <KpiWidget
        widget={{}}
        rows={[{ label: 'Drop', value: 50, delta: -8 }]}
      />
    );
    const delta = screen.getByText(/▼/);
    expect(delta).toBeInTheDocument();
    expect(delta.textContent).toContain('-8');
    expect(delta.className).toContain('text-red-500');
  });

  it('does not render delta when delta is missing', () => {
    render(<KpiWidget widget={{}} rows={[{ label: 'NoDelta', value: 50 }]} />);
    expect(screen.queryByText(/▲|▼/)).not.toBeInTheDocument();
  });

  it('does not render delta when delta is a non-finite string', () => {
    render(
      <KpiWidget
        widget={{}}
        rows={[{ label: 'BadDelta', value: 50, delta: 'oops' }]}
      />
    );
    expect(screen.queryByText(/▲|▼/)).not.toBeInTheDocument();
  });

  it('renders a sparkline svg when spark has 2+ finite numbers', () => {
    const { container } = render(
      <KpiWidget
        widget={{}}
        rows={[{ label: 'Trend', value: 10, spark: [1, 2, 3, 4] }]}
      />
    );
    const svg = container.querySelector('svg[role="img"]');
    expect(svg).toBeInTheDocument();
    const polyline = svg.querySelector('polyline');
    expect(polyline).toBeInTheDocument();
    expect(polyline.getAttribute('points')).toBeTruthy();
  });

  it('does not render a sparkline when spark has fewer than 2 finite numbers', () => {
    const { container } = render(
      <KpiWidget
        widget={{}}
        rows={[{ label: 'One', value: 10, spark: [5] }]}
      />
    );
    expect(container.querySelector('svg[role="img"]')).not.toBeInTheDocument();
  });

  it('does not render a sparkline when spark is not an array', () => {
    const { container } = render(
      <KpiWidget
        widget={{}}
        rows={[{ label: 'NoArr', value: 10, spark: 'nope' }]}
      />
    );
    expect(container.querySelector('svg[role="img"]')).not.toBeInTheDocument();
  });

  it('filters out non-finite spark entries before drawing', () => {
    const { container } = render(
      <KpiWidget
        widget={{}}
        rows={[{ label: 'Mixed', value: 10, spark: [1, 'x', 3] }]}
      />
    );
    // After filtering 'x', two finite numbers remain -> sparkline drawn.
    expect(container.querySelector('svg[role="img"]')).toBeInTheDocument();
  });

  it('renders tiles from cfg.items mapping with per-item keys and units', () => {
    render(
      <KpiWidget
        widget={{
          config: {
            items: [
              { label: 'Item A', valueKey: 'a', unit: '$' },
              { label: 'Item B', valueKey: 'b', unit: '%' },
            ],
          },
        }}
        rows={[
          { a: 100 },
          { b: 50 },
        ]}
      />
    );
    expect(screen.getByText('Item A')).toBeInTheDocument();
    expect(screen.getByText('$100')).toBeInTheDocument();
    expect(screen.getByText('Item B')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  it('cfg.items uses row label key when present and falls back to item.label then "—"', () => {
    render(
      <KpiWidget
        widget={{
          config: {
            items: [
              { labelKey: 'name', valueKey: 'v' }, // no item.label, row has name
              { valueKey: 'v2' }, // no item.label, row missing -> "—"
            ],
          },
        }}
        rows={[
          { name: 'Alpha', v: 5 },
          {}, // empty -> row[valueKey] undefined => filtered out
        ]}
      />
    );
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('cfg.items uses item.label fallback when row has no label and item.label set', () => {
    render(
      <KpiWidget
        widget={{
          config: {
            items: [{ label: 'Hardcoded', valueKey: 'v' }],
          },
        }}
        rows={[{ v: 9 }]}
      />
    );
    expect(screen.getByText('Hardcoded')).toBeInTheDocument();
    expect(screen.getByText('9')).toBeInTheDocument();
  });

  it('cfg.items falls back to empty row object when data index missing', () => {
    render(
      <KpiWidget
        widget={{
          config: {
            items: [{ label: 'Only', valueKey: 'v' }],
          },
        }}
        rows={[]} // index 0 missing -> row = {}
      />
    );
    // value undefined -> tile filtered out -> No data
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('applies a left border to tiles after the first', () => {
    const { container } = render(
      <KpiWidget
        widget={{}}
        rows={[
          { label: 'First', value: 1 },
          { label: 'Second', value: 2 },
        ]}
      />
    );
    const tiles = container.querySelectorAll('.flex.min-w-\\[150px\\]');
    expect(tiles).toHaveLength(2);
    expect(tiles[0].className).not.toContain('border-l');
    expect(tiles[1].className).toContain('border-l');
  });

  it('renders multiple tiles cycling through the palette', () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({
      label: `L${i}`,
      value: i + 1,
      spark: [i, i + 1, i + 2],
    }));
    const { container } = render(<KpiWidget widget={{}} rows={rows} />);
    const tiles = container.querySelectorAll('.flex.min-w-\\[150px\\]');
    expect(tiles).toHaveLength(7);
    // Palette has 6 colors; 7th tile (index 6) wraps to first color.
    const polylines = container.querySelectorAll('polyline');
    expect(polylines.length).toBe(7);
    expect(polylines[0].getAttribute('stroke')).toBe(polylines[6].getAttribute('stroke'));
  });

  it('renders a zero delta as upward (>= 0)', () => {
    render(
      <KpiWidget widget={{}} rows={[{ label: 'Flat', value: 50, delta: 0 }]} />
    );
    const delta = screen.getByText(/▲/);
    expect(delta).toBeInTheDocument();
    expect(delta.className).toContain('text-emerald-600');
  });
});
