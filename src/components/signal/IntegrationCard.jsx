import { useEffect, useState } from 'react';
import { ClipboardList, Copy, FlaskConical, KeyRound, Shield, Wrench } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import CatalogPanel from '@/components/signal/CatalogPanel';
import { sourceMeta } from '@/components/signal/atoms';
import { signalApi } from '@/services/signalApiService';
import { ago } from '@/lib/signal/format';
import { cn } from '@/lib/utils';

// IntegrationCard — a single alerts (telemetry) source from the prototype
// Integrations view. The enable toggle gates ingest, the HMAC secret is verified on
// every webhook, the static token authorizes senders that can't sign, "Setup &
// connect" reveals the webhook URL + copy-paste snippet, "Incident types" opens the
// catalog, and "Send test event" pushes a signed sample through the real pipeline.
// Intake sources (slack/teams/jira) render via IntakeCard instead.

// SourceStateDot — derives the live ingest state from the source registry entry +
// the overview stats, mirroring the prototype's colour logic. Exported for reuse.
export function sourceState(source, stats) {
  if (!source?.enabled) return { label: 'disabled', tone: 'text-muted-foreground' };
  const rejectedNewer =
    source.last_error &&
    (!stats || new Date(source.last_rejected) > new Date(stats.last_seen || 0));
  if (rejectedNewer) return { label: 'rejecting', tone: 'text-destructive' };
  if (stats) return { label: 'receiving', tone: 'text-success' };
  return { label: 'waiting for first event', tone: 'text-warning' };
}

