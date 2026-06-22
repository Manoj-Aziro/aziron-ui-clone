import { CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';

import { CHART_COLORS, chartContainerClass, getCartesianConfig } from './common';

export function LineGraphRenderer({ element }) {
  const { data, xKey, seriesKeys } = getCartesianConfig(element);

  return (
    <div className={chartContainerClass} data-testid="chart-linegraph">
      <LineChart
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
          <Line
            key={seriesKey}
            type="monotone"
            dataKey={seriesKey}
            stroke={CHART_COLORS[index % CHART_COLORS.length]}
            strokeWidth={2}
            dot={{ r: 2 }}
          />
        ))}
      </LineChart>
    </div>
  );
}

export const LineChartRenderer = LineGraphRenderer;
