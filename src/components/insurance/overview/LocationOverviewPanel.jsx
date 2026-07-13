import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import PropTypes from 'prop-types';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LabelList } from 'recharts';
import { CHART, STATUS_STACK } from '../common/data';
import LocationStatusTooltip from './LocationStatusTooltip';

const LOADING_LEGEND_SKELETONS = ['completed', 'pending', 'missed'];

export default function LocationOverviewPanel({
  data = [],
  subtitle = 'Enrollment status and premium by location · Q1 2026 Batch',
  isLoading,
}) {
  if (isLoading) {
    return (
      <Card hoverable={false} className="p-5 shadow-none space-y-4">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28 bg-secondary" />
          <Skeleton className="h-3 w-48 bg-secondary" />
        </div>
        <Skeleton className="h-[200px] w-full rounded-lg bg-secondary" />
        <div className="flex flex-wrap gap-3">
          {LOADING_LEGEND_SKELETONS.map((statusKey) => (
            <div key={statusKey} className="flex items-center gap-1.5">
              <Skeleton className="size-2 rounded-sm bg-secondary" />
              <Skeleton className="h-3 w-16 bg-secondary" />
            </div>
          ))}
        </div>
      </Card>
    );
  }

  if (data.length === 0) {
    return (
      <Card hoverable={false} className="p-5 shadow-none">
        <p className="text-[11px] font-semibold tracking-wide text-muted-foreground mb-1">
          Location overview
        </p>
        <p className="text-xs text-muted-foreground mb-4">{subtitle}</p>
        <p className="text-xs text-muted-foreground text-center py-6">
          No employees match this filter.
        </p>
      </Card>
    );
  }

  const chartHeight = Math.max(160, data.length * 48);
  const maxTotal = Math.max(...data.map((d) => d.total), 1);
  const chartData = data.map((d) => ({
    ...d,
    _trackTrail: Math.max(0, maxTotal - d.total),
  }));

  return (
    <Card hoverable={false} className="p-5 shadow-none">
      <div className="mb-4">
        <p className="text-[11px] font-semibold tracking-wide text-muted-foreground">
          Location overview
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
      </div>

      <ResponsiveContainer width="100%" height={chartHeight}>
        <BarChart
          data={chartData}
          layout="vertical"
          margin={{ top: 4, right: 40, left: 0, bottom: 4 }}
          barSize={22}
          barCategoryGap="32%"
        >
          <XAxis type="number" domain={[0, Math.ceil(maxTotal * 1.1)]} hide />
          <YAxis
            type="category"
            dataKey="short"
            width={38}
            tick={{ fontSize: 10, fill: CHART.tick, fontWeight: 600 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            content={<LocationStatusTooltip />}
            cursor={{ fill: 'var(--muted)', opacity: 0.35 }}
          />
          <Bar
            dataKey="completed"
            stackId="status"
            fill={STATUS_STACK.completed.fill}
            radius={[4, 0, 0, 4]}
            background={{ fill: 'var(--muted)', radius: 4 }}
          >
            <LabelList dataKey="completed" content={<LocationSegmentLabel />} />
          </Bar>
          <Bar dataKey="pending" stackId="status" fill={STATUS_STACK.pending.fill}>
            <LabelList dataKey="pending" content={<LocationSegmentLabel />} />
          </Bar>
          <Bar
            dataKey="missed"
            stackId="status"
            fill={STATUS_STACK.missed.fill}
            radius={[0, 4, 4, 0]}
          >
            <LabelList dataKey="missed" content={<LocationSegmentLabel />} />
          </Bar>
          <Bar dataKey="_trackTrail" stackId="status" fill="transparent" isAnimationActive={false}>
            <LabelList dataKey="total" content={<LocationBarTotalLabel />} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>

      <div className="flex flex-wrap gap-3 mt-3 mb-4">
        {Object.entries(STATUS_STACK).map(([key, { label, fill }]) => (
          <div key={key} className="flex items-center gap-1.5">
            <span className="size-2 rounded-sm flex-shrink-0" style={{ backgroundColor: fill }} />
            <span className="text-[10px] text-muted-foreground">{label}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

const locationDataShape = PropTypes.shape({
  completed: PropTypes.number,
  location: PropTypes.string,
  missed: PropTypes.number,
  pending: PropTypes.number,
  short: PropTypes.string,
  total: PropTypes.number.isRequired,
});

LocationOverviewPanel.propTypes = {
  data: PropTypes.arrayOf(locationDataShape),
  isLoading: PropTypes.bool,
  subtitle: PropTypes.string,
};

function LocationBarTotalLabel({ x, y, width, height, value }) {
  const total = Number(value);
  if (!total) return null;
  return (
    <text
      x={(x ?? 0) + (width ?? 0) + 8}
      y={(y ?? 0) + (height ?? 0) / 2}
      fill="var(--foreground)"
      fontSize={11}
      fontWeight={600}
      dominantBaseline="middle"
    >
      {total}
    </text>
  );
}

LocationBarTotalLabel.propTypes = {
  height: PropTypes.number,
  value: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  width: PropTypes.number,
  x: PropTypes.number,
  y: PropTypes.number,
};

function LocationSegmentLabel({ x, y, width, height, value, dataKey }) {
  const count = Number(value);
  if (!count || count < 2 || (width ?? 0) < 22) return null;
  const fill = dataKey === 'pending' ? '#422006' : '#ffffff';
  return (
    <text
      x={(x ?? 0) + (width ?? 0) / 2}
      y={(y ?? 0) + (height ?? 0) / 2}
      fill={fill}
      fontSize={9}
      fontWeight={600}
      textAnchor="middle"
      dominantBaseline="middle"
    >
      {count}
    </text>
  );
}

LocationSegmentLabel.propTypes = {
  dataKey: PropTypes.string,
  height: PropTypes.number,
  value: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  width: PropTypes.number,
  x: PropTypes.number,
  y: PropTypes.number,
};
