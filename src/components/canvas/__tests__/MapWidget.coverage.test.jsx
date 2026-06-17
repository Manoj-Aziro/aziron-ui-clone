import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---- Mock react-simple-maps ------------------------------------------------
// The real lib relies on canvas/SVG projection math that does not run in jsdom.
// We replace each piece with a tiny stub that preserves the contract MapWidget
// depends on:
//   - ComposableMap: renders its children
//   - Geographies: render-prop child called with { geographies }
//   - Geography: clickable/hoverable element exposing the props we assert on
//   - Marker: renders children + click/hover handlers, exposes coordinates
//
// `geography` passed to <Geographies geography={world}> is the bundled topojson.
// We don't want to depend on real country names, so the mock derives a fixed
// set of geographies from a global injected by each test.
let mockGeographies = [];

vi.mock('react-simple-maps', () => {
  const ComposableMap = ({ children }) => <div data-testid="composable-map">{children}</div>;

  const Geographies = ({ children }) => (
    <div data-testid="geographies">{children({ geographies: mockGeographies })}</div>
  );

  const Geography = ({
    geography,
    fill,
    stroke,
    strokeWidth,
    style,
    onClick,
    onMouseEnter,
    onMouseMove,
    onMouseLeave,
  }) => (
    <button
      type="button"
      data-testid={`geo-${geography.properties.name}`}
      data-fill={fill}
      data-stroke={stroke}
      data-strokewidth={strokeWidth}
      data-opacity={style?.default?.opacity}
      data-hover-fill={style?.hover?.fill}
      data-hover-cursor={style?.hover?.cursor}
      data-clickable={onClick ? 'yes' : 'no'}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
    />
  );

  const Marker = ({
    coordinates,
    children,
    onClick,
    onMouseEnter,
    onMouseMove,
    onMouseLeave,
    style,
  }) => (
    <button
      type="button"
      data-testid="marker"
      data-coords={JSON.stringify(coordinates)}
      data-cursor={style?.default?.cursor}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
    >
      {children}
    </button>
  );

  return { ComposableMap, Geographies, Geography, Marker };
});

// d3-scale is light & deterministic — keep the real implementation so radius()
// exercises the real code path.

import MapWidget from '../MapWidget';

beforeEach(() => {
  mockGeographies = [];
});

function setGeographies(names) {
  mockGeographies = names.map((name, i) => ({
    rsmKey: `geo-${i}`,
    properties: { name },
  }));
}

