import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  ExternalLink,
  GitBranch,
  Loader2,
  Send,
  Square,
  Terminal,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { pulseApi, pulseEventsUrl } from '@/services/pulseApiService';

const ACTIVE = new Set(['pending', 'queued', 'running']);

function statusTone(status) {
  if (ACTIVE.has(status)) return 'bg-blue-50 text-blue-700';
  if (status === 'failed') return 'bg-red-50 text-red-700';
  return 'bg-emerald-50 text-emerald-700';
}

function eventTime(e) {
  const raw = e.occurred_at || e.created_at;
  if (!raw) return '';
  try {
    return new Date(raw).toLocaleTimeString();
  } catch {
    return '';
  }
}

// Classify a session event into the transcript shape. Agent messages (relayed by the
// in-pod bridge as agent.*) render as assistant turns; tool/terminal events as compact
// rows; everything else as a system/lifecycle line.
function classify(e) {
  const type = e.event_type || '';
  if (type.startsWith('agent.')) {
    const name = type.slice('agent.'.length).toLowerCase();
    if (name.includes('tool') || name.includes('command') || name.includes('terminal'))
      return 'tool';
    if (name.includes('completed') || name.includes('pr')) return 'success';
    return 'assistant';
  }
  if (type.startsWith('fix.pr') || e.status === 'success') return 'success';
  if (e.status === 'error') return 'error';
  return 'system';
}

function looksLikeDiff(text) {
  return /^[+-] /m.test(text || '');
}

function Bubble({ e }) {
  const kind = classify(e);
  const message = e.message || '';
  if (kind === 'assistant' || kind === 'success') {
    return (
      <div className="flex gap-3">
        <span
          className={cn(
            'mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg',
            kind === 'success' ? 'bg-emerald-100 text-emerald-600' : 'bg-primary/10 text-primary'
          )}
        >
          <Bot className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1 rounded-xl border bg-card p-3 shadow-sm">
          {message && looksLikeDiff(message) ? (
            <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
              <code>{message}</code>
            </pre>
          ) : (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
              {message || e.title}
            </p>
          )}
          <div className="mt-1 font-mono text-[10px] text-muted-foreground">{eventTime(e)}</div>
        </div>
      </div>
    );
  }
  if (kind === 'tool') {
    return (
      <div className="ml-10 flex items-start gap-2 rounded-lg border bg-muted/40 p-2 text-xs">
        <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <span className="font-medium">{e.title}</span>
          {message ? (
            <pre className="mt-1 overflow-x-auto whitespace-pre-wrap font-mono text-[11px] text-muted-foreground">
              {message}
            </pre>
          ) : null}
        </div>
      </div>
    );
  }
  // system / error lifecycle line
  return (
    <div
      className={cn('ml-10 text-xs', kind === 'error' ? 'text-red-600' : 'text-muted-foreground')}
    >
      <span className="font-medium">{e.title}</span>
      {message ? <span> — {message}</span> : null}
    </div>
  );
}

export default function PulseAgent() {
  const { sessionId } = useParams();
  const [session, setSession] = useState(null);
  const [events, setEvents] = useState([]);
  const [fix, setFix] = useState(null);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [stopping, setStopping] = useState(false);
  const scrollRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const s = await pulseApi.session(sessionId);
      setSession(s);
      const ev = await pulseApi.sessionEvents(sessionId);
      setEvents(ev?.events || []);
      pulseApi
        .fix(sessionId)
        .then(setFix)
        .catch(() => {});
    } catch (error) {
      toast.error(error.message || 'Failed to load session');
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    load();
  }, [load]);

  // Live stream: reuse the session timeline SSE — the bridge relays agent activity here.
  useEffect(() => {
    let source;
    let cancelled = false;
    pulseEventsUrl(sessionId)
      .then((url) => {
        if (cancelled) return;
        source = new window.EventSource(url);
        source.addEventListener('timeline', (event) => {
          try {
            const payload = JSON.parse(event.data);
            setEvents(payload.events || []);
          } catch {
            /* ignore malformed frames */
          }
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      source?.close();
    };
  }, [sessionId]);

  // Poll for status/PR while active.
  useEffect(() => {
    if (!session || !ACTIVE.has(session.status)) return undefined;
    const id = window.setInterval(() => {
      pulseApi
        .session(sessionId)
        .then(setSession)
        .catch(() => {});
      pulseApi
        .fix(sessionId)
        .then(setFix)
        .catch(() => {});
    }, 5000);
    return () => window.clearInterval(id);
  }, [session, sessionId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [events]);

  const prURL = useMemo(() => fix?.pr_url || session?.pr_url || '', [fix, session]);
  const active = session ? ACTIVE.has(session.status) : false;

  const send = async () => {
    const text = input.trim();
    if (!text) return;
    setSending(true);
    try {
      await pulseApi.sendSteer(sessionId, text);
      setInput('');
      toast.success('Sent to the agent');
    } catch (error) {
      toast.error(error.message || 'Failed to send');
    } finally {
      setSending(false);
    }
  };

  const stop = async () => {
    setStopping(true);
    try {
      await pulseApi.cancelSession(sessionId);
      toast.success('Stop requested');
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to stop');
    } finally {
      setStopping(false);
    }
  };

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading agent…</div>;
  if (!session) return <div className="p-6 text-sm text-muted-foreground">Session not found.</div>;

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col p-6">
      {/* Run header */}
      <div className="flex flex-wrap items-center gap-3 border-b pb-4">
        <Button variant="outline" size="icon" asChild>
          <Link to="/pulse/tickets">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <span className="grid h-10 w-10 place-items-center rounded-lg bg-amber-100 text-amber-600">
          <Wrench className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold tracking-tight">{session.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium capitalize',
                statusTone(session.status)
              )}
            >
              {active ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {session.status}
            </span>
            {session.repo_full_name ? <span>· {session.repo_full_name}</span> : null}
            {session.branch_name ? (
              <span className="inline-flex items-center gap-1">
                · <GitBranch className="h-3.5 w-3.5" /> {session.branch_name}
              </span>
            ) : null}
          </div>
        </div>
        {active ? (
          <Button variant="outline" onClick={stop} disabled={stopping}>
            <Square className="h-4 w-4" />
            {stopping ? 'Stopping…' : 'Stop'}
          </Button>
        ) : null}
        {prURL ? (
          <Button asChild>
            <a href={prURL} target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" /> View PR
            </a>
          </Button>
        ) : null}
      </div>

      {/* Transcript */}
      <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto py-4">
        {events.length === 0 ? (
          <div className="grid h-full place-items-center text-center text-sm text-muted-foreground">
            <div>
              <Bot className="mx-auto mb-2 h-6 w-6 opacity-60" />
              {active ? 'The agent is starting…' : 'No activity recorded.'}
            </div>
          </div>
        ) : (
          events.map((e) => <Bubble key={e.id || `${e.event_type}-${e.occurred_at}`} e={e} />)
        )}
        {active ? (
          <div className="ml-10 flex items-center gap-2 text-xs text-blue-700">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Working…
          </div>
        ) : null}
      </div>

      {/* Composer */}
      <div className="border-t pt-3">
        <div className="flex items-end gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Steer the agent… (⌘/Ctrl + Enter to send)"
            rows={2}
            className="resize-none"
          />
          <Button
            onClick={send}
            disabled={sending || !input.trim()}
            className="h-auto self-stretch"
          >
            <Send className="h-4 w-4" />
            {sending ? 'Sending…' : 'Send'}
          </Button>
        </div>
      </div>
    </div>
  );
}
