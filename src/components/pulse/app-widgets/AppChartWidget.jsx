/**
 * AppChartWidget — renders Recharts charts (bar, line, area, pie) from live data.
 * Mirrors the existing ChartWidget.jsx but driven by an AppComponentNode.
 *
 * `liveData` shape expected: { columns: string[], rows: any[][] }
 * `node.props` used for static defaults / config keys.
 */
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const PALETTE = ['#6366f1', '#22d3ee', '#f59e0b', '#10b981', '#f43f5e', '#a78bfa', '#fb923c'];

/** Convert { columns, rows } to [{ col1: val, col2: val, ... }] for Recharts */
function toRecharts(data) {
  if (!data?.columns?.length || !data?.rows?.length) return [];
  return data.rows.map((row) =>
    Object.fromEntries(data.columns.map((col, i) => [col, row[i]]))
  );
}

const AppChartWidget = ({ node, liveData }) => {
  const props = node?.props ?? {};
  const chartType = props.chart_type ?? node?.component_type ?? 'bar_chart';
  const title = props.title ?? node?.label ?? '';
  const xKey = props.x_key ?? (liveData?.columns?.[0] ?? 'x');
  const yKeys = props.y_keys ?? (liveData?.columns?.slice(1) ?? ['y']);
  const chartData = toRecharts(liveData);

  const renderChart = () => {
    if (!chartData.length) {
      return (
        <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
          No data
        </div>
      );
    }

    const shared = {
      data: chartData,
      margin: { top: 4, right: 8, left: 0, bottom: 0 },
    };

    if (chartType === 'pie_chart') {
      const key = yKeys[0] ?? 'value';
      return (
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={chartData} dataKey={key} nameKey={xKey} outerRadius="70%">
              {chartData.map((_, i) => (
                <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
              ))}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      );
    }

    const ChartComp = chartType === 'line_chart' ? LineChart : chartType === 'area_chart' ? AreaChart : BarChart;
    const SeriesComp = chartType === 'line_chart' ? Line : chartType === 'area_chart' ? Area : Bar;

    return (
      <ResponsiveContainer width="100%" height="100%">
        <ChartComp {...shared}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
          <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} />
          <Tooltip />
          <Legend />
          {yKeys.map((k, i) => (
            <SeriesComp
              key={k}
              type="monotone"
              dataKey={k}
              fill={PALETTE[i % PALETTE.length]}
              stroke={PALETTE[i % PALETTE.length]}
              fillOpacity={chartType === 'area_chart' ? 0.3 : 1}
            />
          ))}
        </ChartComp>
      </ResponsiveContainer>
    );
  };

  return (
    <Card className={`h-full flex flex-col ${node?.tailwind_css ?? ''}`}>
      {title && (
        <CardHeader className="pb-1">
          <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        </CardHeader>
      )}
      <CardContent className="flex-1 pt-0 pb-3">{renderChart()}</CardContent>
    </Card>
  );
};

export default AppChartWidget;
