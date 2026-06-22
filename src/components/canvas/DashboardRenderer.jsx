import { useState } from 'react';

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

import MapWidget from './MapWidget';
import KpiWidget from './widgets/KpiWidget';
import SegmentedWidget from './widgets/SegmentedWidget';
import DataTableWidget from './widgets/DataTableWidget';
import TabsWidget from './widgets/TabsWidget';
import HeatmapWidget from './widgets/HeatmapWidget';
import TreemapWidget from './widgets/TreemapWidget';
import RadarWidget from './widgets/RadarWidget';
import ScatterWidget from './widgets/ScatterWidget';
import GaugeWidget from './widgets/GaugeWidget';
import SankeyWidget from './widgets/SankeyWidget';
import { applyRegionFilter } from './regionFilter';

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

// Device-forced layouts for the static preview, so the device toggle actually changes the columns.
// (Tailwind sm:/lg: are viewport-based and wouldn't respond to a width-constrained preview box.)
const GRID_COLS = {
  mobile: 'grid-cols-1',
  tablet: 'grid-cols-2',
  desktop: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
};
const DEVICE_SPAN = {
  mobile: { 1: '', 2: '', 3: '' },
  tablet: { 1: '', 2: 'col-span-2', 3: 'col-span-2' },
  desktop: SPAN_CLASS,
};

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

// New chart-type widgets — rendered inside the titled CardWrapper. The self-surface widgets
// (kpi, segmented) and the filter-source segmented are handled specially in Widget().
const NEW_CHART = {
  datatable: DataTableWidget,
  tabs: TabsWidget,
  heatmap: HeatmapWidget,
  treemap: TreemapWidget,
  radar: RadarWidget,
  scatter: ScatterWidget,
  gauge: GaugeWidget,
  sankey: SankeyWidget,
};

function Widget({ widget, selectedRegion, onSelectRegion, filterKey }) {
  // Filter-source widgets render the FULL dataset (they drive the cross-filter).
  if (widget.type === 'map')
    return (
      <CardWrapper widget={widget}>
        <MapWidget widget={widget} selected={selectedRegion} onSelectRegion={onSelectRegion} />
      </CardWrapper>
    );
  if (widget.type === 'segmented')
    return (
      <SegmentedWidget
        widget={widget}
        rows={widget.data || []}
        selected={selectedRegion}
        onSelectRegion={onSelectRegion}
        filterKey={filterKey}
      />
    );

  // Cross-filter: feed the other renderers a region-filtered copy of the data. applyRegionFilter
  // returns the same array reference when nothing changes, so unaffected widgets keep their identity.
  const data = applyRegionFilter(widget.data, filterKey, selectedRegion);
  const w = data === widget.data ? widget : { ...widget, data };

  if (w.type === 'stat') return <StatWidget widget={w} />;
  if (w.type === 'kpi') return <KpiWidget widget={w} rows={w.data || []} />;
  if (w.type === 'pie')
    return (
      <CardWrapper widget={w}>
        <PieWidget widget={w} />
      </CardWrapper>
    );
  if (w.type === 'table') return <TableWidget widget={w} />;
  const ChartC = NEW_CHART[w.type];
  if (ChartC)
    return (
      <CardWrapper widget={w}>
        <ChartC widget={w} rows={w.data || []} />
      </CardWrapper>
    );
  return (
    <CardWrapper widget={w}>
      <BarOrLineOrArea widget={w} />
    </CardWrapper>
  );
}

export default function DashboardRenderer({ spec, deviceSize = 'desktop' }) {
  // The first map OR segmented widget is the cross-filter source; its key is the filter dimension.
  const widgets = Array.isArray(spec?.widgets) ? spec.widgets : [];
  const filterWidget = widgets.find((w) => w.type === 'map' || w.type === 'segmented');
  const filterKey = filterWidget
    ? filterWidget.config?.regionKey ||
      filterWidget.config?.filterKey ||
      filterWidget.config?.nameKey ||
      'region'
    : null;

  // Cross-filter selection. Reset it when a genuinely new/edited dashboard arrives (the widget id
  // set changes) via the "adjust state during render" pattern — not an effect — so the reset lands
  // before paint and doesn't fire on every poll that hands us a fresh spec object with the same widgets.
  const specSig = widgets.map((w) => w.id).join('|');
  const [selectedRegion, setSelectedRegion] = useState(null);
  const [prevSig, setPrevSig] = useState(specSig);
  if (specSig !== prevSig) {
    setPrevSig(specSig);
    setSelectedRegion(null);
  }

  if (widgets.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-10 text-sm text-muted-foreground">
        No dashboard yet — describe one in the chat to generate it.
      </div>
    );
  }

  const toggleRegion = (r) =>
    setSelectedRegion((cur) => (cur != null && String(cur) === String(r) ? null : r));

  return (
    <div className="mx-auto max-w-6xl p-6">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold">{spec.title || 'Dashboard'}</h1>
        {spec.description ? (
          <p className="mt-1 text-sm text-muted-foreground">{spec.description}</p>
        ) : null}
        {selectedRegion != null ? (
          <button
            type="button"
            onClick={() => setSelectedRegion(null)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full border bg-muted px-3 py-1 text-xs font-medium hover:bg-muted/70"
          >
            Region: {String(selectedRegion)} <span aria-hidden>✕</span>
          </button>
        ) : null}
      </header>
      <div className={`grid gap-4 ${GRID_COLS[deviceSize] || GRID_COLS.desktop}`}>
        {spec.widgets.map((widget) => (
          <div
            key={widget.id}
            className={(DEVICE_SPAN[deviceSize] || SPAN_CLASS)[widget.span] || ''}
          >
            <Widget
              widget={widget}
              selectedRegion={selectedRegion}
              onSelectRegion={toggleRegion}
              filterKey={filterKey}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
