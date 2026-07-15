import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import { pulseApi } from '@/services/pulseApiService';

// CapabilityChip is an inline auto-saving toggle for a per-repo autonomy capability
// (review/rca/fix). Clicking PATCHes the git-connection and reflects the new value back into the
// hook's local state. Applies to every linked repo regardless of auth type (OAuth or GitHub App).
export default function CapabilityChip({ connection, capKey, label, onToggled }) {
  const [saving, setSaving] = useState(false);
  const enabled = Boolean(connection[capKey]);

  const toggle = async () => {
    const next = !enabled;
    setSaving(true);
    try {
      await pulseApi.updateGitConnection(connection.id, { [capKey]: next });
      onToggled?.(connection.id, { [capKey]: next });
      toast.success(`${label} ${next ? 'enabled' : 'disabled'} for ${connection.repo_full_name}`);
    } catch (error) {
      toast.error(error.message || `Failed to update ${label}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={saving}
      title={`${label.toUpperCase()} — click to ${enabled ? 'disable' : 'enable'} for this repo`}
      className={cn(
        'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-medium transition disabled:opacity-60',
        enabled
          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
          : 'border-border/60 text-muted-foreground hover:text-foreground'
      )}
    >
      {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
      {label} {enabled ? 'on' : 'off'}
    </button>
  );
}
