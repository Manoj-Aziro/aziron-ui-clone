import { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, RefreshCw, CheckCircle2 } from 'lucide-react';
import PropTypes from 'prop-types';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { REPORT_DEFS } from '../common/data';
import { getActiveBatchConfig } from '../common/api-batches';
import { getFilteredEmployees, buildReportScope } from './utils';

const LOADING_REPORT_KEYS = ['report-download-loading-summary', 'report-download-loading-detail'];

const pluralSuffix = (count, suffix = 's') => (count === 1 ? '' : suffix);

const renderDownloadButtonContent = ({ isBusy, isReady, formatLabel }) => {
  if (isBusy) {
    return (
      <>
        <RefreshCw size={14} className="animate-spin" aria-hidden />
        Building your {formatLabel} fileâ€¦
      </>
    );
  }

  if (isReady) {
    return (
      <>
        <Download size={14} aria-hidden />
        Download again
      </>
    );
  }

  return (
    <>
      <Download size={14} aria-hidden />
      Download as {formatLabel}
    </>
  );
};

export function ReportDownloadsPanel({
  filterMode,
  activeBatch,
  selectedMonth,
  fromDate,
  toDate,
  layout = 'sidebar',
  employees = [],
  batchConfigs = [],
  employeeDependents = {},
  isLoading,
}) {
  const isHorizontal = layout === 'horizontal';
  const [format, setFormat] = useState('xlsx');
  const [busyId, setBusyId] = useState(null);
  const [readyId, setReadyId] = useState(null);

  const batch = useMemo(
    () => getActiveBatchConfig(batchConfigs, activeBatch, selectedMonth),
    [batchConfigs, activeBatch, selectedMonth]
  );

  const filteredEmps = useMemo(
    () =>
      employees.length > 0
        ? getFilteredEmployees({ filterMode, activeBatch, fromDate, toDate, employees })
        : [],
    [employees, filterMode, activeBatch, fromDate, toDate]
  );

  useEffect(() => {
    setFormat('xlsx');
    setBusyId(null);
    setReadyId(null);
  }, [filterMode, activeBatch, fromDate, toDate]);

  useEffect(() => {
    if (!readyId) return undefined;
    const t = globalThis.window.setTimeout(() => setReadyId(null), 5000);
    return () => globalThis.window.clearTimeout(t);
  }, [readyId]);

  const filterContext = useMemo(() => {
    if (filterMode === 'batch' && batch) {
      const date = new Date(batch.batchMonth);
      const monthYear = Number.isNaN(date.getTime())
        ? String(batch.batchMonth)
        : date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      return `${batch.label} · ${monthYear}`;
    }
    return `${fromDate} – ${toDate}`;
  }, [filterMode, batch, fromDate, toDate]);

  const handleDownload = (reportId) => {
    setBusyId(reportId);
    setReadyId(null);
    globalThis.window.setTimeout(() => {
      setBusyId(null);
      setReadyId(reportId);
    }, 900);
  };

  const ext = format === 'xlsx' ? 'xlsx' : 'pdf';
  const formatLabel = format === 'xlsx' ? 'Excel' : 'PDF';

  if (isLoading) {
    return (
      <Card hoverable={false} className="overflow-hidden p-0 shadow-none">
        <CardHeader className="border-b border-border">
          <div className="flex items-center gap-3">
            <Skeleton className="size-8 rounded-xl bg-secondary" />
            <div className="space-y-2 flex-1">
              <Skeleton className="h-4 w-32 bg-secondary" />
              <Skeleton className="h-3 w-48 bg-secondary" />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 space-y-3">
          {LOADING_REPORT_KEYS.map((loadingKey) => (
            <div
              key={loadingKey}
              className="rounded-xl border border-border bg-muted/20 p-4 space-y-3"
            >
              <div className="flex items-start gap-3">
                <Skeleton className="size-9 rounded-lg bg-secondary" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-4 w-24 bg-secondary" />
                  <Skeleton className="h-3 w-full bg-secondary" />
                </div>
              </div>
              <Skeleton className="h-3 w-40 bg-secondary" />
              <Skeleton className="h-9 w-full rounded-lg bg-secondary" />
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card hoverable={false} className="overflow-hidden p-0 shadow-none">
      <CardHeader className="border-b border-border">
        <div
          className={cn(
            'flex flex-col gap-3',
            isHorizontal && 'sm:flex-row sm:items-center sm:justify-between'
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10">
              <Download size={15} className="text-primary" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">Export reports</p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                Includes: {filterContext}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-xs text-muted-foreground sm:inline">Format</span>
            <fieldset className="inline-flex rounded-lg bg-muted p-0.5" aria-label="Export format">
              {[
                ['xlsx', 'Excel', FileSpreadsheet],
                ['pdf', 'PDF', FileText],
              ].map(([id, label, Icon]) => (
                <Button
                  key={id}
                  type="button"
                  variant={format === id ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={() => setFormat(id)}
                  disabled={busyId != null}
                  className={cn(
                    'h-7 gap-1.5 rounded-md px-2.5 text-xs font-semibold',
                    format === id && 'bg-card text-foreground shadow-sm'
                  )}
                >
                  <Icon size={14} />
                  {label}
                </Button>
              ))}
            </fieldset>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4">
        <div className={cn('grid gap-3', isHorizontal ? 'sm:grid-cols-2' : 'grid-cols-1')}>
          {Object.entries(REPORT_DEFS).map(([id, def]) => {
            const scope = buildReportScope(id, {
              filterMode,
              batch,
              activeBatch,
              fromDate,
              toDate,
              filteredCount: filteredEmps.length,
              batchConfigs,
              employees,
              selectedMonth,
            });
            const Icon = def.icon;
            const isBusy = busyId === id;
            const isReady = readyId === id;
            const isDisabled = busyId != null && !isBusy;
            const filename = `${scope.filename}.${ext}`;

            return (
              <div
                key={id}
                className={cn(
                  'flex flex-col rounded-xl border border-border bg-muted/20 p-4 transition-colors',
                  isReady && 'border-success-ring bg-success/5'
                )}
              >
                <div className="flex items-start gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                    <Icon size={16} className="text-primary" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground">{def.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      {def.description}
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{scope.subtitle}</span>
                  {' · '}
                  {scope.employees} employee{pluralSuffix(scope.employees)}
                  {scope.batches == null ? null : (
                    <>
                      {' '}
                      · {scope.batches} batch{pluralSuffix(scope.batches, 'es')}
                    </>
                  )}
                </p>

                <ul className="mt-2 space-y-1">
                  {def.includes.slice(0, 3).map((item) => (
                    <li
                      key={item}
                      className="flex items-center gap-1.5 text-[11px] text-muted-foreground"
                    >
                      <CheckCircle2 size={11} className="shrink-0 text-success" aria-hidden />
                      {item}
                    </li>
                  ))}
                </ul>

                {isReady && (
                  <p
                    className="mt-2 flex items-center gap-1.5 text-xs font-medium text-success"
                    role="status"
                    aria-live="polite"
                  >
                    <CheckCircle2 size={14} className="shrink-0" aria-hidden />
                    <span className="truncate">Ready to download · {filename}</span>
                  </p>
                )}

                <Button
                  type="button"
                  variant={isReady ? 'outline' : 'default'}
                  className="mt-3 w-full gap-2"
                  onClick={() => handleDownload(id)}
                  disabled={isDisabled}
                  aria-busy={isBusy}
                >
                  {renderDownloadButtonContent({ isBusy, isReady, formatLabel })}
                </Button>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

ReportDownloadsPanel.propTypes = {
  filterMode: PropTypes.string.isRequired,
  activeBatch: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  selectedMonth: PropTypes.string,
  fromDate: PropTypes.string,
  toDate: PropTypes.string,
  layout: PropTypes.string,
  employees: PropTypes.arrayOf(PropTypes.shape({})),
  batchConfigs: PropTypes.arrayOf(PropTypes.shape({})),
  employeeDependents: PropTypes.objectOf(PropTypes.arrayOf(PropTypes.shape({}))),
  isLoading: PropTypes.bool,
};
