import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';
import { CHART } from '../common/data';

export function PremiumTrendChart({ data, isLoading }) {
  if (isLoading) {
    return (
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="space-y-2">
            <Skeleton className="h-4 w-40 bg-secondary" />
            <Skeleton className="h-3 w-56 bg-secondary" />
          </div>
        </div>
        <Skeleton className="h-[180px] w-full rounded-lg bg-secondary" />
      </div>
    );
  }

  return (
    <div className="bg-card border border-border rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-sm font-semibold text-foreground">Premium trend by batch</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Last 7 batches · amounts in ₹ thousands
          </p>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: CHART.tick }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: CHART.tick }}
            axisLine={false}
            tickLine={false}
            domain={['auto', 'auto']}
            tickFormatter={(v) => `₹${v}k`}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 12,
              border: `1px solid ${CHART.tooltipBorder}`,
              fontSize: 12,
            }}
            formatter={(v) => [`₹${v}k`, 'Estimated premium']}
          />
          <Line
            type="monotone"
            dataKey="cost"
            stroke={CHART.primary}
            strokeWidth={2.5}
            dot={{ r: 4, fill: CHART.primary }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
