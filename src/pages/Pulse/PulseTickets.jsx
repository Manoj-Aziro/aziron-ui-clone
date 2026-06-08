import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GitBranch, Github, Plus, RefreshCcw, Wrench } from 'lucide-react';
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
import { cn } from '@/lib/utils';
import { relativeTime } from '@/lib/pulse/format';
import { pulseApi } from '@/services/pulseApiService';
import CreateTicketDialog from '@/pages/Pulse/CreateTicketDialog';

const COLUMNS = [
  { key: 'todo', label: 'To Do' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'in_review', label: 'In Review' },
  { key: 'done', label: 'Done' },
  { key: 'blocked', label: 'Blocked' },
];

const STATUS_TONE = {
  todo: 'bg-slate-100 text-slate-700',
  in_progress: 'bg-blue-100 text-blue-700',
  in_review: 'bg-amber-100 text-amber-700',
  done: 'bg-emerald-100 text-emerald-700',
  blocked: 'bg-red-100 text-red-700',
};

function TicketCard({ ticket, onOpen, onLaunch, launching }) {
  return (
    <div className="rounded-xl border bg-card p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <button type="button" onClick={onOpen} className="block w-full text-left">
        <div className="flex items-center gap-2">
          <span className="rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {ticket.source}
          </span>
          {ticket.priority ? (
            <span className="rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">
              {ticket.priority}
            </span>
          ) : null}
          {ticket.github_issue_number ? (
            <span className="ml-auto font-mono text-[11px] text-muted-foreground">
              #{ticket.github_issue_number}
            </span>
          ) : null}
        </div>
        <div className="mt-2 line-clamp-2 text-sm font-medium text-foreground">{ticket.title}</div>
        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          {ticket.repo_full_name ? (
            <span className="inline-flex items-center gap-1 truncate">
              <GitBranch className="h-3.5 w-3.5" /> {ticket.repo_full_name}
            </span>
          ) : (
            <span className="italic">no repo</span>
          )}
          {ticket.created_at ? (
            <span className="ml-auto whitespace-nowrap">{relativeTime(ticket.created_at)}</span>
          ) : null}
        </div>
      </button>
      <div className="mt-2.5 flex gap-1.5 border-t pt-2.5">
        <Button
          size="sm"
          disabled={!ticket.git_connection_id || launching}
          onClick={() => onLaunch(ticket)}
          title={ticket.git_connection_id ? 'Launch autonomous fix' : 'Bind a repo to enable fix'}
        >
          {launching ? (
            <RefreshCcw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Wrench className="h-3.5 w-3.5" />
          )}
          {launching ? 'Starting…' : 'Launch fix'}
        </Button>
      </div>
    </div>
  );
}

export default function PulseTickets() {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [syncConnId, setSyncConnId] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [launching, setLaunching] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [t, c] = await Promise.all([
        pulseApi.tickets({ limit: 200 }),
        pulseApi.gitConnections(),
      ]);
      setTickets(t?.tickets || []);
      setConnections(c?.connections || []);
    } catch (error) {
      toast.error(error.message || 'Failed to load tickets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const grouped = useMemo(() => {
    const map = Object.fromEntries(COLUMNS.map((c) => [c.key, []]));
    for (const t of tickets) (map[t.workflow_status] || map.todo).push(t);
    return map;
  }, [tickets]);

  const syncGitHub = async () => {
    const id = syncConnId || connections[0]?.id;
    if (!id) {
      toast.info('Link a GitHub repo first (Connectors).');
      return;
    }
    setSyncing(true);
    try {
      const res = await pulseApi.syncTickets({ git_connection_id: id });
      toast.success(`Synced — ${res?.inserted || 0} new, ${res?.updated || 0} updated.`);
      await load();
    } catch (error) {
      toast.error(error.message || 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const launchFix = async (ticket) => {
    setLaunching(ticket.id);
    try {
      const session = await pulseApi.launchTicketFix(ticket.id, {});
      toast.success('Agent session started');
      navigate(`/pulse/agent/${session.id}`);
    } catch (error) {
      toast.error(error.message || 'Failed to launch fix');
    } finally {
      setLaunching(null);
    }
  };

  return (
    <div className="flex min-h-full flex-col gap-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tickets</h1>
          <p className="text-sm text-muted-foreground">
            Incidents &amp; bugs from GitHub and manual intake — launch an autonomous fix from any
            repo-bound ticket.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {connections.length > 0 ? (
            <Select value={syncConnId || connections[0]?.id} onValueChange={setSyncConnId}>
              <SelectTrigger className="h-9 w-56">
                <SelectValue placeholder="Repo to sync" />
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
          <Button
            variant="outline"
            onClick={syncGitHub}
            disabled={syncing || connections.length === 0}
          >
            <Github className={cn('h-4 w-4', syncing && 'animate-pulse')} />
            {syncing ? 'Syncing…' : 'Sync GitHub'}
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New ticket
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-muted-foreground">Loading tickets…</div>
      ) : tickets.length === 0 ? (
        <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
          No tickets yet — create one or sync a linked GitHub repo.
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-3">
          {COLUMNS.map((col) => (
            <div
              key={col.key}
              className="flex w-80 shrink-0 flex-col rounded-xl border bg-muted/30"
            >
              <div className="flex items-center gap-2 rounded-t-xl border-b bg-card/95 px-3 py-2.5">
                <span className={cn('h-2 w-2 rounded-full', STATUS_TONE[col.key])} />
                <span className="text-sm font-semibold">{col.label}</span>
                <Badge variant="secondary" className="ml-auto">
                  {grouped[col.key].length}
                </Badge>
              </div>
              <div className="flex max-h-[68vh] flex-col gap-2.5 overflow-y-auto p-2.5">
                {grouped[col.key].map((ticket) => (
                  <TicketCard
                    key={ticket.id}
                    ticket={ticket}
                    onOpen={() => navigate(`/pulse/tickets/${ticket.id}`)}
                    onLaunch={launchFix}
                    launching={launching === ticket.id}
                  />
                ))}
                {grouped[col.key].length === 0 ? (
                  <div className="px-2 py-6 text-center text-xs text-muted-foreground">—</div>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <CreateTicketDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        connections={connections}
        onCreated={() => {
          setCreateOpen(false);
          load();
        }}
      />
    </div>
  );
}
