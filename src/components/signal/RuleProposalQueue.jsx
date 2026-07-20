import { useCallback, useEffect, useState } from 'react';
import { Check, GitPullRequestDraft, RefreshCcw, X } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { signalApi } from '@/services/signalApiService';

const payloadSummary = (proposal) => {
  const payload = proposal?.payload || {};
  switch (proposal?.kind) {
    case 'chain':
      return `${payload.name || 'Unnamed chain'} · ${(payload.steps || []).join(' → ')}`;
    case 'topology_edge':
      return `${payload.service || 'unknown'} → ${payload.depends_on || 'unknown'}`;
    case 'tuning':
      return `${payload.target || 'tuning'} · ${payload.service || 'global'}`;
    default:
      return proposal?.kind || 'Unknown proposal';
  }
};

const provenanceLabel = (proposal) => {
  const provenance = proposal?.provenance || {};
  const graph = provenance.commit_sha
    ? ` · commit ${String(provenance.commit_sha).slice(0, 12)}`
    : provenance.snapshot_id
      ? ` · snapshot ${provenance.snapshot_id}`
      : '';
  return `${provenance.source || 'unknown'} · ${provenance.method || 'unspecified'}${graph}`;
};

export default function RuleProposalQueue() {
  const [proposals, setProposals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState('');
  const [error, setError] = useState(null);

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    try {
      const response = await signalApi.proposals({ status: 'pending' });
      setProposals(Array.isArray(response) ? response : response?.proposals || []);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => load(), 0);
    return () => window.clearTimeout(initial);
  }, [load]);

  const refresh = async () => {
    setWorking('refresh');
    try {
      const response = await signalApi.refreshProposals();
      const report = response?.report || {};
      toast.success(
        `Discovery complete — ${Number(report.stored || 0)} new, ${Number(report.deduped || 0)} unchanged`
      );
      await load({ quiet: true });
    } catch (err) {
      toast.error(err.message || 'Discovery refresh failed');
    } finally {
      setWorking('');
    }
  };

  const decide = async (proposal, approve) => {
    setWorking(proposal.id);
    try {
      if (approve) {
        await signalApi.approveProposal(proposal.id);
      } else {
        await signalApi.rejectProposal(proposal.id);
      }
      toast.success(`${approve ? 'Approved' : 'Rejected'} ${proposal.kind} proposal`);
      await load({ quiet: true });
    } catch (err) {
      toast.error(err.message || `Failed to ${approve ? 'approve' : 'reject'} proposal`);
    } finally {
      setWorking('');
    }
  };

  return (
    <section className="rounded-xl border border-border bg-card" aria-label="Rule proposals">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
        <GitPullRequestDraft className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold text-foreground">Discovered rule proposals</h2>
        <span className="text-[11px] text-muted-foreground">
          deterministic evidence · operator-ratified native rules
        </span>
        <Button
          className="ml-auto gap-1.5"
          variant="outline"
          size="sm"
          onClick={refresh}
          disabled={Boolean(working)}
        >
          <RefreshCcw className={`h-3.5 w-3.5 ${working === 'refresh' ? 'animate-spin' : ''}`} />
          Refresh discovery
        </Button>
      </div>

      <div className="divide-y divide-border">
        {loading ? (
          <div className="space-y-2 p-4" aria-label="Loading rule proposals">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        ) : error ? (
          <div className="p-4 text-sm text-destructive">
            {error.message || 'Failed to load rule proposals'}
            <Button variant="outline" size="sm" className="ml-3" onClick={() => load()}>
              Retry
            </Button>
          </div>
        ) : proposals.length ? (
          proposals.map((proposal) => (
            <article
              key={proposal.id}
              className="flex flex-wrap items-center gap-3 px-4 py-3"
              aria-label={`Proposal ${proposal.id}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md border border-primary/20 bg-primary/5 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary">
                    {String(proposal.kind || '').replace('_', ' ')}
                  </span>
                  <span className="text-sm font-medium text-foreground">
                    {payloadSummary(proposal)}
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {Math.round(Number(proposal.confidence || 0) * 100)}%
                  </span>
                </div>
                <div className="mt-1 truncate font-mono text-[10px] text-muted-foreground">
                  {provenanceLabel(proposal)}
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="gap-1 text-destructive"
                disabled={Boolean(working)}
                onClick={() => decide(proposal, false)}
              >
                <X className="h-3.5 w-3.5" />
                Reject
              </Button>
              <Button
                size="sm"
                className="gap-1"
                disabled={Boolean(working)}
                onClick={() => decide(proposal, true)}
              >
                <Check className="h-3.5 w-3.5" />
                Approve
              </Button>
            </article>
          ))
        ) : (
          <div className="px-4 py-6 text-center text-sm text-muted-foreground">
            No pending proposals. Refresh reads configured Atlas, resolved-incident, and ITSM
            evidence without inventing rules.
          </div>
        )}
      </div>
    </section>
  );
}
