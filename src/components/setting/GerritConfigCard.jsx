import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  DownloadCloud,
  Loader2,
  Server,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { isAdminUser, useAuthUser } from '@/hooks/use-auth';
import {
  getGerritConfig,
  installGerritIntegration,
  removeGerritConfig,
  saveGerritConfig,
  testGerritConfig,
} from '@/lib/appConnections';

const EMPTY_FORM = {
  base_url: '',
  bot_username: '',
  bot_http_password: '',
  webhook_token: '',
  pulse_webhook_url: '',
  ssl_verify: true,
};

function errorMessage(err, fallback) {
  return err?.response?.data?.error || err?.message || fallback;
}

// Single Gerrit server configuration (admin-only). Mirrors the org-wide GitHub App card: it
// stores one Gerrit endpoint + bot credentials used for webhooks, reviews and automation.
export default function GerritConfigCard() {
  const user = useAuthUser();
  const [config, setConfig] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [testing, setTesting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [installing, setInstalling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const cfg = await getGerritConfig();
      setConfig(cfg);
      // Preserve the in-memory Public Pulse URL across reloads (it is not persisted server-side).
      setForm((prev) => ({
        base_url: cfg?.base_url || '',
        bot_username: cfg?.bot_username || '',
        bot_http_password: '',
        webhook_token: '',
        pulse_webhook_url: prev.pulse_webhook_url || '',
        ssl_verify: cfg?.ssl_verify ?? true,
      }));
    } catch (err) {
      // A load failure is NOT the same as "no config exists": collapsing both to the empty form would
      // present an admin with a blank form over a config that may actually exist, risking an
      // accidental overwrite. Log it and surface a non-blocking notice so the state is understood.
      console.error('[GerritConfigCard] Failed to load Gerrit configuration:', err);
      const message = errorMessage(err, 'Could not load Gerrit configuration');
      setLoadError(message);
      toast.error(message);
      setConfig(null);
      setForm(EMPTY_FORM);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setField = useCallback((key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  // Save the bot configuration and register the Gerrit webhooks in a single admin action. The
  // webhooks register with the bot account (which must have the webhooks-update capability), so no
  // separate admin credential or second step is needed.
  const handleSaveAndInstall = useCallback(async () => {
    if (!form.pulse_webhook_url.trim()) {
      toast.error('Enter the Public Pulse URL so Gerrit knows where to POST events');
      return;
    }
    setInstalling(true);
    try {
      const payload = {
        base_url: form.base_url.trim(),
        bot_username: form.bot_username.trim(),
        ssl_verify: form.ssl_verify,
      };
      // Only send secrets when the admin typed something — keeps the stored value otherwise.
      if (form.bot_http_password) payload.bot_http_password = form.bot_http_password;
      if (form.webhook_token) payload.webhook_token = form.webhook_token;
      await saveGerritConfig(payload);

      // Register webhooks globally (All-Projects) using the stored bot credentials.
      const result = await installGerritIntegration({
        pulse_webhook_url: form.pulse_webhook_url.trim(),
        projects: [],
      });
      if (!result?.ok) {
        toast.error(result?.error || 'Saved config, but webhook registration failed');
        await load();
        return;
      }
      const r = result.result || {};
      const where = r.webhooks_registered?.length
        ? r.webhooks_registered.join(', ')
        : 'All-Projects';
      toast.success(`Gerrit connected — webhooks registered on ${where}`);
      (r.warnings || []).forEach((wmsg) => toast.warning(wmsg));
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not connect Gerrit'));
    } finally {
      setInstalling(false);
    }
  }, [form, load]);

  const handleTest = useCallback(async () => {
    setTesting(true);
    try {
      const result = await testGerritConfig({
        base_url: form.base_url.trim(),
        bot_username: form.bot_username.trim(),
        bot_http_password: form.bot_http_password,
      });
      if (result?.ok) {
        toast.success(`Connected as ${result.account?.username || form.bot_username || 'bot'}`);
      } else {
        toast.error(result?.error || 'Gerrit connection failed');
      }
    } catch (err) {
      toast.error(errorMessage(err, 'Gerrit connection failed'));
    } finally {
      setTesting(false);
    }
  }, [form]);

  const handleRemove = useCallback(async () => {
    if (!window.confirm('Remove the Gerrit configuration? This cannot be undone.')) return;
    setRemoving(true);
    try {
      await removeGerritConfig();
      toast.success('Gerrit configuration removed');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not remove Gerrit configuration'));
    } finally {
      setRemoving(false);
    }
  }, [load]);

  // Hide Gerrit management entirely from non-admins (defense-in-depth; the backend also
  // restricts /gerrit-config to admins).
  if (!isAdminUser(user)) return null;

  const busy = testing || removing || installing;
  const webhookPath = `/api/v1/pulse/webhooks/gerrit?token=${form.webhook_token || '<token>'}`;

  return (
    <div className="rounded-lg border border-border/70 bg-muted/30 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="rounded-md border border-border/70 bg-background p-2">
            <Server className="h-5 w-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-medium text-foreground">Gerrit</span>
              <Badge variant="secondary" className="gap-1">
                <ShieldCheck className="h-3 w-3" /> Org-wide
              </Badge>
              {config?.configured ? (
                <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600">
                  <CheckCircle2 className="h-3 w-3" /> Connected
                </Badge>
              ) : null}
            </div>
            <p className="text-sm text-muted-foreground">
              Connect a Gerrit server with a bot account for change reviews, webhooks and
              automation. A single Gerrit endpoint is supported.
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading Gerrit configuration…
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {loadError ? (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
              Couldn&apos;t load the saved Gerrit configuration ({loadError}). The form below is
              empty because of that error, not because no server is configured — saving may
              overwrite an existing config. Retry the Test/Save actions once the connection
              recovers.
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="gerrit-base-url">
                <span>Base URL&nbsp;</span>
                <span className="align-super text-red-600">*</span>
              </Label>
              <Input
                id="gerrit-base-url"
                type="text"
                placeholder="https://gerrit.example.com"
                value={form.base_url}
                onChange={(e) => setField('base_url', e.target.value)}
                disabled={busy}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gerrit-bot-username">
                <span>Bot username&nbsp;</span>
                <span className="align-super text-red-600">*</span>
              </Label>
              <Input
                id="gerrit-bot-username"
                type="text"
                placeholder="aziron-bot"
                value={form.bot_username}
                onChange={(e) => setField('bot_username', e.target.value)}
                disabled={busy}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gerrit-bot-password">
                <span>Bot HTTP password&nbsp;</span>

                <span className="align-super text-red-600">*</span>
              </Label>
              <Input
                id="gerrit-bot-password"
                type="password"
                placeholder={config?.configured ? '••••' : 'HTTP password'}
                value={form.bot_http_password}
                onChange={(e) => setField('bot_http_password', e.target.value)}
                disabled={busy}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gerrit-webhook-token">Webhook token</Label>
              <Input
                id="gerrit-webhook-token"
                type="password"
                placeholder={config?.webhook_configured ? '••••' : 'Webhook secret'}
                value={form.webhook_token}
                onChange={(e) => setField('webhook_token', e.target.value)}
                disabled={busy}
                autoComplete="new-password"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="gerrit-pulse-url">Public Pulse URL</Label>
            <Input
              id="gerrit-pulse-url"
              type="text"
              placeholder="https://pulse.example.com"
              value={form.pulse_webhook_url}
              onChange={(e) => setField('pulse_webhook_url', e.target.value)}
              disabled={busy}
            />
            <p className="text-[11px] text-muted-foreground">
              Public URL where Gerrit POSTs events. Pulse appends{' '}
              <code className="font-mono">/api/v1/pulse/webhooks/gerrit</code> automatically. Used
              once to register the webhooks — not stored.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Switch
              id="gerrit-ssl-verify"
              checked={form.ssl_verify}
              onCheckedChange={(checked) => setField('ssl_verify', checked)}
              disabled={busy}
            />
            <Label htmlFor="gerrit-ssl-verify" className="cursor-pointer">
              Verify SSL certificate
            </Label>
          </div>

          <div className="rounded-md border border-border/60 bg-background p-3">
            <p className="text-xs font-medium text-foreground">Webhook URL</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Configure this path in Gerrit (prefix it with your public Pulse host):
            </p>
            <code className="mt-1 block break-all rounded bg-muted px-2 py-1 font-mono text-[11px]">
              {`<pulse-public-url>${webhookPath}`}
            </code>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={busy} onClick={handleSaveAndInstall}>
              {installing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <DownloadCloud className="h-4 w-4" />
              )}
              {config?.configured ? 'Save & reinstall' : 'Save & install'}
            </Button>

            <Button
              size="sm"
              variant="outline"
              disabled={busy || !form.bot_http_password}
              onClick={handleTest}
            >
              {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
              Test
            </Button>

            {config?.configured ? (
              <Button size="sm" variant="outline" disabled={busy} onClick={handleRemove}>
                {removing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                Remove
              </Button>
            ) : null}
          </div>

          <p className="text-[11px] text-muted-foreground">
            One click saves the bot configuration and registers the Gerrit{' '}
            <code className="font-mono">webhooks</code> plugin on{' '}
            <code className="font-mono">All-Projects</code> using the bot account, so events for{' '}
            <code>@aziron-review</code>, <code>@aziron-rca</code> and <code>@aziron-fix</code> reach
            Pulse. The bot account needs the Gerrit webhooks capability.
          </p>
        </div>
      )}
    </div>
  );
}
