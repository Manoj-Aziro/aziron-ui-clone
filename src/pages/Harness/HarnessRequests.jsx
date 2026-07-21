import { Fragment, useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronDown, ChevronRight, History } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { harnessApi } from '@/services/harnessApiService';
import {
  HarnessEmpty,
  HarnessError,
  HarnessLoading,
  ProviderLabel,
  StatusChip,
} from '@/pages/Harness/HarnessShared';
import {
  asList,
  formatCount,
  formatDateTime,
  formatLatency,
  formatUsdAdaptive,
  getApiErrorMessage,
} from '@/pages/Harness/harnessFormat';

const PAGE_SIZE = 50;
// Incident-oriented filter set (the ledger is already newest-first): all + the three
// non-ok outcomes an operator triages by.
const REQUEST_FILTERS = ['all', 'fallback', 'error', 'blocked'];

const isSuccessfulAttempt = (result) => /^2\d\d/.test(String(result ?? '').trim());

function AttemptTrace({ trace }) {
  if (!Array.isArray(trace) || trace.length === 0) {
    return <p className="text-xs text-muted-foreground">No attempt trace recorded.</p>;
  }

  return (
    <ol className="flex flex-col gap-1.5">
      {trace.map((attempt, index) => (
        <li
          key={`${attempt.provider}-${attempt.model}-${index}`}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded border bg-background px-3 py-2 text-xs"
        >
          <span className="w-5 font-mono tabular-nums text-muted-foreground">{index + 1}.</span>
          <ProviderLabel provider={attempt.provider} />
          <span className="font-mono">{attempt.model}</span>
          {attempt.detail && <span className="text-muted-foreground">{attempt.detail}</span>}
          <span
            className={cn(
              'ml-auto font-mono font-semibold',
              isSuccessfulAttempt(attempt.result)
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            )}
          >
            {attempt.result || '—'}
          </span>
          <span className="w-16 text-right font-mono tabular-nums text-muted-foreground">
            {formatLatency(attempt.ms)}
          </span>
        </li>
      ))}
    </ol>
  );
}

AttemptTrace.propTypes = {
  trace: PropTypes.arrayOf(PropTypes.object),
};

function StatusFilter({ value, onChange }) {
  const options = REQUEST_FILTERS;
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="Filter by status">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={cn(
            'rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors',
            value === option
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-input bg-background text-muted-foreground hover:bg-muted'
          )}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

StatusFilter.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func,
};

export default function HarnessRequests() {
  const [rows, setRows] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(
    async ({ offset = 0, append = false } = {}) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setExpandedId(null);
      }
      setError('');
      try {
        const payload = await harnessApi.usage({
          limit: PAGE_SIZE,
          offset,
          status: statusFilter === 'all' ? undefined : statusFilter,
        });
        const page = asList(payload);
        setRows((current) => (append ? [...current, ...page] : page));
        setHasMore(page.length === PAGE_SIZE);
      } catch (err) {
        setError(getApiErrorMessage(err, 'Failed to load the request ledger.'));
        if (!append) setRows([]);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [statusFilter]
  );

  useEffect(() => {
    load();
  }, [load]);

  const toggleRow = (id) => setExpandedId((current) => (current === id ? null : id));

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">Requests</h1>
        </div>
        <StatusFilter value={statusFilter} onChange={setStatusFilter} />
      </div>

      <p className="text-xs text-muted-foreground">
        Newest first · click a row for its ladder trace — each attempt shows provider · result ·
        latency.
      </p>

      {loading && <HarnessLoading />}
      {!loading && error && <HarnessError message={error} onRetry={() => load()} />}
      {!loading && !error && rows.length === 0 && (
        <HarnessEmpty message="No requests match this filter yet." />
      )}

      {!loading && !error && rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr className="border-b text-left text-muted-foreground">
                <th className="w-8 px-2 py-3" aria-label="Expand" />
                <th className="px-3 py-3">Time</th>
                <th className="px-3 py-3">Key</th>
                <th className="px-3 py-3">Model</th>
                <th className="px-3 py-3">Provider</th>
                <th className="px-3 py-3 text-right">Tokens in/out</th>
                <th className="px-3 py-3 text-right">Cost</th>
                <th className="px-3 py-3 text-right">Latency</th>
                <th className="px-3 py-3 text-right">Attempts</th>
                <th className="px-3 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const isExpanded = expandedId === row.id;
                return (
                  <Fragment key={row.id}>
                    <tr
                      className="cursor-pointer border-b last:border-0 hover:bg-muted/40"
                      onClick={() => toggleRow(row.id)}
                    >
                      <td className="px-2 py-2.5 text-muted-foreground">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs tabular-nums text-muted-foreground">
                        {formatDateTime(row.ts)}
                      </td>
                      <td className="px-3 py-2.5 font-medium">
                        {row.key_name || row.key_id || '—'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs">
                        {row.model_requested}
                        {row.resolved_model && row.resolved_model !== row.model_requested && (
                          <span className="text-muted-foreground"> → {row.resolved_model}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        <ProviderLabel provider={row.provider} />
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums">
                        {formatCount(row.tokens_in)} / {formatCount(row.tokens_out)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums">
                        {formatUsdAdaptive(row.cost_usd)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums">
                        {formatLatency(row.latency_ms)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums">
                        {row.attempts ?? 1}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusChip status={row.status} />
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="border-b bg-muted/20 last:border-0">
                        <td colSpan={10} className="px-4 py-3">
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                            Ladder trace — {row.id}
                          </p>
                          <AttemptTrace trace={row.trace} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && hasMore && (
        <div>
          <Button
            size="sm"
            variant="outline"
            disabled={loadingMore}
            onClick={() => load({ offset: rows.length, append: true })}
          >
            {loadingMore ? 'Loading…' : 'Load more'}
          </Button>
        </div>
      )}
    </div>
  );
}
