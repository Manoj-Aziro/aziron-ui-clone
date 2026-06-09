import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const PALETTE = ['#6050DC', '#22c55e', '#f59e0b', '#06b6d4', '#ec4899', '#a855f7'];
const AXIS = '#94a3b8';
const GRID = '#e2e8f0';
const TOOLTIP = {
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: 12,
  color: '#0f172a',
  fontSize: 12,
};

const CHART_TYPES = ['bar', 'line', 'area'];

function Empty() {
  return (
    <div className="flex h-40 items-center justify-center text-sm text-slate-400">No data</div>
  );
}

function resolveKeys(tab, rows) {
  const first = rows[0] || {};
  const keys = Object.keys(first);
  const xKey = tab.xKey || keys[0] || 'name';
  const yKeys =
    tab.yKeys && tab.yKeys.length
      ? tab.yKeys
      : keys.filter((k) => k !== xKey && Number.isFinite(Number(first[k])));
  return { xKey, yKeys: yKeys.length ? yKeys : keys.slice(1) };
}

function ChartView({ tab, rows }) {
  const { xKey, yKeys } = resolveKeys(tab, rows);
  const axis = { stroke: AXIS, fontSize: 12 };
  const showLegend = yKeys.length > 1;
  const color = (i) => PALETTE[i % PALETTE.length];

  return (
    <ResponsiveContainer width="100%" height={224}>
      {tab.type === 'line' ? (
        <LineChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
          <XAxis dataKey={xKey} tickLine={false} axisLine={false} {...axis} />
          <YAxis tickLine={false} axisLine={false} width={44} {...axis} />
          <Tooltip contentStyle={TOOLTIP} />
          {showLegend ? <Legend wrapperStyle={{ fontSize: 12 }} /> : null}
          {yKeys.map((key, i) => (
            <Line
              key={key}
              type="monotone"
              dataKey={key}
              stroke={color(i)}
              strokeWidth={2}
              dot={false}
            />
          ))}
        </LineChart>
      ) : tab.type === 'area' ? (
        <AreaChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            {yKeys.map((key, i) => (
              <linearGradient key={key} id={`tabgrad-${i}-${key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color(i)} stopOpacity={0.4} />
                <stop offset="95%" stopColor={color(i)} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
          <XAxis dataKey={xKey} tickLine={false} axisLine={false} {...axis} />
          <YAxis tickLine={false} axisLine={false} width={44} {...axis} />
          <Tooltip contentStyle={TOOLTIP} />
          {showLegend ? <Legend wrapperStyle={{ fontSize: 12 }} /> : null}
          {yKeys.map((key, i) => (
            <Area
              key={key}
              type="monotone"
              dataKey={key}
              stroke={color(i)}
              strokeWidth={2}
              fill={`url(#tabgrad-${i}-${key})`}
            />
          ))}
        </AreaChart>
      ) : (
        <BarChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
          <XAxis dataKey={xKey} tickLine={false} axisLine={false} {...axis} />
          <YAxis tickLine={false} axisLine={false} width={44} {...axis} />
          <Tooltip contentStyle={TOOLTIP} cursor={{ fill: GRID, fillOpacity: 0.3 }} />
          {showLegend ? <Legend wrapperStyle={{ fontSize: 12 }} /> : null}
          {yKeys.map((key, i) => (
            <Bar key={key} dataKey={key} fill={color(i)} radius={[6, 6, 0, 0]} />
          ))}
        </BarChart>
      )}
    </ResponsiveContainer>
  );
}

function TableView({ tab, rows }) {
  const columns = tab.columns && tab.columns.length ? tab.columns : Object.keys(rows[0] || {});
  if (!columns.length) return <Empty />;

  return (
    <div className="-mx-1 max-h-72 overflow-auto">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 z-10 bg-white">
          <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
            {columns.map((col) => (
              <th key={col} scope="col" className="px-3 py-2 font-medium">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-slate-200 last:border-0">
              {columns.map((col) => (
                <td key={col} className="whitespace-nowrap px-3 py-2 text-slate-900">
                  {typeof row[col] === 'number'
                    ? row[col].toLocaleString()
                    : String(row[col] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function TabsWidget({ widget, rows }) {
  const cfg = widget.config || {};
  const data = Array.isArray(rows) ? rows : widget.data || [];
  const tabs = Array.isArray(cfg.tabs) ? cfg.tabs.filter(Boolean) : [];
  const [active, setActive] = useState('0');

  if (!tabs.length) return <Empty />;

  return (
    <Tabs value={active} onValueChange={setActive} className="w-full">
      <TabsList className="flex flex-wrap">
        {tabs.map((tab, i) => (
          <TabsTrigger key={i} value={String(i)}>
            {tab.label || `Tab ${i + 1}`}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab, i) => {
        const tabRows = Array.isArray(tab.data) ? tab.data : data;
        const isChart = CHART_TYPES.includes(tab.type);
        return (
          <TabsContent key={i} value={String(i)}>
            {!tabRows.length ? (
              <Empty />
            ) : isChart ? (
              <ChartView tab={tab} rows={tabRows} />
            ) : (
              <TableView tab={tab} rows={tabRows} />
            )}
          </TabsContent>
        );
      })}
    </Tabs>
  );
}
