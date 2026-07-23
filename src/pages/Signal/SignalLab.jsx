import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, FlaskConical, RefreshCcw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

import ScenarioGrid from '@/components/signal/ScenarioGrid';
import { Button } from '@/components/ui/button';
import { signalScenariosEnabled, useSignalRuntime } from '@/pages/Signal/SignalRuntimeContext';
import { signalApi } from '@/services/signalApiService';

export default function SignalLab() {
  const { meta, loading: metaLoading } = useSignalRuntime();
  const [scenarios, setScenarios] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [busyName, setBusyName] = useState(null);
  const profile = String(meta?.profile || meta?.active_profile || '').toLowerCase();
  const liveProfile = profile === 'live' || profile === 'production';
  const available = signalScenariosEnabled(meta) && !liveProfile;

  const load = useCallback(async () => {
    if (!available) return;
    setLoading(true);
    try {
      const response = await signalApi.scenarios();
      setScenarios(Array.isArray(response) ? response : response?.scenarios || []);
      setError(null);
    } catch (nextError) {
      setError(nextError);
    } finally {
      setLoading(false);
    }
  }, [available]);

  useEffect(() => {
    load();
  }, [load]);

  const runScenario = async (name, speed) => {
    setBusyName(name);
    try {
      await signalApi.runScenario(name, speed);
      toast.success(`Synthetic scenario ${name} started in the isolated lab`);
      await load();
    } catch (nextError) {
      toast.error(nextError.message || 'Failed to run synthetic scenario');
    } finally {
      setBusyName(null);
    }
  };

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header>
        <div className="flex items-center gap-2">
          <FlaskConical className="h-6 w-6 text-amber-600" />
          <h1 className="text-3xl font-semibold text-foreground">Demo lab</h1>
        </div>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Admin-only synthetic fixtures. Lab events are marked synthetic, isolated from operational
          incidents, and excluded from live KPIs and alert-quality calculations.
        </p>
      </header>

      {metaLoading && !meta ? (
        <div className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
          Checking runtime capabilities…
        </div>
      ) : !available ? (
        <div className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/5 p-5">
          <ShieldCheck className="mt-0.5 h-5 w-5 text-success" />
          <div>
            <h2 className="text-sm font-semibold text-foreground">Synthetic execution disabled</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {liveProfile
                ? `The ${profile} profile never exposes fixture execution.`
                : 'Enable SIGNAL_SCENARIOS_ENABLED only on an isolated lab instance.'}
            </p>
          </div>
        </div>
      ) : error && !scenarios.length ? (
        <div className="flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
          <AlertTriangle className="h-5 w-5" />
          {error.message || 'Failed to load demo scenarios'}
          <Button variant="outline" size="sm" className="ml-auto" onClick={load}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" />
            Target tenant:{' '}
            <span className="font-mono">{meta?.scenario_tenant || 'signal-lab'}</span>
            <Button variant="ghost" size="sm" className="ml-auto" onClick={load} disabled={loading}>
              <RefreshCcw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
              Refresh
            </Button>
          </div>
          <ScenarioGrid scenarios={scenarios} onRun={runScenario} busyName={busyName} />
        </>
      )}
    </section>
  );
}
