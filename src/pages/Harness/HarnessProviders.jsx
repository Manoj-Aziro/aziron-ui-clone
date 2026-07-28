import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, Plug, Plus, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { harnessApi } from '@/services/harnessApiService';
import ProviderKeysDialog from '@/pages/Harness/ProviderKeysDialog';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import {
  HarnessEmpty,
  HarnessError,
  HarnessLoading,
  HealthChip,
  MonoChip,
  ProviderGlyph,
  SeatBadge,
  Sparkline,
  StatTile,
} from '@/pages/Harness/HarnessShared';
import {
  aggregateProviders,
  asList,
  deltaInfo,
  formatCount,
  formatLatency,
  formatUsdAdaptive,
  getApiErrorMessage,
  median,
  providerBarClass,
  toMillis,
  API_PROVIDER_TYPES,
  CLI_PROVIDER_TYPES,
} from '@/pages/Harness/harnessFormat';

// Provider/seat type lists live in harnessFormat so every Harness view agrees;
// see the drift note there.
const PROVIDER_TYPES = API_PROVIDER_TYPES;
const CLI_TYPES = CLI_PROVIDER_TYPES;
// Seat transports are creatable here too. The CREDENTIAL comes from a host CLI
// login rather than this form, but the provider ROW still has to exist before
// the gateway can route to a seat — and until now `harness -seed` was the only
// thing that created one, so a real deployment had no way to add a seat at all.
const SEAT_TYPES = ['claude-cli', 'codex-cli', 'opencode'];
const USAGE_WINDOW = 1000;
const REFRESH_MS = 10_000;
const TREND_HOURS = 24;

// Header + rows share one grid template so columns stay aligned. Literal class
// string (Tailwind's JIT keeps it) — the column order mirrors the prototype
// providers view: identity · health · share · latency · credential · spend · toggle.
const GRID_COLS =
  'md:grid-cols-[minmax(215px,1.2fr)_108px_minmax(130px,0.9fr)_118px_minmax(170px,1fr)_84px_150px]';

// Per-provider sparkline stroke — a hex that reads in both light and dark themes;
// unknown providers fall back to the brand primary. Mirrors the ProviderDot family.
const PROVIDER_HEX = {
  anthropic: '#3b82f6',
  'claude-cli': '#3b82f6',
  openai: '#10b981',
  'codex-cli': '#10b981',
  xai: '#f59e0b',
  grok: '#f59e0b',
  kimi: '#06b6d4',
  opencode: '#a855f7',
  google: '#16a34a',
  ollama: '#8b5cf6',
  cohere: '#f97316',
};

// Health is derived from the ledger, never asserted: a provider with no rows is
// "idle" (honest unknown — the ledger simply has not exercised it), a low error
// rate is "healthy", a high one "degraded/down".
const healthFromAgg = (agg) => {
  if (!agg || agg.requests === 0) return 'idle';
  const errRate = (agg.error + agg.blocked) / agg.requests;
  if (errRate >= 0.5) return 'down';
  if (errRate >= 0.2) return 'degraded';
  return 'healthy';
};

// {status, detail} — detail is the honest error rate behind a non-healthy state,
// shown under the chip and in the degraded banner. null when there is nothing to say.
const healthOf = (agg) => {
  const status = healthFromAgg(agg);
  if (!agg || agg.requests === 0) return { status, detail: null };
  const errRate = (agg.error + agg.blocked) / agg.requests;
  const detail = status === 'healthy' ? null : `${Math.round(errRate * 100)}% errors in window`;
  return { status, detail };
};

const healthLabel = (status) => (status === 'idle' ? 'no traffic' : status);

const endpointLabel = (provider) => {
  if (provider.base_url) return provider.base_url;
  if (provider.type === 'claude-cli') return 'claude CLI transport · local seat';
  if (provider.type === 'codex-cli') return 'codex CLI transport · local seat';
  return `${provider.type} · default endpoint`;
};

