import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, LoaderCircle, Radio, RefreshCcw, Search } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import EventStreamTable from '@/components/signal/EventStreamTable';
import EventDetailDrawer from '@/components/signal/EventDetailDrawer';
import { useSignalEvents } from '@/pages/Signal/hooks/useSignalEvents';

// SignalEvents — the Event Stream view from the prototype: every ingested alert in
// the unified schema with the engine's per-event correlation decision. Rows that
// landed on an incident deep-link to it. Filters live in the URL and execute on
// the server; cursor pagination replaces the old fixed 200-row snapshot.

const RANGE_OPTIONS = ['1h', '6h', '24h', '7d'];
const RANGE_FROM = { '1h': '1h', '6h': '6h', '24h': '24h', '7d': '168h' };
const SEVERITY_OPTIONS = ['all', 'P1', 'P2', 'P3', 'P4', 'critical', 'warning'];

function EventsSkeleton() {
  return (
    <div
      className="space-y-2 rounded-xl border border-border bg-card p-4"
      aria-label="Loading events"
    >
      {Array.from({ length: 10 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-10" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

export default function SignalEvents() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedEventId, setSelectedEventId] = useState(null);
  const range = RANGE_OPTIONS.includes(searchParams.get('range'))
    ? searchParams.get('range')
    : '24h';
  const query = searchParams.get('q') || '';
  const source = searchParams.get('source') || '';
  const service = searchParams.get('service') || '';
  const environment = searchParams.get('environment') || '';
  const severity = searchParams.get('severity') || 'all';
  const sort = searchParams.get('sort') === 'asc' ? 'asc' : 'desc';
  const {
    events,
    loading,
    loadingMore,
    error,
    streamError,
    streamStatus,
    hasMore,
    reload,
    loadMore,
  } = useSignalEvents({
    limit: 100,
    q: query,
    source,
    service,
    environment,
    severity: severity === 'all' ? '' : severity,
    from: RANGE_FROM[range],
    origin: 'live',
    sort,
  });

  const initialLoading = loading && !events.length;
  const setFilter = (name, value, defaultValue = '') => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === defaultValue) next.delete(name);
    else next.set(name, value);
    setSearchParams(next, { replace: true });
  };

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Event stream</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every ingested alert in the unified schema, with the engine&rsquo;s correlation decision
            per event.
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={reload}>
          <RefreshCcw className="h-4 w-4" />
          Refresh
        </Button>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2 py-1 font-mono text-[10px] text-muted-foreground">
          <Radio className="h-3 w-3" />
          {streamStatus === 'live' ? 'SSE live' : 'polling fallback'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2" aria-label="Event filters">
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
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setFilter('q', event.target.value)}
            placeholder="Search events…"
            aria-label="Search events"
            className="pl-9"
          />
        </div>
        <Input
          value={service}
          onChange={(event) => setFilter('service', event.target.value)}
          placeholder="Service"
          aria-label="Filter by service"
          className="w-40"
        />
        <Input
          value={source}
          onChange={(event) => setFilter('source', event.target.value)}
          placeholder="Source"
          aria-label="Filter by source"
          className="w-40"
        />
        <Input
          value={environment}
          onChange={(event) => setFilter('environment', event.target.value)}
          placeholder="Environment"
          aria-label="Filter by environment"
          className="w-40"
        />
        <div className="w-40">
          <Select value={severity} onValueChange={(value) => setFilter('severity', value, 'all')}>
            <SelectTrigger aria-label="Filter by severity">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SEVERITY_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {option === 'all' ? 'All severities' : option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-44">
          <Select value={sort} onValueChange={(value) => setFilter('sort', value, 'desc')}>
            <SelectTrigger aria-label="Sort events">
              <SelectValue>
                {sort === 'asc' ? 'Oldest observed first' : 'Newest observed first'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="desc">Newest observed first</SelectItem>
              <SelectItem value="asc">Oldest observed first</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <span className="font-mono text-[11px] text-muted-foreground">
          {events.length} loaded events · live origin
        </span>
      </div>

      {error && events.length ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4" />
          Event refresh is degraded. Showing the last successful event snapshot.
        </div>
      ) : null}
      {streamError ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4" />
          Live stream is reconnecting; backed-off polling remains active.
        </div>
      ) : null}

      {initialLoading ? (
        <EventsSkeleton />
      ) : error && !events.length ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-8 text-center">
          <p className="text-sm font-medium text-destructive">
            {error.message || 'Failed to load Signal events'}
          </p>
          <Button variant="outline" size="sm" className="mt-4" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : (
        <EventStreamTable events={events} onRowClick={setSelectedEventId} />
      )}

      {hasMore && !initialLoading ? (
        <div className="flex justify-center">
          <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
            {loadingMore ? 'Loading…' : 'Load more events'}
          </Button>
        </div>
      ) : null}

      <EventDetailDrawer eventId={selectedEventId} onClose={() => setSelectedEventId(null)} />
    </section>
  );
}
