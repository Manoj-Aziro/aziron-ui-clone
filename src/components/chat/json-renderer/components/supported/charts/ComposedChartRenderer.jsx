import { Bar, CartesianGrid, ComposedChart, Legend, Line, Tooltip, XAxis, YAxis } from 'recharts';

import { CHART_COLORS, chartContainerClass, getCartesianConfig } from './common';

export function ComposedChartRenderer({ element }) {
  const { data, xKey, seriesKeys } = getCartesianConfig(element);

  return (
    <div className={chartContainerClass} data-testid="chart-composedchart">
      <ComposedChart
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
        {seriesKeys.slice(0, 1).map((seriesKey, index) => (
          <Bar
            key={`bar-${seriesKey}`}
            dataKey={seriesKey}
            fill={CHART_COLORS[index % CHART_COLORS.length]}
          />
        ))}
        {seriesKeys.slice(1).map((seriesKey, index) => (
          <Line
            key={`line-${seriesKey}`}
            type="monotone"
            dataKey={seriesKey}
            stroke={CHART_COLORS[(index + 1) % CHART_COLORS.length]}
            strokeWidth={2}
          />
        ))}
      </ComposedChart>
    </div>
  );
}
