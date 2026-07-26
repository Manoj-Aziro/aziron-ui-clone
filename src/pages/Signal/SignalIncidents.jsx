import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LoaderCircle, Megaphone, RefreshCcw, Search, Siren, AlertTriangle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { ago } from '@/lib/signal/format';
import IncidentBoard from '@/components/signal/IncidentBoard';
import DeclareIncidentDialog from '@/components/signal/DeclareIncidentDialog';
import {
  SEVERITY_FILTER_OPTIONS,
  STATE_FILTER_OPTIONS,
  useSignalIncidents,
} from '@/pages/Signal/hooks/useSignalIncidents';
import { useSignalRuntime } from '@/pages/Signal/SignalRuntimeContext';

const RANGE_OPTIONS = ['1h', '6h', '24h', '7d'];
const RANGE_FROM = { '1h': '1h', '6h': '6h', '24h': '24h', '7d': '168h' };

function BoardSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, lane) => (
        <div key={lane} className="space-y-3">
          <Skeleton className="h-9 w-full rounded-lg" />
          {Array.from({ length: 2 }).map((_, card) => (
            <Skeleton key={card} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      ))}
    </div>
  );
}

// SignalIncidents — the incident board. Four lanes (FORMING / OPEN / QUIET /
// RESOLVED) of incident cards, state/severity/service filters, and a "Declare
// incident" action that opens the human-intake dialog. Data + polling live in
// useSignalIncidents (2500ms, paused when the tab is hidden).
export default function SignalIncidents() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { role } = useSignalRuntime();
  const canRespond = role === 'admin' || role === 'responder';
  const [declareOpen, setDeclareOpen] = useState(false);
  const range = RANGE_OPTIONS.includes(searchParams.get('range'))
    ? searchParams.get('range')
    : '24h';
  const stateFilter = searchParams.get('state') || 'all';
  const severityFilter = searchParams.get('severity') || 'all';
  const serviceFilter = searchParams.get('service') || 'all';
  const query = searchParams.get('q') || '';
  const {
    lanes,
    filtered,
    services,
    counts,
    loading,
    error,
    lastUpdated,
    hasMore,
    loadingMore,
    reload,
    loadMore,
  } = useSignalIncidents({
    limit: 100,
    state: stateFilter === 'all' ? '' : stateFilter,
    severity: severityFilter === 'all' ? '' : severityFilter,
    service: serviceFilter === 'all' ? '' : serviceFilter,
    q: query,
    from: RANGE_FROM[range],
    origin: 'live',
  });

  const setFilter = (name, value, defaultValue = '') => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === defaultValue) next.delete(name);
    else next.set(name, value);
    setSearchParams(next, { replace: true });
  };

  const serviceOptions = [{ value: 'all', label: 'All services' }].concat(
    services.map((svc) => ({ value: svc, label: svc }))
  );

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold text-foreground">Incidents</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            One incident per root cause — opened by correlation or declared by a human
            (Slack/Teams/Jira/here); duplicates blocked in both directions by the dedup gate.
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted-foreground">
            {counts.total} loaded · {counts.open} open · {counts.forming} forming
            {lastUpdated ? ` · updated ${ago(lastUpdated)}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Refresh"
            onClick={reload}
            disabled={loading}
          >
            <RefreshCcw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </Button>
          {canRespond ? (
            <Button onClick={() => setDeclareOpen(true)}>
              <Megaphone className="h-4 w-4" />
              Declare incident
            </Button>
          ) : null}
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2" aria-label="Incident time range">
        <span className="mr-1 text-xs font-medium text-muted-foreground">Window</span>
        {RANGE_OPTIONS.map((option) => (
          <Button
            key={option}
            type="button"
            size="sm"
            variant={range === option ? 'default' : 'outline'}
            aria-pressed={range === option}
            onClick={() => setFilter('range', option, '24h')}
          >
            {option}
          </Button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setFilter('q', event.target.value)}
            placeholder="Search incidents…"
            aria-label="Search incidents"
            className="pl-9"
          />
        </div>
        <div className="w-40">
          <Select value={stateFilter} onValueChange={(value) => setFilter('state', value, 'all')}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATE_FILTER_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-40">
          <Select
            value={severityFilter}
            onValueChange={(value) => setFilter('severity', value, 'all')}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SEVERITY_FILTER_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-48">
          <Select
            value={serviceFilter}
            onValueChange={(value) => setFilter('service', value, 'all')}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {serviceOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {error && lastUpdated ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4" />
          Incident refresh is degraded. Showing the last successful board snapshot.
        </div>
      ) : null}

      {loading && !lastUpdated ? (
        <BoardSkeleton />
      ) : error && !lastUpdated ? (
        <div className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4" />
          {error.message || 'Failed to load incidents.'}
          <Button variant="outline" size="sm" className="ml-auto" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Siren className="h-5 w-5" />
            </EmptyMedia>
            <EmptyTitle>No incidents match</EmptyTitle>
            <EmptyDescription>
              No incidents match the current filters. Declare one, or wait for correlation to open
              the next incident.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <IncidentBoard lanes={lanes} />
      )}

      {hasMore && !loading ? (
        <div className="flex justify-center">
          <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
            {loadingMore ? 'Loading…' : 'Load more incidents'}
          </Button>
        </div>
      ) : null}

      {canRespond ? (
        <DeclareIncidentDialog
          open={declareOpen}
          onOpenChange={setDeclareOpen}
          services={services}
          onDeclared={(incident) => {
            if (incident?.id) navigate(`/signal/incidents/${incident.id}`);
            else reload();
          }}
        />
      ) : null}
    </section>
  );
}
