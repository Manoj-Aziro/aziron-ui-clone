import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, Copy, Play } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { SeverityBadge } from '@/components/signal/atoms';
import { signalApi } from '@/services/signalApiService';
import apiClient from '@/lib/apiClient';
import { cn } from '@/lib/utils';

// CatalogPanel — the "Incident types" catalog for an alerts source, from the
// prototype Integrations view. Loads GET /signal/api/v1/catalog?source={key} and
// shows (a) how the tool delivers alerts (real payload shape) + the evidence
// read-back APIs the agent calls, and (b) the incident types, each expanding to the
// 5-step workflow — Detect → Payload → Correlate → Evidence → Remediate. Each type
// can be fired through the LIVE ingest pipeline (POST /signal/ingest/{key}) and
// then traced to the incident it joins.

function tryParse(payload) {
  try {
    return JSON.parse(payload);
  } catch {
    return null;
  }
}

// Follow a fired event through the pipeline: poll GET /events/{id} until the
// engine's decision lands, then deep-link to the incident it joined (or the
// stream). Returns a display result object.
async function trackFired(id) {
  for (let n = 0; n < 9; n += 1) {
    await new Promise((res) => setTimeout(res, 1400));
    let ev;
    try {
      ev = await signalApi.event(id);
    } catch {
      continue;
    }
    const decision = String(ev.decision || 'processing').replace('_', ' ');
    if (ev.incident_id) {
      return { text: `${decision} → open ${ev.incident_id}`, incidentId: ev.incident_id };
    }
    if (ev.decision && ev.decision !== 'buffered') {
      return { text: `${decision} — view in Event Stream`, incidentId: null };
    }
  }
  return { text: 'traced — view in Event Stream', incidentId: null };
}

function CatalogEntry({ sourceKey, entry }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [firing, setFiring] = useState(false);
  const [result, setResult] = useState(null);

  const copyCurl = () => {
    const body = entry.payload.replaceAll("'", "'\\''");
    const cmd = `curl -s -X POST ${window.location.origin}/signal/ingest/${sourceKey} -H 'Content-Type: application/json' -d '${body}'`;
    navigator.clipboard?.writeText(cmd);
    toast.success('curl copied');
  };

  const fire = async () => {
    setFiring(true);
    setResult({ text: 'firing…', incidentId: null });
    try {
      const parsed = tryParse(entry.payload);
      const res = parsed
        ? await apiClient.post(`/signal/ingest/${sourceKey}`, parsed)
        : await apiClient.post(`/signal/ingest/${sourceKey}`, entry.payload, {
            headers: { 'Content-Type': 'application/json' },
          });
      const id = res.data?.event_id;
      if (!id) {
        setResult({ text: 'accepted — view in Event Stream', incidentId: null });
        return;
      }
      setResult({ text: `${id} — tracing…`, incidentId: null });
      const traced = await trackFired(id);
      setResult(traced);
    } catch (err) {
      const msg = err?.response?.data?.error || err.message || 'ingest rejected';
      setResult({ text: `✗ ${msg}`, incidentId: null, error: true });
    } finally {
      setFiring(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-accent/40"
      >
        <SeverityBadge severity={entry.severity} />
        <span className="text-[12px] font-semibold text-foreground">{entry.name}</span>
        <span className="font-mono text-[9.5px] text-muted-foreground">{entry.event_type}</span>
        <span
          className={cn(
            'ml-auto rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide',
            entry.canonical
              ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
              : 'border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
          )}
        >
          {entry.canonical ? 'canonical' : 'example rule'}
        </span>
      </button>
      {open ? (
        <dl className="space-y-2 border-t border-dashed border-border px-3 py-3 text-[11.5px]">
          <Step label="1 · Detect">{entry.detect}</Step>
          <Step label="2 · Payload">
            <span className="block break-all font-mono text-[9.5px] text-muted-foreground">
              {entry.payload}
            </span>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" className="h-7 gap-1.5 px-2" onClick={copyCurl}>
                <Copy className="h-3 w-3" />
                Copy curl
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1.5 px-2"
                onClick={fire}
                disabled={firing}
              >
                <Play className="h-3 w-3" />
                Fire through live pipeline
              </Button>
              {result ? (
                result.incidentId ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/signal/incidents/${result.incidentId}`)}
                    className="text-[10.5px] font-bold text-primary underline"
                  >
                    ✓ {result.text}
                  </button>
                ) : (
                  <span
                    className={cn(
                      'text-[10.5px] font-bold',
                      result.error ? 'text-destructive' : 'text-primary'
                    )}
                  >
                    {result.error ? '' : '✓ '}
                    {result.text}
                  </span>
                )
              ) : null}
            </div>
          </Step>
          <Step label="3 · Correlate">
            class <span className="font-mono text-primary">{entry.class}</span> — {entry.correlate}
          </Step>
          <Step label="4 · Evidence">
            agent read-back via the APIs listed above, scoped to{' '}
            <span className="font-mono">{entry.event_type}</span>&rsquo;s service/resource ±30m
          </Step>
          <Step label="5 · Remediate">{entry.remediation}</Step>
        </dl>
      ) : null}
    </div>
  );
}

function Step({ label, children }) {
  return (
    <div className="flex gap-3">
      <dt className="w-24 shrink-0 font-bold text-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 text-muted-foreground">{children}</dd>
    </div>
  );
}

export default function CatalogPanel({ sourceKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  // loading is DERIVED from which sourceKey the data belongs to — avoids the
  // synchronous setState inside the effect (React "you might not need an effect").
  const [loadedKey, setLoadedKey] = useState(null);
  const loading = loadedKey !== sourceKey;

  useEffect(() => {
    let alive = true;
    signalApi
      .catalog(sourceKey)
      .then((res) => {
        if (alive) {
          setData(res || {});
          setError(null);
          setLoadedKey(sourceKey);
        }
      })
      .catch((err) => {
        if (alive) {
          setError(err);
          setLoadedKey(sourceKey);
        }
      });
    return () => {
      alive = false;
    };
  }, [sourceKey]);

  if (loading) {
    return (
      <div className="mt-3 space-y-2 border-t border-dashed border-border pt-3">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-9 w-full rounded-lg" />
        <Skeleton className="h-9 w-full rounded-lg" />
      </div>
    );
  }

  if (error) {
    return (
      <p className="mt-3 border-t border-dashed border-border pt-3 text-[11px] text-destructive">
        {error.message || 'Failed to load catalog'}
      </p>
    );
  }

  const tool = data?.tool || {};
  const entries = data?.entries || [];

  return (
    <div className="mt-3 space-y-3 border-t border-dashed border-border pt-3">
      <div>
        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          How this tool delivers alerts (real payload shape)
        </div>
        <p className="mt-1 text-[10.8px] leading-relaxed text-muted-foreground">{tool.envelope}</p>
      </div>
      {(tool.evidence || []).length ? (
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Evidence read-back APIs (what the agent calls)
          </div>
          {tool.evidence.map((x, i) => (
            <div key={i} className="font-mono text-[10.8px] leading-relaxed text-primary">
              · {x}
            </div>
          ))}
        </div>
      ) : null}
      <div>
        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          <ClipboardList className="h-3 w-3" />
          Incident types ({entries.length}) — click one for the full workflow
        </div>
        <div className="space-y-1.5">
          {entries.length ? (
            entries.map((entry, i) => (
              <CatalogEntry key={entry.event_type || i} sourceKey={sourceKey} entry={entry} />
            ))
          ) : (
            <p className="text-[11px] text-muted-foreground">No incident types for this source.</p>
          )}
        </div>
      </div>
    </div>
  );
}
