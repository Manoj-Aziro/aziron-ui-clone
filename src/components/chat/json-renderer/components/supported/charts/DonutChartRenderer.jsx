import { Cell, Legend, Pie, PieChart, Tooltip } from 'recharts';

import { CHART_COLORS, chartContainerClass, getPieConfig } from './common';

export function DonutChartRenderer({ element }) {
  const data = getPieConfig(element);

  return (
    <div className={chartContainerClass} data-testid="chart-donutchart">
      <PieChart width={560} height={280}>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="50%"
          innerRadius={55}
          outerRadius={90}
          label
        >
          {data.map((entry, index) => (
            <Cell
              key={`cell-${entry.name}-${index}`}
              fill={CHART_COLORS[index % CHART_COLORS.length]}
            />
          ))}
        </Pie>
        <Tooltip />
        <Legend />
      </PieChart>
    </div>
  );
}
