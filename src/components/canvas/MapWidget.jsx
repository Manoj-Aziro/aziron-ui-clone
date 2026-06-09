import { useMemo, useState } from 'react';
import { ComposableMap, Geographies, Geography, Marker } from 'react-simple-maps';
import { scaleSqrt } from 'd3-scale';

import world from '@/assets/canvas/countries-110m.json';
import { centroidFor } from './regionCentroids';

// Geographic map widget. Two modes (config.mode):
//   - "bubble" (default): sized markers at region centroids — works with BROAD regions
//     (North America / EMEA / APAC …) via the regionCentroids lookup.
//   - "choropleth": whole countries filled by value — needs country-level rows keyed by
//     full English country names (matching the bundled world-atlas topojson).
// Clicking a region calls onSelectRegion; the dashboard then cross-filters the other widgets.
// MIRRORED in the aziron-canvas starter (src/widgets/MapWidget.jsx) with a dark palette.

const NEUTRAL = '#e2e8f0';
const NEUTRAL_STROKE = '#cbd5e1';
const ACCENT = '#6050DC';

// Manual light→accent ramp (avoids a d3-scale-chromatic dependency).
function ramp(t) {
  const a = [224, 231, 255];
  const b = [96, 80, 220];
  const x = Math.max(0, Math.min(1, t));
  const c = a.map((ch, i) => Math.round(ch + (b[i] - ch) * x));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

const normalize = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');

export default function MapWidget({ widget, rows: rowsProp, selected, onSelectRegion }) {
  const cfg = widget.config || {};
  const mode = cfg.mode === 'choropleth' ? 'choropleth' : 'bubble';
  const regionKey = cfg.regionKey || cfg.nameKey || 'region';
  const rows = useMemo(
    () => (Array.isArray(rowsProp) ? rowsProp : widget.data || []),
    [rowsProp, widget.data]
  );

  // Resolve the value field; fall back to the first numeric field if the configured key is absent.
  const valueKey = useMemo(() => {
    const k = cfg.valueKey || 'value';
    if (rows[0] && k in rows[0]) return k;
    const first = rows[0] || {};
    return Object.keys(first).find((kk) => typeof first[kk] === 'number') || k;
  }, [cfg.valueKey, rows]);

  const { byRegion, max } = useMemo(() => {
    const map = new Map();
    let mx = 0;
    for (const r of rows) {
      const v = Number(r[valueKey]);
      if (Number.isFinite(v)) {
        map.set(normalize(r[regionKey]), v);
        if (v > mx) mx = v;
      }
    }
    return { byRegion: map, max: mx || 1 };
  }, [rows, regionKey, valueKey]);

  const radius = useMemo(() => scaleSqrt().domain([0, max]).range([4, 26]), [max]);
  const [hover, setHover] = useState(null); // { label, value, x, y }

  const isSelected = (label) => selected != null && normalize(label) === normalize(selected);
  const hasSelection = selected != null;
  const fmt = (v) => (typeof v === 'number' ? v.toLocaleString() : v);

  return (
    <div className="relative">
      <ComposableMap
        projection="geoNaturalEarth1"
        projectionConfig={{ scale: 150 }}
        width={820}
        height={420}
        style={{ width: '100%', height: 'auto' }}
      >
        <Geographies geography={world}>
          {({ geographies }) =>
            geographies.map((geo) => {
              const name = geo.properties.name;
              const v = mode === 'choropleth' ? byRegion.get(normalize(name)) : undefined;
              const interactive = mode === 'choropleth' && v !== undefined;
              const selectedHere = interactive && isSelected(name);
              const dim = interactive && hasSelection && !selectedHere;
              const baseFill = v !== undefined ? ramp(v / max) : NEUTRAL;
              return (
                <Geography
                  key={geo.rsmKey}
                  geography={geo}
                  fill={baseFill}
                  stroke={NEUTRAL_STROKE}
                  strokeWidth={selectedHere ? 1.2 : 0.4}
                  style={{
                    default: { outline: 'none', opacity: dim ? 0.45 : 1 },
                    hover: {
                      outline: 'none',
                      fill: interactive ? ACCENT : baseFill,
                      cursor: interactive ? 'pointer' : 'default',
                      opacity: 1,
                    },
                    pressed: { outline: 'none' },
                  }}
                  onClick={interactive ? () => onSelectRegion?.(name) : undefined}
                  onMouseEnter={
                    interactive
                      ? (e) => setHover({ label: name, value: v, x: e.clientX, y: e.clientY })
                      : undefined
                  }
                  onMouseMove={
                    interactive
                      ? (e) => setHover((h) => (h ? { ...h, x: e.clientX, y: e.clientY } : h))
                      : undefined
                  }
                  onMouseLeave={interactive ? () => setHover(null) : undefined}
                />
              );
            })
          }
        </Geographies>

        {mode === 'bubble'
          ? rows.map((r, i) => {
              const coords = centroidFor(r[regionKey]);
              const v = Number(r[valueKey]);
              if (!coords || !Number.isFinite(v)) return null;
              const sel = isSelected(r[regionKey]);
              return (
                <Marker
                  key={`${r[regionKey]}-${i}`}
                  coordinates={coords}
                  onClick={() => onSelectRegion?.(r[regionKey])}
                  onMouseEnter={(e) =>
                    setHover({ label: r[regionKey], value: v, x: e.clientX, y: e.clientY })
                  }
                  onMouseMove={(e) =>
                    setHover((h) => (h ? { ...h, x: e.clientX, y: e.clientY } : h))
                  }
                  onMouseLeave={() => setHover(null)}
                  style={{
                    default: { cursor: 'pointer' },
                    hover: { cursor: 'pointer' },
                    pressed: {},
                  }}
                >
                  <circle
                    r={radius(v)}
                    fill={ACCENT}
                    fillOpacity={sel ? 0.9 : hasSelection ? 0.25 : 0.55}
                    stroke="#fff"
                    strokeWidth={sel ? 2 : 1}
                  />
                </Marker>
              );
            })
          : null}
      </ComposableMap>

      {hover ? (
        <div
          className="pointer-events-none fixed z-50 rounded-md border bg-white px-2 py-1 text-xs shadow-md"
          style={{ left: hover.x + 12, top: hover.y + 12 }}
        >
          <span className="font-medium">{hover.label}</span>: {fmt(hover.value)}
        </div>
      ) : null}
    </div>
  );
}
