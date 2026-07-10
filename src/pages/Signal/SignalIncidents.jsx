import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Megaphone, RefreshCcw, Siren, AlertTriangle } from 'lucide-react';

import { Button } from '@/components/ui/button';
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
  const [declareOpen, setDeclareOpen] = useState(false);
  const {
    lanes,
    filtered,
    services,
    counts,
    loading,
    error,
    lastUpdated,
    stateFilter,
    setStateFilter,
    severityFilter,
    setSeverityFilter,
    serviceFilter,
    setServiceFilter,
    reload,
  } = useSignalIncidents();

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
            {counts.total} total · {counts.open} open · {counts.forming} forming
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
          <Button onClick={() => setDeclareOpen(true)}>
            <Megaphone className="h-4 w-4" />
            Declare incident
          </Button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-40">
          <Select value={stateFilter} onValueChange={setStateFilter}>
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
          <Select value={severityFilter} onValueChange={setSeverityFilter}>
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
          <Select value={serviceFilter} onValueChange={setServiceFilter}>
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

      <DeclareIncidentDialog
        open={declareOpen}
        onOpenChange={setDeclareOpen}
        services={services}
        onDeclared={(incident) => {
          if (incident?.id) navigate(`/signal/incidents/${incident.id}`);
          else reload();
        }}
      />
    </section>
  );
}
