import { useEffect, useMemo, useState } from 'react';
import { BATCH_CONFIGS, DEP_COLORS, OVERVIEW_STATUS_META } from '../common/data';
import { cn } from '@/lib/utils';
import { MetricCard } from '../common/MetricCard';
import { CheckCircle2, Clock, Users, X } from 'lucide-react';
import {
  buildLocationOverviewData,
  getFilteredEmployees,
  getOverviewStatus,
  isEnrollmentClosed,
  isPastEnrollmentDeadline,
} from '../common/utils.js';
import EmpBreakDownTable from './emp-breakdown-table/Index';
import SummaryCard from './SummaryCard';
import LocationOverviewPanel from './LocationOverviewPanel';
import { DEMO_EMPLOYEES } from './emp-breakdown-table/demoData';
import DependentDonutChart from './dependent-donut-chart/DependentDonutChar';

const depChartData = [
  { name: 'Spouse', value: 19, color: DEP_COLORS.spouse },
  { name: 'Father', value: 33, color: DEP_COLORS.father },
  { name: 'Mother', value: 88, color: DEP_COLORS.mother },
  { name: 'Children', value: 122, color: DEP_COLORS.children },
];

export default function OverviewComp({ filterMode, activeBatch, fromDate, toDate }) {
  const batch = BATCH_CONFIGS.find((b) => b.id === activeBatch);

  /** Metric card filter: null = all, or pending / completed / missed */
  const [statusFilter, setStatusFilter] = useState(null);

  useEffect(() => {
    setStatusFilter(null);
  }, [filterMode, activeBatch, fromDate, toDate]);

  const toggleStatusFilter = (key) => {
    setStatusFilter((prev) => (prev === key ? null : key));
  };

  const filteredEmps = useMemo(
    () => getFilteredEmployees({ filterMode, activeBatch, fromDate, toDate }),
    [filterMode, activeBatch, fromDate, toDate]
  );

  const batchEnrollmentClosed =
    batch && (batch.status === 'completed' || isPastEnrollmentDeadline(batch.endDate));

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

  const statusFilterLabel = statusFilter
    ? (OVERVIEW_STATUS_META[statusFilter]?.label ?? statusFilter)
    : null;

  // ── Dependents table: search + pagination ────────────────────────────────
  const DEP_TABLE_PAGE_SIZE = 5;
  const [depSearch, setDepSearch] = useState('');
  const [depPage, setDepPage] = useState(1);

  // Reset search and page when upstream filters change
  useEffect(() => {
    setDepSearch('');
    setDepPage(1);
  }, [filterMode, activeBatch, fromDate, toDate, statusFilter]);

  const depSearchedEmps = useMemo(() => {
    const q = depSearch.trim().toLowerCase();
    if (!q) return tableEmps;
    return tableEmps.filter(
      (e) => e.name.toLowerCase().includes(q) || e.dept.toLowerCase().includes(q)
    );
  }, [tableEmps, depSearch]);

  const depTotalPages = Math.max(1, Math.ceil(depSearchedEmps.length / DEP_TABLE_PAGE_SIZE));

  // Clamp page if total pages shrank
  const depCurrentPage = Math.min(depPage, depTotalPages);

  const depPagedEmps = useMemo(() => {
    const start = (depCurrentPage - 1) * DEP_TABLE_PAGE_SIZE;
    return depSearchedEmps.slice(start, start + DEP_TABLE_PAGE_SIZE);
  }, [depSearchedEmps, depCurrentPage]);

  // Premium for date-range mode (sum of approved employee costs)
  const rangePremium = useMemo(
    () => filteredEmps.filter((e) => e.status === 'approved').reduce((s, e) => s + e.cost, 0),
    [filteredEmps]
  );

  const locationOverview = useMemo(
    () => buildLocationOverviewData(filteredEmps, { batch, filterMode }),
    [filteredEmps, batch, filterMode]
  );

  const locationSubtitle =
    filterMode === 'batch'
      ? `Enrollment status and premium by location · ${batch?.label ?? 'Batch'}`
      : `Enrollment status and premium by location · ${fromDate} – ${toDate}`;

  const perfPct = metrics.total > 0 ? Math.round((metrics.completed / metrics.total) * 100) : 0;

  /** Pending only applies while a batch is open or employees are still in flight. */
  const showPendingMetric =
    filterMode === 'range'
      ? metrics.pending > 0
      : batch?.status === 'active' || metrics.pending > 0;

  /** Missed is only meaningful after enrollment has closed. */
  const showMissedMetric =
    filterMode === 'range' ? metrics.missed > 0 : Boolean(batchEnrollmentClosed);

  const metricColCount = 1 + (showPendingMetric ? 1 : 0) + 1 + (showMissedMetric ? 1 : 0);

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
            employees={DEMO_EMPLOYEES}
            filterMode={filterMode}
            batchEnrollmentClosed={batchEnrollmentClosed}
            statusFilter={statusFilter}
            batch={batch}
            fromDate={fromDate?.toLocaleDateString?.() || fromDate}
            toDate={toDate?.toLocaleDateString?.() || toDate}
            onClearStatusFilter={() => setStatusFilter(null)}
          />

          {/* Dependent distribution donut */}
          <DependentDonutChart
            data={depChartData}
            filterMode={filterMode}
            batch={batch}
            fromDate={fromDate?.toLocaleDateString?.() || fromDate}
            toDate={toDate?.toLocaleDateString?.() || toDate}
          />
        </div>

        {/* ── Right sidebar (1/3) ── */}
        <div className="space-y-4 lg:sticky lg:top-6 self-start">
          {/* Insights panel — adapts to batch vs range mode */}
          <SummaryCard
            filterMode={filterMode}
            batch={batch}
            fromDate={fromDate}
            toDate={toDate}
            rangePremium={rangePremium}
            perfPct={perfPct}
          />

          <LocationOverviewPanel data={locationOverview} subtitle={locationSubtitle} />
        </div>
      </div>
    </div>
  );
}
