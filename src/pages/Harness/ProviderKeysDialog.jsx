import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';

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
import { asList, getApiErrorMessage, CLI_PROVIDER_TYPES } from '@/pages/Harness/harnessFormat';

// ProviderKeysDialog manages ONE provider's credential ladder
// (harness_provider_keys) — the ordered rungs the gateway actually walks.
//
// This is not the same thing as the provider row's own api_key, which is the
// legacy single-credential path. The ladder is where seat credentials, per-key
// model restrictions and plan-scoped keys live, and until now the console could
// not touch it at all: an operator could create a provider but never give it
// anything to authenticate with.
//
// Dispatch order is CLI seats first, then priority ascending — shown here so the
// order you configure is the order you can see.

// Credential shape differs per seat type, and getting it wrong fails at request
// time with an opaque CLI error rather than at save time. Each entry says what
// the gateway will actually do with the value.
const SEAT_CREDENTIAL = {
  'claude-cli': {
    label: 'OAuth token',
    multiline: false,
    placeholder: 'sk-ant-oat01-…',
    help: 'From `claude setup-token` on the host. The gateway passes it to the CLI as CLAUDE_CODE_OAUTH_TOKEN.',
  },
  'codex-cli': {
    label: 'auth.json',
    multiline: true,
    placeholder: '{"tokens":{"access_token":"…","refresh_token":"…"},"last_refresh":"…"}',
    help: "The whole ~/.codex/auth.json after `codex login`. Paste it verbatim — the gateway writes it into the run's CODEX_HOME. Its refresh token rotates on every use and the gateway saves the rotation back.",
  },
  opencode: {
    label: 'auth.json',
    multiline: true,
    placeholder: '{"…":"…"}',
    help: 'The whole auth.json produced by `opencode auth login`, pasted verbatim.',
  },
};

const emptyForm = {
  label: '',
  credential: '',
  priority: 0,
  enabled: true,
  is_plan_key: false,
  plan_id: '',
  whitelisted_models: '',
};

