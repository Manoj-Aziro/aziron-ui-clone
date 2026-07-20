import { useCallback, useEffect, useState } from 'react';
import {
  Boxes,
  ClipboardList,
  Copy,
  FlaskConical,
  KeyRound,
  Plus,
  Shield,
  Trash2,
  Wrench,
} from 'lucide-react';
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
import { sourceActivity, sourceState } from '@/lib/signal/integrationHealth';
import { cn } from '@/lib/utils';

// IntegrationCard — a single alerts (telemetry) source from the prototype
// Integrations view. The enable toggle gates ingest, the HMAC secret is verified on
// every webhook, the static token authorizes senders that can't sign, "Setup &
// connect" reveals the webhook URL + copy-paste snippet, "Incident types" opens the
// catalog, and "Send test event" pushes a signed sample through the real pipeline.
// Intake sources (slack/teams/jira) render via IntakeCard instead.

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

// InstancePanel — the per-source instance manager (multi-workspace, PR5). Lists
// every addressable instance of a source (default first), lets an admin add a
// new instance (Instance id + optional credential), delete a non-default one,
// send a synthetic test through it, and reveal its instance-addressed webhook
// URL. In a live profile the credential inputs are deployment-managed; the
// server's 409 is surfaced as a toast rather than pretending the write took.
export function InstancePanel({ sourceKey, readOnly, onChanged }) {
  const [instances, setInstances] = useState(null);
  const [error, setError] = useState(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ instance_id: '', token: '', hmac_secret: '' });
  const [busy, setBusy] = useState(false);
  const [openSetup, setOpenSetup] = useState(null); // instance_id whose setup is shown
  const [setupById, setSetupById] = useState({});

  const reload = useCallback(() => {
    signalApi
      .instances(sourceKey)
      .then((res) => {
        setInstances(Array.isArray(res?.instances) ? res.instances : []);
        setError(null);
      })
      .catch((err) => setError(err));
  }, [sourceKey]);

  useEffect(() => {
    reload();
  }, [reload]);

  const addInstance = async () => {
    const id = form.instance_id.trim();
    if (!id) return;
    setBusy(true);
    try {
      const body = { instance_id: id, enabled: true };
      if (form.token.trim()) body.token = form.token.trim();
      if (form.hmac_secret.trim()) body.hmac_secret = form.hmac_secret.trim();
      await signalApi.createInstance(sourceKey, body);
      toast.success(`Instance ${id} created`);
      setForm({ instance_id: '', token: '', hmac_secret: '' });
      setAdding(false);
      reload();
      onChanged?.();
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        'failed to create instance';
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const removeInstance = async (id) => {
    try {
      await signalApi.deleteInstance(sourceKey, id);
      toast.success(`Instance ${id} deleted`);
      if (openSetup === id) setOpenSetup(null);
      reload();
      onChanged?.();
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          err?.message ||
          'delete failed'
      );
    }
  };

  const testInstance = async (id) => {
    try {
      const res = await signalApi.testInstance(sourceKey, id);
      toast.success(`✓ ${id}: accepted ${res.event_id || ''}${res.signed ? ' (signed)' : ''}`);
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || 'test failed');
    }
  };

  const toggleSetup = (id) => {
    if (openSetup === id) {
      setOpenSetup(null);
      return;
    }
    setOpenSetup(id);
    if (!setupById[id]) {
      signalApi
        .instanceSetup(sourceKey, id)
        .then((res) => setSetupById((m) => ({ ...m, [id]: res })))
        .catch(() => {});
    }
  };

  if (error) {
    return (
      <p className="mt-3 border-t border-dashed border-border pt-3 text-[11px] text-destructive">
        {error.message || 'Failed to load instances'}
      </p>
    );
  }

  const rows = instances || [];

  return (
    <div className="mt-3 space-y-2 border-t border-dashed border-border pt-3">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Instances ({rows.length})
        </span>
        {!readOnly ? (
          <Button
            variant="outline"
            size="sm"
            className="h-6 gap-1 px-2 text-[11px]"
            onClick={() => setAdding((v) => !v)}
          >
            <Plus className="h-3 w-3" /> Add instance
          </Button>
        ) : null}
      </div>

      {adding && !readOnly ? (
        <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-2.5">
          <div className="space-y-1">
            <Label htmlFor={`inst-id-${sourceKey}`} className="text-[11px] text-muted-foreground">
              Instance id (e.g. <span className="font-mono">us-east-1</span>)
            </Label>
            <Input
              id={`inst-id-${sourceKey}`}
              value={form.instance_id}
              placeholder="us-east-1"
              onChange={(e) => setForm((f) => ({ ...f, instance_id: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="password"
              value={form.token}
              placeholder="static token (optional)"
              onChange={(e) => setForm((f) => ({ ...f, token: e.target.value }))}
            />
            <Input
              type="password"
              value={form.hmac_secret}
              placeholder="HMAC secret (optional)"
              onChange={(e) => setForm((f) => ({ ...f, hmac_secret: e.target.value }))}
            />
          </div>
          <p className="text-[10px] leading-relaxed text-muted-foreground">
            In a live profile, instance credentials are deployment-managed
            (SIGNAL_SOURCE_&lt;KEY&gt;__&lt;INSTANCE&gt;_*). Supplying one here returns a 409 you
            can leave blank to create a config-only instance.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={addInstance} disabled={busy || !form.instance_id.trim()}>
              {busy ? 'Creating…' : 'Create instance'}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="space-y-1.5">
        {rows.map((inst) => {
          const isDefault = inst.instance_id === 'default';
          const setup = setupById[inst.instance_id];
          return (
            <div
              key={inst.instance_id}
              className="rounded-lg border border-border bg-card px-2.5 py-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11.5px] font-semibold text-foreground">
                  {sourceKey} · {inst.instance_id}
                </span>
                <span className="rounded border border-border bg-muted/50 px-1.5 text-[9.5px] font-semibold text-muted-foreground">
                  {inst.state || 'unknown'}
                </span>
                {inst.has_secret || inst.has_token ? (
                  <span className="text-[9.5px] font-semibold text-success">
                    {inst.credential_source === 'env' ? 'env cred' : 'cred set'}
                  </span>
                ) : (
                  <span className="text-[9.5px] font-semibold text-muted-foreground">no cred</span>
                )}
                <span className="ml-auto flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-6 gap-1 px-1.5 text-[10.5px]"
                    onClick={() => toggleSetup(inst.instance_id)}
                  >
                    <Wrench className="h-3 w-3" /> Setup
                  </Button>
                  {!readOnly ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-6 gap-1 px-1.5 text-[10.5px]"
                      onClick={() => testInstance(inst.instance_id)}
                      disabled={!inst.enabled}
                    >
                      <FlaskConical className="h-3 w-3" /> Test
                    </Button>
                  ) : null}
                  {!readOnly && !isDefault ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-6 gap-1 px-1.5 text-[10.5px] text-destructive"
                      onClick={() => removeInstance(inst.instance_id)}
                      disabled={inst.credential_source === 'env'}
                      title={
                        inst.credential_source === 'env'
                          ? 'Env-managed instance — remove the env var and restart'
                          : undefined
                      }
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  ) : null}
                </span>
              </div>
              {openSetup === inst.instance_id ? (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-dashed border-border pt-1.5">
                  <span className="text-[9.5px] font-bold uppercase tracking-wider text-muted-foreground">
                    Webhook URL
                  </span>
                  <span className="break-all rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[10.5px] text-primary">
                    {setup?.webhook_url || 'loading…'}
                  </span>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function credentialLabel(source) {
  if (source.has_secret && source.has_token) return { text: 'HMAC + token', tone: 'text-success' };
  if (source.has_secret) return { text: 'HMAC required', tone: 'text-success' };
  if (source.has_token) return { text: 'token required', tone: 'text-success' };
  if (source.health?.configured) {
    return { text: 'credential configured', tone: 'text-success' };
  }
  return { text: 'no credential set', tone: 'text-muted-foreground' };
}

export default function IntegrationCard({ source, stats, onChanged, readOnly = false }) {
  const [showSetup, setShowSetup] = useState(false);
  const [showCatalog, setShowCatalog] = useState(false);
  const [showInstances, setShowInstances] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const instanceCount = Number(source.instance_count || 1);

  const meta = sourceMeta(source.key);
  const state = sourceState(source);
  const activity = sourceActivity(source, stats);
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
            {activity.count !== null ? ` · ${activity.count} events` : ''}
            {activity.lastSeen ? ` · last ${ago(activity.lastSeen)}` : ''}
            {activity.rejected ? ` · ${activity.rejected} rejected` : ''}
          </div>
        </div>
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
          <Switch
            checked={!!source.enabled}
            onCheckedChange={toggleEnabled}
            disabled={busy || readOnly}
          />
          {readOnly ? 'read only' : 'enabled'}
        </label>
      </div>

      <div className="space-y-3 p-4">
        <p className="text-[11.5px] leading-relaxed text-muted-foreground">{source.description}</p>

        <div className="flex flex-wrap items-center gap-2">
          {!readOnly ? (
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 px-2"
              onClick={() => setShowSetup((v) => !v)}
            >
              <Wrench className="h-3.5 w-3.5" />
              {showSetup ? 'Hide setup' : 'Setup & connect'}
            </Button>
          ) : null}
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
            onClick={() => setShowInstances((v) => !v)}
          >
            <Boxes className="h-3.5 w-3.5" />
            {showInstances
              ? 'Hide instances'
              : `Instances${instanceCount > 1 ? ` · ${instanceCount}` : ''}`}
          </Button>
          {!readOnly ? (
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
          ) : null}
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

        {!readOnly && showSetup ? (
          <SourceSetup sourceKey={source.key} onChanged={onChanged} />
        ) : null}
        {showInstances ? (
          <InstancePanel sourceKey={source.key} readOnly={readOnly} onChanged={onChanged} />
        ) : null}
        {showCatalog ? <CatalogPanel sourceKey={source.key} /> : null}
      </div>
    </section>
  );
}
