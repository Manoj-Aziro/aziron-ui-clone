import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';
import { Check, Copy, KeyRound, MoreHorizontal, Search } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { harnessApi } from '@/services/harnessApiService';
import {
  BudgetBar,
  HarnessEmpty,
  HarnessError,
  HarnessLoading,
  MonoChipCopy,
  Sparkline,
  StatusChip,
} from '@/pages/Harness/HarnessShared';
import {
  aggregateKeys,
  asList,
  formatCount,
  formatRelative,
  formatUsdAdaptive,
  getApiErrorMessage,
} from '@/pages/Harness/harnessFormat';

const EMPTY_KEY_FORM = { name: '', owner: '', plan_id: '', budget_usd_month: '', rate_rpm: '' };
// Enough ledger rows to derive a real per-key 7d spend/sparkline; the gateway has
// no per-key rollup endpoint, so the console aggregates the raw ledger client-side.
const USAGE_WINDOW = 1000;
const POLL_MS = 10_000;

// The full hk_ secret is returned by the create call exactly once. This panel
// is the only place it is ever rendered; it is never logged or stored.
function SecretReveal({ secret, onDone }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      toast.success('Key copied to clipboard');
    } catch {
      toast.error('Could not copy — select the key text manually');
    }
  };

  return (
    <div className="space-y-4 py-2">
      <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-4">
        <p className="text-sm font-semibold">Copy this key now</p>
        <p className="mt-1 text-xs text-muted-foreground">
          This is the only time the full key is shown. It cannot be retrieved again — a lost key
          must be revoked and re-created.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <code className="flex-1 select-all break-all rounded border bg-background px-3 py-2 font-mono text-xs">
            {secret}
          </code>
          <Button size="sm" variant="outline" onClick={handleCopy}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </div>
      <DialogFooter>
        <Button onClick={onDone}>Done</Button>
      </DialogFooter>
    </div>
  );
}

SecretReveal.propTypes = {
  secret: PropTypes.string,
  onDone: PropTypes.func,
};

