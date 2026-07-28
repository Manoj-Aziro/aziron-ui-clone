import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronDown, ChevronRight, History, Search } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { harnessApi } from '@/services/harnessApiService';
import {
  HarnessEmpty,
  HarnessError,
  HarnessLoading,
  MetaGrid,
  MonoChipCopy,
  ProviderLabel,
  SeatBadge,
  StatusChip,
  Tabs,
  TwoPanel,
} from '@/pages/Harness/HarnessShared';
import {
  asList,
  formatCount,
  formatDateTime,
  formatLatency,
  formatTime,
  formatUsdAdaptive,
  getApiErrorMessage,
  isOkResult,
  toMap,
  CLI_PROVIDER_TYPES,
} from '@/pages/Harness/harnessFormat';

const PAGE_SIZE = 50;
// Silent-refresh window is capped so a heavily paginated view never re-pulls an
// unbounded ledger on the 10s tick.
const MAX_WINDOW = 500;
const REFRESH_MS = 10_000;
// Latency micro-bar reference (bars normalise against 10 s, capped at 100%) —
// mirrors the prototype's fixed-scale latbar so a slow row reads at a glance.
const LATENCY_REF_MS = 10_000;

// All + the three non-ok outcomes an operator triages by (the ledger is already
// newest-first). `key` is the gateway status value; `blocked` may legitimately be
// empty, which we surface as an honest empty state rather than hiding the chip.
const REQUEST_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'fallback', label: 'Fallbacks' },
  { key: 'error', label: 'Errors' },
  { key: 'blocked', label: 'Blocked' },
];
const DETAIL_TABS = [
  { key: 'trace', label: 'Ladder trace' },
  { key: 'request', label: 'Request' },
  { key: 'response', label: 'Response' },
];
// CLI-transport providers bill against a login seat, not a metered API key — they
// earn a violet seat badge next to the provider identity.
// Shared seat-type list — see harnessFormat.
const CLI_PROVIDERS = CLI_PROVIDER_TYPES;

// ---- Toolbar controls -----------------------------------------------------
function FilterChips({ value, onChange }) {
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="Filter by status">
      {REQUEST_FILTERS.map((f) => (
        <button
          key={f.key}
          type="button"
          aria-pressed={value === f.key}
          onClick={() => onChange(f.key)}
          className={cn(
            'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
            value === f.key
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-input bg-background text-muted-foreground hover:bg-muted'
          )}
        >
          {f.label}
        </button>
      ))}
    </div>
  );
}

FilterChips.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func,
};

function SearchBox({ value, onChange }) {
  return (
    <div className="relative w-full sm:w-64">
      <Search
        className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Filter by key, model, provider…"
        aria-label="Filter requests by key, model or provider"
        className="h-9 pl-8 text-xs"
      />
    </div>
  );
}

SearchBox.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func,
};

// Latency cell: a proportional micro-bar (normalised to LATENCY_REF_MS) beside the
// formatted figure. The bar is presentational; the number is the source of truth.
function LatencyCell({ ms }) {
  const n = Number(ms) || 0;
  const pct = n > 0 ? Math.min(100, (n / LATENCY_REF_MS) * 100) : 0;
  return (
    <span className="inline-flex items-center justify-end gap-2">
      <span className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-muted sm:block">
        <span className="block h-full rounded-full bg-primary/60" style={{ width: `${pct}%` }} />
      </span>
      <span className="font-mono text-xs tabular-nums text-muted-foreground">
        {formatLatency(n)}
      </span>
    </span>
  );
}

LatencyCell.propTypes = {
  ms: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
};

