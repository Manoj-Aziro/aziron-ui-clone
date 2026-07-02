import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, ScrollText, Search } from 'lucide-react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';

import interviewApiClient from '@/lib/interviewApiClient';
import { API_ENDPOINTS } from '@/constants';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { apiErrorMessage } from './interviewErrors';
import { normalizePagedResponse } from './listControls';

const ACTION_PREFIXES = [
  { value: '', label: 'All' },
  { value: 'ats.', label: 'ats.' },
  { value: 'candidate_room.', label: 'candidate_room.' },
  { value: 'scorecard.', label: 'scorecard.' },
  { value: 'session.', label: 'session.' },
];
const LOADING_ROW_KEYS = Array.from({ length: 8 }, (_, index) => `loading-row-${index}`);
const LOADING_CELL_KEYS = Array.from({ length: 5 }, (_, index) => `loading-cell-${index}`);

function formatWhen(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function getAuditEventKey(event) {
  return (
    event.id ||
    [
      event.created_at,
      event.action,
      event.actor_user_id,
      event.resource_type,
      event.resource_id,
    ].join('-')
  );
}

function ActorBadge({ actor }) {
  if (!actor) {
    return (
      <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-700">
        system
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="border-emerald-200 bg-emerald-50 font-mono text-[11px] text-emerald-700"
      title={String(actor)}
    >
      {String(actor).slice(0, 8)}…
    </Badge>
  );
}

function MetadataCell({ metadata }) {
  const isEmpty = !metadata || Object.keys(metadata).length === 0;
  if (isEmpty) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <details className="max-w-[340px]">
      <summary className="cursor-pointer select-none text-xs font-medium text-blue-700 hover:underline">
        View metadata ({Object.keys(metadata).length})
      </summary>
      <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-2 text-xs leading-5">
        {JSON.stringify(metadata, null, 2)}
      </pre>
    </details>
  );
}

ActorBadge.propTypes = {
  actor: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
};

MetadataCell.propTypes = {
  metadata: PropTypes.object,
};

// Audit trail for Talent Assurance: every AI action, human decision and
// data-lifecycle event, scoped to the organization. (App.jsx routes
// /interview/audit here.)
function InterviewAudit() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [prefix, setPrefix] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.AUDIT);
      setEvents(normalizePagedResponse(res.data).rows);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load the audit log'));
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return events.filter((event) => {
      if (prefix && !String(event.action || '').startsWith(prefix)) return false;
      if (!query) return true;
      const haystack = [
        event.action,
        event.actor_user_id,
        event.resource_type,
        event.resource_id,
        event.metadata ? JSON.stringify(event.metadata) : '',
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [events, prefix, search]);

  const emptyMessage =
    events.length === 0
      ? 'No audit events recorded yet.'
      : 'No audit events match the current filters.';

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8 w-full max-w-[1920px] mx-auto">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-foreground flex items-center gap-2">
            <ScrollText className="h-7 w-7" /> Audit Log
          </h1>
          <p className="text-muted-foreground mt-1">
            Every AI action and human decision, org-scoped
          </p>
        </div>
        <Button variant="outline" onClick={load} disabled={loading}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Filter by action, actor, resource, metadata..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {ACTION_PREFIXES.map((option) => (
            <button
              key={option.value || 'all'}
              type="button"
              onClick={() => setPrefix(option.value)}
              className={`rounded-full border px-3 py-1 font-mono text-xs font-medium transition-colors ${
                prefix === option.value
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-input text-muted-foreground hover:bg-muted'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-lg border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Actor</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Resource</TableHead>
              <TableHead>Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading &&
              LOADING_ROW_KEYS.map((rowKey) => (
                <TableRow key={rowKey}>
                  {LOADING_CELL_KEYS.map((cellKey) => (
                    <TableCell key={cellKey}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            {!loading && filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-12 text-muted-foreground">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
            {!loading &&
              filtered.length > 0 &&
              filtered.map((event) => (
                <TableRow key={getAuditEventKey(event)} className="align-top hover:bg-muted/40">
                  <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                    {formatWhen(event.created_at)}
                  </TableCell>
                  <TableCell>
                    <ActorBadge actor={event.actor_user_id} />
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-xs font-semibold">{event.action}</span>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{event.resource_type || '—'}</div>
                    {event.resource_id && (
                      <div className="font-mono text-xs text-muted-foreground">
                        {event.resource_id}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <MetadataCell metadata={event.metadata} />
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
        {!loading && events.length > 0 && (
          <div className="border-t px-4 py-3 text-xs text-muted-foreground">
            Showing {filtered.length} of {events.length} events (server returns the latest 200,
            newest first).
          </div>
        )}
      </div>
    </section>
  );
}

export default InterviewAudit;
