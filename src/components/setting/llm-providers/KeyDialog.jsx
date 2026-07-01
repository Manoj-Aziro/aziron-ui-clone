import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';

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

import { createLlmKey, updateLlmKey } from '@/services/llmProvidersService';
import { errMsg, parseModels } from './utils';

const blank = {
  kind: 'api_key',
  label: '',
  secret: '',
  cli_auth: '',
  whitelist: '',
  blacklist: '',
  priority: '100',
  enabled: true,
};

// Add/edit dialog for an LLM provider key (API key or CLI credential).
// Secrets are write-only: the backend never returns them, so on edit the secret
// fields are blank and only sent when the admin types a new value (rotation).
export default function KeyDialog({ mode, provider, orgId, initial, open, onClose, onSaved }) {
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);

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
      });
    } else {
      setForm({ ...blank, kind: provider.has_cli ? 'cli' : 'api_key' });
    }
  }, [open, mode, initial, provider.has_cli]);

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const isCodex = provider.name === 'openai';
  const isCli = form.kind === 'cli';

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
        await createLlmKey(provider.id, {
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
        });
        toast.success('Key created');
      } else {
        const payload = {
          label: form.label.trim(),
          enabled: form.enabled,
          whitelisted_models,
          blacklisted_models,
          priority,
        };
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
              />
            </div>
            <div className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2">
              <Label>Enabled</Label>
              <Switch checked={form.enabled} onCheckedChange={(v) => setField('enabled', v)} />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onClose?.()} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={saving}>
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
  open: PropTypes.bool,
  onClose: PropTypes.func,
  onSaved: PropTypes.func,
};
