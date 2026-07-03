import { Link } from 'react-router-dom';
import { Scale } from 'lucide-react';

import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import WindowsForm from '@/components/signal/WindowsForm';
import MaintenanceCard from '@/components/signal/MaintenanceCard';
import { useSignalSettings } from '@/pages/Signal/hooks/useSignalSettings';

// SignalSettings — the Settings view: hot-editable lifecycle windows (WindowsForm),
// the read-only engine parameters (weights / thresholds / gate, tuned in the
// Correlation view), and the maintenance windows manager. Pulse pattern: local
// polling hook + mutating actions that reload on success.

function ParamRow({ label, value, mono = true }) {
  return (
    <div className="flex items-center justify-between border-b border-border/60 py-2 last:border-0">
      <span className="text-[12px] text-muted-foreground">{label}</span>
      <span
        className={
          mono
            ? 'font-mono text-[12.5px] font-semibold text-foreground'
            : 'text-[12.5px] font-semibold text-foreground'
        }
      >
        {value}
      </span>
    </div>
  );
}

function EngineParams({ config }) {
  const w = config?.weights || {};
  const sum = (
    (w.signature || 0) +
    (w.topology || 0) +
    (w.causal || 0) +
    (w.change || 0) +
    (w.temporal || 0)
  ).toFixed(2);

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
        <Scale className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold text-foreground">Engine parameters</h2>
      </div>
      <div className="p-4">
        <ParamRow
          label="Dimension weights (sig / topo / causal / change / temporal)"
          value={`${w.signature ?? 0} / ${w.topology ?? 0} / ${w.causal ?? 0} / ${w.change ?? 0} / ${w.temporal ?? 0}  · Σ ${sum}`}
        />
        <ParamRow label="Attach threshold" value={config?.attach_threshold ?? '—'} />
        <ParamRow label="Buffer min events" value={config?.buffer_min_events ?? '—'} />
        <ParamRow label="Confidence gate" value={`${config?.confidence_gate ?? '—'}%`} />
        <ParamRow
          label="Jira delivery"
          value={`${config?.jira_project ?? '—'} · ${config?.jira_mode ?? '—'}`}
        />
        <p className="mt-3 text-[10.5px] leading-relaxed text-muted-foreground">
          Windows above are hot-editable here; weights, attach threshold, gate &amp; buffer are
          hot-tunable in the{' '}
          <Link to="/signal/correlation" className="font-semibold text-primary hover:underline">
            Correlation view
          </Link>
          . Everything persists in the state snapshot.
        </p>
      </div>
    </section>
  );
}

function SettingsSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-2" aria-label="Loading settings">
      <Skeleton className="h-80 rounded-xl" />
      <div className="space-y-4">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
    </div>
  );
}

export default function SignalSettings() {
  const {
    config,
    maintenance,
    loading,
    error,
    saving,
    reload,
    saveWindows,
    switchProfile,
    addMaintenance,
    endMaintenance,
  } = useSignalSettings();

  const initialLoading = loading && !config;

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Engine configuration — live. Changes apply to correlation immediately.
          </p>
        </div>
      </div>

      {initialLoading ? (
        <SettingsSkeleton />
      ) : error && !config ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-8 text-center">
          <p className="text-sm font-medium text-destructive">
            {error.message || 'Failed to load Signal settings'}
          </p>
          <Button variant="outline" size="sm" className="mt-4" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <WindowsForm
            windows={config?.windows}
            profile={config?.active_profile}
            onSave={saveWindows}
            onSwitchProfile={switchProfile}
            saving={saving}
          />
          <div className="space-y-4">
            <EngineParams config={config} />
            <MaintenanceCard windows={maintenance} onAdd={addMaintenance} onEnd={endMaintenance} />
          </div>
        </div>
      )}
    </section>
  );
}