// ---- Ladder trace: per-attempt proportional time bars ---------------------
function LadderTrace({ trace }) {
  if (!Array.isArray(trace) || trace.length === 0) {
    return <p className="text-xs text-muted-foreground">No attempt trace recorded.</p>;
  }
  const total = trace.reduce((sum, a) => sum + (Number(a.ms) || 0), 0) || 1;
  // Precompute each attempt's cumulative start offset so nothing mutates during
  // render (offsets[i] = sum of the ms of attempts before i).
  const offsets = [];
  trace.reduce((acc, a) => {
    offsets.push(acc);
    return acc + (Number(a.ms) || 0);
  }, 0);

  return (
    <div className="flex flex-col gap-2">
      {trace.map((attempt, index) => {
        const ok = isOkResult(attempt.result);
        const ms = Number(attempt.ms) || 0;
        const left = (offsets[index] / total) * 100;
        const width = Math.max(2.5, (ms / total) * 100);
        return (
          <div
            key={`${attempt.provider}-${attempt.model}-${index}`}
            className="grid grid-cols-1 items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(170px,1.3fr)_1fr_minmax(140px,auto)]"
          >
            <div className="flex min-w-0 items-start gap-2 text-xs">
              <span className="mt-0.5 w-4 flex-none font-mono tabular-nums text-muted-foreground">
                {index + 1}
              </span>
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-1.5">
                  <ProviderLabel provider={attempt.provider} />
                  {attempt.model && (
                    <span className="truncate font-mono text-[11px] text-muted-foreground">
                      {attempt.model}
                    </span>
                  )}
                </div>
                {attempt.detail && (
                  <div className="truncate font-mono text-[10px] text-muted-foreground/80">
                    {attempt.detail}
                  </div>
                )}
              </div>
            </div>
            <div className="relative h-3.5 overflow-hidden rounded bg-muted">
              <div
                className={cn(
                  'absolute top-0 bottom-0 rounded',
                  ok ? 'bg-emerald-500/60' : 'bg-red-500/55'
                )}
                style={{ left: `${left}%`, width: `${width}%` }}
              />
            </div>
            <div
              className={cn(
                'flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums sm:justify-end',
                ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
              )}
            >
              <span className="truncate" title={attempt.result}>
                {attempt.result || '—'}
              </span>
              <span className="text-muted-foreground">{formatLatency(ms)}</span>
            </div>
          </div>
        );
      })}
      <div className="mt-1 text-right font-mono text-[10px] text-muted-foreground">
        0 &mdash; {formatLatency(total)} total across {trace.length}{' '}
        {trace.length === 1 ? 'attempt' : 'attempts'}
      </div>
    </div>
  );
}

LadderTrace.propTypes = {
  trace: PropTypes.arrayOf(PropTypes.object),
};

// Bodies are metadata-only at rest (contract §7) — the gateway never persists the
// prompt or completion, so both tabs render this honest note, never a placeholder
// payload dressed up as a captured body.
function BodyNotLogged({ kind }) {
  return (
    <p className="rounded-lg border border-dashed bg-muted/30 px-4 py-6 text-center text-xs text-muted-foreground">
      {kind === 'request' ? 'Request' : 'Response'} bodies are not logged — the gateway retains only
      routing metadata, token counts, cost, and status (metadata-only).
    </p>
  );
}

BodyNotLogged.propTypes = {
  kind: PropTypes.oneOf(['request', 'response']),
};

// ---- Expanded row detail (master/detail split) ----------------------------
function RequestDetail({ row, planName }) {
  const [tab, setTab] = useState('trace');
  return (
    <TwoPanel
      ratio="1.5fr_1fr"
      list={
        <div>
          <Tabs items={DETAIL_TABS} active={tab} onChange={setTab} className="mb-3" />
          {tab === 'trace' && <LadderTrace trace={row.trace} />}
          {tab === 'request' && <BodyNotLogged kind="request" />}
          {tab === 'response' && <BodyNotLogged kind="response" />}
        </div>
      }
      detail={
        <MetaGrid
          items={[
            { label: 'Plan', value: planName },
            { label: 'Attempts', value: formatCount(row.attempts ?? row.trace?.length ?? 1) },
            {
              label: 'Tokens',
              value: `${formatCount(row.tokens_in)} in · ${formatCount(row.tokens_out)} out`,
            },
            { label: 'Cost', value: formatUsdAdaptive(row.cost_usd) },
            { label: 'Request id', value: <MonoChipCopy text={row.id} /> },
            {
              label: 'Gateway overhead',
              value: <span className="text-muted-foreground">not logged</span>,
            },
          ]}
        />
      }
    />
  );
}

RequestDetail.propTypes = {
  row: PropTypes.object,
  planName: PropTypes.string,
};

