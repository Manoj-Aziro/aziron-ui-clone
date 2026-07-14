import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// react-simple-maps relies on real DOM measurement / topojson; stub to lightweight passthroughs
// that still exercise the render-prop and Marker click/hover branches.
vi.mock('react-simple-maps', () => ({
  ComposableMap: ({ children }) => <div data-testid="map">{children}</div>,
  Geographies: ({ children, geography }) =>
    typeof children === 'function' ? children({ geographies: geography?.__geos || [] }) : children,
  Geography: ({ onClick, onMouseEnter, onMouseLeave, onMouseMove, ...rest }) => (
    <button
      type="button"
      data-testid="geo"
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      {...rest}
    />
  ),
  Marker: ({ children, onClick, onMouseEnter, onMouseMove, onMouseLeave }) => (
    <button
      type="button"
      data-testid="marker"
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
    >
      {children}
    </button>
  ),
}));

// Bundle a small fake geographies list so the choropleth render prop has something to map.
vi.mock('@/assets/canvas/countries-110m.json', () => ({
  default: {
    __geos: [
      { rsmKey: 'g-us', properties: { name: 'United States' } },
      { rsmKey: 'g-fr', properties: { name: 'France' } },
    ],
  },
}));

import MapWidget from '../MapWidget';

describe('MapWidget', () => {
  it('renders bubble markers from rows with known centroids', () => {
    const rows = [
      { region: 'North America', value: 100 },
      { region: 'Europe', value: 50 },
      { region: 'Atlantis', value: 10 }, // unknown centroid -> skipped
    ];
    const onSelectRegion = vi.fn();
    const { getAllByTestId } = render(
      <MapWidget
        widget={{ config: {} }}
        rows={rows}
        selected={null}
        onSelectRegion={onSelectRegion}
      />
    );
    const markers = getAllByTestId('marker');
    expect(markers.length).toBe(2);

    fireEvent.mouseEnter(markers[0]);
    fireEvent.mouseMove(markers[0]);
    fireEvent.click(markers[0]);
    fireEvent.mouseLeave(markers[0]);
    expect(onSelectRegion).toHaveBeenCalledWith('North America');
  });

  it('renders choropleth geographies and handles interaction on filled countries', () => {
    const rows = [
      { region: 'United States', value: 80 },
      { region: 'France', value: 40 },
    ];
    const onSelectRegion = vi.fn();
    const { getAllByTestId } = render(
      <MapWidget
        widget={{ config: { mode: 'choropleth' } }}
        rows={rows}
        selected="United States"
        onSelectRegion={onSelectRegion}
      />
    );
    const geos = getAllByTestId('geo');
    expect(geos.length).toBe(2);
    fireEvent.mouseEnter(geos[1]);
    fireEvent.mouseMove(geos[1]);
    fireEvent.click(geos[1]);
    fireEvent.mouseLeave(geos[1]);
    expect(onSelectRegion).toHaveBeenCalledWith('France');
  });

  it('resolves value key fallback to first numeric field and uses widget.data', () => {
    const widget = {
      config: { regionKey: 'region', valueKey: 'missing' },
      data: [{ region: 'India', count: 5 }],
    };
    const { getAllByTestId } = render(
      <MapWidget widget={widget} selected={null} onSelectRegion={vi.fn()} />
    );
    expect(getAllByTestId('marker').length).toBe(1);
  });
});
