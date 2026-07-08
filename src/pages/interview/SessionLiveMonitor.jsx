import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Eye,
  ListChecks,
  MonitorPlay,
  ShieldAlert,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';
import { format } from 'date-fns';

import interviewApiClient from '@/lib/interviewApiClient';
import { API_ENDPOINTS } from '@/constants';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { apiErrorMessage } from './interviewErrors';

// Recruiter-side live monitor for an in-progress AI interview session. Polls the
// live-monitor endpoint (manifest on the first call, then incremental
// transcript/integrity deltas every 3s) and renders the transcript feed, the
// interview plan with done/active states, the attention meter, and the
// integrity event feed.

const POLL_INTERVAL_MS = 3000;
const EPOCH_START = '1970-01-01T00:00:00.000Z';
const TERMINAL_SESSION_STATUSES = new Set(['completed', 'cancelled']);

const humanize = (value) => String(value || '').replaceAll('_', ' ');

const formatTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : format(date, 'HH:mm:ss');
};

const questionText = (question, index) => {
  if (typeof question === 'string') return question;
  return question?.text || question?.question || question?.title || `Question ${index + 1}`;
};

const questionSection = (question, index) =>
  question?.section || question?.sec || question?.topic || `Question ${index + 1}`;

// Enforcement pauses and presence anomalies get amber treatment in the feed.
const AMBER_EVENT_TYPES =
  /enforcement|multiple_faces|face_lost|camera_off|screen_share_lost|tab_hidden/;

const isAmberEvent = (item) => {
  if (item?.kind === 'enforcement') return true;
  const markers = [item?.analysis?.type, ...(Array.isArray(item?.flags) ? item.flags : [])]
    .filter(Boolean)
    .map(String);
  return markers.some((marker) => AMBER_EVENT_TYPES.test(marker));
};

const eventLabel = (item) => {
  const type =
    item?.analysis?.type || (Array.isArray(item?.flags) ? item.flags[0] : '') || item?.kind;
  return humanize(type) || 'integrity event';
};

const isTerminalSessionStatus = (status) => TERMINAL_SESSION_STATUSES.has(status);

const getAttentionTone = (attentionPct) => {
  if (attentionPct >= 80) return 'bg-emerald-500';
  if (attentionPct >= 60) return 'bg-amber-500';
  return 'bg-red-500';
};

const getQuestionState = (index, questionIndex) => {
  if (index < questionIndex) return 'done';
  if (index === questionIndex) return 'active';
  return 'upcoming';
};

const getPlanItemClass = (state) => {
  if (state === 'active') return 'border-indigo-500 bg-indigo-50/60';
  return 'border-transparent';
};

const getQuestionMarkerClass = (state) => {
  if (state === 'done') return 'border-emerald-300 bg-emerald-100 text-emerald-700';
  if (state === 'active') return 'animate-pulse border-indigo-400 bg-indigo-100 text-indigo-700';
  return 'border-muted-foreground/30 text-muted-foreground';
};

const getQuestionTextClass = (state) => {
  if (state === 'active') return 'font-medium text-foreground';
  return 'text-muted-foreground';
};

const getTranscriptKey = (segment) =>
  segment?.id ||
  segment?.created_at ||
  `${segment?.speaker_role || 'speaker'}-${segment?.speaker_name || ''}-${segment?.text || ''}`;

const getQuestionKey = (question) => {
  if (typeof question === 'string') return question;
  return (
    question?.id ||
    question?.key ||
    question?.text ||
    question?.question ||
    question?.title ||
    JSON.stringify(question)
  );
};

const getIntegrityKey = (item) =>
  item?.id ||
  item?.created_at ||
  `${item?.kind || 'event'}-${eventLabel(item)}-${item?.analysis?.detail || ''}`;

const applyLiveMonitorData = (
  data,
  { setManifest, setSession, setProgress, setTranscript, setIntegrity }
) => {
  if (data.manifest) setManifest(data.manifest);
  if (data.session) setSession(data.session);
  if (data.progress) setProgress(data.progress);
  if (Array.isArray(data.transcript) && data.transcript.length) {
    setTranscript((prev) => [...prev, ...data.transcript]);
  }
  if (Array.isArray(data.integrity) && data.integrity.length) {
    setIntegrity((prev) => [...data.integrity.slice().reverse(), ...prev]);
  }
};

function LiveBadge({ session, live }) {
  if (live) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
        <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
        LIVE
      </span>
    );
  }
  if (session?.status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-800">
        <CheckCircle2 className="h-3.5 w-3.5" />
        <span>Completed</span>
      </span>
    );
  }
  if (session?.status === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700">
        <XCircle className="h-3.5 w-3.5" />
        <span>Cancelled</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
      Waiting for candidate
    </span>
  );
}

