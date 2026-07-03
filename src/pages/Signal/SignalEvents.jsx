import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCcw, Search } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import EventStreamTable from '@/components/signal/EventStreamTable';
import { useSignalEvents } from '@/pages/Signal/hooks/useSignalEvents';

// SignalEvents — the Event Stream view from the prototype: every ingested alert in
// the unified schema with the engine's per-event correlation decision. Rows that
// landed on an incident deep-link to it. A client-side search narrows the loaded
// stream (source/service/event type) without refetching; data polls every 2500ms.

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
  const navigate = useNavigate();
  const { events, loading, error, reload } = useSignalEvents({ limit: 200 });
  const [query, setQuery] = useState('');

  const initialLoading = loading && !events.length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return events;
    return events.filter((ev) =>
      [ev.source, ev.service, ev.event_type, ev.class, ev.decision]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q))
    );
  }, [events, query]);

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
      </div>

      <div className="flex items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by source, service, event type…"
            className="pl-9"
          />
        </div>
        <span className="font-mono text-[11px] text-muted-foreground">
          {filtered.length} / {events.length} events
        </span>
      </div>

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
        <EventStreamTable
          events={filtered}
          onRowClick={(id) => navigate(`/signal/incidents/${id}`)}
        />
      )}
    </section>
  );
}
