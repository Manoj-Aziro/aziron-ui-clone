import { useEffect, useState } from 'react';
import MetricCard from './MetricCard';
import ChartWidget from './ChartWidget';
import DataTableWidget from './DataTableWidget';
import { AppRenderer } from '@/components/pulse/app-renderer/AppRenderer';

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
 * All live data comes from the backend script runner via the /run endpoint — never
 * fetched directly from the browser (avoids CORS issues and keeps secrets server-side).
 *
 * Props:
 *   config     — DashboardConfig object (from API)
 *   widgetData — { [widgetId]: rows[] | scalar } populated after /run dispatch
 */
const DashboardRenderer = ({ config, widgetData = {}, appId }) => {
  // If this is an AppSpec v2/v3 config, delegate to AppRenderer
  if (config?.version === '2' || config?.version === 'v3' || config?.component_tree) {
    return <AppRenderer app={{ spec: config }} appId={appId} />;
  }
  const isLg = useIsLg();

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

        const liveData = widgetData[id];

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
