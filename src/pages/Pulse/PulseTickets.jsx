import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GitBranch, Github, Plus, RefreshCcw, Search, Tickets, Wrench } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { relativeTime } from '@/lib/pulse/format';
import { pulseApi } from '@/services/pulseApiService';
import CreateTicketDialog from '@/pages/Pulse/CreateTicketDialog';

const ALL_STATUSES = 'all';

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

const PRIORITY_TONE = {
  critical: 'border-red-200 bg-red-50 text-red-700',
  high: 'border-orange-200 bg-orange-50 text-orange-700',
  medium: 'border-amber-200 bg-amber-50 text-amber-700',
  low: 'border-slate-200 bg-slate-50 text-slate-700',
};

function TicketSkeleton() {
  return (
    <Card hoverable={false} className="rounded-lg border-border/70 shadow-sm">
      <CardContent className="space-y-3 p-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-5 w-12" />
          <Skeleton className="ml-auto h-4 w-8" />
        </div>
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="ml-auto h-4 w-12" />
        </div>
      </CardContent>
    </Card>
  );
}

function TicketColumnSkeleton({ label }) {
  return (
    <Card
      hoverable={false}
      className="flex w-80 shrink-0 flex-col rounded-lg bg-muted/25 shadow-sm"
    >
      <CardHeader className="flex-row items-center gap-2 space-y-0 border-b bg-card/95 px-3 py-2.5">
        <Skeleton className="h-2 w-2 rounded-full" />
        <span className="text-sm font-semibold text-muted-foreground">{label}</span>
        <Skeleton className="ml-auto h-5 w-7 rounded-md" />
      </CardHeader>
      <div className="flex max-h-[68vh] flex-col gap-2.5 overflow-y-auto p-2.5">
        {Array.from({ length: 2 }).map((_, index) => (
          <TicketSkeleton key={index} />
        ))}
      </div>
    </Card>
  );
}

