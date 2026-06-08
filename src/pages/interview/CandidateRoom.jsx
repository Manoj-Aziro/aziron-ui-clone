import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Loader2,
  Mic,
  Monitor,
  ShieldCheck,
  Video,
} from 'lucide-react';

import { useLiveVoice } from '@/hooks/use-live-voice';
import { createCandidateRoomClient } from '@/services/candidateRoomService';

const FRAME_INTERVAL_MS = 15000;

// A 1:1 candidate ⇄ AI interview room reached via a signed, no-login link. It
// reuses the existing OpenAI Realtime voice engine (useLiveVoice) for STT/TTS,
// enforces webcam + full-screen sharing, samples frames to a GPT-4o proctor, and
// streams the transcript into the existing scorecard pipeline.
export default function CandidateRoom() {
  const { sessionId } = useParams();
  const [search] = useSearchParams();
  const token = search.get('t') || '';

  const client = useMemo(() => createCandidateRoomClient(sessionId, token), [sessionId, token]);

  const [phase, setPhase] = useState('loading'); // loading|consent|permissions|interviewing|completed|error
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [botLine, setBotLine] = useState('');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [lastAnswer, setLastAnswer] = useState('');
  const [pendingComplete, setPendingComplete] = useState(false);
  const [proctorFlags, setProctorFlags] = useState([]);
  const [camReady, setCamReady] = useState(false);
  const [screenReady, setScreenReady] = useState(false);
  const [granting, setGranting] = useState(false);

  const historyRef = useRef([]);
  const askedRef = useRef(0);
  const startedRef = useRef(false);
  const advancingRef = useRef(false);
  const webcamVideoRef = useRef(null);
  const screenVideoRef = useRef(null);
  const webcamStreamRef = useRef(null);
  const screenStreamRef = useRef(null);

  const stopMedia = useCallback(() => {
    [webcamStreamRef, screenStreamRef].forEach((ref) => {
      if (ref.current) {
        try {
          ref.current.getTracks().forEach((track) => track.stop());
        } catch {
          /* ignore */
        }
        ref.current = null;
      }
    });
  }, []);

  // Produce the next bot line from the manifest-driven conductor and speak it.
  const advance = useCallback(
    async ({ utterance }) => {
      if (advancingRef.current) return;
      advancingRef.current = true;
      try {
        const res = await client.turn({
          utterance: utterance || '',
          history: historyRef.current,
          questionIndex: askedRef.current,
        });
        const line = (res?.bot_line || '').trim();
        if (line) {
          historyRef.current = [...historyRef.current, { role: 'assistant', text: line }];
          setBotLine(line);
          client.appendTranscript({ speakerRole: 'interviewer', text: line }).catch(() => {});
        }
        if (typeof res?.next_question_index === 'number') {
          askedRef.current = res.next_question_index;
          setQuestionIndex(res.next_question_index);
        }
        if (res?.done) setPendingComplete(true);
      } catch (err) {
        setError(err?.message || 'The interview service is temporarily unavailable.');
      } finally {
        advancingRef.current = false;
      }
    },
    [client]
  );

  const handleUserTranscript = useCallback(
    (text) => {
      const trimmed = (text || '').trim();
      if (!trimmed) return;
      historyRef.current = [...historyRef.current, { role: 'candidate', text: trimmed }];
      setLastAnswer(trimmed);
      client.appendTranscript({ speakerRole: 'candidate', text: trimmed }).catch(() => {});
      advance({ utterance: trimmed });
    },
    [client, advance]
  );

  const voice = useLiveVoice({
    conversationKind: 'agent',
    voiceSummarySource: botLine,
    onUserTranscript: handleUserTranscript,
    sessionEndpointOverride: client.voiceSessionPath,
    synthesizeEndpointOverride: client.voiceSynthesizePath,
    fetchImpl: client.fetchImpl,
  });

  // Bootstrap the room from the signed token.
  useEffect(() => {
    if (!token || !sessionId) {
      setError('This interview link is missing its access token.');
      setPhase('error');
      return undefined;
    }
    let cancelled = false;
    client
      .bootstrap()
      .then((data) => {
        if (cancelled) return;
        setInfo(data);
        setPhase(data?.consent_status === 'granted' ? 'permissions' : 'consent');
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.message || 'This interview link is invalid or has expired.');
        setPhase('error');
      });
    return () => {
      cancelled = true;
    };
  }, [client, token, sessionId]);

  // Keep the <video> previews attached to their streams across phase changes.
  useEffect(() => {
    if (webcamVideoRef.current && webcamStreamRef.current) {
      webcamVideoRef.current.srcObject = webcamStreamRef.current;
    }
    if (screenVideoRef.current && screenStreamRef.current) {
      screenVideoRef.current.srcObject = screenStreamRef.current;
    }
  }, [phase, camReady, screenReady]);

  // Kick off the opening question once the realtime voice session is live.
  useEffect(() => {
    if (phase === 'interviewing' && voice.isActive && !startedRef.current) {
      startedRef.current = true;
      advance({ utterance: '' });
    }
  }, [phase, voice.isActive, advance]);

  // Finalize once the closing line has been spoken.
  useEffect(() => {
    if (!pendingComplete || voice.isSpeaking) return undefined;
    const timer = window.setTimeout(async () => {
      try {
        await client.complete();
      } catch {
        /* best effort */
      }
      try {
        voice.deactivate();
      } catch {
        /* ignore */
      }
      stopMedia();
      setPhase('completed');
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [pendingComplete, voice.isSpeaking, voice, client, stopMedia]);

  // Periodic webcam + screen frame sampling for GPT-4o proctoring.
  useEffect(() => {
    if (phase !== 'interviewing') return undefined;
    let inFlight = false;
    const captureFrame = async (videoEl, kind) => {
      if (!videoEl) return;
      const width = videoEl.videoWidth;
      const height = videoEl.videoHeight;
      if (!width || !height) return;
      const scale = Math.min(1, 640 / width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL('image/jpeg', 0.6);
      try {
        const res = await client.proctorFrame({ kind, image });
        if (Array.isArray(res?.flags) && res.flags.length) {
          setProctorFlags((prev) =>
            Array.from(new Set([...prev, ...res.flags.map(String)])).slice(-8)
          );
        }
      } catch {
        /* proctoring is best-effort */
      }
    };
    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      await captureFrame(webcamVideoRef.current, 'webcam');
      await captureFrame(screenVideoRef.current, 'screen');
      inFlight = false;
    };
    const interval = window.setInterval(tick, FRAME_INTERVAL_MS);
    const warmup = window.setTimeout(tick, 4000);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(warmup);
    };
  }, [phase, client]);

  // Cleanup on unmount.
  useEffect(
    () => () => {
      stopMedia();
      try {
        voice.deactivate();
      } catch {
        /* ignore */
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const acceptConsent = async () => {
    setError('');
    try {
      await client.consent(true, 'candidate accepted in interview room');
      setPhase('permissions');
    } catch (err) {
      setError(err?.message || 'Could not record your consent. Please try again.');
    }
  };

  const grantMedia = async () => {
    setGranting(true);
    setError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia || !navigator.mediaDevices?.getDisplayMedia) {
        throw new Error(
          'Your browser does not support screen sharing. Please use desktop Google Chrome or Microsoft Edge.'
        );
      }
      const cam = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 },
        audio: false,
      });
      webcamStreamRef.current = cam;
      setCamReady(true);
      if (webcamVideoRef.current) webcamVideoRef.current.srcObject = cam;

      const screen = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'monitor' },
        audio: false,
      });
      const surface = screen.getVideoTracks()[0]?.getSettings?.().displaySurface;
      if (surface && surface !== 'monitor') {
        screen.getTracks().forEach((track) => track.stop());
        throw new Error(
          'Please share your ENTIRE SCREEN (not a single window or tab), then try again.'
        );
      }
      screenStreamRef.current = screen;
      setScreenReady(true);
      if (screenVideoRef.current) screenVideoRef.current.srcObject = screen;
      screen.getVideoTracks()[0]?.addEventListener('ended', () => setScreenReady(false));
    } catch (err) {
      setError(
        err?.message || 'Camera and full-screen sharing are required to start the interview.'
      );
    } finally {
      setGranting(false);
    }
  };

  const startInterview = async () => {
    setError('');
    setPhase('interviewing');
    try {
      await voice.activate();
    } catch {
      /* activate sets its own error state */
    }
  };

  const questionCount = info?.question_count || 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 px-4 py-8">
        <header className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold">Aziron AI Prescreening Interview</h1>
            <p className="text-sm text-slate-400">
              {info?.requisition_title ? `${info.requisition_title}` : 'Talent Assurance'}
              {info?.candidate_name ? ` · ${info.candidate_name}` : ''}
            </p>
          </div>
        </header>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {phase === 'loading' && (
          <div className="flex flex-1 items-center justify-center text-slate-400">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Preparing your interview…
          </div>
        )}

        {phase === 'error' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-slate-400">
            <AlertTriangle className="h-8 w-8 text-amber-400" />
            <p>{error || 'This interview link cannot be opened.'}</p>
            <p className="text-xs">Please contact the recruiter who sent your invitation.</p>
          </div>
        )}

        {phase === 'consent' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
            <div className="mb-3 flex items-center gap-2 text-indigo-300">
              <ShieldCheck className="h-5 w-5" />
              <h2 className="text-base font-semibold">Consent to an AI-conducted interview</h2>
            </div>
            <ul className="mb-5 list-disc space-y-2 pl-5 text-sm text-slate-300">
              <li>
                This prescreening interview is conducted by an AI interviewer and is recorded as a
                text transcript.
              </li>
              <li>
                You will be asked to share your <strong>webcam</strong> and your{' '}
                <strong>entire screen</strong> for the duration of the interview.
              </li>
              <li>
                Webcam and screen frames are analysed for interview integrity. Raw video is not
                stored — only a text transcript and integrity notes.
              </li>
              <li>Your responses are reviewed by a human before any hiring decision is made.</li>
            </ul>
            <button
              type="button"
              onClick={acceptConsent}
              className="rounded-lg bg-indigo-500 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-400"
            >
              I consent — continue
            </button>
          </div>
        )}

        {(phase === 'permissions' || phase === 'interviewing') && (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-200">
                <Video className="h-4 w-4" /> Webcam{' '}
                {camReady && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
              </div>
              <video
                ref={webcamVideoRef}
                autoPlay
                playsInline
                muted
                className="aspect-video w-full rounded-lg bg-black object-cover"
              />
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-200">
                <Monitor className="h-4 w-4" /> Screen{' '}
                {screenReady && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
              </div>
              <video
                ref={screenVideoRef}
                autoPlay
                playsInline
                muted
                className="aspect-video w-full rounded-lg bg-black object-contain"
              />
            </div>
          </div>
        )}

        {phase === 'permissions' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
            <h2 className="mb-2 text-base font-semibold">Enable your camera and screen</h2>
            <p className="mb-4 text-sm text-slate-400">
              The interview cannot start until both your webcam and your full screen are shared.
              When prompted, choose <strong>Entire Screen</strong>.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={grantMedia}
                disabled={granting}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-700 px-4 py-2 text-sm font-medium text-white hover:bg-slate-600 disabled:opacity-50"
              >
                {granting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
                {camReady && screenReady ? 'Re-grant access' : 'Grant camera & full screen'}
              </button>
              <button
                type="button"
                onClick={startInterview}
                disabled={!camReady || !screenReady}
                className="rounded-lg bg-indigo-500 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Start interview
              </button>
            </div>
          </div>
        )}

        {phase === 'interviewing' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
            <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${voice.isSpeaking ? 'bg-indigo-400' : voice.isListening ? 'animate-pulse bg-emerald-400' : 'bg-slate-600'}`}
                />
                {voice.isSpeaking
                  ? 'Interviewer is speaking'
                  : voice.isListening
                    ? 'Listening…'
                    : 'Connecting…'}
              </span>
              {questionCount > 0 && (
                <span>
                  Question {Math.min(questionIndex, questionCount)} of {questionCount}
                </span>
              )}
            </div>
            <div className="rounded-lg bg-slate-800/60 p-4">
              <div className="text-xs uppercase tracking-wide text-indigo-300">Interviewer</div>
              <p className="mt-1 text-sm leading-6 text-slate-100">
                {botLine || 'Starting the interview…'}
              </p>
            </div>
            {lastAnswer && (
              <div className="mt-3 rounded-lg bg-slate-800/30 p-4">
                <div className="text-xs uppercase tracking-wide text-slate-400">
                  Your last answer
                </div>
                <p className="mt-1 text-sm leading-6 text-slate-300">{lastAnswer}</p>
              </div>
            )}
            {voice.error && <p className="mt-3 text-xs text-amber-300">{voice.error}</p>}
            {proctorFlags.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {proctorFlags.map((flag) => (
                  <span
                    key={flag}
                    className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300"
                  >
                    {flag}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {phase === 'completed' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-400" />
            <h2 className="text-lg font-semibold">Thank you — your interview is complete.</h2>
            <p className="max-w-md text-sm text-slate-400">
              Your responses have been recorded and will be reviewed by the hiring team. You may
              close this window.
            </p>
          </div>
        )}

        <footer className="mt-auto pt-4 text-center text-xs text-slate-600">
          Powered by Aziron Talent Assurance · Your camera and screen are used only for this
          interview.
        </footer>
      </div>
    </div>
  );
}
