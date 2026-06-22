import CycleMetricCard from './CycleMetricCard';

export default function CycleMetricsGrid({ metrics }) {
  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <span className="text-sm text-muted-foreground">|||</span>
        <h3 className="text-sm font-semibold tracking-[0.18em] text-muted-foreground">
          CYCLE METRICS
        </h3>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <CycleMetricCard
            key={metric.id}
            icon={metric.icon}
            label={metric.label}
            value={metric.value}
            subtitle={metric.subtitle}
            trend={metric.trend}
          />
        ))}
      </div>
    </section>
  );
}
