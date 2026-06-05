import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

// Renders a DashboardSpec (the same shape the generated pod app uses) so the preview
// matches the hosted dashboard. Pure, deterministic — never executes generated code.

const PALETTE = ['#6050DC', '#22c55e', '#f59e0b', '#06b6d4', '#ec4899', '#a855f7'];
const axis = { stroke: '#94a3b8', fontSize: 12 };
const tooltipStyle = {
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: 12,
  color: '#0f172a',
  fontSize: 12,
};

const SPAN_CLASS = { 1: 'lg:col-span-1', 2: 'lg:col-span-2', 3: 'lg:col-span-3' };

function keysOf(rows) {
  return Object.keys(rows?.[0] || {});
}

function StatWidget({ widget }) {
  const cfg = widget.config || {};
  const row = (widget.data && widget.data[0]) || {};
  const value = row[cfg.valueKey || 'value'];
  const delta = cfg.deltaKey ? row[cfg.deltaKey] : undefined;
  const up = Number(delta) >= 0;
  const formatted =
    value === null || value === undefined
      ? '—'
      : cfg.unit === '$'
        ? `$${Number(value).toLocaleString()}`
        : Number.isNaN(Number(value))
          ? String(value)
          : cfg.unit
            ? `${Number(value).toLocaleString()} ${cfg.unit}`
            : Number(value).toLocaleString();

  return (
    <div className="rounded-2xl border bg-card p-5 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {widget.title}
      </p>
      <div className="mt-2 flex items-end justify-between">
        <span className="text-3xl font-semibold">{formatted}</span>
        {delta !== undefined && delta !== null ? (
          <span className={`text-sm font-medium ${up ? 'text-emerald-600' : 'text-red-500'}`}>
            {up ? '▲' : '▼'} {Math.abs(Number(delta))}%
          </span>
        ) : null}
      </div>
    </div>
  );
}

// Card shell only. ResponsiveContainer must wrap the chart element DIRECTLY (inside each
// chart renderer) — Recharts injects width/height by cloning its direct child, so wrapping a
// custom component here would render 0×0 charts.
function CardWrapper({ widget, children }) {
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-sm">
      <h3 className="mb-3 text-sm font-semibold">{widget.title}</h3>
      {children}
    </div>
  );
}

function BarOrLineOrArea({ widget }) {
  const cfg = widget.config || {};
  const rows = widget.data || [];
  const xKey = cfg.xKey || keysOf(rows)[0];
  const yKeys = cfg.yKeys?.length ? cfg.yKeys : [keysOf(rows)[1]].filter(Boolean);
  const common = (
    <>
      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
      <XAxis dataKey={xKey} tickLine={false} axisLine={false} {...axis} />
      <YAxis tickLine={false} axisLine={false} {...axis} />
      <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(96,80,220,0.06)' }} />
      {yKeys.length > 1 ? <Legend wrapperStyle={{ fontSize: 12 }} /> : null}
    </>
  );

  if (widget.type === 'line') {
    return (
      <ResponsiveContainer width="100%" height={224}>
        <LineChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          {common}
          {yKeys.map((k, i) => (
            <Line
              key={k}
              type="monotone"
              dataKey={k}
              stroke={PALETTE[i % PALETTE.length]}
              strokeWidth={2}
              dot={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    );
  }
  if (widget.type === 'area') {
    return (
      <ResponsiveContainer width="100%" height={224}>
        <AreaChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            {yKeys.map((k, i) => (
              <linearGradient key={k} id={`g-${widget.id}-${i}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={PALETTE[i % PALETTE.length]} stopOpacity={0.4} />
                <stop offset="95%" stopColor={PALETTE[i % PALETTE.length]} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          {common}
          {yKeys.map((k, i) => (
            <Area
              key={k}
              type="monotone"
              dataKey={k}
              stroke={PALETTE[i % PALETTE.length]}
              strokeWidth={2}
              fill={`url(#g-${widget.id}-${i})`}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={224}>
      <BarChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        {common}
        {yKeys.map((k, i) => (
          <Bar key={k} dataKey={k} fill={PALETTE[i % PALETTE.length]} radius={[6, 6, 0, 0]} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

function PieWidget({ widget }) {
  const cfg = widget.config || {};
  const rows = widget.data || [];
  const nameKey = cfg.nameKey || keysOf(rows)[0];
  const valueKey = cfg.valueKey || keysOf(rows)[1] || 'value';
  return (
    <ResponsiveContainer width="100%" height={224}>
      <PieChart>
        <Pie
          data={rows}
          dataKey={valueKey}
          nameKey={nameKey}
          innerRadius={50}
          outerRadius={80}
          paddingAngle={2}
        >
          {rows.map((_, i) => (
            <Cell key={i} fill={PALETTE[i % PALETTE.length]} stroke="#fff" />
          ))}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

function TableWidget({ widget }) {
  const cfg = widget.config || {};
  const rows = widget.data || [];
  const columns = cfg.columns?.length ? cfg.columns : keysOf(rows);
  if (!rows.length) {
    return (
      <div className="rounded-2xl border bg-card p-5 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold">{widget.title}</h3>
        <div className="flex h-24 items-center justify-center text-xs text-muted-foreground">
          No data
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-sm">
      <h3 className="mb-3 text-sm font-semibold">{widget.title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b text-xs uppercase tracking-wide text-muted-foreground">
              {columns.map((c) => (
                <th key={c} className="px-3 py-2 font-medium">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-b last:border-0">
                {columns.map((c) => (
                  <td key={c} className="px-3 py-2">
                    {typeof row[c] === 'number' ? row[c].toLocaleString() : String(row[c] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Widget({ widget }) {
  if (widget.type === 'stat') return <StatWidget widget={widget} />;
  if (widget.type === 'pie')
    return (
      <CardWrapper widget={widget}>
        <PieWidget widget={widget} />
      </CardWrapper>
    );
  if (widget.type === 'table') return <TableWidget widget={widget} />;
  return (
    <CardWrapper widget={widget}>
      <BarOrLineOrArea widget={widget} />
    </CardWrapper>
  );
}

export default function DashboardRenderer({ spec }) {
  if (!spec || !Array.isArray(spec.widgets) || spec.widgets.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-10 text-sm text-muted-foreground">
        No dashboard yet — describe one in the chat to generate it.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl p-6">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold">{spec.title || 'Dashboard'}</h1>
        {spec.description ? (
          <p className="mt-1 text-sm text-muted-foreground">{spec.description}</p>
        ) : null}
      </header>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {spec.widgets.map((widget) => (
          <div key={widget.id} className={SPAN_CLASS[widget.span] || 'lg:col-span-1'}>
            <Widget widget={widget} />
          </div>
        ))}
      </div>
    </div>
  );
}
