import { CartesianGrid, Legend, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts';

import { chartContainerClass, getScatterConfig } from './common';

export function ScatterChartRenderer({ element }) {
  const data = getScatterConfig(element);

  return (
    <div className={chartContainerClass} data-testid="chart-scatterchart">
      <ScatterChart width={560} height={280} margin={{ top: 12, right: 16, left: 8, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis type="number" dataKey="x" name="X" />
        <YAxis type="number" dataKey="y" name="Y" />
        <Tooltip cursor={{ strokeDasharray: '3 3' }} />
        <Legend />
        <Scatter name="Series" data={data} fill="#3b82f6" />
      </ScatterChart>
    </div>
  );
}
