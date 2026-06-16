import { useMemo, useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DEP_COLORS } from '../common/data';
import { cn } from '@/lib/utils';
import { MetricCard } from '../common/MetricCard';
import { CheckCircle2, Clock, Users, X } from 'lucide-react';
import {
  buildLocationOverviewData,
  getFilteredEmployees,
  getOverviewStatus,
  isEnrollmentClosed,
} from '../common/utils.js';
import { fetchBatchConfigs, getActiveBatchConfig } from '../common/api-batches';
import { fetchEmployees, fetchEmployeeDependents } from './api-employees';
import { fetchBatchSummary, transformBatchSummary } from './api-batch-summary';
import EmpBreakDownTable from './emp-breakdown-table/Index';
import SummaryCard from './SummaryCard';
import LocationOverviewPanel from './LocationOverviewPanel';
import DependentDonutChart from './dependent-donut-chart/DependentDonutChar';

export default function OverviewComp({ filterMode, activeBatch, selectedMonth, fromDate, toDate }) {
  const [statusFilter, setStatusFilter] = useState(null);

  // Shared batch configs (cached by React Query)
  const { data: batchConfigs, isLoading: isBatchConfigsLoading } = useQuery({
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

  const { data: mockEmployeeDependents } = useQuery({
    queryKey: ['employee-dependents'],
    queryFn: fetchEmployeeDependents,
    enabled: filterMode === 'range',
  });

  // ── Unified loading / error states ──
  const isLoading =
    filterMode === 'batch'
      ? isBatchConfigsLoading || isBatchSummaryLoading
      : isMockEmployeesLoading;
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

  const toggleStatusFilter = useCallback((key) => {
    setStatusFilter((prev) => (prev === key ? null : key));
  }, []);

  const filteredEmps = useMemo(
    () =>
      employees
        ? getFilteredEmployees({ filterMode, activeBatch, fromDate, toDate, employees })
        : [],
    [employees, filterMode, activeBatch, fromDate, toDate]
  );

  const batchInfo = useMemo(() => {
    if (filterMode !== 'batch') return null;
    return batchSummary?.batchInfo || null;
  }, [filterMode, batchSummary]);

  const batchEnrollmentClosed = batchInfo && batchInfo.status === 'completed';

  const metrics = useMemo(() => {
    const total = filteredEmps.length;
    let completed = 0;
    let missed = 0;
    let pending = 0;
    filteredEmps.forEach((e) => {
      const enrollmentClosed =
        filterMode === 'batch' ? batchEnrollmentClosed : isEnrollmentClosed(e, null);
      const rollup = getOverviewStatus(e.status, enrollmentClosed);
      if (rollup === 'completed') completed += 1;
      else if (rollup === 'missed') missed += 1;
      else pending += 1;
    });
    return { total, completed, pending, missed };
  }, [filteredEmps, filterMode, batchEnrollmentClosed]);

  const tableEmps = useMemo(() => {
    if (!statusFilter) return filteredEmps;
    return filteredEmps.filter((e) => {
      const enrollmentClosed =
        filterMode === 'batch' ? batchEnrollmentClosed : isEnrollmentClosed(e, null);
      return getOverviewStatus(e.status, enrollmentClosed) === statusFilter;
    });
  }, [filteredEmps, statusFilter, filterMode, batchEnrollmentClosed]);

  const rangePremium = useMemo(
    () => filteredEmps.filter((e) => e.status === 'approved').reduce((s, e) => s + e.cost, 0),
    [filteredEmps]
  );

  const locationOverview = useMemo(
    () =>
      filteredEmps.length > 0
        ? buildLocationOverviewData(filteredEmps, { batch: batchInfo, filterMode })
        : [],
    [filteredEmps, batchInfo, filterMode]
  );

  const locationSubtitle =
    filterMode === 'batch'
      ? `Enrollment status and premium by location · ${batchInfo?.label ?? 'Batch'}`
      : `Enrollment status and premium by location · ${fromDate} – ${toDate}`;

  const perfPct = metrics.total > 0 ? Math.round((metrics.completed / metrics.total) * 100) : 0;

  const showPendingMetric =
    filterMode === 'range'
      ? metrics.pending > 0
      : batchInfo?.status === 'active' || metrics.pending > 0;

  const showMissedMetric =
    filterMode === 'range' ? metrics.missed > 0 : Boolean(batchEnrollmentClosed);

  const metricColCount = 1 + (showPendingMetric ? 1 : 0) + 1 + (showMissedMetric ? 1 : 0);

  // Compute dependent chart data from employee dependents
  const depChartData = useMemo(() => {
    if (!employeeDependents || !filteredEmps.length) {
      return [
        { name: 'Spouse', value: 0, color: DEP_COLORS.spouse },
        { name: 'Father', value: 0, color: DEP_COLORS.father },
        { name: 'Mother', value: 0, color: DEP_COLORS.mother },
        { name: 'Children', value: 0, color: DEP_COLORS.children },
      ];
    }

    const agg = { spouse: 0, father: 0, mother: 0, children: 0 };
    filteredEmps.forEach((emp) => {
      const d = employeeDependents[emp.id];
      if (d) {
        agg.spouse += d.spouse;
        agg.father += d.father;
        agg.mother += d.mother;
        agg.children += d.children;
      }
    });

    return [
      { name: 'Spouse', value: agg.spouse, color: DEP_COLORS.spouse },
      { name: 'Father', value: agg.father, color: DEP_COLORS.father },
      { name: 'Mother', value: agg.mother, color: DEP_COLORS.mother },
      { name: 'Children', value: agg.children, color: DEP_COLORS.children },
    ];
  }, [employeeDependents, filteredEmps]);

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <MetricCard isLoading />
              <MetricCard isLoading />
              <MetricCard isLoading />
              <MetricCard isLoading />
            </div>
            <EmpBreakDownTable isLoading />
            <DependentDonutChart data={[]} isLoading />
          </div>
          <div className="space-y-4 lg:sticky lg:top-6 self-start">
            <SummaryCard isLoading />
            <LocationOverviewPanel isLoading />
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <p className="text-sm text-destructive">
          {error?.message || 'Failed to load overview data.'}
        </p>

        <button
          type="button"
          onClick={refetch}
          className="h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 space-y-5">
          <div
            className={cn(
              'grid gap-3',
              metricColCount >= 4
                ? 'grid-cols-2 sm:grid-cols-4'
                : metricColCount === 3
                  ? 'grid-cols-3'
                  : 'grid-cols-2'
            )}
          >
            <MetricCard
              icon={Users}
              label="Total employees"
              value={metrics.total}
              variant="primary"
              active={statusFilter === null}
              onClick={() => setStatusFilter(null)}
              color={'bg-primary/10'}
            />
            {showPendingMetric && (
              <MetricCard
                icon={Clock}
                label="Pending"
                value={metrics.pending}
                variant="warning"
                active={statusFilter === 'pending'}
                onClick={() => toggleStatusFilter('pending')}
              />
            )}
            <MetricCard
              icon={CheckCircle2}
              label="Enrolled"
              value={metrics.completed}
              variant="success"
              active={statusFilter === 'completed'}
              onClick={() => toggleStatusFilter('completed')}
            />
            {showMissedMetric && (
              <MetricCard
                icon={X}
                label="Did not enroll"
                value={metrics.missed}
                variant="destructive"
                active={statusFilter === 'missed'}
                onClick={() => toggleStatusFilter('missed')}
              />
            )}
          </div>

          {/* Employee breakdown table */}
          <EmpBreakDownTable
            employees={tableEmps}
            filterMode={filterMode}
            batchEnrollmentClosed={batchEnrollmentClosed}
            statusFilter={statusFilter}
            batch={batchInfo}
            fromDate={fromDate?.toLocaleDateString?.() || fromDate}
            toDate={toDate?.toLocaleDateString?.() || toDate}
            onClearStatusFilter={() => setStatusFilter(null)}
            employeeDependents={employeeDependents ?? {}}
          />

          {/* Dependent distribution donut */}
          <DependentDonutChart
            data={depChartData}
            filterMode={filterMode}
            batch={batchInfo}
            fromDate={fromDate?.toLocaleDateString?.() || fromDate}
            toDate={toDate?.toLocaleDateString?.() || toDate}
          />
        </div>

        {/* ── Right sidebar (1/3) ── */}
        <div className="space-y-4 lg:sticky lg:top-6 self-start">
          {/* Insights panel — adapts to batch vs range mode */}
          <SummaryCard
            filterMode={filterMode}
            batch={batchInfo}
            fromDate={fromDate}
            toDate={toDate}
            rangePremium={rangePremium}
            perfPct={perfPct}
            isLoading={isLoading}
          />

          <LocationOverviewPanel
            data={locationOverview}
            subtitle={locationSubtitle}
            isLoading={isLoading}
          />
        </div>
      </div>
    </div>
  );
}