describe('MapWidget — bubble mode (default)', () => {
  it('renders a marker per row that resolves to a centroid and has a finite value', () => {
    const widget = {
      config: {},
      data: [
        { region: 'North America', value: 100 },
        { region: 'Europe', value: 50 },
        { region: 'Atlantis', value: 10 }, // unknown region -> no centroid -> skipped
        { region: 'APAC', value: NaN }, // non-finite value -> skipped
      ],
    };
    render(<MapWidget widget={widget} />);

    const markers = screen.getAllByTestId('marker');
    expect(markers).toHaveLength(2);
    // centroidFor('North America') === [-100, 45]
    expect(markers[0]).toHaveAttribute('data-coords', JSON.stringify([-100, 45]));
    expect(markers[1]).toHaveAttribute('data-coords', JSON.stringify([10, 54]));
  });

  it('uses rows prop over widget.data when provided', () => {
    const widget = { config: {}, data: [{ region: 'Europe', value: 5 }] };
    const rows = [
      { region: 'India', value: 1 },
      { region: 'China', value: 2 },
    ];
    render(<MapWidget widget={widget} rows={rows} />);
    const markers = screen.getAllByTestId('marker');
    expect(markers).toHaveLength(2);
    expect(markers[0]).toHaveAttribute('data-coords', JSON.stringify([79, 22]));
  });

  it('falls back to widget.data when rows prop is not an array', () => {
    const widget = { config: {}, data: [{ region: 'Japan', value: 9 }] };
    render(<MapWidget widget={widget} rows={null} />);
    expect(screen.getAllByTestId('marker')).toHaveLength(1);
  });

  it('calls onSelectRegion with the region label on marker click', () => {
    const onSelectRegion = vi.fn();
    const widget = { config: {}, data: [{ region: 'Canada', value: 42 }] };
    render(<MapWidget widget={widget} onSelectRegion={onSelectRegion} />);
    fireEvent.click(screen.getByTestId('marker'));
    expect(onSelectRegion).toHaveBeenCalledWith('Canada');
  });

  it('does not throw when onSelectRegion is omitted on marker click', () => {
    const widget = { config: {}, data: [{ region: 'Brazil', value: 7 }] };
    render(<MapWidget widget={widget} />);
    expect(() => fireEvent.click(screen.getByTestId('marker'))).not.toThrow();
  });

  it('shows/updates/hides a tooltip via hover handlers on a marker', () => {
    const widget = { config: {}, data: [{ region: 'Germany', value: 1234 }] };
    render(<MapWidget widget={widget} />);
    const marker = screen.getByTestId('marker');

    // No tooltip initially
    expect(screen.queryByText('Germany')).not.toBeInTheDocument();

    fireEvent.mouseEnter(marker, { clientX: 100, clientY: 200 });
    const label = screen.getByText('Germany');
    expect(label).toBeInTheDocument();
    // value formatted via toLocaleString()
    expect(screen.getByText((1234).toLocaleString(), { exact: false })).toBeInTheDocument();
    const tooltip = label.closest('div');
    expect(tooltip).toHaveStyle({ left: '112px', top: '212px' });

    // mouseMove updates position (h exists branch)
    fireEvent.mouseMove(marker, { clientX: 300, clientY: 400 });
    expect(label.closest('div')).toHaveStyle({ left: '312px', top: '412px' });

    // mouseLeave hides it
    fireEvent.mouseLeave(marker);
    expect(screen.queryByText('Germany')).not.toBeInTheDocument();
  });

  it('respects selection: selected marker is rendered (fillOpacity branches exercised)', () => {
    const widget = {
      config: {},
      data: [
        { region: 'India', value: 10 },
        { region: 'China', value: 20 },
      ],
    };
    const { container } = render(<MapWidget widget={widget} selected="India" />);
    const circles = container.querySelectorAll('circle');
    expect(circles).toHaveLength(2);
    // selected -> strokeWidth 2; non-selected with a selection -> strokeWidth 1
    expect(circles[0]).toHaveAttribute('stroke-width', '2');
    expect(circles[1]).toHaveAttribute('stroke-width', '1');
    expect(circles[0]).toHaveAttribute('fill-opacity', '0.9');
    expect(circles[1]).toHaveAttribute('fill-opacity', '0.25');
  });

  it('no selection -> default fillOpacity 0.55 and strokeWidth 1', () => {
    const widget = { config: {}, data: [{ region: 'France', value: 3 }] };
    const { container } = render(<MapWidget widget={widget} />);
    const circle = container.querySelector('circle');
    expect(circle).toHaveAttribute('fill-opacity', '0.55');
    expect(circle).toHaveAttribute('stroke-width', '1');
  });

  it('resolves the value field from the first numeric field when valueKey is absent', () => {
    // No "value" key; first numeric field is "count".
    const widget = { config: {}, data: [{ region: 'Spain', count: 88 }] };
    render(<MapWidget widget={widget} />);
    const marker = screen.getByTestId('marker');
    fireEvent.mouseEnter(marker, { clientX: 1, clientY: 1 });
    expect(screen.getByText((88).toLocaleString(), { exact: false })).toBeInTheDocument();
  });

  it('honors a configured valueKey', () => {
    const widget = {
      config: { valueKey: 'amount' },
      data: [{ region: 'Italy', amount: 500, value: 1 }],
    };
    render(<MapWidget widget={widget} />);
    fireEvent.mouseEnter(screen.getByTestId('marker'), { clientX: 1, clientY: 1 });
    expect(screen.getByText((500).toLocaleString(), { exact: false })).toBeInTheDocument();
  });

  it('honors a configured regionKey', () => {
    const widget = {
      config: { regionKey: 'area' },
      data: [{ area: 'Australia', value: 4 }],
    };
    render(<MapWidget widget={widget} />);
    const marker = screen.getByTestId('marker');
    expect(marker).toHaveAttribute('data-coords', JSON.stringify([134, -25]));
  });

  it('falls back to nameKey for the region when regionKey is absent', () => {
    const widget = {
      config: { nameKey: 'place' },
      data: [{ place: 'Mexico', value: 6 }],
    };
    render(<MapWidget widget={widget} />);
    expect(screen.getByTestId('marker')).toHaveAttribute(
      'data-coords',
      JSON.stringify([-102, 23])
    );
  });

  it('handles empty data with no markers and no crash', () => {
    const widget = { config: {} };
    render(<MapWidget widget={widget} />);
    expect(screen.queryAllByTestId('marker')).toHaveLength(0);
    expect(screen.getByTestId('composable-map')).toBeInTheDocument();
  });
});