LiveBadge.propTypes = {
  session: PropTypes.shape({
    status: PropTypes.string,
  }),
  live: PropTypes.bool.isRequired,
};

function TranscriptBubble({ segment }) {
  const isInterviewer = segment.speaker_role === 'interviewer';
  return (
    <div className="flex gap-3">
      <span
        className={`mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-lg ${
          isInterviewer ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'
        }`}
      >
        {isInterviewer ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
      </span>
      <div className="min-w-0">
        <div className="flex items-baseline gap-2">
          <span className="text-xs font-semibold">
            {segment.speaker_name || (isInterviewer ? 'AI Interviewer' : 'Candidate')}
          </span>
          <span className="font-mono text-[10px] text-muted-foreground">
            {formatTime(segment.created_at)}
          </span>
        </div>
        <p className="mt-0.5 rounded-lg bg-muted/60 px-3 py-2 text-sm leading-relaxed">
          {segment.text}
        </p>
      </div>
    </div>
  );
}

TranscriptBubble.propTypes = {
  segment: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    speaker_role: PropTypes.string,
    speaker_name: PropTypes.string,
    created_at: PropTypes.string,
    text: PropTypes.string,
  }).isRequired,
};

function MonitorSkeleton() {
  return (
    <section className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6 lg:px-8">
      <Skeleton className="h-10 w-1/2" />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Skeleton className="h-[420px] w-full" />
        <div className="space-y-6">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    </section>
  );
}

