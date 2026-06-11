import { ArrowRight, RefreshCw, Settings } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useMemo, useState, useEffect, useRef } from 'react';
import { Card } from '@/components/ui/card';
import { DatePicker } from '@/components/invoice/DatePicker';
import { fetchBatchConfigs, getMonthConfig, buildBatchConfig } from './api-batches';
import { fetchEmployees } from '../overview/api-employees';
import { getFilteredEmployees } from './utils';
import { INSURANCE_PAGES } from './constants';
import { MonthPicker } from '@/components/ui/month-picker';

export default function InsuranceHeader({
  filterMode,
  setFilterMode: _setFilterMode,
  activeBatch,
  setActiveBatch,
  selectedMonth,
  setSelectedMonth,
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
    if (selectedMonth) return selectedMonth.getFullYear();
    if (batchConfigs?.monthPickerData?.value) {
      return new Date(batchConfigs.monthPickerData.value).getFullYear();
    }
    return new Date().getFullYear();
  }, [selectedMonth, batchConfigs]);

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
        activeBatch={activeBatch}
        setActiveBatch={setActiveBatch}
        selectedMonth={selectedMonth}
        setSelectedMonth={setSelectedMonth}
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
  activeBatch,
  setActiveBatch,
  selectedMonth,
  setSelectedMonth,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  employeeCount = 20,
}) {
  const {
    data: batchConfigs,
    isPending: isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['batch-configs'],
    queryFn: fetchBatchConfigs,
  });

  const initializedRef = useRef(false);

  // Initialize selectedMonth and activeBatch from monthPickerData on first load
  useEffect(() => {
    if (!batchConfigs?.monthPickerData || initializedRef.current) return;
    initializedRef.current = true;

    const { value, latestBatch } = batchConfigs.monthPickerData;
    if (value) {
      setSelectedMonth(new Date(value));
    }
    if (latestBatch) {
      setActiveBatch(latestBatch);
    }
  }, [batchConfigs, setSelectedMonth, setActiveBatch]);

  // Ensure activeBatch is valid for the selected month
  useEffect(() => {
    if (!batchConfigs || !selectedMonth) return;

    const monthConfig = getMonthConfig(batchConfigs, selectedMonth);
    if (!monthConfig) return;

    const available = ['batch_1', 'batch_2'].filter((k) => monthConfig[k]);
    if (available.length > 0 && !available.includes(activeBatch)) {
      setActiveBatch(available[0]);
    }
  }, [batchConfigs, selectedMonth, activeBatch, setActiveBatch]);

  return (
    <Card hoverable={false} className="flex flex-wrap items-center gap-3 p-3 shadow-none">
      <div className="flex flex-shrink-0 items-center gap-1 rounded-lg bg-muted p-1">
        {isLoading && <Skeleton className="size-4 rounded-sm bg-secondary" />}

        {!isLoading && (
          <MonthPicker
            value={selectedMonth}
            onChange={setSelectedMonth}
            minDate={
              batchConfigs?.monthPickerData?.minDate
                ? new Date(batchConfigs.monthPickerData.minDate)
                : undefined
            }
            maxDate={
              batchConfigs?.monthPickerData?.maxDate
                ? new Date(batchConfigs.monthPickerData.maxDate)
                : undefined
            }
          />
        )}
      </div>

      <div className="hidden sm:block w-px h-6 bg-border flex-shrink-0" />

      {filterMode === 'batch' ? (
        isLoading ? (
          <div className="flex items-center gap-2 flex-1">
            <Skeleton className="size-8 rounded-md bg-secondary" />
            <div className="grid flex-1 min-w-0 grid-cols-2 gap-2">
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
            selectedMonth={selectedMonth}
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

function BatchFilterSection({ batchConfigs, selectedMonth, activeBatch, setActiveBatch }) {
  const monthConfig = selectedMonth ? getMonthConfig(batchConfigs, selectedMonth) : null;

  return (
    <div className="grid flex-1 min-w-0 grid-cols-2 gap-2">
      {['batch_1', 'batch_2'].map((key) => {
        const batch = monthConfig ? buildBatchConfig(monthConfig, key) : null;
        const exists = Boolean(batch);
        return (
          <BatchSlotCard
            key={key}
            batch={batch}
            isSelected={activeBatch === key}
            onSelect={() => exists && setActiveBatch(key)}
          />
        );
      })}
    </div>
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
      <Button
        type="button"
        variant="outline"
        disabled
        className="flex h-auto flex-1 min-w-0 flex-col items-start gap-1 rounded-lg px-3 py-2 text-left opacity-60"
      >
        <span className="text-sm font-semibold truncate text-muted-foreground">—</span>
      </Button>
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
