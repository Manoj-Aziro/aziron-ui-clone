import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  Tooltip,
} from 'recharts';

import { CHART_COLORS, chartContainerClass, getRadarConfig } from './common';

export function RadarChartRenderer({ element }) {
  const { data, seriesKeys } = getRadarConfig(element);

  return (
    <div className={chartContainerClass} data-testid="chart-radarchart">
      <RadarChart width={560} height={280} data={data}>
        <PolarGrid />
        <PolarAngleAxis dataKey="subject" />
        <PolarRadiusAxis />
        <Tooltip />
        <Legend />
        {seriesKeys.map((seriesKey, index) => (
          <Radar
            key={seriesKey}
            name={seriesKey}
            dataKey={seriesKey}
            stroke={CHART_COLORS[index % CHART_COLORS.length]}
            fill={CHART_COLORS[index % CHART_COLORS.length]}
            fillOpacity={0.3}
          />
        ))}
      </RadarChart>
    </div>
  );
}
