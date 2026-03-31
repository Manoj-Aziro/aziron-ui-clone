import { useEffect, useReducer, useState } from 'react';
import MetricCard from './MetricCard';
import ChartWidget from './ChartWidget';
import DataTableWidget from './DataTableWidget';

/** Resolve a dot-notation path inside an object. */
function resolvePath(obj, path) {
  if (!path) return obj;
  return path.split('.').reduce((acc, key) => acc?.[key], obj);
}

/** For a metric_card with api_endpoint + value_key, extract a scalar value. */
function resolveMetricValue(obj, valueKey) {
  if (!valueKey) return obj;
  return valueKey.split('.').reduce((acc, k) => acc?.[k], obj);
}

/** Fetch data for a single widget's api_endpoint. */
async function fetchWidgetData(wCfg, type) {
  if (!wCfg?.api_endpoint) return null;
  try {
    const res = await fetch(wCfg.api_endpoint, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const json = await res.json();

    if (type === 'metric_card') {
      const val = resolveMetricValue(json, wCfg.value_key);
      return typeof val === 'number' || typeof val === 'string' ? val : null;
    }

    const arr = resolvePath(json, wCfg.data_path ?? '');
    return Array.isArray(arr) ? arr : null;
  } catch {
    return null;
  }
}

function apiDataReducer(state, action) {
  switch (action.type) {
    case 'SET': return { ...state, [action.id]: action.data };
    case 'RESET': return {};
    default: return state;
  }
}

/** True when the viewport is at least `lg` (1024 px). */
function useIsLg() {
  const [isLg, setIsLg] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const handler = (e) => setIsLg(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return isLg;
}

/**
 * DashboardRenderer reads a DashboardConfig JSON and renders a CSS grid of widgets.
 *
 * Layout:
 *   - Mobile  (< sm): 1 column, auto-flow
 *   - Tablet  (sm–lg): 2 columns, auto-flow
 *   - Desktop (lg+):   4 columns, exact col/row positioning from config
 *
 * Props:
 *   config     — DashboardConfig object (from API)
 *   widgetData — { [widgetId]: rows[] } live data merged in after /run (takes precedence)
 */
const DashboardRenderer = ({ config, widgetData = {} }) => {
  const [apiData, dispatch] = useReducer(apiDataReducer, {});
  const isLg = useIsLg();

  useEffect(() => {
    if (!config?.widgets?.length) return;
    dispatch({ type: 'RESET' });

    for (const widget of config.widgets) {
      const { id, type, config: wCfg } = widget;
      if (!wCfg?.api_endpoint) continue;

      fetchWidgetData(wCfg, type).then((data) => {
        if (data !== null) dispatch({ type: 'SET', id, data });
      });
    }
  // Re-fetch whenever the config changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);

  if (!config?.widgets?.length) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground text-sm">
        No widgets configured
      </div>
    );
  }

  return (
    <div
      className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
      style={isLg ? { gridAutoRows: 'minmax(260px, auto)' } : undefined}
    >
      {config.widgets.map((widget) => {
        const { id, type, title, position, config: wCfg } = widget;
        const { col = 0, row = 0, col_span = 1, row_span = 1 } = position ?? {};

        const liveData = widgetData[id] ?? apiData[id];

        // On desktop use exact grid placement; on smaller screens let CSS auto-place
        const gridStyle = isLg
          ? {
              gridColumn: `${col + 1} / span ${col_span}`,
              gridRow: `${row + 1} / span ${row_span}`,
            }
          : {};

        return (
          <div key={id} style={gridStyle} className="min-h-[260px]">
            {type === 'metric_card' && (
              <MetricCard title={title} config={wCfg} data={liveData} />
            )}
            {(type === 'bar_chart' || type === 'line_chart' || type === 'area_chart' || type === 'pie_chart') && (
              <ChartWidget type={type} title={title} config={wCfg} data={liveData} />
            )}
            {type === 'data_table' && (
              <DataTableWidget title={title} config={wCfg} data={liveData} />
            )}
          </div>
        );
      })}
    </div>
  );
};

export default DashboardRenderer;
