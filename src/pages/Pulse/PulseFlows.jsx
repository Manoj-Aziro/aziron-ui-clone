import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GitBranch, Plus, Workflow } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { relativeTime } from '@/lib/pulse/format';
import { pulseApi } from '@/services/pulseApiService';
import { AUTO_FIX_FLOW } from '@/lib/pulse/flowGraph';

function FlowCard({ flow, onOpen }) {
  const nodeCount = Array.isArray(flow.graph?.nodes) ? flow.graph.nodes.length : 0;
  const roles = (flow.graph?.nodes || []).map((n) => n.mode).join(' → ');
  return (
    <button
      type="button"
      onClick={onOpen}
      className="block w-full rounded-xl border bg-card p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="flex items-center gap-2">
        <Workflow className="h-4 w-4 text-muted-foreground" />
        <span className="text-sm font-semibold text-foreground">{flow.name}</span>
        <Badge variant="secondary" className="ml-auto">
          {nodeCount} {nodeCount === 1 ? 'stage' : 'stages'}
        </Badge>
      </div>
      {roles ? <div className="mt-2 truncate text-xs text-muted-foreground">{roles}</div> : null}
      <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        {flow.repo_full_name ? (
          <span className="inline-flex items-center gap-1 truncate">
            <GitBranch className="h-3.5 w-3.5" /> {flow.repo_full_name}
          </span>
        ) : (
          <span className="italic">no default repo</span>
        )}
        {flow.created_at ? (
          <span className="ml-auto whitespace-nowrap">{relativeTime(flow.created_at)}</span>
        ) : null}
      </div>
    </button>
  );
}

export default function PulseFlows() {
  const navigate = useNavigate();
  const [flows, setFlows] = useState([]);
  const [connections, setConnections] = useState([]);
  const [connId, setConnId] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [f, c] = await Promise.all([pulseApi.flows(), pulseApi.gitConnections()]);
      setFlows(f?.flows || []);
      setConnections(c?.connections || []);
    } catch (error) {
      toast.error(error.message || 'Failed to load flows');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const createAutoFix = async () => {
    const conn = connections.find((c) => c.id === (connId || connections[0]?.id));
    setCreating(true);
    try {
      const flow = await pulseApi.createFlow({
        name: 'Auto-Fix',
        description: 'rca → architect → coder → qa → reviewer, on a shared branch.',
        graph: AUTO_FIX_FLOW,
        git_connection_id: conn?.id || undefined,
        repo_full_name: conn?.repo_full_name || undefined,
      });
      toast.success('Auto-Fix flow created');
      navigate(`/pulse/flows/${flow.id}`);
    } catch (error) {
      toast.error(error.message || 'Failed to create flow');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col gap-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Flows</h1>
          <p className="text-sm text-muted-foreground">
            Multi-mode flows chain FusionX roles (rca → architect → coder → qa → reviewer) on one
            shared branch, opening a single PR at the end.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {connections.length > 0 ? (
            <Select value={connId || connections[0]?.id} onValueChange={setConnId}>
              <SelectTrigger className="h-9 w-56">
                <SelectValue placeholder="Default repo" />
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
          <Button onClick={createAutoFix} disabled={creating}>
            <Plus className="h-4 w-4" />
            {creating ? 'Creating…' : 'New Auto-Fix flow'}
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-muted-foreground">Loading flows…</div>
      ) : flows.length === 0 ? (
        <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
          No flows yet — create the Auto-Fix preset to get started.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {flows.map((flow) => (
            <FlowCard
              key={flow.id}
              flow={flow}
              // The definition page is gone (the run page's Pipeline IS the flow miniature) —
              // a card opens the flow's newest run; runs are triggered from issues/tickets.
              onOpen={async () => {
                try {
                  const res = await pulseApi.flowRuns(flow.id);
                  const latest = (res?.runs || [])[0];
                  if (latest) {
                    navigate(`/pulse/flows/${flow.id}/runs/${latest.id}`);
                  } else {
                    toast.info('No runs yet — trigger this flow from an issue or ticket.');
                  }
                } catch {
                  toast.error('Failed to load runs for this flow');
                }
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
