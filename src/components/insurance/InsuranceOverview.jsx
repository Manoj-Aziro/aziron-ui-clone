import InsuranceCycleCard from './InsuranceCycleCard';
import InsuranceCycleMetricsSection from './InsuranceCycleMetricsSection';

const MOCK_CYCLE_DATA = {
  cycle: {
    title: 'Cycle 1 — May 2026',
    dateRange: 'May 1 → May 15',
    cutoffDate: 'May 15, 2026',
    daysToProgram: 1,
    inBatch: 12,
  },
  completion: {
    percentage: 67,
  },
};

//TODO: Remove this code maybe dead code
export default function InsuranceOverview() {
  return (
    <div className="space-y-6">
      {/* Cycle Card */}
      <InsuranceCycleCard cycle={MOCK_CYCLE_DATA.cycle} completion={MOCK_CYCLE_DATA.completion} />

      <InsuranceCycleMetricsSection />
    </div>
  );
}