describe('MapWidget — choropleth mode', () => {
  it('fills matching countries with the ramp color, leaves others neutral', () => {
    setGeographies(['Germany', 'France', 'Narnia']);
    const widget = {
      config: { mode: 'choropleth', regionKey: 'country' },
      data: [
        { country: 'Germany', value: 100 },
        { country: 'France', value: 50 },
      ],
    };
    render(<MapWidget widget={widget} />);

    const germany = screen.getByTestId('geo-Germany');
    const narnia = screen.getByTestId('geo-Narnia');

    // Germany is interactive (has data) -> clickable + ramp fill (not NEUTRAL)
    expect(germany).toHaveAttribute('data-clickable', 'yes');
    expect(germany.getAttribute('data-fill')).toMatch(/^rgb\(/);
    expect(germany).toHaveAttribute('data-hover-cursor', 'pointer');

    // Narnia has no data -> neutral fill, not clickable
    expect(narnia).toHaveAttribute('data-fill', '#e2e8f0');
    expect(narnia).toHaveAttribute('data-clickable', 'no');
    expect(narnia).toHaveAttribute('data-hover-cursor', 'default');
  });

  it('does not render bubble markers in choropleth mode', () => {
    setGeographies(['Germany']);
    const widget = {
      config: { mode: 'choropleth' },
      data: [{ region: 'Germany', value: 10 }],
    };
    render(<MapWidget widget={widget} />);
    expect(screen.queryAllByTestId('marker')).toHaveLength(0);
  });

  it('calls onSelectRegion with the country name when an interactive geography is clicked', () => {
    setGeographies(['Germany', 'Narnia']);
    const onSelectRegion = vi.fn();
    const widget = {
      config: { mode: 'choropleth' },
      data: [{ region: 'Germany', value: 10 }],
    };
    render(<MapWidget widget={widget} onSelectRegion={onSelectRegion} />);

    fireEvent.click(screen.getByTestId('geo-Germany'));
    expect(onSelectRegion).toHaveBeenCalledWith('Germany');

    // Non-interactive geography has no onClick -> clicking does nothing
    onSelectRegion.mockClear();
    fireEvent.click(screen.getByTestId('geo-Narnia'));
    expect(onSelectRegion).not.toHaveBeenCalled();
  });

  it('shows/moves/hides a tooltip via geography hover handlers', () => {
    setGeographies(['Germany']);
    const widget = {
      config: { mode: 'choropleth' },
      data: [{ region: 'Germany', value: 4321 }],
    };
    render(<MapWidget widget={widget} />);
    const geo = screen.getByTestId('geo-Germany');

    fireEvent.mouseEnter(geo, { clientX: 50, clientY: 60 });
    const label = screen.getByText('Germany');
    expect(label).toBeInTheDocument();
    expect(screen.getByText((4321).toLocaleString(), { exact: false })).toBeInTheDocument();
    expect(label.closest('div')).toHaveStyle({ left: '62px', top: '72px' });

    fireEvent.mouseMove(geo, { clientX: 70, clientY: 80 });
    expect(label.closest('div')).toHaveStyle({ left: '82px', top: '92px' });

    fireEvent.mouseLeave(geo);
    expect(screen.queryByText('Germany')).not.toBeInTheDocument();
  });

  it('dims non-selected interactive geographies when a selection exists', () => {
    setGeographies(['Germany', 'France']);
    const widget = {
      config: { mode: 'choropleth' },
      data: [
        { region: 'Germany', value: 10 },
        { region: 'France', value: 20 },
      ],
    };
    render(<MapWidget widget={widget} selected="Germany" />);

    const germany = screen.getByTestId('geo-Germany');
    const france = screen.getByTestId('geo-France');

    // Selected -> not dimmed (opacity 1) + thicker stroke
    expect(germany).toHaveAttribute('data-opacity', '1');
    expect(germany).toHaveAttribute('data-strokewidth', '1.2');

    // Non-selected interactive -> dimmed (opacity 0.45) + thin stroke
    expect(france).toHaveAttribute('data-opacity', '0.45');
    expect(france).toHaveAttribute('data-strokewidth', '0.4');
  });

  it('renders neutral non-interactive geographies even with a selection (no dim/no hover accent)', () => {
    setGeographies(['Germany', 'Narnia']);
    const widget = {
      config: { mode: 'choropleth' },
      data: [{ region: 'Germany', value: 10 }],
    };
    render(<MapWidget widget={widget} selected="Germany" />);
    const narnia = screen.getByTestId('geo-Narnia');
    // dim requires interactive -> non-interactive stays opacity 1
    expect(narnia).toHaveAttribute('data-opacity', '1');
    // hover fill stays the base (neutral) fill, not the ACCENT
    expect(narnia).toHaveAttribute('data-hover-fill', '#e2e8f0');
  });

  it('treats an unknown mode value as bubble (default)', () => {
    const widget = {
      config: { mode: 'something-else' },
      data: [{ region: 'India', value: 3 }],
    };
    render(<MapWidget widget={widget} />);
    expect(screen.getAllByTestId('marker')).toHaveLength(1);
  });
});