// Real per-provider hourly request counts over the trailing window — feeds the
// row sparkline. Never fabricated: a provider with fewer than two active buckets
// renders no spark (Sparkline returns null), an honest empty trend.
const hourlyRequests = (rows, type, hours = TREND_HOURS, now = Date.now()) => {
  const start = now - hours * 3_600_000;
  const buckets = new Array(hours).fill(0);
  for (const r of rows ?? []) {
    if (r.provider !== type) continue;
    const t = toMillis(r.ts);
    if (t == null || t < start) continue;
    const idx = Math.min(hours - 1, Math.max(0, Math.floor((t - start) / 3_600_000)));
    buckets[idx] += 1;
  }
  return buckets;
};

// The /providers response only carries has_key, so a provider shows a single
// credential chip — never a fabricated per-key breakdown. A CLI-transport
// provider bills against a login seat, not a metered key.
function ProviderKeyChips({ provider }) {
  if (provider.has_key) {
    return <MonoChip dot="bg-emerald-500">key configured</MonoChip>;
  }
  if (CLI_TYPES.has(provider.type)) {
    return <MonoChip dot="bg-violet-500">{provider.name || 'seat login'}</MonoChip>;
  }
  return <MonoChip dot="bg-muted-foreground/50">no key</MonoChip>;
}

ProviderKeyChips.propTypes = { provider: PropTypes.object };

// Honest degraded banner — only rendered when the ledger actually shows a
// provider degraded or down. Mirrors the prototype's amber alert strip.
function DegradedBanner({ items }) {
  if (!items.length) return null;
  const lead =
    items.length === 1 ? (
      <>
        <b className="font-semibold text-foreground">{items[0].name} degraded</b>
        {items[0].detail ? ` — ${items[0].detail}` : ''}
      </>
    ) : (
      <>
        <b className="font-semibold text-foreground">{items.length} providers degraded</b> —{' '}
        {items.map((i) => `${i.name}${i.detail ? ` (${i.detail})` : ''}`).join(', ')}
      </>
    );
  return (
    <div className="flex items-center gap-3 rounded-lg border border-l-[3px] border-amber-500/25 border-l-amber-500 bg-amber-500/5 px-4 py-2.5 text-[12.5px] text-muted-foreground">
      <AlertTriangle className="h-4 w-4 flex-none text-amber-500" aria-hidden="true" />
      <span className="min-w-0">
        {lead}. Ladders auto-demote a failing provider to last resort; requests continue on the next
        rung.
      </span>
      <Link
        to="/harness/requests"
        className="ml-auto whitespace-nowrap text-xs font-semibold text-amber-600 dark:text-amber-400"
      >
        View affected traffic →
      </Link>
    </div>
  );
}

DegradedBanner.propTypes = {
  items: PropTypes.arrayOf(PropTypes.object),
};