// SourceSetup — the webhook URL + connect snippet + credential fields, shared by
// alerts and intake cards (the prototype uses one fillSetup for every source).
export function SourceSetup({ sourceKey, onChanged }) {
  const [setup, setSetup] = useState(null);
  const [error, setError] = useState(null);
  const [secret, setSecret] = useState('');
  const [token, setToken] = useState('');
  const [savingSecret, setSavingSecret] = useState(false);
  const [savingToken, setSavingToken] = useState(false);
  // loading is DERIVED from which sourceKey the setup belongs to — no
  // synchronous setState inside the effect.
  const [loadedKey, setLoadedKey] = useState(null);
  const loading = loadedKey !== sourceKey;

  useEffect(() => {
    let alive = true;
    signalApi
      .integrationSetup(sourceKey)
      .then((res) => {
        if (alive) {
          setSetup(res || {});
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

  const saveSecret = async () => {
    setSavingSecret(true);
    try {
      await signalApi.updateIntegration(sourceKey, { hmac_secret: secret });
      toast.success(secret ? 'HMAC secret saved' : 'HMAC secret cleared');
      setSecret('');
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Failed to save secret');
    } finally {
      setSavingSecret(false);
    }
  };

  const saveToken = async () => {
    setSavingToken(true);
    try {
      await signalApi.updateIntegration(sourceKey, { token });
      toast.success(token ? 'Static token saved' : 'Static token cleared');
      setToken('');
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Failed to save token');
    } finally {
      setSavingToken(false);
    }
  };

  const copyUrl = () => {
    if (setup?.webhook_url) {
      navigator.clipboard?.writeText(setup.webhook_url);
      toast.success('Webhook URL copied');
    }
  };

  if (loading) {
    return (
      <div className="mt-3 space-y-2 border-t border-dashed border-border pt-3">
        <Skeleton className="h-4 w-64" />
        <Skeleton className="h-20 w-full rounded-lg" />
      </div>
    );
  }

  if (error) {
    return (
      <p className="mt-3 border-t border-dashed border-border pt-3 text-[11px] text-destructive">
        {error.message || 'Failed to load setup'}
      </p>
    );
  }

  return (
    <div className="mt-3 space-y-3 border-t border-dashed border-border pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Webhook URL
        </span>
        <span className="break-all rounded-md bg-primary/10 px-2 py-0.5 font-mono text-[11px] text-primary">
          {setup?.webhook_url}
        </span>
        <Button variant="outline" size="sm" className="h-6 gap-1 px-2" onClick={copyUrl}>
          <Copy className="h-3 w-3" />
          Copy
        </Button>
      </div>
      {setup?.title ? (
        <div className="text-[11.5px] font-bold text-foreground">{setup.title}</div>
      ) : null}
      {setup?.snippet ? (
        <pre className="overflow-x-auto whitespace-pre rounded-lg bg-slate-900 px-3.5 py-3 font-mono text-[10.5px] leading-relaxed text-slate-200">
          {setup.snippet}
        </pre>
      ) : null}

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[230px] flex-1 space-y-1.5">
          <Label htmlFor={`sec-${sourceKey}`} className="text-[11px] text-muted-foreground">
            HMAC secret (signing senders — blank to clear)
          </Label>
          <Input
            id={`sec-${sourceKey}`}
            type="password"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            placeholder="whsec_…"
          />
        </div>
        <Button variant="outline" className="gap-1.5" onClick={saveSecret} disabled={savingSecret}>
          <KeyRound className="h-4 w-4" />
          Save secret
        </Button>
      </div>
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        When set, every webhook must send{' '}
        <span className="font-mono">X-Signal-Signature: sha256=hex(hmac_sha256(secret, body))</span>
        . Simulator: <span className="font-mono">-hmac {sourceKey}=&lt;secret&gt;</span>
      </p>

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[230px] flex-1 space-y-1.5">
          <Label htmlFor={`tok-${sourceKey}`} className="text-[11px] text-muted-foreground">
            Static token (senders that can&rsquo;t sign — blank to clear)
          </Label>
          <Input
            id={`tok-${sourceKey}`}
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="sigtok_…"
          />
        </div>
        <Button variant="outline" className="gap-1.5" onClick={saveToken} disabled={savingToken}>
          <Shield className="h-4 w-4" />
          Save token
        </Button>
      </div>
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        Verified as <span className="font-mono">X-Signal-Token</span>. This is what EventBridge API
        destinations send. Either credential authorizes.
      </p>
    </div>
  );
}

function credentialLabel(source) {
  if (source.has_secret && source.has_token) return { text: 'HMAC + token', tone: 'text-success' };
  if (source.has_secret) return { text: 'HMAC required', tone: 'text-success' };
  if (source.has_token) return { text: 'token required', tone: 'text-success' };
  return { text: 'no credential set', tone: 'text-muted-foreground' };
}

export default function IntegrationCard({ source, stats, onChanged }) {
  const [showSetup, setShowSetup] = useState(false);
  const [showCatalog, setShowCatalog] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const meta = sourceMeta(source.key);
  const state = sourceState(source, stats);
  const cred = credentialLabel(source);

  const toggleEnabled = async (checked) => {
    setBusy(true);
    try {
      await signalApi.updateIntegration(source.key, { enabled: checked });
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Failed to update source');
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setTestResult({ text: 'sending…' });
    try {
      const res = await signalApi.testIntegration(source.key);
      setTestResult({
        text: `✓ accepted ${res.event_id}${res.signed ? ' (signed)' : ''} — see Event Stream`,
      });
    } catch (err) {
      const msg = err?.response?.data?.error || err.message || 'test failed';
      setTestResult({ text: `✗ ${msg}`, error: true });
    }
    setTimeout(() => setTestResult(null), 7000);
  };

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[13px] font-bold"
          style={{ background: `${meta.color}22`, color: meta.color }}
        >
          {meta.name.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold text-foreground">{source.name}</div>
          <div className={cn('mt-0.5 text-[10px] font-semibold', state.tone)}>
            ● {state.label}
            {stats ? ` · ${stats.count} events · last ${ago(stats.last_seen)}` : ''}
            {source.rejected ? ` · ${source.rejected} rejected` : ''}
          </div>
        </div>
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
          <Switch checked={!!source.enabled} onCheckedChange={toggleEnabled} disabled={busy} />
          enabled
        </label>
      </div>

      <div className="space-y-3 p-4">
        <p className="text-[11.5px] leading-relaxed text-muted-foreground">{source.description}</p>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2"
            onClick={() => setShowSetup((v) => !v)}
          >
            <Wrench className="h-3.5 w-3.5" />
            {showSetup ? 'Hide setup' : 'Setup & connect'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2"
            onClick={() => setShowCatalog((v) => !v)}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            {showCatalog ? 'Hide incident types' : 'Incident types'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2"
            onClick={sendTest}
            disabled={!source.enabled}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Send test event
          </Button>
          <span className={cn('text-[10.5px] font-semibold', cred.tone)}>{cred.text}</span>
          {testResult ? (
            <span
              className={cn(
                'text-[10.5px] font-semibold',
                testResult.error ? 'text-destructive' : 'text-primary'
              )}
            >
              {testResult.text}
            </span>
          ) : null}
        </div>

        {source.last_error ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[10.5px] text-destructive">
            last rejection: {source.last_error}
          </div>
        ) : null}

        {showSetup ? <SourceSetup sourceKey={source.key} onChanged={onChanged} /> : null}
        {showCatalog ? <CatalogPanel sourceKey={source.key} /> : null}
      </div>
    </section>
  );
}
