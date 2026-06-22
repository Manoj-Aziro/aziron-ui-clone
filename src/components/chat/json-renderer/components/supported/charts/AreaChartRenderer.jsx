import { Area, AreaChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from 'recharts';

import { CHART_COLORS, chartContainerClass, getCartesianConfig } from './common';

export function AreaChartRenderer({ element }) {
  const { data, xKey, seriesKeys } = getCartesianConfig(element);

  return (
    <div className={chartContainerClass} data-testid="chart-areachart">
      <AreaChart
        width={560}
        height={280}
        data={data}
        margin={{ top: 12, right: 16, left: 8, bottom: 8 }}
      >
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey={xKey} />
        <YAxis />
        <Tooltip />
        <Legend />
        {seriesKeys.map((seriesKey, index) => (
          <Area
            key={seriesKey}
            type="monotone"
            dataKey={seriesKey}
            stroke={CHART_COLORS[index % CHART_COLORS.length]}
            fill={CHART_COLORS[index % CHART_COLORS.length]}
            fillOpacity={0.35}
          />
        ))}
      </AreaChart>
    </div>
  );
}
