import { useState } from 'react';
import { Wrench } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { SourceSetup } from '@/components/signal/IntegrationCard';
import { sourceMeta } from '@/components/signal/atoms';
import { ago } from '@/lib/signal/format';
import { sourceActivity, sourceState } from '@/lib/signal/integrationHealth';
import { cn } from '@/lib/utils';
import { signalApi } from '@/services/signalApiService';

// IntakeCard — an intake (declare-channel) source from the prototype Integrations
// view: Slack, Teams and Jira, where humans and tickets DECLARE incidents rather
// than emit telemetry. These carry an INTAKE badge and only expose "Setup &
// connect" (no incident-type catalog, no test-event — those are for alerts sources).

export default function IntakeCard({ source, stats, onChanged, readOnly = false }) {
  const [showSetup, setShowSetup] = useState(false);
  const [busy, setBusy] = useState(false);

  const meta = sourceMeta(source.key);
  const state = sourceState(source);
  const activity = sourceActivity(source, stats);

  const toggleEnabled = async (checked) => {
    setBusy(true);
    try {
      await signalApi.updateIntegration(source.key, { enabled: checked });
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Failed to update source');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[13px] font-bold"
          style={{ background: `${meta.color}22`, color: meta.color }}
        >
          {meta.name.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold text-foreground">{source.name}</div>
          <div className={cn('mt-0.5 text-[10px] font-semibold', state.tone)}>
            ● {state.label}
            {activity.count !== null ? ` · ${activity.count} declared` : ''}
            {activity.lastSeen ? ` · last ${ago(activity.lastSeen)}` : ''}
            {activity.rejected ? ` · ${activity.rejected} rejected` : ''}
          </div>
        </div>
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
          <Switch
            checked={!!source.enabled}
            onCheckedChange={toggleEnabled}
            disabled={busy || readOnly}
          />
          {readOnly ? 'read only' : 'enabled'}
        </label>
      </div>

      <div className="space-y-3 p-4">
        <p className="text-[11.5px] leading-relaxed text-muted-foreground">{source.description}</p>
        <div className="flex flex-wrap items-center gap-2">
          {!readOnly ? (
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 px-2"
              onClick={() => setShowSetup((v) => !v)}
            >
              <Wrench className="h-3.5 w-3.5" />
              {showSetup ? 'Hide setup' : 'Setup & connect'}
            </Button>
          ) : null}
          <span className="rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300">
            INTAKE — declares incidents
          </span>
        </div>
        {!readOnly && showSetup ? (
          <SourceSetup sourceKey={source.key} onChanged={onChanged} />
        ) : null}
      </div>
    </section>
  );
}
