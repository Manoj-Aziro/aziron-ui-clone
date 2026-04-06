/**
 * AppNode — renders a single AppComponentNode from the spec's component_tree.
 * Recursively renders children.
 *
 * Props:
 *   node                   — AppComponentNode
 *   appId                  — app UUID
 *   depth                  — nesting depth (for recursion)
 *   mockData               — optional {[componentId]: any[]} for pre-provision preview
 *   highlightedComponentIds — string[] of node IDs to highlight with amber border
 */
import { Skeleton } from '@/components/ui/skeleton';
import useLiveData from './useLiveData';
import AppMetricWidget from '../app-widgets/AppMetricWidget';
import AppChartWidget from '../app-widgets/AppChartWidget';
import AppTableWidget from '../app-widgets/AppTableWidget';
import AppTextWidget from '../app-widgets/AppTextWidget';
import AppFormWidget from '../app-widgets/AppFormWidget';
import SliderInput from '../app-widgets/SliderInput';
import SearchTypeahead from '../app-widgets/SearchTypeahead';
import BreakevenHeadline from '../app-widgets/BreakevenHeadline';
import MapChoropleth from '../app-widgets/MapChoropleth';
import MonteCarloChart from '../app-widgets/MonteCarloChart';
import CalculatorPanel from '../app-widgets/CalculatorPanel';
import DataFormWidget from '../app-widgets/DataFormWidget';
import CustomQueryWidget from '../app-widgets/CustomQueryWidget';
import PrometheusChartWidget from '../app-widgets/PrometheusChartWidget';
import LogsWidget from '../app-widgets/LogsWidget';
import TraceWidget from '../app-widgets/TraceWidget';
import ServiceHealthCard from '../app-widgets/ServiceHealthCard';

/** Map component_type → widget component */
const WIDGET_MAP = {
  // Core widgets
  metric_card:      AppMetricWidget,
  kpi_card:         AppMetricWidget,
  bar_chart:        AppChartWidget,
  line_chart:       AppChartWidget,
  area_chart:       AppChartWidget,
  pie_chart:        AppChartWidget,
  data_table:       AppTableWidget,
  table:            AppTableWidget,
  text:             AppTextWidget,
  markdown:         AppTextWidget,
  form:             AppFormWidget,
  // Extended / interactive widgets
  slider:           SliderInput,
  slider_input:     SliderInput,
  search:           SearchTypeahead,
  search_typeahead: SearchTypeahead,
  typeahead:        SearchTypeahead,
  breakeven:        BreakevenHeadline,
  breakeven_headline: BreakevenHeadline,
  map:              MapChoropleth,
  map_choropleth:   MapChoropleth,
  choropleth:       MapChoropleth,
  monte_carlo:      MonteCarloChart,
  simulation:       MonteCarloChart,
  calculator:       CalculatorPanel,
  calculator_panel: CalculatorPanel,
  data_form:        DataFormWidget,
  custom_query:     CustomQueryWidget,
  query_widget:     CustomQueryWidget,
  // Observability widgets
  prometheus:           PrometheusChartWidget,
  prometheus_chart:     PrometheusChartWidget,
  latency_heatmap:      PrometheusChartWidget,
  logs:                 LogsWidget,
  loki:                 LogsWidget,
  traces:               TraceWidget,
  trace:                TraceWidget,
  tempo:                TraceWidget,
  trace_timeline:       TraceWidget,
  trace_list:           TraceWidget,
  service_health_card:  ServiceHealthCard,
  service_health:       ServiceHealthCard,
  cost_breakdown_card:  AppChartWidget,
  cost_breakdown:       AppChartWidget,
  // Chart aliases used in generated specs
  heatmap:              AppChartWidget,
  scatter_chart:        AppChartWidget,
  scatter:              AppChartWidget,
  // Generic card with a data_source renders as a table fallback
  card:                 AppTableWidget,
  // Select / button / badge — unsupported leaf nodes, render nothing (handled by null Widget path)
};

const LAYOUT_CLASS = {
  grid:  'grid gap-3',
  flex:  'flex flex-wrap gap-3',
  stack: 'flex flex-col gap-3',
  row:   'flex flex-row gap-3',
};

