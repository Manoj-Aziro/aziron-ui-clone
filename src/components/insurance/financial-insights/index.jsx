import { useMemo } from 'react';
import { BATCH_CONFIGS, BATCH_TREND, LOCATION_COST } from '../common/data';
import { FinancialStats } from './FinancialStats';
import { PremiumTrendChart } from './PremiumTrendChart';
import { DependentCostTable } from './DependentCostTable';
import { LocationCostTable } from './LocationCostTable';
import { ReportDownloadsPanel } from './ReportDownloadsPanel';
import {
  getFilteredEmployees,
  buildDependentCostDistribution,
  buildLocationCostFromEmployees,
} from './utils';

export default function FinancialTab({ filterMode, activeBatch, fromDate, toDate }) {
  const filteredEmps = useMemo(
    () => getFilteredEmployees({ filterMode, activeBatch, fromDate, toDate }),
    [filterMode, activeBatch, fromDate, toDate]
  );

  const selectedBatch =
    filterMode === 'batch' ? BATCH_CONFIGS.find((b) => b.id === activeBatch) : null;

  const locationData = buildLocationCostFromEmployees(filteredEmps);
  const locationRows = locationData.length > 0 ? locationData : LOCATION_COST;

  const totalPremium =
    filterMode === 'batch' && selectedBatch
      ? selectedBatch.totalPremium
      : filteredEmps.filter((e) => e.status === 'approved').reduce((s, e) => s + e.cost, 0);

  const totalEmployees = locationRows.reduce((s, d) => s + d.employees, 0);
  const totalEnrolled = locationRows.reduce((s, d) => s + d.enrolled, 0);
  const avgCostPerEmp =
    totalEnrolled > 0 ? Math.round(totalPremium / totalEnrolled) : 0;
  const utilizationPct =
    totalEmployees > 0 ? Math.round((totalEnrolled / totalEmployees) * 100) : 0;

  const dependentCostDist = useMemo(
    () => buildDependentCostDistribution(filteredEmps),
    [filteredEmps]
  );

  const dependentTableSubtitle =
    filterMode === 'batch' && selectedBatch
      ? `${selectedBatch.label} · ${selectedBatch.dateRange}`
      : `${fromDate} – ${toDate}`;

  return (
    <div className="space-y-5">
      <div className="space-y-5">
        <FinancialStats
          totalPremium={totalPremium}
          avgCostPerEmp={avgCostPerEmp}
          utilizationPct={utilizationPct}
          totalEnrolled={totalEnrolled}
          totalEmployees={totalEmployees}
        />

        <PremiumTrendChart data={BATCH_TREND} />

        <DependentCostTable
          rows={dependentCostDist.rows}
          totals={dependentCostDist.totals}
          subtitle={dependentTableSubtitle}
        />

        <LocationCostTable rows={locationRows} showWarning={locationData.length === 0} />
      </div>

      <ReportDownloadsPanel
        layout="horizontal"
        filterMode={filterMode}
        activeBatch={activeBatch}
        fromDate={fromDate}
        toDate={toDate}
      />
    </div>
  );
}