function AddProviderDialog({ onClose, onCreated }) {
  const [form, setForm] = useState({ type: 'anthropic', name: '', base_url: '', api_key: '' });
  const isSeat = CLI_TYPES.has(form.type);
  const [loading, setLoading] = useState(false);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast.error('Name is required');
      return;
    }
    setLoading(true);
    try {
      await harnessApi.createProvider({
        type: form.type,
        name: form.name.trim(),
        base_url: form.base_url.trim() || undefined,
        // Never send a key for a seat: its credential is the host CLI login, and
        // a stray value here (autofill, or a leftover from switching type) would
        // be stored as a credential that can never be used.
        api_key: isSeat ? undefined : form.api_key || undefined,
        enabled: true,
      });
      toast.success(`Provider "${form.name}" added`);
      onCreated();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to add the provider'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add provider</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <Label htmlFor="prov-type">Type *</Label>
            <select
              id="prov-type"
              className="mt-1 block w-full rounded border border-input bg-background px-3 py-1.5 text-sm"
              value={form.type}
              onChange={set('type')}
            >
              <optgroup label="API providers — key stored here">
                {PROVIDER_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Seat transports — credential from the host CLI login">
                {SEAT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </optgroup>
            </select>
            {isSeat ? (
              <p className="mt-1 text-[11px] text-muted-foreground">
                A seat spends a host CLI login, not an API key. Sign in on the host (
                <code>claude</code> / <code>codex</code>), then add the credential under this
                provider&apos;s keys as a <b>cli</b> key.
              </p>
            ) : null}
          </div>
          <div>
            <Label htmlFor="prov-name">Name *</Label>
            <Input
              id="prov-name"
              value={form.name}
              onChange={set('name')}
              placeholder="e.g. anthropic-prod"
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="prov-base-url">{isSeat ? 'Binary path' : 'Base URL'}</Label>
            <Input
              id="prov-base-url"
              // Browsers autofill a bare text input next to a password field with
              // the saved USERNAME — which silently put "admin" in here. A field
              // name they do not recognise plus these attributes stops that; a
              // wrong value here is a broken provider, not a visible error.
              name="harness-provider-endpoint"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              data-1p-ignore
              data-lpignore="true"
              value={form.base_url}
              onChange={set('base_url')}
              placeholder={
                isSeat
                  ? 'optional — override the CLI binary path (e.g. /usr/local/bin/codex)'
                  : "optional — defaults to the provider's public endpoint"
              }
              className="mt-1 font-mono text-xs"
            />
          </div>
          {isSeat ? null : (
            <div>
              <Label htmlFor="prov-api-key">API key</Label>
              <Input
                id="prov-api-key"
                type="password"
                // autoComplete="off" alone is widely ignored on password inputs;
                // "new-password" is the form managers actually honour. Without it
                // the browser offers the SAVED LOGIN password here, which would be
                // stored as a provider credential.
                name="harness-provider-secret"
                autoComplete="new-password"
                data-1p-ignore
                data-lpignore="true"
                value={form.api_key}
                onChange={set('api_key')}
                placeholder="optional — stored encrypted, never shown again"
                className="mt-1"
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                The key is write-only: the gateway stores it encrypted and the console only ever
                shows a &quot;key configured&quot; badge.
              </p>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={loading}>
            {loading ? 'Adding…' : 'Add provider'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

AddProviderDialog.propTypes = {
  onClose: PropTypes.func,
  onCreated: PropTypes.func,
};

// The prototype's dashed "＋ Add provider" affordance at the foot of the list.
function AddProviderRow({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-3 text-left text-[12.5px] text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
    >
      <span className="grid h-9 w-9 flex-none place-items-center rounded-lg border border-dashed border-border text-base leading-none">
        +
      </span>
      <span className="min-w-0">
        <span className="block font-semibold text-foreground">Add provider</span>
        <span className="block truncate text-[11px]">
          Anthropic · OpenAI · xAI · Google · Ollama · any OpenAI-compatible URL · CLI transport
        </span>
      </span>
    </button>
  );
}

AddProviderRow.propTypes = { onClick: PropTypes.func };

function ProviderRow({
  provider,
  spend,
  shareReq,
  totalReq,
  p50,
  health,
  trend,
  toggling,
  onToggle,
  onManageKeys,
  onDelete,
  deleting,
}) {
  const share = totalReq > 0 ? (shareReq / totalReq) * 100 : 0;
  const isCli = CLI_TYPES.has(provider.type);
  const stroke = PROVIDER_HEX[provider.type] ?? 'var(--primary)';

  return (
    <div className={cn('grid grid-cols-1 items-center gap-x-3.5 gap-y-3 px-4 py-3', GRID_COLS)}>
      {/* identity */}
      <div className="flex min-w-0 items-center gap-3">
        <ProviderGlyph provider={provider.type} label={provider.name} />
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span className="truncate">{provider.name}</span>
            {isCli && <SeatBadge />}
          </div>
          <div className="truncate font-mono text-[11px] text-muted-foreground">
            {endpointLabel(provider)}
          </div>
        </div>
      </div>

      {/* health */}
      <div className="min-w-0">
        <HealthChip status={health.status} label={healthLabel(health.status)} />
        {health.detail && (
          <div className="mt-1 truncate text-[10px] text-muted-foreground">{health.detail}</div>
        )}
      </div>

      {/* traffic share */}
      <div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className={cn('h-full rounded-full', providerBarClass(provider.type))}
            style={{ width: `${share > 0 ? Math.max(2, share) : 0}%` }}
          />
        </div>
        <div className="mt-1 text-[11px] tabular-nums text-muted-foreground">
          {shareReq > 0 ? `${share.toFixed(1)}% · ${formatCount(shareReq)} req` : 'no traffic'}
        </div>
      </div>

      {/* p50 latency + real hourly-request spark */}
      <div className="md:text-right">
        <div className="text-sm font-semibold tabular-nums">
          {p50 != null ? formatLatency(p50) : '—'}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground md:justify-end">
          <span>p50</span>
          {trend && (
            <Sparkline values={trend} width={56} height={16} stroke={stroke} fill={false} />
          )}
        </div>
      </div>

      {/* credential */}
      <div className="flex flex-wrap gap-1.5">
        <ProviderKeyChips provider={provider} />
      </div>

      {/* spend */}
      <div className="text-sm font-semibold tabular-nums md:text-right">
        {formatUsdAdaptive(spend)}
      </div>

      {/* actions */}
      <div className="flex items-center justify-start gap-0.5 md:justify-end">
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-[11px]"
          onClick={() => onManageKeys(provider)}
          aria-label={`Manage the credential ladder for ${provider.name}`}
        >
          Keys
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-1.5 text-muted-foreground hover:text-destructive"
          disabled={deleting}
          onClick={() => onDelete(provider)}
          aria-label={`Delete provider ${provider.name}`}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
        <Switch
          checked={Boolean(provider.enabled)}
          disabled={toggling}
          onCheckedChange={(enabled) => onToggle(provider, enabled)}
          aria-label={`${provider.enabled ? 'Disable' : 'Enable'} ${provider.name}`}
        />
      </div>
    </div>
  );
}

ProviderRow.propTypes = {
  provider: PropTypes.object,
  spend: PropTypes.number,
  shareReq: PropTypes.number,
  totalReq: PropTypes.number,
  p50: PropTypes.number,
  health: PropTypes.object,
  trend: PropTypes.arrayOf(PropTypes.number),
  toggling: PropTypes.bool,
  onToggle: PropTypes.func,
  onManageKeys: PropTypes.func,
  onDelete: PropTypes.func,
  deleting: PropTypes.bool,
};

export default function HarnessProviders() {
  const [providers, setProviders] = useState([]);
  const [usage, setUsage] = useState([]);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  // The provider whose credential ladder is open, plus the plans a rung can be
  // bound to (fetched lazily — only this dialog needs them).
  const [keysProvider, setKeysProvider] = useState(null);
  const [plans, setPlans] = useState([]);
  const [deletingId, setDeletingId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);

  // Plans are only needed to bind a rung to one, so fetch on open. A failure
  // just disables plan-binding — it must not stop the ladder from opening.
  useEffect(() => {
    if (!keysProvider) return undefined;
    let cancelled = false;
    harnessApi
      .plans()
      .then((data) => {
        if (!cancelled) setPlans(asList(data));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [keysProvider]);
  const [togglingId, setTogglingId] = useState(null);
  // True while a toggle is in flight — a silent auto-refresh must not clobber the
  // optimistic switch state before the server reflects it.
  const busyRef = useRef(false);

  const fetchAll = useCallback(async (silent) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const [providersPayload, usagePayload, overviewPayload] = await Promise.all([
        harnessApi.providers(),
        harnessApi.usage({ limit: USAGE_WINDOW }),
        harnessApi.overview(),
      ]);
      setProviders(asList(providersPayload));
      setUsage(asList(usagePayload));
      setOverview(overviewPayload ?? null);
      setError('');
    } catch (err) {
      if (!silent) setError(getApiErrorMessage(err, 'Failed to load providers.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const load = useCallback(() => fetchAll(false), [fetchAll]);
  const refresh = useCallback(() => {
    if (!busyRef.current) fetchAll(true);
  }, [fetchAll]);

  useEffect(() => {
    load();
  }, [load]);

  // 10s visibility-aware auto-refresh — pauses while the tab is hidden and
  // catches up the moment it becomes visible again.
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) refresh();
    }, REFRESH_MS);
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  // p50 + health come from the raw /usage ledger (it carries status + latency);
  // spend and the requests share come from the authoritative /overview 24h
  // spend_by_provider rollup. Both key by provider type.
  const usageAgg = useMemo(() => aggregateProviders(usage), [usage]);
  const spendByType = useMemo(
    () => new Map((overview?.spend_by_provider ?? []).map((s) => [s.provider, s])),
    [overview]
  );
  const totalReq = useMemo(
    () =>
      (overview?.spend_by_provider ?? []).reduce((sum, s) => sum + (Number(s.requests) || 0), 0),
    [overview]
  );

  const rows = useMemo(
    () =>
      providers.map((provider) => {
        const u = usageAgg.get(provider.type);
        const sp = spendByType.get(provider.type);
        return {
          provider,
          spend: Number(sp?.usd ?? 0),
          shareReq: Number(sp?.requests ?? 0),
          totalReq,
          p50: median(u?.latencies ?? []),
          health: healthOf(u),
          trend: hourlyRequests(usage, provider.type),
        };
      }),
    [providers, usageAgg, spendByType, totalReq, usage]
  );

  const degraded = useMemo(
    () =>
      rows
        .filter((r) => r.health.status === 'degraded' || r.health.status === 'down')
        .map((r) => ({ name: r.provider.name, detail: r.health.detail })),
    [rows]
  );

  const fallbackSaved = useMemo(() => usage.filter((r) => r.status === 'fallback').length, [usage]);
  const reqSeries = useMemo(
    () => (overview?.series ?? []).map((b) => Number(b.requests) || 0),
    [overview]
  );
  const reqDelta = useMemo(
    () => (overview ? deltaInfo(overview.requests_24h, overview.prev?.requests_24h) : null),
    [overview]
  );
  const spendDelta = useMemo(
    () => (overview ? deltaInfo(overview.spend_24h_usd, overview.prev?.spend_24h_usd) : null),
    [overview]
  );
  const gatewayP50 = overview?.latency_ms?.p50;
  const gatewayP95 = overview?.latency_ms?.p95;
  const seatCount = providers.filter((p) => CLI_TYPES.has(p.type)).length;

  // Deleting a provider destroys its stored credentials with it, and the API
  // refuses (409) while a plan's ladder still routes to it — surface that
  // message rather than a generic failure, since the fix is to edit the plan.
  const confirmDelete = async () => {
    const provider = pendingDelete;
    if (!provider) return;
    setDeletingId(provider.id);
    try {
      await harnessApi.deleteProvider(provider.id);
      toast.success(`Provider "${provider.name}" deleted`);
      setPendingDelete(null);
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete the provider'));
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggle = async (provider, enabled) => {
    setTogglingId(provider.id);
    busyRef.current = true;
    setProviders((current) => current.map((p) => (p.id === provider.id ? { ...p, enabled } : p)));
    try {
      await harnessApi.updateProvider(provider.id, { enabled });
      toast.success(`${provider.name} ${enabled ? 'enabled' : 'disabled'}`);
    } catch (err) {
      setProviders((current) =>
        current.map((p) => (p.id === provider.id ? { ...p, enabled: !enabled } : p))
      );
      toast.error(getApiErrorMessage(err, `Failed to update ${provider.name}`));
    } finally {
      setTogglingId(null);
      busyRef.current = false;
    }
  };

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex items-center gap-2">
        <Plug className="h-5 w-5 text-muted-foreground" />
        <h1 className="text-xl font-semibold">Providers</h1>
      </div>

      {loading && <HarnessLoading />}
      {!loading && error && <HarnessError message={error} onRetry={load} />}

      {!loading && !error && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile
              label="Requests routed · 24h"
              value={overview ? formatCount(overview.requests_24h) : '—'}
              delta={reqDelta}
              deltaTone="good"
              sparkline={reqSeries}
            />
            <StatTile
              label="Spend · 24h"
              value={overview ? formatUsdAdaptive(overview.spend_24h_usd) : '—'}
              delta={spendDelta}
              deltaTone="warn"
            />
            <StatTile
              label="Gateway p50 latency"
              value={gatewayP50 != null ? formatLatency(gatewayP50) : '—'}
              note={gatewayP95 != null ? `p95 ${formatLatency(gatewayP95)}` : undefined}
            />
            <StatTile
              label="Saved by failover"
              value={formatCount(fallbackSaved)}
              accent={fallbackSaved > 0 ? 'good' : 'default'}
              note="fallbacks that recovered · window"
            />
          </div>

          <DegradedBanner items={degraded} />

          <div className="flex flex-wrap items-center gap-3">
            <p className="text-xs text-muted-foreground">
              {providers.length} {providers.length === 1 ? 'provider' : 'providers'} · {seatCount}{' '}
              CLI {seatCount === 1 ? 'seat' : 'seats'} — provider keys are stored encrypted and
              never leave this host.
            </p>
            <Button size="sm" className="ml-auto" onClick={() => setShowAdd(true)}>
              <Plus className="mr-1 h-4 w-4" />
              Add provider
            </Button>
          </div>

          {providers.length === 0 ? (
            <div className="rounded-lg border bg-card shadow-sm">
              <HarnessEmpty message="No providers configured. Add one so plans can route requests to it." />
              <div className="border-t">
                <AddProviderRow onClick={() => setShowAdd(true)} />
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-card shadow-sm">
              <div
                className={cn(
                  'hidden gap-x-3.5 border-b bg-muted/40 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground md:grid',
                  GRID_COLS
                )}
              >
                <span>Provider</span>
                <span>Health</span>
                <span>Traffic share</span>
                <span className="text-right">Latency</span>
                <span>Credential</span>
                <span className="text-right">Spend</span>
                <span className="text-right">Enabled</span>
              </div>
              <div className="divide-y">
                {rows.map((row) => (
                  <ProviderRow
                    key={row.provider.id}
                    {...row}
                    toggling={togglingId === row.provider.id}
                    onToggle={handleToggle}
                    onManageKeys={setKeysProvider}
                    onDelete={setPendingDelete}
                    deleting={deletingId === row.provider.id}
                  />
                ))}
              </div>
              <div className="border-t">
                <AddProviderRow onClick={() => setShowAdd(true)} />
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        loading={Boolean(deletingId)}
        title={`Delete provider "${pendingDelete?.name ?? ''}"?`}
        description={
          `This also deletes its credential ladder — every key configured on it, ` +
          `${
            pendingDelete && CLI_TYPES.has(pendingDelete.type)
              ? 'including the stored seat login'
              : 'including its stored API keys'
          }. This cannot be undone.`
        }
        confirmText="Delete provider"
      />

      {keysProvider && (
        <ProviderKeysDialog
          provider={keysProvider}
          plans={plans}
          onClose={() => {
            setKeysProvider(null);
            load();
          }}
        />
      )}

      {showAdd && (
        <AddProviderDialog
          onClose={() => setShowAdd(false)}
          onCreated={() => {
            setShowAdd(false);
            load();
          }}
        />
      )}
    </div>
  );
}
