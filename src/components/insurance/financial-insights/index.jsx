import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Skeleton } from '@/components/ui/skeleton';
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
import { fetchEmployees, fetchEmployeeDependents } from '../overview/api-employees';
import { fetchBatchTrend, fetchLocationCost } from './api-financials';
import { fetchBatchConfigs } from '../common/api-batches';

export default function FinancialTab({ filterMode, activeBatch, fromDate, toDate }) {
  const {
    data: employees,
    isLoading: isLoadingEmployees,
    isError: isErrorEmployees,
    error: errorEmployees,
    refetch: refetchEmployees,
  } = useQuery({
    queryKey: ['employees'],
    queryFn: fetchEmployees,
  });

  const {
    data: batchConfigs,
    isLoading: isLoadingBatchConfigs,
  } = useQuery({
    queryKey: ['batch-configs'],
    queryFn: fetchBatchConfigs,
  });

  const {
    data: batchTrend,
    isLoading: isLoadingTrend,
  } = useQuery({
    queryKey: ['batch-trend'],
    queryFn: fetchBatchTrend,
  });

  const {
    data: locationCostData,
    isLoading: isLoadingLocationCost,
  } = useQuery({
    queryKey: ['location-cost'],
    queryFn: fetchLocationCost,
  });

  const {
    data: employeeDependents,
    isLoading: isLoadingDependents,
  } = useQuery({
    queryKey: ['employee-dependents'],
    queryFn: fetchEmployeeDependents,
  });

  const isLoading = isLoadingEmployees || isLoadingBatchConfigs || isLoadingDependents;
  const isError = isErrorEmployees;
  const error = errorEmployees;

  const filteredEmps = useMemo(
    () =>
      employees
        ? getFilteredEmployees({ filterMode, activeBatch, fromDate, toDate, employees })
        : [],
    [employees, filterMode, activeBatch, fromDate, toDate]
  );

  const selectedBatch = useMemo(() => {
    if (!batchConfigs || filterMode !== 'batch') return null;
    return batchConfigs.find((b) => b.id === activeBatch);
  }, [batchConfigs, filterMode, activeBatch]);

  const locationData = useMemo(
    () =>
      filteredEmps.length > 0
        ? buildLocationCostFromEmployees(filteredEmps, locationCostData ?? [])
        : [],
    [filteredEmps, locationCostData]
  );

  const locationRows = locationData.length > 0 ? locationData : locationCostData ?? [];

  const totalPremium =
    filterMode === 'batch' && selectedBatch
      ? selectedBatch.totalPremium
      : filteredEmps.filter((e) => e.status === 'approved').reduce((s, e) => s + e.cost, 0);

  const totalEmployees = locationRows.reduce((s, d) => s + d.employees, 0);
  const totalEnrolled = locationRows.reduce((s, d) => s + d.enrolled, 0);
  const avgCostPerEmp = totalEnrolled > 0 ? Math.round(totalPremium / totalEnrolled) : 0;
  const utilizationPct = totalEmployees > 0 ? Math.round((totalEnrolled / totalEmployees) * 100) : 0;

  const dependentCostDist = useMemo(
    () => buildDependentCostDistribution(filteredEmps, employeeDependents ?? {}),
    [filteredEmps, employeeDependents]
  );

  const dependentTableSubtitle =
    filterMode === 'batch' && selectedBatch
      ? `${selectedBatch.label} · ${selectedBatch.dateRange}`
      : `${fromDate} – ${toDate}`;

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="space-y-5">
          <FinancialStats isLoading />
          <PremiumTrendChart data={[]} isLoading />
          <DependentCostTable rows={[]} totals={{}} subtitle="" isLoading />
          <LocationCostTable rows={[]} showWarning={false} isLoading />
        </div>
        <ReportDownloadsPanel isLoading />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <p className="text-sm text-destructive">
          {error?.message || 'Failed to load financial data.'}
        </p>
        <button
          type="button"
          onClick={() => refetchEmployees()}
          className="h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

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

        <PremiumTrendChart data={batchTrend ?? []} isLoading={isLoadingTrend} />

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
        employees={employees ?? []}
        batchConfigs={batchConfigs ?? []}
        employeeDependents={employeeDependents ?? {}}
      />
    </div>
  );
}