function TicketCard({ ticket, onOpen, onLaunch, launching }) {
  const priorityTone = PRIORITY_TONE[String(ticket.priority || '').toLowerCase()];

  return (
    <Card
      hoverable={false}
      className="rounded-lg border-border/70 shadow-sm transition hover:border-primary/30 hover:shadow-md"
    >
      <button type="button" onClick={onOpen} className="block w-full text-left">
        <div className="flex min-w-0 items-center gap-2 p-3 pb-0">
          <span className="rounded-md border bg-muted/40 px-1.5 py-0.5 text-xs font-medium uppercase text-muted-foreground">
            {ticket.source}
          </span>
          {ticket.priority ? (
            <span
              className={cn(
                'rounded-md border px-1.5 py-0.5 text-xs font-medium uppercase',
                priorityTone || 'bg-muted/40 text-muted-foreground'
              )}
            >
              {ticket.priority}
            </span>
          ) : null}
          {ticket.github_issue_number ? (
            <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
              #{ticket.github_issue_number}
            </span>
          ) : null}
        </div>
        <div className="px-3 pt-2">
          <div className="line-clamp-2 text-sm font-medium leading-5 text-foreground">
            {ticket.title}
          </div>
        </div>
        <div className="flex items-center gap-2 px-3 pt-2 text-xs text-muted-foreground">
          {ticket.repo_full_name ? (
            <span className="inline-flex min-w-0 items-center gap-1 truncate">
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
      <div className="mt-3 flex gap-1.5 border-t px-3 py-2.5">
        <Button
          size="sm"
          className="h-8"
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
    </Card>
  );
}

export default function PulseTickets() {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [syncConnId, setSyncConnId] = useState('');
  const [repoQuery, setRepoQuery] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState(ALL_STATUSES);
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

  const filteredTickets = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return tickets.filter((ticket) => {
      if (statusFilter !== ALL_STATUSES && ticket.workflow_status !== statusFilter) {
        return false;
      }

      if (!normalizedQuery) return true;

      return [
        ticket.title,
        ticket.source,
        ticket.priority,
        ticket.repo_full_name,
        ticket.github_issue_number ? `#${ticket.github_issue_number}` : '',
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalizedQuery));
    });
  }, [query, statusFilter, tickets]);

  const grouped = useMemo(() => {
    const map = Object.fromEntries(COLUMNS.map((c) => [c.key, []]));
    for (const t of filteredTickets) (map[t.workflow_status] || map.todo).push(t);
    return map;
  }, [filteredTickets]);

  const ticketStats = useMemo(
    () => ({
      total: tickets.length,
      visible: filteredTickets.length,
      repoBound: tickets.filter((ticket) => ticket.git_connection_id).length,
      blocked: tickets.filter((ticket) => ticket.workflow_status === 'blocked').length,
    }),
    [filteredTickets.length, tickets]
  );

  const selectedStatusLabel =
    COLUMNS.find((column) => column.key === statusFilter)?.label || 'All statuses';
  const selectedConnection =
    connections.find((connection) => connection.id === syncConnId) || connections[0];
  const filteredConnections = useMemo(() => {
    const normalizedQuery = repoQuery.trim().toLowerCase();
    if (!normalizedQuery) return connections;

    return connections.filter((connection) =>
      [connection.repo_full_name, connection.repo_url]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalizedQuery))
    );
  }, [connections, repoQuery]);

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
    <div className="flex min-h-full flex-col gap-4 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border bg-card">
              <Tickets className="h-4 w-4 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Tickets</h1>
              <p className="text-sm text-muted-foreground">
                Incidents &amp; bugs from GitHub and manual intake.
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setCreateOpen(true)} className="h-9">
            <Plus className="h-4 w-4" />
            New ticket
          </Button>
        </div>
      </div>

      <Card hoverable={false} className="rounded-lg shadow-sm">
        <CardContent className="flex flex-col gap-3 p-3">
          <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative w-full min-w-0 sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search tickets, repo, or issue"
                className="h-9 pl-9"
              />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="h-9 w-full min-w-0 justify-between sm:w-44">
                  <span className="truncate">{selectedStatusLabel}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onSelect={() => setStatusFilter(ALL_STATUSES)}>
                  All statuses
                </DropdownMenuItem>
                {COLUMNS.map((col) => (
                  <DropdownMenuItem key={col.key} onSelect={() => setStatusFilter(col.key)}>
                    {col.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {loading ? (
              <Skeleton className="h-9 w-full min-w-0 rounded-md sm:w-[28rem]" />
            ) : connections.length > 0 ? (
              <Select value={syncConnId || connections[0]?.id} onValueChange={setSyncConnId}>
                <SelectTrigger className="h-9 w-full min-w-0 sm:w-[28rem]" showChevron>
                  <SelectValue placeholder="Repo to sync">
                    {selectedConnection?.repo_full_name || 'Repo to sync'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  fixedContent={
                    <div className="border-b bg-popover p-2">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={repoQuery}
                          onChange={(event) => setRepoQuery(event.target.value)}
                          placeholder="Search repositories"
                          className="h-8 pl-8 text-sm"
                        />
                      </div>
                    </div>
                  }
                >
                  {filteredConnections.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.repo_full_name}
                    </SelectItem>
                  ))}
                  {filteredConnections.length === 0 ? (
                    <div className="px-3 py-6 text-center text-sm text-muted-foreground">
                      No repositories found
                    </div>
                  ) : null}
                </SelectContent>
              </Select>
            ) : null}
            <Button
              variant="outline"
              onClick={syncGitHub}
              disabled={syncing || connections.length === 0}
              className="h-9 w-full sm:w-56"
            >
              <Github className={cn('h-4 w-4', syncing && 'animate-pulse')} />
              {syncing ? 'Syncing…' : 'Sync GitHub'}
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-md border bg-background px-3 py-2">
              <div className="text-xs text-muted-foreground">Total</div>
              <div className="text-sm font-semibold">{ticketStats.total}</div>
            </div>
            <div className="rounded-md border bg-background px-3 py-2">
              <div className="text-xs text-muted-foreground">Visible</div>
              <div className="text-sm font-semibold">{ticketStats.visible}</div>
            </div>
            <div className="rounded-md border bg-background px-3 py-2">
              <div className="text-xs text-muted-foreground">Repo-bound</div>
              <div className="text-sm font-semibold">{ticketStats.repoBound}</div>
            </div>
            <div className="rounded-md border bg-background px-3 py-2">
              <div className="text-xs text-muted-foreground">Blocked</div>
              <div className="text-sm font-semibold">{ticketStats.blocked}</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex gap-4 overflow-x-auto pb-3">
          {COLUMNS.map((col) => (
            <TicketColumnSkeleton key={col.key} label={col.label} />
          ))}
        </div>
      ) : tickets.length === 0 ? (
        <Card hoverable={false} className="rounded-lg border-dashed shadow-sm">
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border bg-muted/40">
              <Tickets className="h-5 w-5 text-muted-foreground" />
            </div>
            <div>
              <div className="text-sm font-medium">Start with a ticket</div>
              <div className="text-sm text-muted-foreground">
                No tickets yet — create one or sync a linked GitHub repo.
              </div>
            </div>
          </CardContent>
        </Card>
      ) : filteredTickets.length === 0 ? (
        <Card hoverable={false} className="rounded-lg border-dashed shadow-sm">
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <Search className="h-5 w-5 text-muted-foreground" />
            <div>
              <div className="text-sm font-medium">No matching tickets</div>
              <div className="text-sm text-muted-foreground">
                Adjust the search or status filter to widen the board.
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-3">
          {COLUMNS.map((col) => (
            <Card
              key={col.key}
              hoverable={false}
              className="flex w-80 shrink-0 flex-col rounded-lg bg-muted/25 shadow-sm"
            >
              <CardHeader className="flex-row items-center gap-2 space-y-0 border-b bg-card/95 px-3 py-2.5">
                <span className={cn('h-2 w-2 rounded-full', STATUS_TONE[col.key])} />
                <span className="text-sm font-semibold">{col.label}</span>
                <Badge variant="secondary" className="ml-auto rounded-md">
                  {grouped[col.key].length}
                </Badge>
              </CardHeader>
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
                  <div className="rounded-md border border-dashed bg-background/60 px-2 py-6 text-center text-xs text-muted-foreground">
                    —
                  </div>
                ) : null}
              </div>
            </Card>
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
