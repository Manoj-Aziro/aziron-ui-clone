import { ArrowRight, ChevronLeft, ChevronRight, RefreshCw, Settings } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { DatePicker } from '@/components/invoice/DatePicker';
import { fetchBatchConfigs } from './api-batches';
import { fetchEmployees } from '../overview/api-employees';
import { getBatchTriplet, getFilteredEmployees } from './utils';
import { INSURANCE_PAGES } from './constants';

export default function InsuranceHeader({
  filterMode,
  setFilterMode,
  activeBatch,
  setActiveBatch,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
}) {
  const { data: employees } = useQuery({
    queryKey: ['employees'],
    queryFn: fetchEmployees,
  });

  const { data: batchConfigs } = useQuery({
    queryKey: ['batch-configs'],
    queryFn: fetchBatchConfigs,
  });

  const enrollmentYear = useMemo(() => {
    if (!batchConfigs?.length) return new Date().getFullYear();
    const active = batchConfigs.find((b) => b.id === activeBatch);
    const target = active || batchConfigs[0];
    return new Date(target.batchMonth).getFullYear();
  }, [batchConfigs, activeBatch]);

  const filteredEmployeeCount = useMemo(
    () =>
      employees
        ? getFilteredEmployees({ filterMode, activeBatch, fromDate, toDate, employees }).length
        : 0,
    [employees, filterMode, activeBatch, fromDate, toDate]
  );

  return (
    <div className="flex flex-col gap-2">
      <InsuranceTitle year={enrollmentYear} />

      <EnrollmentFilterBar
        filterMode={filterMode}
        setFilterMode={setFilterMode}
        activeBatch={activeBatch}
        setActiveBatch={setActiveBatch}
        fromDate={fromDate}
        setFromDate={setFromDate}
        toDate={toDate}
        setToDate={setToDate}
        employeeCount={filteredEmployeeCount ?? 20}
      />

      <InsuranceNav />
    </div>
  );
}

function InsuranceTitle({ year }) {
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = () => {
    setIsRefreshing(true);
    window.setTimeout(() => setIsRefreshing(false), 1200);
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col overflow-y-auto">
      <div className="flex w-full min-h-0 flex-col">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-foreground">Insurance Management</h1>
            <p className="text-sm text-muted-foreground">
              Open Enrollment {year} · Track enrollment and premium across batches
            </p>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={handleRefresh}
              disabled={isRefreshing}
              aria-busy={isRefreshing}
            >
              <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
              {isRefreshing ? 'Refreshing…' : 'Refresh'}
            </Button>

            <Button type="button" variant="outline" size="lg">
              <Link to="/insurance/configuration" className="flex items-center gap-1">
                <Settings size={13} />
                Configuration
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function EnrollmentFilterBar({
  filterMode,
  setFilterMode,
  activeBatch,
  setActiveBatch,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  employeeCount = 20,
}) {
  const {
    data: batchConfigs,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['batch-configs'],
    queryFn: fetchBatchConfigs,
  });

  return (
    <Card hoverable={false} className="flex flex-wrap items-center gap-3 p-3 shadow-none">
      { /*<div className="flex flex-shrink-0 items-center gap-1 rounded-lg bg-muted p-1">
        {[
          { mode: 'batch', label: 'By batch' },
          { mode: 'range', label: 'By date range' },
        ].map(({ mode, label }) => (
          <Button
            key={mode}
            type="button"
            variant={filterMode === mode ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setFilterMode(mode)}
            className={cn(
              'h-7 rounded-md px-3 text-xs font-semibold',
              filterMode === mode && 'bg-card text-foreground shadow-sm'
            )}
          >
            {label}
          </Button>
        ))}
      </div> */}

      <div className="hidden sm:block w-px h-6 bg-border flex-shrink-0" />

      {filterMode === 'batch' ? (
        isLoading ? (
          <div className="flex items-center gap-2 flex-1">
            <Skeleton className="size-8 rounded-md bg-secondary" />
            <div className="grid flex-1 min-w-0 grid-cols-3 gap-2">
              <Skeleton className="h-[38px] w-full rounded-lg bg-secondary" />
              <Skeleton className="h-[38px] w-full rounded-lg bg-secondary" />
              <Skeleton className="h-[38px] w-full rounded-lg bg-secondary" />
            </div>
            <Skeleton className="size-8 rounded-md bg-secondary" />
          </div>
        ) : isError ? (
          <div className="flex items-center gap-2">
            <p className="text-xs text-destructive">Failed to load batches</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="text-xs text-muted-foreground hover:text-foreground underline"
            >
              Retry
            </button>
          </div>
        ) : (
          <BatchFilterSection
            batchConfigs={batchConfigs}
            activeBatch={activeBatch}
            setActiveBatch={setActiveBatch}
          />
        )
      ) : (
        <DateRangeFilter
          fromDate={fromDate}
          setFromDate={setFromDate}
          toDate={toDate}
          setToDate={setToDate}
        />
      )}

      {employeeCount > 0 && (
        <span className="ml-auto flex-shrink-0 bg-primary/10 text-primary hover:bg-primary/10">
          {employeeCount} employee{employeeCount !== 1 ? 's' : ''} in view
        </span>
      )}
    </Card>
  );
}

function BatchFilterSection({ batchConfigs, activeBatch, setActiveBatch }) {
  const configs = batchConfigs || [];
  const { index, previous, current, next } = getBatchTriplet(activeBatch, configs);
  const canGoPrev = index > 0;
  const canGoNext = index < configs.length - 1;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={() => canGoPrev && setActiveBatch(configs[index - 1].id)}
        disabled={!canGoPrev}
        aria-label="Previous batch"
        className="flex-shrink-0"
      >
        <ChevronLeft size={15} />
      </Button>

      <div className="grid flex-1 min-w-0 grid-cols-3 gap-2">
        <BatchSlotCard
          batch={previous}
          isSelected={false}
          onSelect={() => previous && setActiveBatch(previous.id)}
        />
        <BatchSlotCard
          batch={current}
          isSelected
          onSelect={() => current && setActiveBatch(current.id)}
        />
        <BatchSlotCard
          batch={next}
          isSelected={false}
          onSelect={() => next && setActiveBatch(next.id)}
        />
      </div>

      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={() => canGoNext && setActiveBatch(configs[index + 1].id)}
        disabled={!canGoNext}
        aria-label="Next batch"
        className="flex-shrink-0"
      >
        <ChevronRight size={15} />
      </Button>
    </>
  );
}

