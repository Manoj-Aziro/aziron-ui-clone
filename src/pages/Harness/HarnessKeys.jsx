import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';
import { Check, Copy, KeyRound } from 'lucide-react';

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
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { cn } from '@/lib/utils';
import { harnessApi } from '@/services/harnessApiService';
import { HarnessEmpty, HarnessError, HarnessLoading } from '@/pages/Harness/HarnessShared';
import {
  asList,
  formatDateTime,
  formatUsd,
  getApiErrorMessage,
} from '@/pages/Harness/harnessFormat';

const EMPTY_KEY_FORM = { name: '', owner: '', plan_id: '', budget_usd_month: '', rate_rpm: '' };

function KeyStatusChip({ status }) {
  const isActive = status === 'active';
  return (
    <span
      className={cn(
        'inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize',
        isActive
          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
          : 'bg-muted text-muted-foreground'
      )}
    >
      {status || 'unknown'}
    </span>
  );
}

KeyStatusChip.propTypes = {
  status: PropTypes.string,
};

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

export default function HarnessKeys() {
  const [keys, setKeys] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [keysPayload, plansPayload] = await Promise.all([
        harnessApi.keys(),
        harnessApi.plans(),
      ]);
      setKeys(asList(keysPayload));
      setPlans(asList(plansPayload));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load virtual keys.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const planName = (planId) => plans.find((plan) => plan.id === planId)?.name || planId || '—';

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

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">Virtual keys</h1>
        </div>
        <Button size="sm" onClick={() => setShowCreate(true)}>
          + Create key
        </Button>
      </div>

      {loading && <HarnessLoading />}
      {!loading && error && <HarnessError message={error} onRetry={load} />}
      {!loading && !error && keys.length === 0 && (
        <HarnessEmpty message="No virtual keys yet. Create one to hand callers a scoped hk_ credential." />
      )}

      {!loading && !error && keys.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr className="border-b text-left text-muted-foreground">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Key</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3 text-right">Spend (month)</th>
                <th className="px-4 py-3">Last used</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {keys.map((key) => (
                <tr key={key.id} className="border-b last:border-0 hover:bg-muted/40">
                  <td className="px-4 py-3 font-medium">{key.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                    {key.prefix ? `${key.prefix}…` : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{key.owner || '—'}</td>
                  <td className="px-4 py-3 text-xs">{planName(key.plan_id)}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    {formatUsd(key.spend_month_usd)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                    {formatDateTime(key.last_used_at)}
                  </td>
                  <td className="px-4 py-3">
                    <KeyStatusChip status={key.status} />
                  </td>
                  <td className="px-4 py-3">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      disabled={key.status === 'revoked'}
                      onClick={() => setRevokeTarget(key)}
                    >
                      Revoke
                    </Button>
                  </td>
                </tr>
              ))}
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
