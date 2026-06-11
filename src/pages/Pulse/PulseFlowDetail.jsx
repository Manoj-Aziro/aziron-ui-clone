import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft, GitPullRequest, Play, RefreshCcw } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { relativeTime } from '@/lib/pulse/format';
import { pulseApi } from '@/services/pulseApiService';

const RUN_TONE = {
  queued: 'bg-slate-100 text-slate-700',
  running: 'bg-blue-100 text-blue-700',
  completed: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
};

export default function PulseFlowDetail() {
  const { flowId } = useParams();
  const navigate = useNavigate();
  const [flow, setFlow] = useState(null);
  const [runs, setRuns] = useState([]);
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [triggerUrl, setTriggerUrl] = useState('');
  const [connId, setConnId] = useState('');
  const [running, setRunning] = useState(false);

  const load = useCallback(async () => {
    try {
      const [f, r, c] = await Promise.all([
        pulseApi.flow(flowId),
        pulseApi.flowRuns(flowId),
        pulseApi.gitConnections(),
      ]);
      setFlow(f);
      setRuns(r?.runs || []);
      setConnections(c?.connections || []);
      if (f?.git_connection_id) setConnId(f.git_connection_id);
    } catch (error) {
      toast.error(error.message || 'Failed to load flow');
    } finally {
      setLoading(false);
    }
  }, [flowId]);

  useEffect(() => {
    load();
  }, [load]);

  const runFlow = async () => {
    if (!triggerUrl.trim()) {
      toast.info('Enter an issue or PR URL to run the flow on.');
      return;
    }
    const conn = connections.find((c) => c.id === (connId || flow?.git_connection_id));
    setRunning(true);
    try {
      const run = await pulseApi.runFlow(flowId, {
        trigger_type: 'issue_url',
        trigger_url: triggerUrl.trim(),
        git_connection_id: conn?.id || flow?.git_connection_id || undefined,
        repo_full_name: conn?.repo_full_name || flow?.repo_full_name || undefined,
      });
      toast.success('Flow run started');
      navigate(`/pulse/flows/${flowId}/runs/${run.id}`);
    } catch (error) {
      toast.error(error.message || 'Failed to start flow run');
    } finally {
      setRunning(false);
    }
  };

  if (loading) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Loading flow…</div>;
  }
  if (!flow) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Flow not found.</div>;
  }

  return (
    <div className="flex min-h-full flex-col gap-5 p-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/pulse/flows')}>
          <ArrowLeft className="h-4 w-4" /> Flows
        </Button>
        <h1 className="text-xl font-semibold tracking-tight">{flow.name}</h1>
        {flow.repo_full_name ? (
          <Badge variant="secondary" className="ml-1">
            {flow.repo_full_name}
          </Badge>
        ) : null}
      </div>

      {/* Graph canvas removed — the run page's Pipeline stepper is the flow miniature now. */}
      <div className="rounded-xl border bg-card p-4">
        <div className="mb-2 text-sm font-semibold">Run this flow</div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={triggerUrl}
            onChange={(e) => setTriggerUrl(e.target.value)}
            placeholder="Issue or PR URL (e.g. https://github.com/org/repo/issues/42)"
            className="h-9 max-w-md flex-1"
          />
          {connections.length > 0 ? (
            <Select value={connId || flow.git_connection_id || ''} onValueChange={setConnId}>
              <SelectTrigger className="h-9 w-52">
                <SelectValue placeholder="Repo" />
              </SelectTrigger>
              <SelectContent>
                {connections.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.repo_full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          <Button onClick={runFlow} disabled={running}>
            {running ? (
              <RefreshCcw className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            {running ? 'Starting…' : 'Run flow'}
          </Button>
        </div>
      </div>

      <div>
        <div className="mb-2 text-sm font-semibold">Runs</div>
        {runs.length === 0 ? (
          <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
            No runs yet — run the flow on an issue above.
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border bg-card">
            {runs.map((run) => (
              <Link
                key={run.id}
                to={`/pulse/flows/${flowId}/runs/${run.id}`}
                className="flex items-center gap-3 border-b px-4 py-3 text-sm last:border-b-0 hover:bg-muted/40"
              >
                <Badge className={RUN_TONE[run.status] || RUN_TONE.queued}>{run.status}</Badge>
                <span className="truncate text-muted-foreground">{run.trigger_url || '—'}</span>
                {run.pr_url ? (
                  <a
                    href={run.pr_url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    <GitPullRequest className="h-3.5 w-3.5" /> PR
                  </a>
                ) : null}
                <span className="ml-auto whitespace-nowrap text-xs text-muted-foreground">
                  {run.created_at ? relativeTime(run.created_at) : ''}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
