import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, CircleAlert, GitPullRequest, LoaderCircle, ShieldCheck } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  getPulseFixStatus,
  navigateToPublishedPR,
  startPulseFix,
} from '@/services/pulseFixService';
import {
  decodePulseFixToken,
  normalizePulseFixStatus,
  publishedPulsePRURL,
  pulseFixErrorMessage,
} from '@/services/pulseFixState';

const POLL_DELAY_MS = 1500;
const REDIRECT_DELAY_MS = 1000;

const statusCopy = {
  queued: 'Your request is queued in the durable Pulse command ledger.',
  running: 'Pulse is preparing, validating, and publishing the focused fix.',
  completed: 'The fix pull request was published successfully.',
  failed: 'Pulse could not publish this fix.',
};

export default function PulseFixConfirm() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const summaryResult = useMemo(() => {
    try {
      return { summary: decodePulseFixToken(token), error: '' };
    } catch (error) {
      return { summary: null, error: error.message };
    }
  }, [token]);
  const [phase, setPhase] = useState(summaryResult.error ? 'failed' : 'ready');
  const [errorMessage, setErrorMessage] = useState(summaryResult.error);
  const [statusUrl, setStatusUrl] = useState('');
  const [commandId, setCommandId] = useState('');
  const [reused, setReused] = useState(false);
  const [prUrl, setPrUrl] = useState('');
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!statusUrl || !['queued', 'running'].includes(phase)) {
      return undefined;
    }

    let cancelled = false;
    let timerId;
    let requestFailures = 0;
    const controller = new globalThis.AbortController();

    const poll = async () => {
      try {
        const result = await getPulseFixStatus(statusUrl, controller.signal);
        if (cancelled) return;
        requestFailures = 0;
        const nextPhase = normalizePulseFixStatus(result.status);
        if (nextPhase === 'completed') {
          const publishedUrl = publishedPulsePRURL(result.pr_url);
          if (!publishedUrl) {
            setPhase('failed');
            setErrorMessage('Pulse completed without a valid published pull request URL.');
            return;
          }
          setPrUrl(publishedUrl);
          setPhase('completed');
          return;
        }
        if (nextPhase === 'failed') {
          setPhase('failed');
          setErrorMessage(pulseFixErrorMessage({ message: result.error || result.error_code }));
          return;
        }
        setPhase(nextPhase);
        timerId = window.setTimeout(poll, POLL_DELAY_MS);
      } catch (error) {
        if (cancelled || error?.code === 'ERR_CANCELED') return;
        requestFailures += 1;
        if (requestFailures < 3) {
          timerId = window.setTimeout(poll, POLL_DELAY_MS);
          return;
        }
        setPhase('failed');
        setErrorMessage(pulseFixErrorMessage(error));
      }
    };

    timerId = window.setTimeout(poll, 0);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timerId);
    };
  }, [phase, statusUrl]);

  useEffect(() => {
    if (phase !== 'completed' || !prUrl) return undefined;
    const timerId = window.setTimeout(() => navigateToPublishedPR(prUrl), REDIRECT_DELAY_MS);
    return () => window.clearTimeout(timerId);
  }, [phase, prUrl]);

  const handleConfirm = async () => {
    if (submittingRef.current || !summaryResult.summary) return;
    submittingRef.current = true;
    setErrorMessage('');
    setPhase('queued');
    try {
      const result = await startPulseFix(token);
      setCommandId(result.command_id || '');
      setReused(Boolean(result.reused));
      setStatusUrl(result.status_url || '');
      setPhase(normalizePulseFixStatus(result.status));
      if (!result.status_url) {
        throw new Error('Pulse did not return a status URL for this fix request.');
      }
    } catch (error) {
      submittingRef.current = false;
      setPhase('failed');
      setErrorMessage(pulseFixErrorMessage(error));
    }
  };

  const summary = summaryResult.summary;
  const active = phase === 'queued' || phase === 'running';

  return (
    <main className="min-h-full bg-[radial-gradient(circle_at_top,_hsl(219_58%_22%_/_0.55),_transparent_42%)] px-4 py-10 sm:py-16">
      <Card className="mx-auto max-w-2xl border-slate-700/70 bg-slate-950/85 shadow-2xl backdrop-blur">
        <CardHeader className="space-y-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300">
            <ShieldCheck aria-hidden="true" className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <CardTitle className="text-2xl text-slate-50">Confirm focused remediation</CardTitle>
            <CardDescription className="text-slate-300">
              Pulse will address only the selected review finding and will publish after validating
              the generated diff.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {summary ? (
            <dl className="grid gap-4 rounded-lg border border-slate-700/70 bg-slate-900/70 p-5 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-slate-400">Repository</dt>
                <dd className="mt-1 font-medium text-slate-100">{summary.repository}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Source pull request</dt>
                <dd className="mt-1 font-medium text-slate-100">#{summary.pullRequest}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-400">Exact finding</dt>
                <dd className="mt-1 break-all font-mono text-xs text-slate-100">
                  {summary.findingId}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Target branch</dt>
                <dd className="mt-1 break-all font-mono text-xs text-slate-100">
                  {summary.sourceHeadRef}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Reviewed source head</dt>
                <dd className="mt-1 font-mono text-xs text-slate-100">
                  {summary.sourceHeadSha.slice(0, 12)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-400">Confirmation expires</dt>
                <dd className="mt-1 text-slate-100">{summary.expiresAt.toLocaleString()}</dd>
              </div>
            </dl>
          ) : null}

          {phase !== 'ready' ? (
            <div
              aria-live="polite"
              className={`flex gap-3 rounded-lg border p-4 ${
                phase === 'failed'
                  ? 'border-red-400/30 bg-red-500/10 text-red-100'
                  : phase === 'completed'
                    ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                    : 'border-blue-400/30 bg-blue-500/10 text-blue-100'
              }`}
            >
              {active ? (
                <LoaderCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 animate-spin" />
              ) : null}
              {phase === 'failed' ? (
                <CircleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
              ) : null}
              {phase === 'completed' ? (
                <CheckCircle2 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
              ) : null}
              <div>
                <p className="font-medium">{phase === 'ready' ? '' : statusCopy[phase]}</p>
                {errorMessage ? <p className="mt-1 text-sm opacity-90">{errorMessage}</p> : null}
                {active && commandId ? (
                  <p className="mt-1 break-all text-xs opacity-70">Request {commandId}</p>
                ) : null}
                {active && reused ? (
                  <p className="mt-1 text-xs opacity-80">
                    This confirmation was already admitted; showing the existing request.
                  </p>
                ) : null}
                {phase === 'completed' ? (
                  <p className="mt-1 text-sm opacity-90">Opening the published pull request…</p>
                ) : null}
              </div>
            </div>
          ) : null}
        </CardContent>

        <CardFooter className="flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-400">
            Nothing starts until you confirm. Duplicate clicks reuse the same request.
          </p>
          {phase === 'ready' ? (
            <Button className="bg-blue-600 text-white hover:bg-blue-500" onClick={handleConfirm}>
              <GitPullRequest aria-hidden="true" className="mr-2 h-4 w-4" />
              Confirm and start fix
            </Button>
          ) : null}
          {phase === 'completed' && prUrl ? (
            <Button asChild className="bg-emerald-600 text-white hover:bg-emerald-500">
              <a href={prUrl}>Open published pull request</a>
            </Button>
          ) : null}
        </CardFooter>
      </Card>
    </main>
  );
}