function DateRangeFilter({ fromDate, setFromDate, toDate, setToDate }) {
  return (
    <div className="flex flex-1 flex-wrap items-center gap-3">
      <div className="flex items-center gap-2">
        <label className="text-xs font-medium text-muted-foreground">From</label>
        <DatePicker
          value={fromDate}
          onChange={setFromDate}
          placeholder="Select from date"
          disabled={(date) => date > toDate}
          className="h-8 w-auto min-w-[140px] text-xs"
        />
      </div>
      <ArrowRight size={13} className="flex-shrink-0 text-muted-foreground" />
      <div className="flex items-center gap-2">
        <label className="text-xs font-medium text-muted-foreground">To</label>

        <DatePicker
          value={toDate}
          onChange={setToDate}
          placeholder="Select to date"
          disabled={(date) => date < fromDate}
          className="h-8 w-auto min-w-[140px] text-xs"
        />
      </div>
    </div>
  );
}

function BatchSlotCard({ batch, isSelected, onSelect }) {
  if (!batch) {
    return (
      <div
        className="flex flex-1 min-w-0 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 px-3 py-2 opacity-60 min-h-[38px]"
        aria-hidden
      >
        <span className="text-xs text-muted-foreground">—</span>
      </div>
    );
  }

  return (
    <Button
      type="button"
      variant={isSelected ? 'default' : 'outline'}
      onClick={onSelect}
      aria-label={`${batch.label}, ${batch.dateRange}`}
      aria-pressed={isSelected}
      className={cn(
        'flex h-auto flex-1 min-w-0 flex-col items-start gap-1 rounded-lg px-3 py-2 text-left',
        !isSelected && 'bg-muted text-muted-foreground hover:text-foreground'
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-sm font-semibold truncate">{batch.label}</span>
        {batch.status === 'active' && (
          <span className="size-1.5 rounded-full flex-shrink-0 bg-success" />
        )}
        {batch.status === 'completed' && (
          <span
            className={cn(
              'size-1.5 rounded-full flex-shrink-0',
              isSelected ? 'bg-primary-foreground/40' : 'bg-muted-foreground/50'
            )}
          />
        )}
      </div>
      <span
        className={cn(
          'text-xs truncate',
          isSelected ? 'text-primary-foreground/70' : 'text-muted-foreground'
        )}
      >
        {batch.dateRange}
      </span>
    </Button>
  );
}

const { OVERVIEW, FINANCES } = INSURANCE_PAGES;

const TABS = [
  { id: OVERVIEW, label: 'Overview' },
  { id: FINANCES, label: 'Financials' },
];

function InsuranceNav() {
  const location = useLocation();

  return (
    <nav className="flex items-center gap-4" aria-label="Secondary navigation">
      {TABS.map((tab) => {
        const isActive = location.pathname.includes(tab.id);
        return (
          <NavLink
            key={tab.id}
            to={`/insurance/${tab.id}`}
            className={cn(
              'inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow',
              isActive
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {tab.label}
          </NavLink>
        );
      })}
    </nav>
  );
}