export default function HarnessRequests() {
  const [rows, setRows] = useState([]);
  const [keys, setKeys] = useState([]);
  const [plans, setPlans] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);

  // Refs let the 10s silent refresh read live state without re-arming its timer or
  // clobbering an in-flight initial load / load-more.
  const rowsCountRef = useRef(0);
  const loadingRef = useRef(true);
  const loadingMoreRef = useRef(false);
  useEffect(() => {
    rowsCountRef.current = rows.length;
  }, [rows.length]);
  useEffect(() => {
    loadingRef.current = loading;
  }, [loading]);
  useEffect(() => {
    loadingMoreRef.current = loadingMore;
  }, [loadingMore]);

  // Keys + plans load once so a row can name its plan (key_id → plan_id → name).
  useEffect(() => {
    let alive = true;
    Promise.all([harnessApi.keys(), harnessApi.plans()])
      .then(([k, p]) => {
        if (!alive) return;
        setKeys(asList(k));
        setPlans(asList(p));
      })
      .catch(() => {
        /* plan naming is best-effort; the ledger still renders without it */
      });
    return () => {
      alive = false;
    };
  }, []);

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
        setLastUpdated(Date.now());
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

  // Silent refresh: re-pull the current window (offset 0) in place — no spinner, no
  // collapse of the open row. A transient failure keeps the last good data rather
  // than blanking the table. Skipped while a load / load-more is in flight.
  const silentRefresh = useCallback(async () => {
    if (loadingRef.current || loadingMoreRef.current) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const windowSize = Math.min(MAX_WINDOW, Math.max(PAGE_SIZE, rowsCountRef.current || PAGE_SIZE));
    setRefreshing(true);
    try {
      const payload = await harnessApi.usage({
        limit: windowSize,
        offset: 0,
        status: statusFilter === 'all' ? undefined : statusFilter,
      });
      const page = asList(payload);
      setRows(page);
      setHasMore(page.length >= windowSize);
      setError('');
      setLastUpdated(Date.now());
    } catch {
      /* keep last good data on a transient refresh error */
    } finally {
      setRefreshing(false);
    }
  }, [statusFilter]);

  // 10s visibility-aware auto-refresh: tick only while the tab is visible, and
  // catch up immediately when the operator returns to a backgrounded tab.
  useEffect(() => {
    const id = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        silentRefresh();
      }
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') silentRefresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [silentRefresh]);

  const keysById = useMemo(() => toMap(keys), [keys]);
  const plansById = useMemo(() => toMap(plans), [plans]);
  const planNameFor = (row) => {
    const planId = keysById.get(row.key_id)?.plan_id;
    return plansById.get(planId)?.name || planId || '—';
  };

  // Chips filter server-side (status param); the search box narrows the loaded
  // window client-side across key, model and provider.
  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.key_name, r.key_id, r.model_requested, r.resolved_model, r.provider]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [rows, query]);

  const toggleRow = (id) => setExpandedId((current) => (current === id ? null : id));

  const emptyMessage = query.trim()
    ? 'No requests match your search.'
    : 'No requests match this filter yet.';

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex items-center gap-2">
        <History className="h-5 w-5 text-muted-foreground" />
        <h1 className="text-xl font-semibold">Requests</h1>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={query} onChange={setQuery} />
        <FilterChips value={statusFilter} onChange={setStatusFilter} />
        <div className="ml-auto flex items-center gap-3 text-[11px] text-muted-foreground">
          <span className="hidden md:inline">Click a row for its ladder trace</span>
          <span aria-live="polite" className="tabular-nums">
            {refreshing
              ? 'Refreshing…'
              : lastUpdated
                ? `Auto-refresh 10s · updated ${formatTime(lastUpdated)}`
                : 'Auto-refresh 10s'}
          </span>
        </div>
      </div>

      {loading && <HarnessLoading />}
      {!loading && error && <HarnessError message={error} onRetry={() => load()} />}
      {!loading && !error && visibleRows.length === 0 && <HarnessEmpty message={emptyMessage} />}

      {!loading && !error && visibleRows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="w-8 px-2 py-3" aria-label="Expand" />
                <th className="px-3 py-3 font-semibold">Time</th>
                <th className="px-3 py-3 font-semibold">Virtual key</th>
                <th className="px-3 py-3 font-semibold">Model</th>
                <th className="px-3 py-3 font-semibold">Provider</th>
                <th className="px-3 py-3 text-right font-semibold">Tokens in / out</th>
                <th className="px-3 py-3 text-right font-semibold">Cost</th>
                <th className="px-3 py-3 text-right font-semibold">Latency</th>
                <th className="px-3 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => {
                const isExpanded = expandedId === row.id;
                const isCli = CLI_PROVIDERS.has(row.provider);
                return (
                  <Fragment key={row.id}>
                    <tr
                      role="button"
                      tabIndex={0}
                      aria-expanded={isExpanded}
                      className="cursor-pointer border-b last:border-0 hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
                      onClick={() => toggleRow(row.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleRow(row.id);
                        }
                      }}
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
                        {row.model_requested || '—'}
                        {row.resolved_model && row.resolved_model !== row.model_requested && (
                          <span className="text-muted-foreground"> → {row.resolved_model}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        {row.provider ? (
                          <span className="inline-flex items-center gap-1.5">
                            <ProviderLabel provider={row.provider} />
                            {isCli && <SeatBadge />}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums">
                        {formatCount(row.tokens_in)} / {formatCount(row.tokens_out)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums">
                        {formatUsdAdaptive(row.cost_usd)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <LatencyCell ms={row.latency_ms} />
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusChip status={row.status} />
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="border-b bg-muted/20 last:border-0">
                        <td colSpan={9} className="px-4 py-4">
                          <RequestDetail row={row} planName={planNameFor(row)} />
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

      {!loading && !error && hasMore && !query.trim() && (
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
