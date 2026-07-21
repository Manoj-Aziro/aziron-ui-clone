import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';
import { Plug } from 'lucide-react';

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
import {
  HarnessEmpty,
  HarnessError,
  HarnessLoading,
  ProviderLabel,
} from '@/pages/Harness/HarnessShared';
import { asList, getApiErrorMessage } from '@/pages/Harness/harnessFormat';

const PROVIDER_TYPES = ['anthropic', 'openai', 'ollama', 'cohere'];

const EMPTY_PROVIDER_FORM = { type: 'anthropic', name: '', base_url: '', api_key: '' };

function HasKeyBadge({ hasKey }) {
  return (
    <span
      className={cn(
        'inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold',
        hasKey
          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
          : 'bg-muted text-muted-foreground'
      )}
    >
      {hasKey ? 'key configured' : 'no key'}
    </span>
  );
}

HasKeyBadge.propTypes = {
  hasKey: PropTypes.bool,
};

function AddProviderDialog({ onClose, onCreated }) {
  const [form, setForm] = useState(EMPTY_PROVIDER_FORM);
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
        api_key: form.api_key || undefined,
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
              {PROVIDER_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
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
            <Label htmlFor="prov-base-url">Base URL</Label>
            <Input
              id="prov-base-url"
              value={form.base_url}
              onChange={set('base_url')}
              placeholder="optional — defaults to the provider's public endpoint"
              className="mt-1 font-mono text-xs"
            />
          </div>
          <div>
            <Label htmlFor="prov-api-key">API key</Label>
            <Input
              id="prov-api-key"
              type="password"
              autoComplete="off"
              value={form.api_key}
              onChange={set('api_key')}
              placeholder="optional — stored encrypted, never shown again"
              className="mt-1"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              The key is write-only: the gateway stores it encrypted and the console only ever shows
              a &quot;key configured&quot; badge.
            </p>
          </div>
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

export default function HarnessProviders() {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setProviders(asList(await harnessApi.providers()));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load providers.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggle = async (provider, enabled) => {
    setTogglingId(provider.id);
    // Optimistic flip so the switch answers immediately; reverted on failure.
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
    }
  };

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Plug className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">Providers</h1>
        </div>
        <Button size="sm" onClick={() => setShowAdd(true)}>
          + Add provider
        </Button>
      </div>

      {loading && <HarnessLoading />}
      {!loading && error && <HarnessError message={error} onRetry={load} />}
      {!loading && !error && providers.length === 0 && (
        <HarnessEmpty message="No providers configured. Add one so plans can route requests to it." />
      )}

      {!loading && !error && providers.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr className="border-b text-left text-muted-foreground">
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Base URL</th>
                <th className="px-4 py-3">Credential</th>
                <th className="px-4 py-3">Enabled</th>
              </tr>
            </thead>
            <tbody>
              {providers.map((provider) => (
                <tr key={provider.id} className="border-b last:border-0 hover:bg-muted/40">
                  <td className="px-4 py-3 font-medium">
                    <ProviderLabel provider={provider.type} name={provider.name} />
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{provider.type}</td>
                  <td className="max-w-[280px] truncate px-4 py-3 font-mono text-xs text-muted-foreground">
                    {provider.base_url || 'default'}
                  </td>
                  <td className="px-4 py-3">
                    <HasKeyBadge hasKey={Boolean(provider.has_key)} />
                  </td>
                  <td className="px-4 py-3">
                    <Switch
                      checked={Boolean(provider.enabled)}
                      disabled={togglingId === provider.id}
                      onCheckedChange={(enabled) => handleToggle(provider, enabled)}
                      aria-label={`${provider.enabled ? 'Disable' : 'Enable'} ${provider.name}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
