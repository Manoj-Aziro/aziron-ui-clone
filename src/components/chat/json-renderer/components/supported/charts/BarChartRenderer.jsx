import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from 'recharts';

import { CHART_COLORS, chartContainerClass, getCartesianConfig } from './common';

export function BarChartRenderer({ element }) {
  const { data, xKey, seriesKeys } = getCartesianConfig(element);

  return (
    <div className={chartContainerClass} data-testid="chart-barchart">
      <BarChart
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
          <Bar
            key={seriesKey}
            dataKey={seriesKey}
            fill={CHART_COLORS[index % CHART_COLORS.length]}
          />
        ))}
      </BarChart>
    </div>
  );
}
