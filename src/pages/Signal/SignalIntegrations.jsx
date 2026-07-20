import { useMemo } from 'react';
import { AlertTriangle, LockKeyhole, RefreshCcw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import AwsStackWizard from '@/components/signal/AwsStackWizard';
import DeliveryCard from '@/components/signal/DeliveryCard';
import IntegrationCard from '@/components/signal/IntegrationCard';
import IntakeCard from '@/components/signal/IntakeCard';
import { useSignalIntegrations } from '@/pages/Signal/hooks/useSignalIntegrations';
import { useSignalRuntime } from '@/pages/Signal/SignalRuntimeContext';

// SignalIntegrations — the Integrations view: the AWS onboarding wizard, Jira/Slack
// delivery routing, and a per-source card grid. Alerts sources get the full
// IntegrationCard (toggle, credentials, setup snippet, incident-type catalog, test
// event); intake sources (slack/teams/jira) get the lighter IntakeCard. Pulse
// pattern: local polling hook + component-driven mutations that reload on success.

const INTAKE_KEYS = new Set(['slack', 'teams', 'jira']);

function isIntake(source) {
  return source.kind === 'intake' || INTAKE_KEYS.has(source.key);
}

function IntegrationsSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading integrations">
      <Skeleton className="h-16 rounded-xl" />
      <Skeleton className="h-24 rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-48 rounded-xl" />
        ))}
      </div>
    </div>
  );
}

export default function SignalIntegrations() {
  const { role } = useSignalRuntime();
  const canAdmin = role === 'admin';
  const { sources, delivery, awsStack, sourceStats, loading, error, optionalErrors, reload } =
    useSignalIntegrations({ admin: canAdmin });

  const initialLoading = loading && !sources.length && !delivery;

  const { alerts, intake } = useMemo(() => {
    const list = sources || [];
    return {
      alerts: list.filter((s) => !isIntake(s)),
      intake: list.filter(isIntake),
    };
  }, [sources]);

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Integrations</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Source freshness, authentication state, delivery mode, and onboarding health.
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={reload}>
          <RefreshCcw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {initialLoading ? (
        <IntegrationsSkeleton />
      ) : error && !sources.length ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-8 text-center">
          <p className="text-sm font-medium text-destructive">
            {error.message || 'Failed to load integrations'}
          </p>
          <Button variant="outline" size="sm" className="mt-4" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {error ? (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4" />
              Source refresh is degraded. Showing the last successful integration snapshot.
            </div>
          ) : null}
          {optionalErrors?.length ? (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4" />
              Integration data is unavailable: {optionalErrors.join(', ')}.
            </div>
          ) : null}
          {!canAdmin ? (
            <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
              <LockKeyhole className="h-4 w-4" />
              Read-only integration view. Signal admins manage credentials, tests, and onboarding.
            </div>
          ) : null}

          {canAdmin ? (
            <AwsStackWizard awsStack={awsStack} sourceStats={sourceStats} onChanged={reload} />
          ) : null}
          <DeliveryCard delivery={delivery} onSaved={reload} readOnly={!canAdmin} />

          <div className="grid gap-4 lg:grid-cols-2">
            {alerts.map((source) => (
              <IntegrationCard
                key={source.key}
                source={source}
                stats={sourceStats[source.key]}
                onChanged={reload}
                readOnly={!canAdmin || source.configurationUnavailable}
              />
            ))}
          </div>

          {intake.length ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {intake.map((source) => (
                <IntakeCard
                  key={source.key}
                  source={source}
                  stats={sourceStats[source.key]}
                  onChanged={reload}
                  readOnly={!canAdmin || source.configurationUnavailable}
                />
              ))}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
