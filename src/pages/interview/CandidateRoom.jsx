import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Captions,
  CheckCircle2,
  ListChecks,
  Loader2,
  MessageSquareText,
  Mic,
  Monitor,
  MonitorX,
  ShieldCheck,
  Sparkles,
  Video,
  VideoOff,
} from 'lucide-react';

import { useCandidateLiveKit } from '@/hooks/use-candidate-livekit';
import { createCandidateRoomClient } from '@/services/candidateRoomService';

// A 1:1 candidate ⇄ AI interview room reached via a signed, no-login link. It
// reuses the existing OpenAI Realtime voice engine (useLiveVoice) for STT/TTS,
// enforces webcam + entire-screen sharing for the whole session (the interview
// pauses if either stops), samples frames to a GPT-4o proctor, runs transparent
// client-side gaze/presence tracking, and streams the transcript into the
// existing scorecard pipeline.

const WEBCAM_PROCTOR_MS = 7000; // webcam → attention meter, kept responsive
const SCREEN_PROCTOR_MS = 15000; // screen-share integrity, lower cadence
const GAZE_FLUSH_MS = 15000;
const GAZE_BATCH_SIZE = 4;
const ATTENTION_SUMMARY_MS = 30000;
const GUARD_FLAG_SECONDS = 30;

// Candidate-facing wording for proctoring flags — transparent, not punitive.
const FLAG_LABELS = {
  no_face: 'Face not clearly visible',
  multiple_faces: 'Another person detected',
  looking_away: 'Looking away from the screen',
  phone_detected: 'Phone or device visible',
  not_full_screen: 'Not sharing your full screen',
  other_app_in_focus: 'Another app is in focus',
  ai_assistant_visible: 'An AI assistant appears open',
  second_screen_or_window: 'A second screen or window is in use',
  tab_hidden: 'Switched away from the interview tab',
  page_refresh: 'Interview page was reloaded',
  camera_off: 'Camera was turned off',
  screen_share_lost: 'Screen sharing stopped',
};
const humanizeFlag = (flag) =>
  FLAG_LABELS[flag] ||
  String(flag)
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());

const AI_STATE_META = {
  connecting: { label: 'Connecting…', led: 'bg-slate-500' },
  listening: { label: 'Listening', led: 'animate-pulse bg-emerald-400' },
  thinking: { label: 'Thinking…', led: 'animate-pulse bg-cyan-400' },
  speaking: { label: 'Speaking', led: 'bg-indigo-400' },
  paused: { label: 'Paused', led: 'bg-amber-400' },
};

const GUARD_COPY = {
  camera: {
    title: 'Camera required',
    description:
      'The interview is paused. Your camera must stay on for the whole session — turn it back on to continue.',
    action: 'Turn camera back on',
  },
  screen: {
    title: 'Entire-screen share required',
    description:
      'Your screen share has stopped. The interview is paused until you share your entire screen again.',
    action: 'Re-share entire screen',
  },
};

const initialsOf = (name) =>
  String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || 'C';

const formatOffset = (seconds) => {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
};

function BrandMark({ subtitle }) {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-9 w-9 flex-none place-items-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-extrabold text-white shadow-[0_0_18px_rgba(99,102,241,0.45)]">
        A
      </div>
      <div>
        <div className="text-sm font-bold leading-tight">Aziron Talent Assurance</div>
        <div className="text-xs text-slate-400">{subtitle}</div>
      </div>
    </div>
  );
}

