import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

import { updateLlmProvider } from '@/services/llmProvidersService';
import { errMsg } from './utils';

// Screen B (Phase 1) — provider detail: base URL + enabled. Circuit-breaker and
// fallback-chain editors arrive in Phase 2.
export default function ProviderDetail({ provider, onChanged }) {
  const [baseUrl, setBaseUrl] = useState(provider.base_url || '');
  const [displayName, setDisplayName] = useState(provider.display_name || '');
  const [hasCli, setHasCli] = useState(!!provider.has_cli);
  const [enabled, setEnabled] = useState(!!provider.enabled);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setBaseUrl(provider.base_url || '');
    setDisplayName(provider.display_name || '');
    setHasCli(!!provider.has_cli);
    setEnabled(!!provider.enabled);
  }, [provider]);

  const dirty =
    baseUrl !== (provider.base_url || '') ||
    displayName !== (provider.display_name || '') ||
    hasCli !== !!provider.has_cli ||
    enabled !== !!provider.enabled;

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateLlmProvider(provider.id, {
        display_name: displayName.trim(),
        base_url: baseUrl.trim(),
        has_cli: hasCli,
        enabled,
      });
      toast.success('Provider updated');
      onChanged?.();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to update provider'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-xl">
      <div className="space-y-1.5">
        <Label htmlFor="detail-name">Display name</Label>
        <Input
          id="detail-name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder={provider.name}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="detail-url">Base URL</Label>
        <Input
          id="detail-url"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder="Leave blank to use the provider default"
        />
        <p className="text-xs text-muted-foreground">
          Override the provider API endpoint. Per-org retries/timeout live under “Network config”.
        </p>
      </div>

      <div className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2">
        <div>
          <Label>Has CLI tier</Label>
          <p className="text-xs text-muted-foreground">
            CLI credentials are tried before API keys within this provider.
          </p>
        </div>
        <Switch checked={hasCli} onCheckedChange={setHasCli} />
      </div>

      <div className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2">
        <div>
          <Label>Enabled</Label>
          <p className="text-xs text-muted-foreground">
            When off, the provider is skipped as a primary and as a fallback target.
          </p>
        </div>
        <Switch checked={enabled} onCheckedChange={setEnabled} />
      </div>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={!dirty || saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </Button>
      </div>
    </div>
  );
}

ProviderDetail.propTypes = {
  provider: PropTypes.object.isRequired,
  onChanged: PropTypes.func,
};
