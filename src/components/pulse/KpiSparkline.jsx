import { Area, AreaChart, ResponsiveContainer } from 'recharts';

// Tiny axis-less area chart for KPI tiles. Renders nothing when the series is all zeros.
export default function KpiSparkline({ data, color = '#4468AE', height = 32 }) {
  if (!data || data.every((d) => !d.count)) return null;
  const gradientId = `kpi-spark-${color.replace('#', '')}`;
  return (
    <div className="mt-2 w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="count"
            stroke={color}
            strokeWidth={1.5}
            fill={`url(#${gradientId})`}
            isAnimationActive={false}
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