function SessionLiveMonitor() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [session, setSession] = useState(null);
  const [progress, setProgress] = useState(null);
  const [manifest, setManifest] = useState(null);
  const [transcript, setTranscript] = useState([]);
  const [integrity, setIntegrity] = useState([]);
  const transcriptEndRef = useRef(null);

  // Poll loop: first call asks for the manifest from the epoch start, then every
  // 3s with since=<last response.now>, appending new transcript/integrity items.
  // When the session reaches a terminal status we poll once more, then stop.
  useEffect(() => {
    let cancelled = false;
    let timer = null;
    let since = EPOCH_START;
    let first = true;
    let finalPollDone = false;

    setLoading(true);
    setLoadError('');
    setSession(null);
    setProgress(null);
    setManifest(null);
    setTranscript([]);
    setIntegrity([]);

    const poll = async () => {
      try {
        const params = { since };
        if (first) params.include = 'manifest';
        const res = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.SESSION_LIVE_MONITOR(id), {
          params,
        });
        if (cancelled) return;
        const data = res.data || {};
        applyLiveMonitorData(data, {
          setManifest,
          setSession,
          setProgress,
          setTranscript,
          setIntegrity,
        });
        since = data.now || new Date().toISOString();
        first = false;
        setLoading(false);

        const status = data.session?.status;
        if (isTerminalSessionStatus(status)) {
          if (finalPollDone) return;
          finalPollDone = true;
        }
      } catch (error) {
        if (cancelled) return;
        if (first) {
          setLoading(false);
          setLoadError(apiErrorMessage(error, 'Failed to load the live monitor'));
          toast.error(apiErrorMessage(error, 'Failed to load the live monitor'));
          return;
        }
        // Transient poll failures: keep polling silently.
      }
      timer = globalThis.window.setTimeout(poll, POLL_INTERVAL_MS);
    };

    poll();
    return () => {
      cancelled = true;
      if (timer) globalThis.window.clearTimeout(timer);
    };
  }, [id, retryKey]);

  // Autoscroll the transcript feed as segments arrive.
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ block: 'end' });
  }, [transcript]);

  if (loading) return <MonitorSkeleton />;

  if (loadError) {
    return (
      <section className="mx-auto flex w-full max-w-[1920px] flex-col items-center gap-3 px-4 py-24 text-center lg:px-8">
        <AlertTriangle className="h-8 w-8 text-amber-500" />
        <p className="text-muted-foreground">{loadError}</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setRetryKey((key) => key + 1)}>
            Retry
          </Button>
          <Button variant="ghost" onClick={() => navigate(`/interview/sessions/${id}`)}>
            Open session
          </Button>
        </div>
      </section>
    );
  }

  const candidateName =
    manifest?.candidate?.name || manifest?.candidate_name || session?.candidate_name || 'Candidate';
  const requisitionTitle =
    manifest?.requisition?.title || manifest?.requisition_title || session?.requisition_title || '';
  const questions = Array.isArray(manifest?.questions) ? manifest.questions : [];
  const questionCount = manifest?.question_count || questions.length || 0;
  const questionIndex = progress?.question_index ?? 0;
  const attention = progress?.attention || null;
  const attentionPct = Math.round(attention?.attention_pct ?? 0);
  const attentionTone = getAttentionTone(attentionPct);
  const terminal = session?.status === 'completed' || session?.status === 'cancelled';

  return (
    <section className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-semibold text-foreground">
            <MonitorPlay className="h-7 w-7" /> Live Interview Monitor
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-muted-foreground">
            <span className="font-medium text-foreground">{candidateName}</span>
            {requisitionTitle && <span>· {requisitionTitle}</span>}
            {session?.interview_type && (
              <span className="inline-flex items-center rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-800">
                {humanize(session.interview_type)}
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <LiveBadge session={session} live={Boolean(progress?.live) && !terminal} />
          {questionCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground">
              <ListChecks className="h-3.5 w-3.5" />
              Question {Math.min(questionIndex + 1, questionCount)} of {questionCount}
            </span>
          )}
          <Button variant="outline" onClick={() => navigate(`/interview/sessions/${id}`)}>
            Open session <ArrowUpRight className="ml-1 h-4 w-4" />
          </Button>
        </div>
      </header>

      {terminal && (
        <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          <AlertTriangle className="h-4 w-4" />
          This session is {session.status} — live monitoring has ended. The feed below shows what
          was captured.
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        {/* Transcript feed */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Live transcript</CardTitle>
          </CardHeader>
          <CardContent>
            {transcript.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No transcript yet — waiting for the first exchange.
              </p>
            ) : (
              <div className="max-h-[600px] space-y-4 overflow-y-auto pr-1">
                {transcript.map((segment) => (
                  <TranscriptBubble key={getTranscriptKey(segment)} segment={segment} />
                ))}
                <div ref={transcriptEndRef} />
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          {/* Interview plan */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <ListChecks className="h-4 w-4" /> Interview plan
              </CardTitle>
            </CardHeader>
            <CardContent className="px-0 pb-2">
              {questions.length === 0 ? (
                <p className="px-6 pb-4 text-sm text-muted-foreground">
                  No manifest available for this session.
                </p>
              ) : (
                <ol>
                  {questions.map((question, index) => {
                    const state = getQuestionState(index, questionIndex);
                    return (
                      <li
                        key={getQuestionKey(question)}
                        data-state={state}
                        className={`flex gap-3 border-l-2 px-5 py-2.5 ${getPlanItemClass(state)}`}
                      >
                        <span
                          className={`mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full border text-[10px] font-bold ${getQuestionMarkerClass(state)}`}
                        >
                          {state === 'done' ? <CheckCircle2 className="h-3 w-3" /> : index + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                            {questionSection(question, index)}
                          </div>
                          <p className={`text-xs leading-5 ${getQuestionTextClass(state)}`}>
                            {questionText(question, index)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardContent>
          </Card>

          {/* Attention */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Eye className="h-4 w-4" /> Attention
              </CardTitle>
            </CardHeader>
            <CardContent>
              {attention ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${attentionTone}`}
                        style={{ width: `${Math.min(100, Math.max(0, attentionPct))}%` }}
                      />
                    </div>
                    <span className="font-mono text-sm font-bold">{attentionPct}%</span>
                  </div>
                  <div className="flex gap-4 font-mono text-[11px] text-muted-foreground">
                    <span>{attention.glances ?? 0} off-screen glances</span>
                    <span>{attention.pauses ?? 0} pauses</span>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No attention telemetry yet.</p>
              )}
            </CardContent>
          </Card>

          {/* Integrity feed */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4" /> Integrity events
              </CardTitle>
            </CardHeader>
            <CardContent>
              {integrity.length === 0 ? (
                <p className="text-sm text-muted-foreground">No integrity events — all clear.</p>
              ) : (
                <div className="max-h-[320px] space-y-3 overflow-y-auto pr-1">
                  {integrity.map((item) => {
                    const amber = isAmberEvent(item);
                    return (
                      <div key={getIntegrityKey(item)} className="flex gap-3">
                        <span
                          className={`mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-lg ${
                            amber ? 'bg-amber-100 text-amber-700' : 'bg-indigo-100 text-indigo-700'
                          }`}
                        >
                          {amber ? (
                            <ShieldAlert className="h-3.5 w-3.5" />
                          ) : (
                            <ShieldCheck className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2">
                            <span
                              className={`text-xs font-semibold ${amber ? 'text-amber-700' : ''}`}
                            >
                              {eventLabel(item)}
                            </span>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {formatTime(item.created_at)}
                            </span>
                          </div>
                          {item?.analysis?.detail && (
                            <p className="text-xs leading-5 text-muted-foreground">
                              {item.analysis.detail}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}

export default SessionLiveMonitor;