// Types that are always layout containers (regardless of children)
const CONTAINER_TYPES = new Set(['row', 'column', 'stack', 'grid', 'tabs', 'tab_panel', 'section', 'card_group', 'card']);

const AppNode = ({ node, appId, depth = 0, mockData = null, highlightedComponentIds = [] }) => {
  // A node is a container if it has children OR is a structural layout type
  const nodeType = node.component_type ?? node.type ?? '';
  const isContainer = !!(node.children?.length) || CONTAINER_TYPES.has(nodeType);
  const hasDataSource = !!node.data_source_id;

  const isHighlighted = highlightedComponentIds.includes(node.id);

  // If mockData is provided for this node, skip live fetch
  const mockForNode = mockData?.[node.id] ?? null;
  const fetchAppId = mockForNode ? null : (hasDataSource ? appId : null);

  // Only leaf nodes with a data source fetch live data
  const { data: liveData, loading } = useLiveData(
    fetchAppId,
    hasDataSource ? node.data_source_id : null,
    (node.props?.refresh_ms ?? 30_000)
  );

  const resolvedData = mockForNode ?? liveData;

  const highlightClass = isHighlighted
    ? 'ring-2 ring-amber-400 ring-offset-1 rounded-xl'
    : '';

  // Container node — just render children in its layout
  if (isContainer) {
    // node.layout may be a string key ("row","grid") or an object ({col_span,row_span}).
    // Fall back to node.type as the layout key, then the generic grid default.
    const layoutKey = (typeof node.layout === 'string' ? node.layout : null) ?? nodeType ?? '';
    // 'row' type uses a 12-column CSS grid so children can declare col_span (1–12).
    const isRowGrid = nodeType === 'row';
    const layoutCls = isRowGrid
      ? 'grid grid-cols-12 gap-4'
      : (LAYOUT_CLASS[layoutKey] ?? 'flex flex-col gap-3');
    const colsCls = layoutKey === 'grid' && node.props?.cols
      ? `grid-cols-${Math.min(node.props.cols, 4)}`
      : '';
    return (
      <div
        className={`${layoutCls} ${colsCls} ${node.tailwind_css ?? ''} ${highlightClass}`}
        data-node-id={node.id}
      >
        {(node.children ?? []).map((child) => {
          // Apply col_span / row_span from the child's layout object.
          const childLayout = child.layout && typeof child.layout === 'object' ? child.layout : null;
          const childStyle = {};
          if (childLayout?.col_span) childStyle.gridColumn = `span ${childLayout.col_span}`;
          if (childLayout?.row_span) childStyle.gridRow = `span ${childLayout.row_span}`;
          return (
            <div key={child.id} style={childStyle}>
              <AppNode
                node={child}
                appId={appId}
                depth={depth + 1}
                mockData={mockData}
                highlightedComponentIds={highlightedComponentIds}
              />
            </div>
          );
        })}
      </div>
    );
  }

  // Leaf node — check component_type first, then fall back to type field
  const Widget = WIDGET_MAP[node.component_type] ?? WIDGET_MAP[node.type];

  if (!Widget) {
    // Raw JSX fallback — only safe because JSX comes from our own trusted backend
    if (node.jsx) {
      return (
        <div
          className={`${node.tailwind_css ?? ''} ${highlightClass}`}
          data-node-id={node.id}
        >
          {/* JSX is rendered server-side; raw HTML not injected here */}
          <pre className="text-xs text-muted-foreground overflow-auto max-h-32">{node.jsx}</pre>
        </div>
      );
    }
    return null;
  }

  if (loading && !resolvedData) {
    return <Skeleton className={`h-full min-h-[180px] rounded-xl ${highlightClass}`} />;
  }

  // Grid placement from layout object (col_span / row_span placed directly on the node).
  const layoutObj = node.layout && typeof node.layout === 'object' ? node.layout : null;
  const style = {
    gridColumn: layoutObj?.col_span ? `span ${layoutObj.col_span}` : undefined,
    gridRow: layoutObj?.row_span ? `span ${layoutObj.row_span}` : undefined,
  };

  return (
    <div style={style} data-node-id={node.id} className={`h-full ${highlightClass}`}>
      <Widget node={node} liveData={resolvedData} appId={appId} />
    </div>
  );
};

export default AppNode;
