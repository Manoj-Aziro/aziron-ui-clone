/**
 * MapChoropleth — MapLibre GL choropleth map.
 *
 * Props (from node.config / node.props):
 *   tileUrl        — vector tile URL template (optional)
 *   geojsonSource  — URL or inline GeoJSON for the choropleth layer
 *   joinKey        — property in GeoJSON features to join on (e.g. "zip")
 *   valueKey       — property in GeoJSON features holding the numeric value (e.g. "price")
 *   colorScale     — array of hex colors for quantile scale (default 5-step blue)
 *   initialCenter  — [lng, lat] default center (default [0, 30])
 *   initialZoom    — number (default 2)
 *   onFeatureClick — optional callback(properties)
 */
import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import * as d3 from 'd3';
import { useAppState } from '../app-renderer/AppStateContext';
import 'maplibre-gl/dist/maplibre-gl.css';

const DEFAULT_COLORS = ['#eff3ff', '#bdd7e7', '#6baed6', '#2171b5', '#084594'];

export default function MapChoropleth({ node }) {
  const cfg = node?.config ?? node?.props ?? {};
  const {
    geojsonSource,
    joinKey = 'id',
    valueKey = 'value',
    colorScale = DEFAULT_COLORS,
    initialCenter = [0, 30],
    initialZoom = 2,
    onFeatureClick,
  } = cfg;

  const { setAppStateKey } = useAppState();
  const mapRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
      center: initialCenter,
      zoom: initialZoom,
      attributionControl: false,
    });

    mapRef.current = map;

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    map.on('load', async () => {
      if (!geojsonSource) return;

      let geojson;
      if (typeof geojsonSource === 'string') {
        try {
          const res = await fetch(geojsonSource);
          geojson = await res.json();
        } catch {
          return;
        }
      } else {
        geojson = geojsonSource;
      }

      // Build quantile color scale from feature values
      const values = (geojson.features ?? [])
        .map((f) => f.properties?.[valueKey])
        .filter((v) => typeof v === 'number');

      const scale = d3.scaleQuantile().domain(values).range(colorScale);

      // Add color property to each feature
      const colored = {
        ...geojson,
        features: (geojson.features ?? []).map((f) => ({
          ...f,
          properties: {
            ...f.properties,
            __fill: scale(f.properties?.[valueKey]) ?? colorScale[0],
          },
        })),
      };

      map.addSource('choropleth', { type: 'geojson', data: colored });

      map.addLayer({
        id: 'choropleth-fill',
        type: 'fill',
        source: 'choropleth',
        paint: {
          'fill-color': ['get', '__fill'],
          'fill-opacity': 0.75,
        },
      });

      map.addLayer({
        id: 'choropleth-outline',
        type: 'line',
        source: 'choropleth',
        paint: {
          'line-color': '#fff',
          'line-width': 0.5,
        },
      });

      // Click → update AppStateContext
      map.on('click', 'choropleth-fill', (e) => {
        const props = e.features?.[0]?.properties ?? {};
        const selectedVal = props[joinKey];
        if (selectedVal != null) {
          setAppStateKey('selectedFeature', props);
          setAppStateKey(joinKey, selectedVal);
        }
        if (onFeatureClick) onFeatureClick(props);
      });

      map.on('mouseenter', 'choropleth-fill', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'choropleth-fill', () => {
        map.getCanvas().style.cursor = '';
      });
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      className="w-full rounded-xl overflow-hidden border border-border"
      style={{ minHeight: 320 }}
    />
  );
}
