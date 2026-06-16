import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FinancialStats } from './FinancialStats';
import { PremiumTrendChart } from './PremiumTrendChart';
import { DependentCostTable } from './DependentCostTable';
import { LocationCostTable } from './LocationCostTable';
import { ReportDownloadsPanel } from './ReportDownloadsPanel';
import {
  getFilteredEmployees,
  buildDependentCostDistribution,
  buildLocationCostFromEmployees,
  buildPremiumTrendFromBatchSummary,
} from './utils';
import { fetchEmployees, fetchEmployeeDependents } from '../overview/api-employees';
import { fetchBatchSummary, transformBatchSummary } from '../overview/api-batch-summary';
import { fetchLocationCost } from './api-financials';
import { fetchBatchConfigs, getActiveBatchConfig } from '../common/api-batches';

export default function FinancialTab({ filterMode, activeBatch, selectedMonth, fromDate, toDate }) {
  // Shared batch configs (cached by React Query)
  const { data: batchConfigs, isLoading: isLoadingBatchConfigs } = useQuery({
    queryKey: ['batch-configs'],
    queryFn: fetchBatchConfigs,
    enabled: filterMode === 'batch',
  });

  const activeBatchConfig = useMemo(
    () => getActiveBatchConfig(batchConfigs, activeBatch, selectedMonth),
    [batchConfigs, activeBatch, selectedMonth]
  );

  // ── Data fetching ──
  const {
    data: batchSummaryRaw,
    isLoading: isBatchSummaryLoading,
    isError: isBatchSummaryError,
    error: batchSummaryError,
    refetch: refetchBatchSummary,
  } = useQuery({
    queryKey: ['batch-summary', activeBatch, activeBatchConfig?.batchMonth],
    queryFn: () => fetchBatchSummary(activeBatch, activeBatchConfig?.batchMonth),
    enabled: filterMode === 'batch' && !!activeBatchConfig,
  });

  const {
    data: mockEmployees,
    isLoading: isMockEmployeesLoading,
    isError: isMockEmployeesError,
    error: mockEmployeesError,
    refetch: refetchMockEmployees,
  } = useQuery({
    queryKey: ['employees'],
    queryFn: fetchEmployees,
    enabled: filterMode === 'range',
  });

  const { data: mockEmployeeDependents, isLoading: isMockDependentsLoading } = useQuery({
    queryKey: ['employee-dependents'],
    queryFn: fetchEmployeeDependents,
    enabled: filterMode === 'range',
  });

  const { data: locationCostData } = useQuery({
    queryKey: ['location-cost'],
    queryFn: fetchLocationCost,
  });

  // ── Unified loading / error states ──
  const isLoading =
    filterMode === 'batch'
      ? isBatchSummaryLoading || isLoadingBatchConfigs
      : isMockEmployeesLoading || isMockDependentsLoading;
  const isError = filterMode === 'batch' ? isBatchSummaryError : isMockEmployeesError;
  const error = filterMode === 'batch' ? batchSummaryError : mockEmployeesError;
  const refetch = filterMode === 'batch' ? refetchBatchSummary : refetchMockEmployees;

  // ── Transform batch-summary when in batch mode ──
  const batchSummary = useMemo(() => {
    if (filterMode !== 'batch' || !batchSummaryRaw) return null;
    return transformBatchSummary(batchSummaryRaw, activeBatchConfig);
  }, [filterMode, batchSummaryRaw, activeBatchConfig]);

  const employees = filterMode === 'batch' ? batchSummary?.employees : mockEmployees;
  const employeeDependents =
    filterMode === 'batch' ? batchSummary?.employeeDependents : mockEmployeeDependents;

  const filteredEmps = useMemo(
    () =>
      employees
        ? getFilteredEmployees({ filterMode, activeBatch, fromDate, toDate, employees })
        : [],
    [employees, filterMode, activeBatch, fromDate, toDate]
  );

  const selectedBatch = useMemo(() => {
    if (!batchConfigs || filterMode !== 'batch') return null;
    return getActiveBatchConfig(batchConfigs, activeBatch, selectedMonth);
  }, [batchConfigs, filterMode, activeBatch, selectedMonth]);

  const locationData = useMemo(
    () =>
      filteredEmps.length > 0
        ? buildLocationCostFromEmployees(filteredEmps, locationCostData ?? [])
        : [],
    [filteredEmps, locationCostData]
  );

  const locationRows = locationData.length > 0 ? locationData : (locationCostData ?? []);

  // ── Premium trend data ──
  // Build from the batch-summary API response (month-wise batch data)
  const trendData = useMemo(() => {
    if (filterMode === 'batch' && batchSummaryRaw) {
      return buildPremiumTrendFromBatchSummary(batchSummaryRaw);
    }
    return [];
  }, [filterMode, batchSummaryRaw]);

  // ── Financial stats ──
  // In batch mode derive directly from the batch-summary API numbers so they
  // stay consistent even when individual enrollment records have empty locations.
  const totalPremium =
    filterMode === 'batch' && batchSummary
      ? batchSummary.rangePremium
      : filteredEmps.filter((e) => e.status === 'approved').reduce((s, e) => s + e.cost, 0);

  const totalEmployees =
    filterMode === 'batch' && batchSummary
      ? batchSummary.metrics.total
      : locationRows.reduce((s, d) => s + d.employees, 0);

  const totalEnrolled =
    filterMode === 'batch' && batchSummary
      ? batchSummary.metrics.completed
      : locationRows.reduce((s, d) => s + d.enrolled, 0);

  const avgCostPerEmp = totalEnrolled > 0 ? Math.round(totalPremium / totalEnrolled) : 0;
  const utilizationPct =
    totalEmployees > 0 ? Math.round((totalEnrolled / totalEmployees) * 100) : 0;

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
          onClick={() => refetch()}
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

        <PremiumTrendChart
          data={trendData}
          isLoading={filterMode === 'batch' ? isBatchSummaryLoading : false}
        />

        <DependentCostTable
          rows={dependentCostDist.rows}
          totals={dependentCostDist.totals}
          subtitle={dependentTableSubtitle}
        />

        <LocationCostTable
          rows={locationRows}
          showWarning={filterMode !== 'batch' && locationData.length === 0}
        />
      </div>

      {/* <ReportDownloadsPanel
        layout="horizontal"
        filterMode={filterMode}
        activeBatch={activeBatch}
        selectedMonth={selectedMonth}
        fromDate={fromDate}
        toDate={toDate}
        employees={employees ?? []}
        batchConfigs={batchConfigs ?? []}
        employeeDependents={employeeDependents ?? {}}
      /> */}
    </div>
  );
}
