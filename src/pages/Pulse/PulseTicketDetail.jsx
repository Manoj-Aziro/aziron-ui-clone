import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, GitBranch, Play, Wrench } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { relativeTime } from '@/lib/pulse/format';
import { isQueuedCommand, queuedCommandMessage } from '@/services/pulseCommandResult';
import { pulseApi } from '@/services/pulseApiService';

const STATUSES = ['todo', 'in_progress', 'in_review', 'done', 'blocked'];

function Field({ label, children }) {
  return (
    <div>
      <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 text-sm leading-relaxed text-foreground/90">{children}</div>
    </div>
  );
}

export default function PulseTicketDetail() {
  const { ticketId } = useParams();
  const navigate = useNavigate();
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [launching, setLaunching] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setTicket(await pulseApi.ticket(ticketId));
    } catch (error) {
      toast.error(error.message || 'Failed to load ticket');
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (workflow_status) => {
    try {
      setTicket(await pulseApi.updateTicket(ticketId, { workflow_status }));
    } catch (error) {
      toast.error(error.message || 'Failed to update status');
    }
  };

  const launchFix = async () => {
    setLaunching(true);
    try {
      const session = await pulseApi.launchTicketFix(ticketId, {});
      // Command control queues the fix; the session/flow is created later by a worker.
      if (isQueuedCommand(session)) {
        toast.success(queuedCommandMessage(session, 'Fix'));
      } else if (session?.flow_run_id) {
        toast.success('Multi-mode fix flow started');
        navigate(`/pulse/flows/${session.flow_definition_id}/runs/${session.flow_run_id}`);
      } else if (session?.id) {
        toast.success('Agent session started');
        navigate(`/pulse/agent/${session.id}`);
      } else {
        toast.success('Fix started');
      }
    } catch (error) {
      toast.error(error.message || 'Failed to launch fix');
    } finally {
      setLaunching(false);
    }
  };

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading ticket…</div>;
  if (!ticket) return <div className="p-6 text-sm text-muted-foreground">Ticket not found.</div>;

  return (
    <div className="flex min-h-full flex-col gap-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" asChild>
            <Link to="/pulse/tickets">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{ticket.title}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="uppercase">{ticket.source}</span>
              {ticket.github_issue_number ? <span>· #{ticket.github_issue_number}</span> : null}
              {ticket.created_at ? <span>· {relativeTime(ticket.created_at)}</span> : null}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={ticket.workflow_status} onValueChange={setStatus}>
            <SelectTrigger className="h-9 w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s.replace('_', ' ')}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {ticket.html_url ? (
            <Button variant="outline" asChild>
              <a href={ticket.html_url} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" /> Open source
              </a>
            </Button>
          ) : null}
          {ticket.fix_session_id ? (
            <Button variant="outline" asChild>
              <Link to={`/pulse/agent/${ticket.fix_session_id}`}>
                <Play className="h-4 w-4" /> View agent
              </Link>
            </Button>
          ) : null}
          <Button onClick={launchFix} disabled={launching || !ticket.git_connection_id}>
            <Wrench className="h-4 w-4" />
            {launching ? 'Starting…' : 'Launch fix'}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="rounded-xl border bg-background p-4 shadow-sm">
          <h2 className="mb-3 text-base font-semibold">Description</h2>
          {ticket.body ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
              {ticket.body}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">No description.</p>
          )}
        </section>
        <section className="space-y-4 rounded-xl border bg-background p-4 shadow-sm">
          <Field label="Repository">
            {ticket.repo_full_name ? (
              <span className="inline-flex items-center gap-1.5">
                <GitBranch className="h-4 w-4 text-muted-foreground" />
                {ticket.repo_full_name}
              </span>
            ) : (
              <span className="text-muted-foreground">Not bound — required to launch a fix.</span>
            )}
          </Field>
          {ticket.priority ? <Field label="Priority">{ticket.priority}</Field> : null}
          {ticket.issue_type ? <Field label="Type">{ticket.issue_type}</Field> : null}
          {ticket.llm_model ? <Field label="Model">{ticket.llm_model}</Field> : null}
          {ticket.assignee ? <Field label="Assignee">{ticket.assignee}</Field> : null}
          {ticket.external_status ? (
            <Field label="Source status">{ticket.external_status}</Field>
          ) : null}
        </section>
      </div>
    </div>
  );
}