function NoticeBanner({ message }) {
  if (!message) return null;
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

function DeviceCheckRow({ ok, icon: Icon, label, action }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-3 text-sm font-medium">
      <span
        className={`grid h-7 w-7 flex-none place-items-center rounded-lg ${
          ok ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-800 text-slate-500'
        }`}
      >
        {ok ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
      </span>
      <span className="text-slate-200">{label}</span>
      <span className="ml-auto">{action}</span>
    </div>
  );
}

// Animated AI-interviewer "panel": pulsing orb + state LED, driven by the voice
// engine (speaking/listening) and the in-flight conductor turn (thinking).
function InterviewerOrb({ state }) {
  const meta = AI_STATE_META[state] || AI_STATE_META.connecting;
  return (
    <div className="flex flex-col items-center gap-6">
      <div className="relative h-32 w-32 sm:h-36 sm:w-36">
        <div
          className={`absolute inset-0 rounded-full border-2 ${
            state === 'thinking'
              ? 'animate-spin border-dashed border-cyan-400/50'
              : state === 'listening'
                ? 'animate-[spin_7s_linear_infinite] border-dashed border-indigo-400/40'
                : 'border-indigo-400/30'
          }`}
        />
        <div className="absolute inset-2 rounded-full border border-indigo-400/20" />
        <div
          className={`absolute inset-5 rounded-full bg-gradient-to-br from-indigo-300 via-indigo-500 to-indigo-950 shadow-[0_0_60px_rgba(99,102,241,0.5)] ${
            state === 'speaking'
              ? 'animate-[pulse_0.9s_ease-in-out_infinite]'
              : state === 'listening'
                ? 'animate-[pulse_2.6s_ease-in-out_infinite]'
                : state === 'thinking'
                  ? 'opacity-80 saturate-50'
                  : state === 'paused'
                    ? 'opacity-40 saturate-50'
                    : 'opacity-60'
          }`}
        />
      </div>
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-400">
        <span className={`h-2 w-2 rounded-full ${meta.led}`} />
        {meta.label}
      </div>
    </div>
  );
}

// Full-stage enforcement overlay shown while the camera or screen share is down.
function GuardOverlay({ guard, countdown, resuming, onResume }) {
  const copy = GUARD_COPY[guard.kind];
  const Icon = guard.kind === 'camera' ? VideoOff : MonitorX;
  return (
    <div className="absolute inset-0 z-30 grid place-items-center rounded-2xl bg-slate-950/85 backdrop-blur-md">
      <div className="max-w-md p-7 text-center">
        <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full border border-red-500/40 bg-red-500/10 text-red-400">
          <Icon className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-extrabold">{copy.title}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          {copy.description} The interview is paused until it is restored.
        </p>
        <p className="mt-3 font-mono text-xs font-bold text-amber-400">
          {countdown > 0
            ? `Auto-flagging for recruiter review in ${countdown}s`
            : 'Flagged for recruiter review — you can still resume.'}
        </p>
        <button
          type="button"
          onClick={onResume}
          disabled={resuming}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/30 hover:brightness-110 disabled:opacity-60"
        >
          {resuming && <Loader2 className="h-4 w-4 animate-spin" />}
          {copy.action}
        </button>
        <p className="mt-3 text-xs text-slate-500">
          Your interviewer is waiting — paused time is not counted against you. This pause is
          recorded in the integrity log.
        </p>
      </div>
    </div>
  );
}

function RailTabButton({ active, onClick, icon: Icon, label, count }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 border-b-2 px-3 py-3 text-xs font-semibold ${
        active
          ? 'border-indigo-500 text-slate-100'
          : 'border-transparent text-slate-500 hover:text-slate-300'
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
      {typeof count === 'number' && (
        <span className="rounded-full bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold text-indigo-300">
          {count}
        </span>
      )}
    </button>
  );
}

function TranscriptRail({ items, candidateName, endRef }) {
  if (!items.length) {
    return (
      <p className="px-4 py-6 text-center text-xs text-slate-500">
        The conversation transcript appears here as you talk.
      </p>
    );
  }
  return (
    <div className="space-y-1 py-2">
      {items.map((item, index) => (
        <div key={index} className="flex gap-3 px-4 py-2">
          <span
            className={`mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-lg text-[10px] font-bold ${
              item.role === 'interviewer'
                ? 'bg-indigo-500/20 text-indigo-300'
                : 'bg-emerald-500/15 text-emerald-400'
            }`}
          >
            {item.role === 'interviewer' ? 'AI' : initialsOf(candidateName)}
          </span>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-bold text-slate-200">
                {item.role === 'interviewer' ? 'AI Interviewer' : candidateName || 'You'}
              </span>
              <span className="font-mono text-[10px] text-slate-500">{formatOffset(item.at)}</span>
            </div>
            <p className="mt-0.5 text-[13px] leading-relaxed text-slate-300">{item.text}</p>
          </div>
        </div>
      ))}
      <div ref={endRef} />
    </div>
  );
}

// Question progress only — the candidate must never see upcoming question text.
function ProgressRail({ currentQuestion, questionCount }) {
  const pct =
    questionCount > 0 ? Math.min(100, ((currentQuestion - 1) / questionCount) * 100 + 4) : 0;
  return (
    <div>
      <div className="px-4 pb-1 pt-4">
        <div className="h-1.5 overflow-hidden rounded bg-slate-800">
          <div
            className="h-full rounded bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-700"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-2 flex justify-between font-mono text-[11px] text-slate-500">
          <span>
            {Math.min(currentQuestion, questionCount)} / {questionCount} questions
          </span>
          <span>adaptive follow-ups</span>
        </div>
      </div>
      <ol className="py-2">
        {Array.from({ length: questionCount }).map((_, i) => {
          const number = i + 1;
          const state =
            number < currentQuestion ? 'done' : number === currentQuestion ? 'active' : 'upcoming';
          return (
            <li
              key={number}
              className={`flex items-center gap-3 border-l-2 px-4 py-2.5 ${
                state === 'active' ? 'border-indigo-500 bg-indigo-500/5' : 'border-transparent'
              }`}
            >
              <span
                className={`grid h-6 w-6 flex-none place-items-center rounded-full border text-[10px] font-bold ${
                  state === 'done'
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400'
                    : state === 'active'
                      ? 'animate-pulse border-indigo-400 bg-indigo-500/20 text-indigo-300'
                      : 'border-slate-700 text-slate-500'
                }`}
              >
                {state === 'done' ? <CheckCircle2 className="h-3 w-3" /> : number}
              </span>
              <span
                className={`text-xs font-medium ${state === 'active' ? 'text-slate-100' : 'text-slate-400'}`}
              >
                Question {number}
                <span className="ml-2 text-[10px] font-normal uppercase tracking-wide text-slate-500">
                  {state === 'done' ? 'Completed' : state === 'active' ? 'In progress' : 'Up next'}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      <p className="px-4 pb-4 text-[11px] leading-relaxed text-slate-500">
        To keep the interview fair, question wording is revealed only when your interviewer asks it.
      </p>
    </div>
  );
}

function PrivacyFooter() {
  return (
    <footer className="px-4 pb-4 pt-2 text-center text-xs text-slate-600">
      Powered by Aziron Talent Assurance · Your camera and screen are used only for this interview.
    </footer>
  );
}

export default function CandidateRoom() {
  const { sessionId } = useParams();
  const [search] = useSearchParams();
  const token = search.get('t') || '';

  // Single-screen enforcement (the "N displays detected" block). Off for dev/
  // testing when the build sets VITE_TA_DISABLE_DISPLAY_CHECK=1, or per interview
  // link via ?singleScreen=0; ?singleScreen=1 forces it back on regardless.
  // Production leaves the flag unset, so multiple displays are blocked by default.
  const enforceSingleScreen = useMemo(() => {
    const override = search.get('singleScreen');
    if (override === '0') return false;
    if (override === '1') return true;
    return import.meta.env.VITE_TA_DISABLE_DISPLAY_CHECK !== '1';
  }, [search]);

  const client = useMemo(() => createCandidateRoomClient(sessionId, token), [sessionId, token]);

  // Phases: loading → consent → permissions → interviewing → completed | error.
  // consent + permissions both render the merged lobby; the only difference is
  // whether server-side consent still needs to be recorded on Join.
  const [phase, setPhase] = useState('loading');
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');

  // Devices + lobby gating.
  const [camReady, setCamReady] = useState(false);
  const [screenReady, setScreenReady] = useState(false);
  const [camOn, setCamOn] = useState(true);
  const [camGranting, setCamGranting] = useState(false);
  const [screenGranting, setScreenGranting] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [joining, setJoining] = useState(false);
  // Non-blocking notice (e.g. multiple displays detected while the single-screen
  // requirement is disabled for dev mode) — shown but does not block the join.
  const [displayNotice, setDisplayNotice] = useState('');

  // Enforcement guard (camera / screen dropped mid-interview).
  const [guard, setGuard] = useState(null); // null | { kind: 'camera' | 'screen' }
  const [guardCountdown, setGuardCountdown] = useState(GUARD_FLAG_SECONDS);
  const [resuming, setResuming] = useState(false);

  // Proctoring transparency.
  const [proctorFlags, setProctorFlags] = useState([]);
  const [attentionPct, setAttentionPct] = useState(100);
  const [presence, setPresence] = useState('on-screen');

  // Right rail.
  const [railTab, setRailTab] = useState('transcript');
  const [captionsOn, setCaptionsOn] = useState(true);

  const phaseRef = useRef('loading');
  const pausedRef = useRef(false);
  const guardFlaggedRef = useRef(false);
  const pausesRef = useRef(0);
  const sessionStartRef = useRef(0);
  const attentionRef = useRef(100);
  const glancesRef = useRef(0);
  const gazeQueueRef = useRef([]);
  const webcamVideoRef = useRef(null);
  const screenVideoRef = useRef(null);
  const webcamStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const transcriptEndRef = useRef(null);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const offsetSeconds = useCallback(
    () =>
      sessionStartRef.current
        ? Math.max(0, Math.round((Date.now() - sessionStartRef.current) / 1000))
        : 0,
    []
  );

  // Best-effort integrity reporting — never let a network error break the room.
  const sendIntegrity = useCallback(
    (kind, events, summary) => {
      client.integrityEvent({ kind, events, summary }).catch(() => {});
    },
    [client]
  );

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

  // Voice over LiveKit: the AI interview agent worker (in the same room) owns the
  // conductor. This hook joins the room, publishes the noise-suppressed mic, plays
  // the agent's audio, and surfaces Ava's state + captions + transcript from the
  // agent's data messages. The browser no longer runs the turn loop.
  const voice = useCandidateLiveKit({
    client,
    active: phase === 'interviewing',
    // Reuse the mic captured in the lobby (no second permission prompt).
    getMicTrack: () =>
      webcamStreamRef.current?.getAudioTracks?.().find((t) => t.readyState === 'live'),
    // Prior conversation so a refreshed candidate resumes mid-interview.
    initialTranscript: info?.transcript,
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
        const granted = data?.consent_status === 'granted';
        setConsentChecked(granted);
        setPhase(granted ? 'permissions' : 'consent');
        // A reload mid-interview is recorded for the recruiter (best-effort).
        if (data?.resumed) {
          client
            .integrityEvent({
              kind: 'presence',
              events: [
                {
                  type: 'page_refresh',
                  detail: 'Candidate reloaded and rejoined the interview',
                  at_offset_seconds: 0,
                },
              ],
            })
            .catch(() => {});
        }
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
  }, [phase, camReady, screenReady, camOn, guard]);

  // ------------------------- enforcement -------------------------

  const pauseInterview = useCallback(
    (kind, detail) => {
      if (pausedRef.current || phaseRef.current !== 'interviewing') return;
      pausedRef.current = true;
      pausesRef.current += 1;
      guardFlaggedRef.current = false;
      setGuard({ kind });
      setGuardCountdown(GUARD_FLAG_SECONDS);
      sendIntegrity('enforcement', [
        {
          type: kind === 'camera' ? 'camera_off' : 'screen_share_lost',
          detail,
          at_offset_seconds: offsetSeconds(),
        },
      ]);
    },
    [sendIntegrity, offsetSeconds]
  );

  // 30s countdown while the guard is up, then a one-shot auto-flag.
  useEffect(() => {
    if (!guard) return undefined;
    const interval = window.setInterval(() => setGuardCountdown((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(interval);
  }, [guard]);

  useEffect(() => {
    if (!guard || guardCountdown > 0 || guardFlaggedRef.current) return;
    guardFlaggedRef.current = true;
    sendIntegrity('enforcement', [
      {
        type: guard.kind === 'camera' ? 'camera_off_30s' : 'screen_share_lost_30s',
        detail:
          guard.kind === 'camera'
            ? 'Camera stayed off for 30 seconds — auto-flagged for recruiter review'
            : 'Screen share stayed off for 30 seconds — auto-flagged for recruiter review',
        at_offset_seconds: offsetSeconds(),
      },
    ]);
  }, [guard, guardCountdown, sendIntegrity, offsetSeconds]);

  const watchCameraTracks = useCallback(
    (stream) => {
      stream.getVideoTracks().forEach((track) => {
        track.addEventListener('ended', () => {
          if (phaseRef.current === 'interviewing') {
            setCamOn(false);
            pauseInterview('camera', 'Camera stream ended');
          } else {
            setCamReady(false);
          }
        });
        track.addEventListener('mute', () => {
          if (phaseRef.current === 'interviewing') {
            setCamOn(false);
            pauseInterview('camera', 'Camera signal interrupted');
          }
        });
      });
    },
    [pauseInterview]
  );

  const acquireCamera = useCallback(async () => {
    const existing = webcamStreamRef.current;
    if (existing && existing.getVideoTracks().some((t) => t.readyState === 'live')) {
      existing.getVideoTracks().forEach((t) => {
        t.enabled = true;
      });
      return existing;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        'Your browser does not support camera capture. Please use desktop Google Chrome or Microsoft Edge.'
      );
    }
    // Capture the mic together with the camera so the candidate grants both up
    // front in one prompt; the LiveKit voice hook then publishes this audio
    // track (a separate mid-interview getUserMedia is what triggered the macOS
    // "Permission denied by system"). Mic uses noise-suppression constraints.
    // If the mic can't be acquired (busy/denied/no device), fall back to
    // video-only so the camera still comes up — the voice hook then requests the
    // mic on its own rather than the whole camera failing.
    let cam;
    try {
      cam = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (combinedErr) {
      const videoOnly = await navigator.mediaDevices
        .getUserMedia({ video: { width: 640, height: 480 } })
        .catch(() => null);
      if (!videoOnly) throw combinedErr; // camera itself failed — surface it
      cam = videoOnly;
    }
    webcamStreamRef.current = cam;
    watchCameraTracks(cam);
    if (webcamVideoRef.current) {
      // Keep the preview muted so the candidate doesn't hear themselves.
      webcamVideoRef.current.muted = true;
      webcamVideoRef.current.srcObject = cam;
    }
    return cam;
  }, [watchCameraTracks]);

  const acquireScreen = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new Error(
        'Your browser does not support screen sharing. Please use desktop Google Chrome or Microsoft Edge.'
      );
    }
    // The candidate must use a SINGLE screen. Multiple monitors let a candidate
    // read answers off a second display the share doesn't capture. In production
    // we block until the extra display is disconnected; for dev/testing the
    // requirement is disabled, so we still surface the detection but as a
    // non-blocking notice instead of failing the share.
    if (typeof window !== 'undefined' && window.screen?.isExtended === true) {
      if (enforceSingleScreen) {
        let count = 2;
        try {
          if (typeof window.getScreenDetails === 'function') {
            const details = await window.getScreenDetails();
            count = details?.screens?.length || count;
          }
        } catch {
          /* permission denied — isExtended already tells us there are 2+ */
        }
        throw new Error(
          `${count} displays detected. This interview requires a single screen — please disconnect your other monitor(s) and try again.`
        );
      }
      setDisplayNotice(
        'Multiple displays detected — the single-screen requirement is disabled for dev mode (candidates are blocked here in production).'
      );
    } else {
      setDisplayNotice('');
    }
    const screen = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: 'monitor' },
      audio: false,
    });
    // Only reject when the browser reports a surface AND it is not the entire
    // screen — some environments (e.g. fake-device test runs) report nothing.
    const surface = screen.getVideoTracks()[0]?.getSettings?.().displaySurface;
    if (surface && surface !== 'monitor') {
      screen.getTracks().forEach((track) => track.stop());
      throw new Error(
        'Please share your ENTIRE SCREEN (not a single window or tab), then try again.'
      );
    }
    const previous = screenStreamRef.current;
    if (previous && previous !== screen) {
      try {
        previous.getTracks().forEach((track) => track.stop());
      } catch {
        /* ignore */
      }
    }
    screenStreamRef.current = screen;
    screen.getVideoTracks().forEach((track) => {
      track.addEventListener('ended', () => {
        if (phaseRef.current === 'interviewing') {
          pauseInterview('screen', 'Screen share ended');
        } else {
          setScreenReady(false);
        }
      });
    });
    if (screenVideoRef.current) screenVideoRef.current.srcObject = screen;
    return screen;
  }, [pauseInterview, enforceSingleScreen]);

  const resumeFromGuard = useCallback(async () => {
    if (!guard || resuming) return;
    setResuming(true);
    setError('');
    try {
      if (guard.kind === 'camera') {
        await acquireCamera();
        setCamOn(true);
        setCamReady(true);
      } else {
        await acquireScreen();
        setScreenReady(true);
      }
      pausedRef.current = false;
      sendIntegrity('enforcement', [
        {
          type: guard.kind === 'camera' ? 'camera_restored' : 'screen_share_restored',
          detail:
            guard.kind === 'camera'
              ? 'Camera restored by candidate'
              : 'Entire-screen share restored by candidate',
          at_offset_seconds: offsetSeconds(),
        },
      ]);
      setGuard(null);
    } catch (err) {
      setError(err?.message || 'Could not restore your devices. Please check browser permissions.');
    } finally {
      setResuming(false);
    }
  }, [guard, resuming, acquireCamera, acquireScreen, sendIntegrity, offsetSeconds]);

  const toggleCamera = useCallback(() => {
    if (phase !== 'interviewing') return;
    if (camOn) {
      try {
        webcamStreamRef.current?.getVideoTracks().forEach((t) => {
          t.enabled = false;
        });
      } catch {
        /* ignore */
      }
      setCamOn(false);
      pauseInterview('camera', 'Candidate turned the camera off');
    } else {
      resumeFromGuard();
    }
  }, [phase, camOn, pauseInterview, resumeFromGuard]);

  // ------------------- gaze / presence tracking -------------------

  const flushGazeEvents = useCallback(() => {
    if (!gazeQueueRef.current.length) return;
    const events = gazeQueueRef.current.splice(0, gazeQueueRef.current.length);
    sendIntegrity('gaze', events);
  }, [sendIntegrity]);

  // Apply a real proctor result (from the backend vision model) to the attention
  // meter and presence label. The model's per-frame attention_pct is smoothed so
  // the meter glides rather than snapping; flags drive the presence wording and
  // are queued for the recruiter monitor.
  const applyProctorResult = useCallback(
    (analysis, flags) => {
      const list = Array.isArray(flags) ? flags.map(String) : [];
      const framePct =
        typeof analysis?.attention_pct === 'number'
          ? analysis.attention_pct
          : list.includes('no_face') || list.includes('looking_away')
            ? 30
            : 100;
      // Exponential smoothing toward the model's reading.
      attentionRef.current = Math.round(0.45 * attentionRef.current + 0.55 * framePct);
      setAttentionPct(attentionRef.current);

      if (list.includes('no_face')) setPresence('face not visible');
      else if (list.includes('multiple_faces')) setPresence('multiple faces');
      else if (list.includes('looking_away')) setPresence('looking away');
      else if (list.includes('phone_detected')) setPresence('device detected');
      else setPresence('on-screen');

      if (list.length) {
        glancesRef.current += 1;
        gazeQueueRef.current.push({
          type: list[0],
          detail: analysis?.summary || '',
          at_offset_seconds: offsetSeconds(),
          attention_pct: attentionRef.current,
        });
        if (gazeQueueRef.current.length >= GAZE_BATCH_SIZE) flushGazeEvents();
      }
    },
    [offsetSeconds, flushGazeEvents]
  );

  // A drop in presence the backend can't see from a frame: switching tabs.
  const recordTabHidden = useCallback(() => {
    attentionRef.current = Math.max(5, attentionRef.current - 25);
    setAttentionPct(attentionRef.current);
    setPresence('tab hidden');
    glancesRef.current += 1;
    gazeQueueRef.current.push({
      type: 'tab_hidden',
      detail: 'Candidate switched away from the interview tab',
      at_offset_seconds: offsetSeconds(),
      attention_pct: attentionRef.current,
    });
    flushGazeEvents();
  }, [offsetSeconds, flushGazeEvents]);

  // Tab visibility is always tracked — switching away costs attention.
  useEffect(() => {
    if (phase !== 'interviewing') return undefined;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') recordTabHidden();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [phase, recordTabHidden]);

  // Batched gaze flush (15s) + rolling attention summary (30s).
  useEffect(() => {
    if (phase !== 'interviewing') return undefined;
    const flushInterval = window.setInterval(flushGazeEvents, GAZE_FLUSH_MS);
    const summaryInterval = window.setInterval(() => {
      const pct = Math.round(attentionRef.current);
      sendIntegrity(
        'attention',
        [{ type: 'attention_summary', attention_pct: pct, at_offset_seconds: offsetSeconds() }],
        {
          attention_pct: pct,
          glances: glancesRef.current,
          warnings: 0,
          pauses: pausesRef.current,
        }
      );
    }, ATTENTION_SUMMARY_MS);
    return () => {
      window.clearInterval(flushInterval);
      window.clearInterval(summaryInterval);
      flushGazeEvents();
    };
  }, [phase, flushGazeEvents, sendIntegrity, offsetSeconds]);

  // ------------------------- lifecycle -------------------------

  // The agent worker drives the conductor and calls /complete server-side; the
  // browser finishes once it receives the agent's "done" signal.
  useEffect(() => {
    if (!voice.done || phase !== 'interviewing') return undefined;
    const timer = window.setTimeout(() => {
      try {
        voice.deactivate();
      } catch {
        /* ignore */
      }
      stopMedia();
      setPhase('completed');
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [voice.done, phase, voice, stopMedia]);

  // Periodic webcam + screen frame sampling for AI proctoring. The webcam is
  // sampled more often than the screen so the candidate's live attention meter
  // stays responsive; both feed the recruiter integrity report.
  useEffect(() => {
    if (phase !== 'interviewing') return undefined;
    let webcamBusy = false;
    let screenBusy = false;
    const captureFrame = async (videoEl, kind) => {
      if (!videoEl) return null;
      const width = videoEl.videoWidth;
      const height = videoEl.videoHeight;
      if (!width || !height) return null;
      const scale = Math.min(1, 640 / width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL('image/jpeg', 0.6);
      try {
        const res = await client.proctorFrame({ kind, image });
        if (Array.isArray(res?.flags) && res.flags.length) {
          setProctorFlags((prev) =>
            Array.from(new Set([...prev, ...res.flags.map(String)])).slice(-8)
          );
        }
        return res;
      } catch {
        return null; /* proctoring is best-effort */
      }
    };
    const webcamTick = async () => {
      if (webcamBusy || pausedRef.current) return;
      webcamBusy = true;
      const res = await captureFrame(webcamVideoRef.current, 'webcam');
      // Real attention only flows from a configured vision backend; if the model
      // is not configured the response carries no analysis and we leave the
      // meter alone rather than faking a value.
      if (res?.analysis && res.analysis.status === 'ok') {
        applyProctorResult(res.analysis, res.flags);
      }
      webcamBusy = false;
    };
    const screenTick = async () => {
      if (screenBusy || pausedRef.current) return;
      screenBusy = true;
      await captureFrame(screenVideoRef.current, 'screen');
      screenBusy = false;
    };
    const webcamInterval = window.setInterval(webcamTick, WEBCAM_PROCTOR_MS);
    const screenInterval = window.setInterval(screenTick, SCREEN_PROCTOR_MS);
    const warmup = window.setTimeout(() => {
      webcamTick();
      screenTick();
    }, 3000);
    return () => {
      window.clearInterval(webcamInterval);
      window.clearInterval(screenInterval);
      window.clearTimeout(warmup);
    };
  }, [phase, client, applyProctorResult]);

  // Autoscroll the transcript rail.
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ block: 'end' });
  }, [voice.transcript, railTab]);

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

  // ------------------------- lobby actions -------------------------

  const enableCamera = async () => {
    setCamGranting(true);
    setError('');
    try {
      await acquireCamera();
      setCamReady(true);
      setCamOn(true);
    } catch (err) {
      setError(err?.message || 'Camera access is required to start the interview.');
    } finally {
      setCamGranting(false);
    }
  };

  const shareScreen = async () => {
    setScreenGranting(true);
    setError('');
    try {
      await acquireScreen();
      setScreenReady(true);
    } catch (err) {
      setError(err?.message || 'Entire-screen sharing is required to start the interview.');
    } finally {
      setScreenGranting(false);
    }
  };

  const joinInterview = async () => {
    if (!camReady || !screenReady || !consentChecked || joining) return;
    setJoining(true);
    setError('');
    try {
      if (info?.consent_status !== 'granted') {
        await client.consent(true, 'candidate accepted in interview room');
      }
    } catch (err) {
      setError(err?.message || 'Could not record your consent. Please try again.');
      setJoining(false);
      return;
    }
    sessionStartRef.current = Date.now();
    // Entering the interviewing phase activates the LiveKit voice hook, which
    // joins the room and publishes the mic; the agent worker drives the rest.
    setPhase('interviewing');
    setJoining(false);
  };

  // ------------------------- derived view state -------------------------

  const questionCount = voice.questionCount || info?.question_count || 0;
  const currentQuestion = Math.min(Math.max(voice.questionIndex, 1), Math.max(questionCount, 1));
  const candidateName = info?.candidate_name || 'Candidate';
  const aiState = guard
    ? 'paused'
    : voice.isThinking
      ? 'thinking'
      : voice.isSpeaking
        ? 'speaking'
        : voice.isListening
          ? 'listening'
          : 'connecting';
  const captionText =
    voice.caption ||
    (voice.error
      ? 'Voice is temporarily unavailable — the interview will continue once it reconnects.'
      : 'Connecting to your interviewer…');
  const attentionTone =
    attentionPct >= 80 ? 'bg-emerald-400' : attentionPct >= 60 ? 'bg-amber-400' : 'bg-red-400';

  // ------------------------- screens -------------------------

  if (phase === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Preparing your interview…
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 bg-slate-950 px-6 text-center text-slate-400">
        <AlertTriangle className="h-8 w-8 text-amber-400" />
        <p>{error || 'This interview link cannot be opened.'}</p>
        <p className="text-xs">Please contact the recruiter who sent your invitation.</p>
      </div>
    );
  }

  if (phase === 'completed') {
    return (
      <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <div className="grid h-16 w-16 place-items-center rounded-full border border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-extrabold">
            Interview complete — thank you{info?.candidate_name ? `, ${info.candidate_name}` : ''}.
          </h2>
          <p className="max-w-md text-sm leading-6 text-slate-400">
            Your transcript and integrity report have been handed to the scorecard pipeline. The
            hiring team will review everything — a human makes every decision. You can close this
            window.
          </p>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-current" /> Transcript saved
          </span>
        </div>
        <PrivacyFooter />
      </div>
    );
  }

  if (phase === 'consent' || phase === 'permissions') {
    return (
      <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
        <div className="flex items-center justify-between px-6 pt-6">
          <BrandMark subtitle="AI Live Interview" />
        </div>
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="grid w-full max-w-4xl gap-6 lg:grid-cols-[1.15fr_1fr]">
            {/* Live camera preview */}
            <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 to-slate-950">
              <video
                ref={webcamVideoRef}
                autoPlay
                playsInline
                muted
                className={`absolute inset-0 h-full w-full -scale-x-100 object-cover ${camReady ? '' : 'hidden'}`}
              />
              {!camReady && (
                <div className="grid h-24 w-24 place-items-center rounded-full border border-slate-700 bg-slate-800 text-2xl font-bold text-slate-400">
                  {initialsOf(candidateName)}
                </div>
              )}
              <div className="absolute bottom-3 left-3 rounded-lg border border-slate-700/60 bg-slate-950/70 px-2.5 py-1 text-xs font-semibold backdrop-blur">
                {candidateName} <span className="font-normal text-slate-500">· you</span>
              </div>
              <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-semibold text-indigo-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" /> Device check
              </span>
            </div>

            {/* Checklist + consent */}
            <div className="flex flex-col gap-4">
              <div>
                <h1 className="text-xl font-extrabold leading-snug">
                  {info?.requisition_title || 'AI Prescreening Interview'}
                </h1>
                <p className="mt-2 text-sm leading-6 text-slate-400">
                  Your interviewer today is an AI interview agent.
                  {questionCount > 0 && (
                    <> The session covers {questionCount} questions with adaptive follow-ups.</>
                  )}{' '}
                  A human reviews everything before any decision.
                </p>
              </div>

              {error && <NoticeBanner message={error} />}
              {displayNotice && <NoticeBanner message={displayNotice} />}

              <div className="flex flex-col gap-2.5">
                <DeviceCheckRow
                  ok={camReady}
                  icon={Video}
                  label="Camera"
                  action={
                    camReady ? (
                      <span className="text-xs font-semibold text-emerald-400">On</span>
                    ) : (
                      <button
                        type="button"
                        onClick={enableCamera}
                        disabled={camGranting}
                        className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 disabled:opacity-50"
                      >
                        {camGranting ? 'Requesting…' : 'Enable'}
                      </button>
                    )
                  }
                />
                <DeviceCheckRow
                  ok={screenReady}
                  icon={Monitor}
                  label="Entire-screen share"
                  action={
                    screenReady ? (
                      <span className="text-xs font-semibold text-emerald-400">Sharing</span>
                    ) : (
                      <button
                        type="button"
                        onClick={shareScreen}
                        disabled={screenGranting}
                        className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 disabled:opacity-50"
                      >
                        {screenGranting ? 'Requesting…' : 'Share'}
                      </button>
                    )
                  }
                />
                <DeviceCheckRow
                  ok
                  icon={Mic}
                  label="Microphone"
                  action={<span className="text-xs text-slate-500">Connects when you join</span>}
                />
              </div>

              <label className="flex items-start gap-3 text-xs leading-5 text-slate-400">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-indigo-500"
                />
                <span>
                  I consent to an AI-conducted interview recorded as a text transcript. My{' '}
                  <strong className="text-slate-300">webcam</strong> and{' '}
                  <strong className="text-slate-300">entire screen</strong> are analysed for
                  interview integrity only — raw video is never stored, just a transcript and
                  integrity notes. My responses are reviewed by a human before any hiring decision.
                </span>
              </label>

              <button
                type="button"
                onClick={joinInterview}
                disabled={!camReady || !screenReady || !consentChecked || joining}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-500/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {joining ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Join interview
              </button>

              <p className="flex items-start gap-2 text-[11px] leading-5 text-slate-500">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 flex-none" />
                <span>
                  Camera and entire-screen sharing are{' '}
                  <strong className="text-slate-400">mandatory</strong> and monitored for the whole
                  interview — the session pauses automatically if either stops. Gaze &amp; presence
                  tracking is active and visible to you at all times.
                </span>
              </p>
            </div>
          </div>
        </div>
        <PrivacyFooter />
      </div>
    );
  }

  // ------------------------- interviewing stage -------------------------

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* Topbar */}
      <header className="flex flex-none items-center gap-4 border-b border-slate-800 bg-slate-950/80 px-4 py-2.5 backdrop-blur">
        <BrandMark
          subtitle={`${info?.requisition_title || 'AI Interview'}${info?.candidate_name ? ` · ${info.candidate_name}` : ''}`}
        />
        {questionCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3 py-1 text-xs font-semibold text-indigo-300">
            <ListChecks className="h-3.5 w-3.5" />
            Question {currentQuestion} of {questionCount}
          </span>
        )}
        <span className="ml-auto hidden items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-400 sm:inline-flex">
          <span className="h-1.5 w-1.5 rounded-full bg-current" /> Transcript live
        </span>
      </header>

      <main className="flex min-h-0 flex-1">
        {/* Stage */}
        <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">
          {error && <NoticeBanner message={error} />}
          {voice.error && <NoticeBanner message={voice.error} />}

          <div className="relative grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
            {/* AI interviewer panel */}
            <div
              className={`relative flex items-center justify-center overflow-hidden rounded-2xl border bg-gradient-to-br from-slate-900 to-slate-950 ${
                aiState === 'speaking'
                  ? 'border-indigo-400/50 shadow-[0_0_40px_rgba(99,102,241,0.15)]'
                  : 'border-slate-800'
              }`}
            >
              <InterviewerOrb state={aiState} />
              <div className="absolute bottom-3 left-3 rounded-lg border border-slate-700/60 bg-slate-950/70 px-2.5 py-1 text-xs font-semibold backdrop-blur">
                AI Interviewer <span className="font-normal text-slate-500">· agent</span>
              </div>
            </div>

            {/* Candidate tile */}
            <div
              className={`relative flex items-center justify-center overflow-hidden rounded-2xl border bg-gradient-to-br from-slate-900 to-slate-950 ${
                voice.isListening ? 'border-emerald-400/40' : 'border-slate-800'
              }`}
            >
              <video
                ref={webcamVideoRef}
                autoPlay
                playsInline
                muted
                className={`absolute inset-0 h-full w-full -scale-x-100 object-cover ${camOn ? '' : 'hidden'}`}
              />
              {!camOn && (
                <div className="grid h-24 w-24 place-items-center rounded-full border border-slate-700 bg-slate-800 text-2xl font-bold text-slate-400">
                  {initialsOf(candidateName)}
                </div>
              )}

              {/* Gaze / attention transparency pill — always visible to the candidate */}
              <div className="absolute left-3 top-3 z-10 inline-flex items-center gap-2 rounded-full border border-slate-700/60 bg-slate-950/70 px-2.5 py-1 text-[11px] font-bold backdrop-blur">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    presence === 'on-screen' ? attentionTone : 'animate-pulse bg-amber-400'
                  }`}
                />
                Attention {attentionPct}%
                <span className="font-semibold text-slate-400">· {presence}</span>
              </div>

              <div className="absolute right-3 top-3 z-10 flex max-w-[55%] flex-col items-end gap-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold backdrop-blur ${
                    proctorFlags.length
                      ? 'border-amber-400/40 bg-amber-500/15 text-amber-300'
                      : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                  }`}
                >
                  <ShieldCheck className="h-3 w-3" />
                  {proctorFlags.length
                    ? `${proctorFlags.length} integrity note${proctorFlags.length > 1 ? 's' : ''}`
                    : 'Proctor: clear'}
                </span>
                {/* The actual notes, shown to the candidate for transparency. */}
                {proctorFlags.slice(-3).map((flag) => (
                  <span
                    key={flag}
                    title={humanizeFlag(flag)}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-200/90 backdrop-blur"
                  >
                    {humanizeFlag(flag)}
                  </span>
                ))}
              </div>

              <div className="absolute bottom-3 left-3 z-10 rounded-lg border border-slate-700/60 bg-slate-950/70 px-2.5 py-1 text-xs font-semibold backdrop-blur">
                {candidateName} <span className="font-normal text-slate-500">· candidate</span>
              </div>

              {/* Entire-screen share PiP */}
              <div className="absolute bottom-3 right-3 z-10 aspect-video w-44 overflow-hidden rounded-lg border border-slate-700 bg-black shadow-xl sm:w-52">
                <video
                  ref={screenVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="absolute inset-0 h-full w-full object-contain"
                />
                <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                  <Monitor className="h-2.5 w-2.5" /> Entire screen
                </span>
              </div>
            </div>

            {/* Enforcement guard overlay */}
            {guard && (
              <GuardOverlay
                guard={guard}
                countdown={guardCountdown}
                resuming={resuming}
                onResume={resumeFromGuard}
              />
            )}
          </div>

          {/* Captions */}
          {captionsOn && (
            <div className="flex min-h-[60px] flex-none items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-3 backdrop-blur">
              <span className="flex flex-none items-center gap-1.5 pt-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                <span className="h-1.5 w-1.5 rounded-full bg-current" /> AI Interviewer
              </span>
              <p className="text-sm leading-6 text-slate-100">{captionText}</p>
            </div>
          )}

          {/* Controls */}
          <div className="flex flex-none items-center justify-center gap-2.5 pb-1">
            <button
              type="button"
              aria-label={camOn ? 'Turn camera off' : 'Turn camera on'}
              title={camOn ? 'Turn camera off' : 'Turn camera on'}
              onClick={toggleCamera}
              className={`grid h-11 w-11 place-items-center rounded-xl border transition ${
                camOn
                  ? 'border-slate-700 bg-slate-900 hover:bg-slate-800'
                  : 'border-red-500/40 bg-red-500/15 text-red-400'
              }`}
            >
              {camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
            </button>
            <button
              type="button"
              aria-label={captionsOn ? 'Hide captions' : 'Show captions'}
              title={captionsOn ? 'Hide captions' : 'Show captions'}
              onClick={() => setCaptionsOn((on) => !on)}
              className={`grid h-11 w-11 place-items-center rounded-xl border transition ${
                captionsOn
                  ? 'border-indigo-400/40 bg-slate-900 text-indigo-300 hover:bg-slate-800'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:bg-slate-800'
              }`}
            >
              <Captions className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Right rail */}
        <aside className="hidden min-h-0 w-80 flex-none flex-col border-l border-slate-800 lg:flex">
          <div className="flex flex-none border-b border-slate-800 px-2">
            <RailTabButton
              active={railTab === 'transcript'}
              onClick={() => setRailTab('transcript')}
              icon={MessageSquareText}
              label="Transcript"
              count={voice.transcript.length}
            />
            <RailTabButton
              active={railTab === 'progress'}
              onClick={() => setRailTab('progress')}
              icon={ListChecks}
              label="Progress"
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {railTab === 'transcript' ? (
              <TranscriptRail
                items={voice.transcript}
                candidateName={candidateName}
                endRef={transcriptEndRef}
              />
            ) : (
              <ProgressRail currentQuestion={currentQuestion} questionCount={questionCount} />
            )}
          </div>
        </aside>
      </main>

      <PrivacyFooter />
    </div>
  );
}
