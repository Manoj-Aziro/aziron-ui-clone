import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Timer, Wrench, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { LiveDot, StatusPill } from '@/components/pulse/atoms';
import PulseStageConversation from '@/components/pulse/PulseStageConversation';
import StageEventsLoader from '@/components/pulse/StageEventsLoader';
import { pulseApi } from '@/services/pulseApiService';
import { formatSecurityLocation } from '@/pages/Security/securityMetrics';
import { formatElapsedClock } from '@/pages/Security/securityTimeline';

// Fix runs used to bounce the user to /pulse/sessions/:id, losing the security context they
// started from. This drawer keeps them on the scan page: it streams the fix session's timeline
// live (same StageEventsLoader machinery as Pulse flow stages) next to the findings being fixed,
// with Pulse one click away for the full session workspace.

const ACTIVE_SESSION_STATUSES = new Set(['queued', 'pending', 'dispatched', 'running']);

const SEVERITY_DOT = {
  critical: 'bg-red-500',
  high: 'bg-orange-500',
  medium: 'bg-amber-500',
  low: 'bg-slate-400',
  info: 'bg-slate-300',
};

function sessionElapsedMs(session, active, now) {
  const start = Date.parse(session?.started_at || session?.created_at || '');
  if (Number.isNaN(start)) return null;
  const end = active
    ? now
    : Date.parse(session?.completed_at || session?.ended_at || session?.updated_at || '');
  if (Number.isNaN(end) || end < start) return active ? Math.max(0, now - start) : null;
  return end - start;
}

export default function SecurityFixDrawer({ open, sessionId, findings = [], onClose }) {
  const [events, setEvents] = useState([]);
  // Clear the previous run's feed when the drawer is reused for a new session — adjusted
  // during render (React's recommended pattern) instead of in an effect.
  const [prevSessionId, setPrevSessionId] = useState(sessionId);
  if (sessionId !== prevSessionId) {
    setPrevSessionId(sessionId);
    setEvents([]);
  }

  const sessionQuery = useQuery({
    queryKey: ['pulse', 'security', 'fix-session', sessionId],
    queryFn: () => pulseApi.session(sessionId),
    enabled: Boolean(open && sessionId),
    refetchInterval: (query) =>
      ACTIVE_SESSION_STATUSES.has(String(query.state.data?.status || '').toLowerCase())
        ? 5 * 1000
        : false,
  });
  const session = sessionQuery.data;
  const status = String(session?.status || 'queued').toLowerCase();
  const active = ACTIVE_SESSION_STATUSES.has(status);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!open || !active) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open, active]);
  const elapsedMs = sessionElapsedMs(session, active, now);

  if (!open || !sessionId) return null;

  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-2xl flex-col border-l bg-background shadow-xl">
      <StageEventsLoader
        sessionId={sessionId}
        active={active}
        onEvents={(_, merged) => setEvents(merged)}
      />

      <div className="flex items-start gap-3 border-b px-5 py-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
          <Wrench className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold leading-6">AI fix run</h2>
            <StatusPill value={status} />
            {active ? <LiveDot size="h-1.5 w-1.5" /> : null}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {active
              ? 'The agent is preparing a fix — every step streams below as it happens.'
              : 'This fix run has finished; the full step history is below.'}
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="gap-1.5">
          <Link to={`/pulse/sessions/${sessionId}`}>
            <ExternalLink className="h-3.5 w-3.5" />
            Open in Pulse
          </Link>
        </Button>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </Button>
      </div>

      {findings.length ? (
        <div className="border-b bg-muted/20 px-5 py-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            Fixing {findings.length === 1 ? 'this finding' : `${findings.length} findings`}
          </div>
          <ul className="mt-2 space-y-1.5">
            {findings.slice(0, 4).map((finding) => (
              <li key={finding.id} className="flex items-center gap-2 text-sm">
                <span
                  className={cn(
                    'h-2 w-2 shrink-0 rounded-full',
                    SEVERITY_DOT[String(finding.severity || 'info').toLowerCase()] ||
                      SEVERITY_DOT.info
                  )}
                />
                <span className="min-w-0 truncate font-medium">{finding.title}</span>
                <span className="ml-auto shrink-0 truncate text-xs text-muted-foreground">
                  {formatSecurityLocation(finding, '')}
                </span>
              </li>
            ))}
            {findings.length > 4 ? (
              <li className="text-xs text-muted-foreground">
                +{findings.length - 4} more findings in this run
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable] px-5 py-4">
        <PulseStageConversation events={events} active={active} status={status} />
      </div>

      <div className="flex items-center justify-between gap-3 border-t bg-muted/30 px-5 py-2.5 text-xs text-muted-foreground dark:bg-white/[0.035]">
        <span className="inline-flex items-center gap-1.5">
          <Timer className="h-3.5 w-3.5 text-emerald-500" />
          elapsed
          <span className="font-mono text-foreground">
            {elapsedMs != null ? formatElapsedClock(elapsedMs) : '—'}
          </span>
        </span>
        <span className="font-mono tabular-nums">{events.length} events</span>
      </div>
    </aside>
  );
}
