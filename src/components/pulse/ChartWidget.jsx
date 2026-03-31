import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart3 } from 'lucide-react';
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

const PALETTE = ['#6366f1', '#22c55e', '#f59e0b', '#f43f5e', '#0ea5e9', '#a855f7', '#14b8a6', '#fb923c'];

const GRID_COLOR = 'rgba(148,163,184,0.2)';
const AXIS_COLOR = '#94a3b8';
const AXIS_STYLE = { fontSize: 11, fill: AXIS_COLOR };
const LEGEND_STYLE = { fontSize: 12, paddingTop: 8 };

const EmptyChart = () => (
  <div className="h-full flex flex-col items-center justify-center gap-2 text-center p-4">
    <div className="rounded-full bg-muted/60 p-2.5">
      <BarChart3 className="h-4 w-4 text-muted-foreground/50" />
    </div>
    <p className="text-xs text-muted-foreground leading-snug max-w-[180px]">
      No data — connect a data source to populate this chart
    </p>
  </div>
);

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: 'hsl(var(--card))',
        border: '1px solid hsl(var(--border))',
        borderRadius: 8,
        padding: '8px 12px',
        boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
        fontSize: 12,
        minWidth: 120,
      }}
    >
      {label != null && label !== '' && (
        <p style={{ marginBottom: 6, fontWeight: 600, color: 'hsl(var(--foreground))' }}>{label}</p>
      )}
      {payload.map((entry, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: i > 0 ? 3 : 0 }}>
          <span
            style={{
              display: 'inline-block',
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: entry.color ?? entry.fill ?? PALETTE[i % PALETTE.length],
              flexShrink: 0,
            }}
          />
          <span style={{ color: AXIS_COLOR }}>{entry.name}</span>
          <span style={{ fontWeight: 600, color: 'hsl(var(--foreground))', marginLeft: 'auto', paddingLeft: 8 }}>
            {typeof entry.value === 'number' ? entry.value.toLocaleString() : entry.value}
          </span>
        </div>
      ))}
    </div>
  );
};

const yFmt = (v) => {
  if (typeof v !== 'number') return v;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}k`;
  return v;
};

// IMPORTANT: Must be an array, NOT a fragment — Recharts does not unwrap fragments
function makeAxes(xKey) {
  return [
    <CartesianGrid key="grid" strokeDasharray="4 4" stroke={GRID_COLOR} vertical={false} />,
    <XAxis
      key="xaxis"
      dataKey={xKey}
      tick={AXIS_STYLE}
      axisLine={{ stroke: GRID_COLOR }}
      tickLine={false}
      dy={4}
      interval="preserveStartEnd"
    />,
    <YAxis
      key="yaxis"
      tick={AXIS_STYLE}
      axisLine={false}
      tickLine={false}
      width={44}
      tickFormatter={yFmt}
    />,
    <Tooltip key="tooltip" content={<CustomTooltip />} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />,
    <Legend key="legend" iconType="circle" iconSize={8} wrapperStyle={LEGEND_STYLE} />,
  ];
}

const ChartWidget = ({ type, title, config, data }) => {
  const chartData = data?.length > 0 ? data : config?.data ?? [];

  const renderChart = () => {
    if (type === 'pie_chart') {
      return (
        <PieChart>
          <Pie
            data={chartData}
            dataKey={config.value_key}
            nameKey={config.name_key}
            cx="50%"
            cy="45%"
            outerRadius="58%"
            innerRadius="28%"
            paddingAngle={2}
            strokeWidth={0}
          >
            {chartData.map((_, i) => (
              <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip />} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={LEGEND_STYLE} />
        </PieChart>
      );
    }

    const yKeys = config?.y_keys ?? [];
    const xKey = config?.x_key ?? 'name';
    const axes = makeAxes(xKey);

    if (type === 'line_chart') {
      return (
        <LineChart data={chartData} margin={{ top: 6, right: 16, bottom: 0, left: 0 }}>
          {axes}
          {yKeys.map((yk, i) => (
            <Line
              key={yk.key}
              type="monotone"
              dataKey={yk.key}
              name={yk.label ?? yk.key}
              stroke={yk.color ?? PALETTE[i % PALETTE.length]}
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 5, strokeWidth: 0 }}
            />
          ))}
        </LineChart>
      );
    }

    if (type === 'area_chart') {
      return (
        <AreaChart data={chartData} margin={{ top: 6, right: 16, bottom: 0, left: 0 }}>
          {axes}
          {yKeys.map((yk, i) => {
            const color = yk.color ?? PALETTE[i % PALETTE.length];
            return (
              <Area
                key={yk.key}
                type="monotone"
                dataKey={yk.key}
                name={yk.label ?? yk.key}
                stroke={color}
                fill={color}
                fillOpacity={0.15}
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 5, strokeWidth: 0 }}
              />
            );
          })}
        </AreaChart>
      );
    }

    // Default: bar_chart
    return (
      <BarChart data={chartData} barCategoryGap="35%" margin={{ top: 6, right: 16, bottom: 0, left: 0 }}>
        {axes}
        {yKeys.map((yk, i) => (
          <Bar
            key={yk.key}
            dataKey={yk.key}
            name={yk.label ?? yk.key}
            fill={yk.color ?? PALETTE[i % PALETTE.length]}
            radius={[4, 4, 0, 0]}
            maxBarSize={48}
          />
        ))}
      </BarChart>
    );
  };

  return (
    <Card className="h-full flex flex-col hover:shadow-md transition-shadow duration-200">
      <CardHeader className="pb-1 pt-4 shrink-0">
        <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wide truncate">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 min-h-0 pb-4 pt-1">
        {chartData.length === 0 ? (
          <EmptyChart />
        ) : (
          <ResponsiveContainer width="100%" height="100%" minHeight={220}>
            {renderChart()}
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
};

export default ChartWidget;
