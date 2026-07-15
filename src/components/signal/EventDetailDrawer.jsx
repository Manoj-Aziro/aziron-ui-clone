import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Braces,
  CircleDot,
  GitMerge,
  LoaderCircle,
  RefreshCcw,
  Server,
  Tags,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { SourceChip } from '@/components/signal/atoms';
import { signalApi } from '@/services/signalApiService';
import { hhmmss } from '@/lib/signal/format';

const SENSITIVE_KEY =
  /(^|[_-])(authorization|cookie|credential|password|passwd|secret|token|api[_-]?key)([_-]|$)/i;

function redactPayload(value, key = '') {
  if (SENSITIVE_KEY.test(key)) return '[REDACTED]';
  if (Array.isArray(value)) return value.map((entry) => redactPayload(entry));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([childKey, childValue]) => [
        childKey,
        redactPayload(childValue, childKey),
      ])
    );
  }
  return value;
}

function DetailSection({ icon: Icon, title, children }) {
  return (
    <section className="rounded-lg border border-border bg-card p-3">
      <h3 className="flex items-center gap-2 text-xs font-semibold text-foreground">
        <Icon className="h-3.5 w-3.5 text-primary" />
        {title}
      </h3>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function KeyValues({ values, empty = 'None recorded.' }) {
  const entries = Object.entries(values || {});
  if (!entries.length) return <p className="text-xs text-muted-foreground">{empty}</p>;
  return (
    <dl className="space-y-1.5">
      {entries.map(([key, value]) => (
        <div key={key} className="grid grid-cols-[minmax(100px,0.7fr)_1.3fr] gap-3 text-xs">
          <dt className="break-words font-mono text-muted-foreground">{key}</dt>
          <dd className="break-words text-foreground">{String(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function EventDetailDrawer({ eventId, onClose }) {
  const [loadedEvent, setLoadedEvent] = useState({ id: '', data: null });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const event = loadedEvent.id === eventId ? loadedEvent.data : null;

  useEffect(() => {
    if (!eventId) return undefined;

    let current = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await signalApi.event(eventId);
        if (current) {
          setLoadedEvent({ id: eventId, data: response?.event || response || null });
        }
      } catch (nextError) {
        if (current) setError(nextError);
      } finally {
        if (current) setLoading(false);
      }
    };
    load();
    return () => {
      current = false;
    };
  }, [eventId, reloadKey]);

  const redactedPayload = useMemo(() => redactPayload(event?.raw_payload || {}), [event]);
  const observedAt = event?.observed_at || event?.timestamp;

  return (
    <Sheet open={Boolean(eventId)} onOpenChange={(open) => !open && onClose?.()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader className="pr-8">
          <SheetTitle>Event detail</SheetTitle>
          <SheetDescription>
            Normalized lifecycle, correlation decision, and the safely redacted ingest envelope.
          </SheetDescription>
        </SheetHeader>

        {loading && !event ? (
          <div className="grid min-h-64 place-items-center" aria-label="Loading event detail">
            <LoaderCircle className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : error && !event ? (
          <div className="mt-6 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              {error.message || 'Failed to load event detail'}
            </div>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => setReloadKey((value) => value + 1)}
            >
              <RefreshCcw className="h-4 w-4" />
              Retry
            </Button>
          </div>
        ) : event ? (
          <div className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/20 p-3">
              <SourceChip source={event.source} />
              <span className="font-mono text-xs text-foreground">{event.event_id}</span>
              <span className="rounded border border-border px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">
                {event.status || 'observed'}
              </span>
              <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                {hhmmss(observedAt)}
              </span>
            </div>

            <DetailSection icon={CircleDot} title="Lifecycle">
              <KeyValues
                values={{
                  status: event.status || 'observed',
                  observed_at: event.observed_at || event.timestamp || '—',
                  received_at: event.received_at || '—',
                  external_id: event.external_id || '—',
                  fingerprint: event.fingerprint || '—',
                }}
              />
            </DetailSection>

            <DetailSection icon={Server} title="Affected resource">
              <KeyValues
                values={{
                  environment: event.environment || '—',
                  service: event.service || '—',
                  resource: event.resource || '—',
                  event_type: event.event_type || '—',
                  class: event.class || '—',
                  severity: event.severity || '—',
                }}
              />
            </DetailSection>

            <DetailSection icon={GitMerge} title="Correlation decision">
              <KeyValues
                values={{
                  decision: event.decision || 'observed',
                  score: Number.isFinite(event.score) ? event.score.toFixed(3) : '—',
                  reason: event.reason || '—',
                  ...(event.dimensions || {}),
                }}
              />
              {event.incident_id ? (
                <Button asChild variant="outline" size="sm" className="mt-3">
                  <Link to={`/signal/incidents/${event.incident_id}`}>
                    Open incident {event.incident_id}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              ) : (
                <p className="mt-3 text-xs text-muted-foreground">
                  This event is not linked to an incident.
                </p>
              )}
            </DetailSection>

            <DetailSection icon={Tags} title="Labels and annotations">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <h4 className="mb-2 text-[10px] font-semibold uppercase text-muted-foreground">
                    Labels
                  </h4>
                  <KeyValues values={event.labels} />
                </div>
                <div>
                  <h4 className="mb-2 text-[10px] font-semibold uppercase text-muted-foreground">
                    Annotations
                  </h4>
                  <KeyValues values={event.annotations} />
                </div>
              </div>
            </DetailSection>

            <DetailSection icon={Braces} title="Redacted payload">
              <p className="mb-2 text-[10px] text-muted-foreground">
                Secret-like fields are masked again in the browser as a defense-in-depth safeguard.
              </p>
              <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md bg-slate-950 p-3 font-mono text-[10.5px] leading-relaxed text-slate-200">
                {JSON.stringify(redactedPayload, null, 2)}
              </pre>
            </DetailSection>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
