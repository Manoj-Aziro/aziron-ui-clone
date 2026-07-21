import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

import { createLlmKey, listLlmPlans, updateLlmKey } from '@/services/llmProvidersService';
import { errMsg, parseModels } from './utils';

// Radix `Select` forbids an empty-string item value, so "no plan" needs a sentinel.
const UNATTACHED = '__unattached__';

const blank = {
  kind: 'api_key',
  label: '',
  secret: '',
  cli_auth: '',
  whitelist: '',
  blacklist: '',
  priority: '100',
  enabled: true,
  is_plan_key: false,
  plan_id: '',
};

// Add/edit dialog for an LLM provider key (API key or CLI credential).
// Secrets are write-only: the backend never returns them, so on edit the secret
// fields are blank and only sent when the admin types a new value (rotation).
//
// Scope (org key vs plan key) is set at creation and is IMMUTABLE afterwards —
// the backend rejects scope fields on update, so edit mode only displays it.
// `planScope` pins the new key to the plan whose editor opened this dialog.
export default function KeyDialog({
  mode,
  provider,
  orgId,
  initial,
  planScope,
  open,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState(blank);
  const [plans, setPlans] = useState([]);
  const [plansFailed, setPlansFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const pinnedPlanId = planScope?.planId || '';
  const pinnedPlanName = planScope?.planName || '';

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initial) {
      setForm({
        kind: initial.kind || 'api_key',
        label: initial.label || '',
        secret: '',
        cli_auth: '',
        whitelist: (initial.whitelisted_models || []).join(', '),
        blacklist: (initial.blacklisted_models || []).join(', '),
        priority: String(initial.priority ?? 100),
        enabled: !!initial.enabled,
        // Read-only in edit mode — never sent back on update.
        is_plan_key: !!initial.is_plan_key,
        plan_id: initial.plan_id || '',
      });
    } else {
      setForm({
        ...blank,
        kind: provider.has_cli ? 'cli' : 'api_key',
        is_plan_key: !!pinnedPlanId,
        plan_id: pinnedPlanId,
      });
    }
  }, [open, mode, initial, provider.has_cli, pinnedPlanId]);

  // Plans back the add-mode picker, and resolve a plan key's name in edit mode.
  // A pinned scope already carries its name, so it needs no fetch.
  const needsPlans = open && !!orgId && !pinnedPlanId && (mode === 'add' || !!initial?.is_plan_key);

  useEffect(() => {
    if (!needsPlans) return undefined;
    const ctrl = new AbortController();
    (async () => {
      try {
        const { data } = await listLlmPlans(orgId, ctrl.signal);
        setPlans(Array.isArray(data) ? data : []);
        setPlansFailed(false);
      } catch (err) {
        if (!ctrl.signal.aborted) {
          // A failed fetch must NOT look like "this org has no plans". Otherwise the
          // picker silently degrades to just "Unattached", and the admin saves a live
          // secret-bearing credential that belongs to no ladder at all — no error, no
          // sign anything went wrong.
          setPlansFailed(true);
          toast.error(errMsg(err, 'Failed to load plans'));
        }
      }
    })();
    return () => ctrl.abort();
  }, [needsPlans, orgId]);

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const isCodex = provider.name === 'openai';
  const isCli = form.kind === 'cli';

  // Scope is fixed (not editable) when editing, or when the plan editor pinned it.
  const scopeFixed = mode === 'edit' || !!pinnedPlanId;

  // Editing a PLAN key (only reachable from the org Keys screen — the plan editor
  // opens this dialog in add mode). `enabled` and `priority` are that key's toggle
  // and position in its PLAN's ladder, so they are NOT editable here: flipping
  // Enabled off could disable a plan's last key for a provider and hard-block every
  // member of that plan, and Priority would silently renumber the plan's ladder.
  // Rotation (the reason to open this dialog from the org screen) stays available.
  const editingPlanKey = mode === 'edit' && !!initial?.is_plan_key;

  // The plan picker is showing, the admin wants a plan key, but the plan list never
  // loaded — so we cannot tell "this org has no plans" from "the request failed".
  // Block the save rather than quietly creating an unattached credential.
  const planPickerBroken = mode === 'add' && !pinnedPlanId && form.is_plan_key && plansFailed;

  // The admin turned on "Plan key" but has not said WHICH plan (or explicitly chosen
  // "Unattached"). Block the save rather than silently defaulting to a credential that
  // lives in no ladder at all.
  const planChoiceMissing = mode === 'add' && !pinnedPlanId && form.is_plan_key && !form.plan_id;

  const planName = (id) =>
    (id === pinnedPlanId && pinnedPlanName) || plans.find((p) => p.id === id)?.name || id;

  const attachedPlanId = form.plan_id && form.plan_id !== UNATTACHED ? form.plan_id : '';
  const scopeText = !form.is_plan_key
    ? 'Org key'
    : `Plan key · ${attachedPlanId ? planName(attachedPlanId) : 'unattached'}`;

  const handleSubmit = async () => {
    if (mode === 'add' && isCli && !form.cli_auth.trim()) {
      toast.error(isCodex ? 'Codex auth.json is required' : 'OAuth token is required');
      return;
    }
    if (mode === 'add' && !isCli && !form.secret.trim()) {
      toast.error('API key secret is required');
      return;
    }
    setSaving(true);
    try {
      const whitelisted_models = parseModels(form.whitelist);
      const blacklisted_models = parseModels(form.blacklist);
      // Don't coerce a legitimate priority 0 (highest) to 100 via `|| 100`: an
      // empty field defaults to 100, but a numeric 0 must be preserved.
      const parsedPriority = Number(form.priority);
      const priority = form.priority === '' || Number.isNaN(parsedPriority) ? 100 : parsedPriority;

      if (mode === 'add') {
        const payload = {
          provider_id: provider.id,
          org_id: orgId,
          kind: form.kind,
          label: form.label.trim(),
          enabled: form.enabled,
          secret: isCli ? '' : form.secret,
          cli_auth: isCli ? form.cli_auth : '',
          whitelisted_models,
          blacklisted_models,
          priority,
          is_plan_key: form.is_plan_key,
        };
        // plan_id only rides along with is_plan_key, and only when a REAL plan was
        // chosen — the UNATTACHED sentinel is a deliberate "no plan", not an id.
        if (form.is_plan_key && form.plan_id && form.plan_id !== UNATTACHED) {
          payload.plan_id = form.plan_id;
        }
        await createLlmKey(provider.id, payload);
        toast.success('Key created');
      } else {
        const payload = {
          label: form.label.trim(),
          whitelisted_models,
          blacklisted_models,
        };
        // A plan key's enabled/priority belong to its PLAN's ladder — they are
        // managed under Plans and must not be written from the org Keys screen.
        if (!editingPlanKey) {
          payload.enabled = form.enabled;
          payload.priority = priority;
        }
        // Only send secrets when the admin entered a new value (rotation).
        if (!isCli && form.secret.trim()) payload.secret = form.secret;
        if (isCli && form.cli_auth.trim()) payload.cli_auth = form.cli_auth;
        await updateLlmKey(provider.id, initial.id, payload);
        toast.success('Key updated');
      }
      onSaved?.();
      onClose?.();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to save key'));
    } finally {
      setSaving(false);
    }
  };

  // Defensive: keyless providers have no credentials. The Keys tab already hides
  // this dialog for them; this guard guarantees a keyless provider can never be
  // asked for (or saved with) a secret even if the dialog is reached some other way.
  if (provider.requires_api_key === false) {
    return (
      <Dialog open={open} onOpenChange={(o) => !o && onClose?.()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>No credentials required</DialogTitle>
            <DialogDescription>
              {provider.display_name || provider.name} is a keyless provider — it needs no API key
              or CLI credential and is available to every organization automatically.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => onClose?.()}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose?.()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{mode === 'add' ? 'Add key' : 'Edit key'}</DialogTitle>
          <DialogDescription>
            {isCli
              ? 'CLI credentials are tried before API keys within this provider.'
              : 'API keys are tried after CLI credentials, in priority order.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {mode === 'add' && provider.has_cli && (
            <div className="space-y-1.5">
              <Label>Kind</Label>
              <Select value={form.kind} onValueChange={(v) => setField('kind', v)}>
                <SelectTrigger showChevron>
                  <SelectValue placeholder="Select kind" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cli">CLI credential</SelectItem>
                  <SelectItem value="api_key">API key</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {scopeFixed ? (
            <div className="space-y-1.5">
              <Label>Scope</Label>
              <div className="flex items-center gap-2 rounded-md border border-border/60 px-3 py-2">
                <Badge variant={form.is_plan_key ? 'secondary' : 'outline'}>{scopeText}</Badge>
                <span className="text-xs text-muted-foreground">
                  {mode === 'edit'
                    ? 'A key’s scope cannot be changed after creation.'
                    : 'Created directly in this plan’s ladder.'}
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2">
                <div className="pr-3">
                  <Label>Plan key</Label>
                  <p className="text-xs text-muted-foreground">
                    Hidden from the org ladder — only serves the plan it is attached to.
                  </p>
                </div>
                <Switch
                  checked={form.is_plan_key}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, is_plan_key: v, plan_id: '' }))}
                />
              </div>
              {/* No pre-selected value: the admin must CHOOSE. "Unattached" is a legal,
                  recoverable state, but it must never be the silent default — a plan key
                  with no plan sits in NO ladder (the org ladder skips it because
                  is_plan_key; no plan claims it), so submitting without opening this
                  dropdown minted a real, secret-bearing credential that nothing could
                  ever use, and said only "Key created". */}
              {form.is_plan_key && (
                <Select
                  value={form.plan_id || undefined}
                  onValueChange={(v) => setField('plan_id', v)}
                >
                  <SelectTrigger showChevron>
                    <SelectValue placeholder="Choose a plan…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={UNATTACHED}>Unattached (no plan — in no ladder)</SelectItem>
                    {plans.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="key-label">Label</Label>
            <Input
              id="key-label"
              placeholder="e.g. primary, billing-account-2"
              value={form.label}
              onChange={(e) => setField('label', e.target.value)}
            />
          </div>

          {isCli ? (
            isCodex ? (
              <div className="space-y-1.5">
                <Label htmlFor="key-codex">Codex auth.json</Label>
                <Textarea
                  id="key-codex"
                  rows={6}
                  placeholder={
                    mode === 'edit' ? 'Leave blank to keep current' : '{ "OPENAI_API_KEY": "…" }'
                  }
                  value={form.cli_auth}
                  onChange={(e) => setField('cli_auth', e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="key-oauth">Claude OAuth token</Label>
                <Input
                  id="key-oauth"
                  type="password"
                  placeholder={mode === 'edit' ? 'Leave blank to keep current' : 'sk-ant-oat-…'}
                  value={form.cli_auth}
                  onChange={(e) => setField('cli_auth', e.target.value)}
                />
              </div>
            )
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="key-secret">API key secret</Label>
              <Input
                id="key-secret"
                type="password"
                placeholder={mode === 'edit' ? 'Leave blank to keep current' : 'sk-…'}
                value={form.secret}
                onChange={(e) => setField('secret', e.target.value)}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="key-whitelist">Whitelisted models</Label>
            <Input
              id="key-whitelist"
              placeholder="comma/space separated — blank = all models"
              value={form.whitelist}
              onChange={(e) => setField('whitelist', e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="key-blacklist">Blacklisted models</Label>
            <Input
              id="key-blacklist"
              placeholder="comma/space separated — excluded even if whitelisted"
              value={form.blacklist}
              onChange={(e) => setField('blacklist', e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4 items-end">
            <div className="space-y-1.5">
              <Label htmlFor="key-priority">Priority (lower = tried first)</Label>
              <Input
                id="key-priority"
                type="number"
                value={form.priority}
                onChange={(e) => setField('priority', e.target.value)}
                disabled={editingPlanKey}
                title={editingPlanKey ? 'Managed under Plans' : undefined}
              />
            </div>
            <div className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2">
              <Label>Enabled</Label>
              <Switch
                checked={form.enabled}
                onCheckedChange={(v) => setField('enabled', v)}
                disabled={editingPlanKey}
                title={editingPlanKey ? 'Managed under Plans' : undefined}
              />
            </div>
          </div>
          {editingPlanKey && (
            <p className="text-xs text-muted-foreground">
              This key&apos;s position and on/off state belong to its plan&apos;s ladder — change
              them under Plans. Disabling a plan&apos;s last key for a provider blocks every member
              of that plan.
            </p>
          )}
        </div>

        <DialogFooter>
          {planPickerBroken && (
            <p className="mr-auto text-xs text-destructive">
              Plans could not be loaded — a plan key cannot be placed right now.
            </p>
          )}
          {!planPickerBroken && planChoiceMissing && (
            <p className="mr-auto text-xs text-muted-foreground">
              Choose a plan for this key (or pick “Unattached”).
            </p>
          )}
          <Button variant="outline" onClick={() => onClose?.()} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={saving || planPickerBroken || planChoiceMissing}>
            {saving ? 'Saving…' : mode === 'add' ? 'Create key' : 'Save changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

KeyDialog.propTypes = {
  mode: PropTypes.oneOf(['add', 'edit']).isRequired,
  provider: PropTypes.object.isRequired,
  orgId: PropTypes.string,
  initial: PropTypes.object,
  // Pins a new key to this plan (dialog opened from inside the plan editor).
  planScope: PropTypes.shape({
    planId: PropTypes.string,
    planName: PropTypes.string,
  }),
  open: PropTypes.bool,
  onClose: PropTypes.func,
  onSaved: PropTypes.func,
};