// The create-key drawer: a name/owner/plan/budget/limit form that, on success,
// swaps to the one-time SecretReveal. Preserved as-is from the previous build.
function CreateKeyDialog({ plans, onClose, onCreated }) {
  const [form, setForm] = useState(EMPTY_KEY_FORM);
  const [loading, setLoading] = useState(false);
  const [createdSecret, setCreatedSecret] = useState('');

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast.error('Name is required');
      return;
    }
    if (!form.plan_id) {
      toast.error('Select a plan');
      return;
    }
    setLoading(true);
    try {
      const created = await harnessApi.createKey({
        name: form.name.trim(),
        owner: form.owner.trim() || undefined,
        plan_id: form.plan_id,
        budget_usd_month: form.budget_usd_month ? Number(form.budget_usd_month) : undefined,
        rate_rpm: form.rate_rpm ? Number(form.rate_rpm) : undefined,
      });
      const secret = created?.key || '';
      if (secret) {
        setCreatedSecret(secret);
      } else {
        toast.success(`Key "${form.name}" created`);
        onCreated();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to create the key'));
    } finally {
      setLoading(false);
    }
  };

  // While the one-time secret is displayed, closing must go through "Done" so
  // the refresh happens and the secret is not accidentally dismissed.
  const handleOpenChange = () => {
    if (createdSecret) return;
    onClose();
  };

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{createdSecret ? 'Virtual key created' : 'Create virtual key'}</DialogTitle>
        </DialogHeader>

        {createdSecret ? (
          <SecretReveal secret={createdSecret} onDone={onCreated} />
        ) : (
          <>
            <div className="space-y-4 py-2">
              <div>
                <Label htmlFor="hk-name">Name *</Label>
                <Input
                  id="hk-name"
                  value={form.name}
                  onChange={set('name')}
                  placeholder="e.g. pulse-review"
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="hk-owner">Owner</Label>
                <Input
                  id="hk-owner"
                  value={form.owner}
                  onChange={set('owner')}
                  placeholder="optional — team or user"
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="hk-plan">Plan *</Label>
                <select
                  id="hk-plan"
                  className="mt-1 block w-full rounded border border-input bg-background px-3 py-1.5 text-sm"
                  value={form.plan_id}
                  onChange={set('plan_id')}
                >
                  <option value="">— select a plan —</option>
                  {plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-3">
                <div className="flex-1">
                  <Label htmlFor="hk-budget">Monthly budget (USD)</Label>
                  <Input
                    id="hk-budget"
                    type="number"
                    min="0"
                    value={form.budget_usd_month}
                    onChange={set('budget_usd_month')}
                    placeholder="optional"
                    className="mt-1"
                  />
                </div>
                <div className="flex-1">
                  <Label htmlFor="hk-rpm">Rate limit (rpm)</Label>
                  <Input
                    id="hk-rpm"
                    type="number"
                    min="0"
                    value={form.rate_rpm}
                    onChange={set('rate_rpm')}
                    placeholder="optional"
                    className="mt-1"
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={onClose} disabled={loading}>
                Cancel
              </Button>
              <Button onClick={handleSubmit} disabled={loading}>
                {loading ? 'Creating…' : 'Create key'}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

CreateKeyDialog.propTypes = {
  plans: PropTypes.arrayOf(PropTypes.object),
  onClose: PropTypes.func,
  onCreated: PropTypes.func,
};

// One key row. `agg` is this key's trailing-7d ledger rollup (spend + daily
// buckets) or undefined when the ledger has no rows for it — in which case the
// 7d-spend cell shows an honest dash rather than a fabricated zero.
function KeyRow({ keyRow, planLabel, agg, onCopyPrefix, onRevoke }) {
  const hasSpend = agg && agg.requests > 0;
  return (
    <tr className="border-b last:border-0 hover:bg-muted/40">
      {/* Name + owner subtitle */}
      <td className="px-4 py-3 align-middle">
        <div className="font-medium text-foreground">{keyRow.name}</div>
        <div className="mt-0.5 text-[11px] text-muted-foreground">{keyRow.owner || '—'}</div>
      </td>

      {/* Key prefix — mono chip that copies the prefix on click */}
      <td className="px-4 py-3 align-middle">
        {keyRow.prefix ? (
          <MonoChipCopy text={keyRow.prefix} />
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </td>

      {/* Plan */}
      <td className="px-4 py-3 align-middle text-xs font-medium text-primary">{planLabel}</td>

      {/* Monthly budget — bar coloured green/amber/red, honest "no cap" */}
      <td className="px-4 py-3 align-middle">
        <BudgetBar used={keyRow.spend_month_usd} cap={keyRow.budget_usd_month} />
      </td>

      {/* Rate limit (rpm) */}
      <td className="px-4 py-3 text-right align-middle font-mono text-xs tabular-nums text-muted-foreground">
        {keyRow.rate_rpm != null ? `${formatCount(keyRow.rate_rpm)} rpm` : '—'}
      </td>

      {/* 7d spend — real ledger aggregate: daily sparkline + dollar figure */}
      <td className="px-4 py-3 align-middle">
        <div className="flex items-center justify-end gap-2">
          {hasSpend ? (
            <>
              <Sparkline
                values={agg.buckets}
                width={48}
                height={16}
                fill={false}
                stroke="var(--primary)"
              />
              <span className="font-mono text-xs tabular-nums text-foreground">
                {formatUsdAdaptive(agg.spend)}
              </span>
            </>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          )}
        </div>
      </td>

      {/* Last used */}
      <td className="whitespace-nowrap px-4 py-3 align-middle text-xs text-muted-foreground">
        {formatRelative(keyRow.last_used_at)}
      </td>

      {/* Status */}
      <td className="px-4 py-3 align-middle">
        <StatusChip status={keyRow.status} />
      </td>

      {/* Row menu */}
      <td className="px-2 py-3 align-middle">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              aria-label={`Actions for ${keyRow.name}`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem disabled={!keyRow.prefix} onClick={() => onCopyPrefix(keyRow.prefix)}>
              Copy key prefix
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={keyRow.status === 'revoked'}
              onClick={() => onRevoke(keyRow)}
              className="text-destructive focus:text-destructive"
            >
              Revoke key
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
    </tr>
  );
}

KeyRow.propTypes = {
  keyRow: PropTypes.object.isRequired,
  planLabel: PropTypes.node,
  agg: PropTypes.object,
  onCopyPrefix: PropTypes.func,
  onRevoke: PropTypes.func,
};

export default function HarnessKeys() {
  const [keys, setKeys] = useState([]);
  const [plans, setPlans] = useState([]);
  const [usage, setUsage] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);

  // Keep a ref to the loader so the polling effect need not re-subscribe.
  const loadRef = useRef(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const [keysPayload, plansPayload, usagePayload] = await Promise.all([
        harnessApi.keys(),
        harnessApi.plans(),
        harnessApi.usage({ limit: USAGE_WINDOW }),
      ]);
      setKeys(asList(keysPayload));
      setPlans(asList(plansPayload));
      setUsage(asList(usagePayload));
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load virtual keys.'));
    } finally {
      if (silent) setRefreshing(false);
      else setLoading(false);
    }
  }, []);

  loadRef.current = load;

  useEffect(() => {
    load();
  }, [load]);

  // Visibility-aware 10s polling: never poll a hidden tab; refresh on return.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') loadRef.current?.({ silent: true });
    };
    const id = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const planName = useCallback(
    (planId) => plans.find((plan) => plan.id === planId)?.name || planId || '—',
    [plans]
  );

  // Real 7d spend + daily sparkline, derived from the raw ledger. Keys with no
  // ledger rows in the window fall through to an honest dash.
  const spend7d = useMemo(() => aggregateKeys(usage, { days: 7 }), [usage]);

  // Client-side filter across name / owner / prefix / plan name.
  const filteredKeys = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return keys;
    return keys.filter((k) =>
      [k.name, k.owner, k.prefix, planName(k.plan_id)]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [keys, filter, planName]);

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await harnessApi.revokeKey(revokeTarget.id);
      toast.success(`Key "${revokeTarget.name}" revoked`);
      setRevokeTarget(null);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to revoke the key'));
    } finally {
      setRevoking(false);
    }
  };

  const copyPrefix = async (prefix) => {
    if (!prefix) return;
    try {
      await navigator.clipboard.writeText(prefix);
      toast.success('Key prefix copied');
    } catch {
      toast.error('Could not copy the key prefix');
    }
  };

  return (
    <div className="flex flex-col gap-4 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">Virtual keys</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            Live · updates every 10s
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => load({ silent: true })}
            disabled={loading || refreshing}
          >
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </Button>
        </div>
      </div>

      {/* Toolbar — filter + hint + create (prototype parity) */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter keys…"
            aria-label="Filter keys"
            className="h-9 pl-8 text-sm"
          />
        </div>
        <div className="ml-auto flex items-center gap-3">
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Budgets reset monthly (UTC) · 7-day spend is derived from the request ledger.
          </span>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            + Create key
          </Button>
        </div>
      </div>

      {loading && <HarnessLoading />}
      {!loading && error && keys.length === 0 && (
        <HarnessError message={error} onRetry={() => load()} />
      )}
      {!loading && !error && keys.length === 0 && (
        <HarnessEmpty message="No virtual keys yet. Create one to hand callers a scoped hk_ credential." />
      )}

      {!loading && keys.length > 0 && (
        <div className="overflow-x-auto rounded-lg border bg-card shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Name</th>
                <th className="px-4 py-3 font-semibold">Key</th>
                <th className="px-4 py-3 font-semibold">Plan</th>
                <th className="px-4 py-3 font-semibold">Monthly budget</th>
                <th className="px-4 py-3 text-right font-semibold">Limit</th>
                <th className="px-4 py-3 text-right font-semibold">7d spend</th>
                <th className="px-4 py-3 font-semibold">Last used</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="w-10 px-2 py-3" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {filteredKeys.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-muted-foreground">
                    No keys match &ldquo;{filter.trim()}&rdquo;.
                  </td>
                </tr>
              ) : (
                filteredKeys.map((key) => (
                  <KeyRow
                    key={key.id}
                    keyRow={key}
                    planLabel={planName(key.plan_id)}
                    agg={spend7d.get(key.id)}
                    onCopyPrefix={copyPrefix}
                    onRevoke={setRevokeTarget}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {showCreate && (
        <CreateKeyDialog
          plans={plans}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            load();
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        onConfirm={handleRevoke}
        loading={revoking}
        title={`Revoke "${revokeTarget?.name}"?`}
        description="Callers using this key will immediately receive 401 invalid_api_key. This cannot be undone."
        confirmText="Revoke key"
      />
    </div>
  );
}
