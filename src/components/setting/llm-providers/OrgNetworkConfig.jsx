import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import {
  getLlmOrgConfig,
  upsertLlmOrgConfig,
  deleteLlmOrgConfig,
} from '@/services/llmProvidersService';
import { errMsg } from './utils';

const numOrUndef = (v) => {
  const s = String(v ?? '').trim();
  if (s === '') return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
};

// Screen C — per-org network config overlay (max_retries, backoff, timeout).
// Blank fields inherit the global/env defaults. Scoped to (provider, orgId).
export default function OrgNetworkConfig({ provider, orgId }) {
  const [maxRetries, setMaxRetries] = useState('');
  const [backoffInitial, setBackoffInitial] = useState('');
  const [backoffMax, setBackoffMax] = useState('');
  const [timeoutSecs, setTimeoutSecs] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exists, setExists] = useState(false);

  const load = useCallback(async () => {
    if (!orgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data } = await getLlmOrgConfig(provider.id, orgId);
      if (data) {
        const nc = data.network_config || {};
        setMaxRetries(nc.max_retries ?? '');
        setBackoffInitial(nc.backoff_initial_ms ?? '');
        setBackoffMax(nc.backoff_max_ms ?? '');
        setTimeoutSecs(data.timeout_seconds || '');
        setExists(true);
      } else {
        setMaxRetries('');
        setBackoffInitial('');
        setBackoffMax('');
        setTimeoutSecs('');
        setExists(false);
      }
    } catch (err) {
      toast.error(errMsg(err, 'Failed to load network config'));
    } finally {
      setLoading(false);
    }
  }, [provider.id, orgId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async () => {
    if (!orgId) {
      toast.error('Set an organization ID first');
      return;
    }
    setSaving(true);
    try {
      await upsertLlmOrgConfig(provider.id, orgId, {
        max_retries: numOrUndef(maxRetries),
        backoff_initial_ms: numOrUndef(backoffInitial),
        backoff_max_ms: numOrUndef(backoffMax),
        timeout_seconds: numOrUndef(timeoutSecs),
      });
      toast.success('Network config saved');
      setExists(true);
      load();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to save network config'));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      await deleteLlmOrgConfig(provider.id, orgId);
      toast.success('Reverted to global defaults');
      load();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to reset network config'));
    } finally {
      setSaving(false);
    }
  };

  if (!orgId) {
    return (
      <p className="text-sm text-muted-foreground">
        Set an Organization ID in the scope bar above to configure per-org network settings.
      </p>
    );
  }

  return (
    <div className="space-y-4 max-w-xl">
      <p className="text-sm text-muted-foreground">
        Per-org overrides for{' '}
        <span className="font-medium text-foreground">
          {provider.display_name || provider.name}
        </span>{' '}
        (org <code className="text-xs">{orgId}</code>). Blank fields inherit the global/env
        defaults.
      </p>

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="nc-retries">Max retries</Label>
              <Input
                id="nc-retries"
                type="number"
                min="0"
                placeholder="default (2)"
                value={maxRetries}
                onChange={(e) => setMaxRetries(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">Same-key retries on network/5xx.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nc-timeout">Timeout (seconds)</Label>
              <Input
                id="nc-timeout"
                type="number"
                min="0"
                placeholder="default"
                value={timeoutSecs}
                onChange={(e) => setTimeoutSecs(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">Per-request deadline.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nc-binit">Backoff initial (ms)</Label>
              <Input
                id="nc-binit"
                type="number"
                min="0"
                placeholder="default (500)"
                value={backoffInitial}
                onChange={(e) => setBackoffInitial(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nc-bmax">Backoff max (ms)</Label>
              <Input
                id="nc-bmax"
                type="number"
                min="0"
                placeholder="default (8000)"
                value={backoffMax}
                onChange={(e) => setBackoffMax(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-between">
            <Button variant="outline" onClick={handleReset} disabled={saving || !exists}>
              Reset to defaults
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : 'Save config'}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

OrgNetworkConfig.propTypes = {
  provider: PropTypes.object.isRequired,
  orgId: PropTypes.string,
};