function KeyRow({ k, onDelete, busy }) {
  const cred = k.has_cli_auth ? 'seat login' : k.has_secret ? 'api key' : 'NO CREDENTIAL';
  return (
    <div className="flex items-center gap-3 border-b border-border/60 px-3 py-2 text-sm last:border-0">
      <span className="w-8 shrink-0 text-center font-mono text-xs text-muted-foreground">
        {k.priority}
      </span>
      <span className="min-w-0 flex-1 truncate">{k.label || <em>unlabelled</em>}</span>
      <span
        className={cn(
          'shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px]',
          k.kind === 'cli' ? 'bg-violet-500/10 text-violet-600' : 'bg-muted text-muted-foreground'
        )}
      >
        {k.kind}
      </span>
      <span
        className={cn(
          'shrink-0 font-mono text-[11px]',
          cred === 'NO CREDENTIAL' ? 'text-amber-600' : 'text-muted-foreground'
        )}
      >
        {cred}
      </span>
      {k.is_plan_key ? (
        <span className="shrink-0 rounded bg-blue-500/10 px-1.5 py-0.5 font-mono text-[11px] text-blue-600">
          plan
        </span>
      ) : null}
      {!k.enabled ? (
        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">disabled</span>
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        className="shrink-0"
        disabled={busy}
        onClick={() => onDelete(k)}
        aria-label={`Delete key ${k.label || k.id}`}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

KeyRow.propTypes = { k: PropTypes.object, onDelete: PropTypes.func, busy: PropTypes.bool };

export default function ProviderKeysDialog({ provider, plans = [], onClose }) {
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const isSeat = CLI_PROVIDER_TYPES.has(provider.type);
  const seatCred = SEAT_CREDENTIAL[provider.type];

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setKeys(asList(await harnessApi.providerKeys(provider.id)));
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load the ladder'));
    } finally {
      setLoading(false);
    }
  }, [provider.id]);

  useEffect(() => {
    load();
  }, [load]);

  const set = (field) => (e) => {
    const value = e?.target?.type === 'checkbox' ? e.target.checked : (e?.target?.value ?? e);
    setForm((f) => ({ ...f, [field]: value }));
  };

  const handleAdd = async () => {
    if (!form.credential.trim()) {
      toast.error(
        isSeat ? `${seatCred?.label ?? 'Credential'} is required` : 'API key is required'
      );
      return;
    }
    // Fail here rather than at request time: a malformed auth.json surfaces as
    // an opaque CLI failure hours later, against whichever request happened to
    // land on this rung.
    if (isSeat && seatCred?.multiline) {
      try {
        JSON.parse(form.credential);
      } catch {
        toast.error(`${seatCred.label} must be valid JSON — paste the file's full contents`);
        return;
      }
    }
    if (form.is_plan_key && !form.plan_id) {
      toast.error('Pick the plan this key belongs to');
      return;
    }
    setBusy(true);
    try {
      await harnessApi.createProviderKey(provider.id, {
        kind: isSeat ? 'cli' : 'api_key',
        label: form.label.trim() || undefined,
        // A seat's credential is its CLI login; an API provider's is a secret.
        // They are different columns and the gateway reads only the matching one.
        secret: isSeat ? undefined : form.credential,
        cli_auth: isSeat ? form.credential : undefined,
        priority: Number(form.priority) || 0,
        enabled: form.enabled,
        is_plan_key: form.is_plan_key,
        plan_id: form.is_plan_key ? form.plan_id : undefined,
        whitelisted_models: form.whitelisted_models
          .split(',')
          .map((m) => m.trim())
          .filter(Boolean),
      });
      toast.success('Key added to the ladder');
      setForm(emptyForm);
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to add the key'));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (k) => {
    setBusy(true);
    try {
      await harnessApi.deleteProviderKey(k.id);
      toast.success('Key removed');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to remove the key'));
    } finally {
      setBusy(false);
    }
  };

  const credLabel = isSeat ? (seatCred?.label ?? 'CLI auth') : 'API key';

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            Credential ladder — {provider.name}{' '}
            <span className="font-mono text-xs text-muted-foreground">({provider.type})</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="rounded border border-border">
            <div className="border-b border-border bg-muted/40 px-3 py-1.5 text-[11px] font-medium text-muted-foreground">
              Rungs — tried CLI seats first, then priority ascending
            </div>
            {loading ? (
              <div className="px-3 py-4 text-sm text-muted-foreground">Loading…</div>
            ) : keys.length === 0 ? (
              <div className="px-3 py-4 text-sm text-muted-foreground">
                No keys yet. Until one is added this provider has nothing to authenticate with, and
                requests routed to it fail.
              </div>
            ) : (
              keys.map((k) => <KeyRow key={k.id} k={k} onDelete={handleDelete} busy={busy} />)
            )}
          </div>

          <div className="space-y-3 rounded border border-border p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Add a rung</div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <Label htmlFor="key-label">Label</Label>
                <Input
                  id="key-label"
                  value={form.label}
                  onChange={set('label')}
                  placeholder="e.g. primary seat, overflow key"
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="key-priority">Priority</Label>
                <Input
                  id="key-priority"
                  type="number"
                  value={form.priority}
                  onChange={set('priority')}
                  className="mt-1"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="key-cred">{credLabel} *</Label>
              {isSeat && seatCred?.multiline ? (
                <textarea
                  id="key-cred"
                  value={form.credential}
                  onChange={set('credential')}
                  placeholder={seatCred.placeholder}
                  rows={5}
                  spellCheck={false}
                  className="mt-1 block w-full rounded border border-input bg-background px-3 py-2 font-mono text-xs"
                />
              ) : (
                <Input
                  id="key-cred"
                  type="password"
                  // See HarnessProviders: autoComplete="off" is widely ignored on
                  // password inputs, so a saved login password gets offered here.
                  name="harness-ladder-credential"
                  autoComplete="new-password"
                  data-1p-ignore
                  data-lpignore="true"
                  value={form.credential}
                  onChange={set('credential')}
                  placeholder={isSeat ? seatCred?.placeholder : 'sk-…'}
                  className="mt-1"
                />
              )}
              <p className="mt-1 text-[11px] text-muted-foreground">
                {isSeat
                  ? seatCred?.help
                  : 'Stored encrypted and never returned — the console only shows a badge.'}
              </p>
            </div>

            <div>
              <Label htmlFor="key-models">Restrict to models</Label>
              <Input
                id="key-models"
                value={form.whitelisted_models}
                onChange={set('whitelisted_models')}
                placeholder="optional — comma separated; blank means no restriction"
                className="mt-1 font-mono text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={form.enabled} onCheckedChange={set('enabled')} />
                Enabled
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={form.is_plan_key} onCheckedChange={set('is_plan_key')} />
                Plan key
              </label>
              {form.is_plan_key ? (
                <select
                  className="rounded border border-input bg-background px-2 py-1 text-sm"
                  value={form.plan_id}
                  onChange={set('plan_id')}
                >
                  <option value="">select a plan…</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
            {form.is_plan_key ? (
              <p className="text-[11px] text-amber-600">
                Plan keys are hard-isolated: a user governed by this plan sees only its keys and
                never the org ladder, and org users never see this key.
              </p>
            ) : null}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Close
          </Button>
          <Button onClick={handleAdd} disabled={busy}>
            {busy ? 'Adding…' : 'Add rung'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

ProviderKeysDialog.propTypes = {
  provider: PropTypes.object.isRequired,
  plans: PropTypes.array,
  onClose: PropTypes.func.isRequired,
};
