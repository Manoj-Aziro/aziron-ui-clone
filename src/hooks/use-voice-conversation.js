import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import {
  addUserMessage,
  sendAgentMessage,
  setVoiceSummary,
  stopMessage,
} from '@/redux/slices/chatSlice';
import { useVoiceRecognition } from './use-voice-recognition';
import { useVoiceSynthesis } from './use-voice-synthesis';

/**
 * useVoiceConversation — orchestrates voice input + TTS output for an agent chat.
 *
 * Barge-in behaviour: the microphone stays ON throughout the entire voice session.
 * If the user speaks while the agent is responding or TTS is playing, the system
 * immediately stops TTS, cancels the current SSE stream, and processes the new
 * user input — no need to wait for the agent to finish.
 *
 * Returns:
 *  { isActive, activate, deactivate, isListening, isSpeaking,
 *    transcript, interimTranscript, currentSentence, error }
 */
export function useVoiceConversation(agentId, agent) {
  const dispatch = useDispatch();

  const recognition = useVoiceRecognition();
  const synthesis = useVoiceSynthesis();

  const [isActive, setIsActive] = useState(false);
  const [error, setError] = useState(null);

  // ── Stable refs (never change reference; always hold the latest value) ──
  const synthesisRef = useRef(synthesis);
  synthesisRef.current = synthesis;

  const isActiveRef = useRef(false);
  const statusRef = useRef('idle');
  const agentRef = useRef(agent);
  const activeThunkRef = useRef(null);
  // Acoustic echo guard — hardware AEC on laptop speakers is imperfect.
  // Record when TTS finishes and ignore any mic results during + shortly after.
  const ttsEndedAtRef = useRef(0);
  const TTS_ECHO_COOLDOWN_MS = 700;
  const lastSpokenSummaryRef = useRef(null);
  agentRef.current = agent; // always current without an effect

  const status = useSelector((state) => state.chat?.agentChats?.[agentId]?.status ?? 'idle');
  const voiceSummary = useSelector((state) => state.chat?.agentChats?.[agentId]?.voiceSummary ?? null);

  useEffect(() => { isActiveRef.current = isActive; }, [isActive]);
  useEffect(() => { statusRef.current = status; }, [status]);

  // Two-phase TTS echo suppression:
  //
  // Phase 1 (first 500ms of TTS): suppressRef=true — AEC needs time to converge
  //   on the speaker reference signal before it can cancel it from the mic.
  //   VAD onset is blocked entirely during this window.
  //
  // Phase 2 (after 500ms, TTS still playing): suppressRef=false, ttsActiveRef=true
  //   AEC has converged — barge-in is now allowed. VAD onset proceeds with a
  //   200ms recording delay (lets TTS stop + residual echo fade after stop call).
  //
  // Post-TTS (300ms after TTS ends): suppressRef=true — residual room echo.
  //   Then suppressRef=false → fully open.
  const vadSuppressRef = useRef(false);
  const ttsActiveRef = useRef(false);
  const ttsEchoCooldownTimerRef = useRef(null);
  const ttsPhase1TimerRef = useRef(null);
  const ttsWasSpeakingRef = useRef(false);
  useEffect(() => {
    if (synthesis.isSpeaking) {
      // TTS started — Phase 1: full suppress while AEC converges
      clearTimeout(ttsEchoCooldownTimerRef.current);
      clearTimeout(ttsPhase1TimerRef.current);
      ttsActiveRef.current = true;
      vadSuppressRef.current = true;
      console.log('[VoiceConv] TTS started → suppress=true (phase 1, 500ms)');
      ttsPhase1TimerRef.current = setTimeout(() => {
        // Phase 2: AEC has locked on — open VAD for barge-in
        vadSuppressRef.current = false;
        console.log('[VoiceConv] 500ms → AEC converged, barge-in allowed');
      }, 500);
    } else if (ttsWasSpeakingRef.current) {
      // TTS stopped — clear phase 1 timer, apply short post-TTS cooldown
      clearTimeout(ttsPhase1TimerRef.current);
      ttsActiveRef.current = false;
      ttsEndedAtRef.current = Date.now();
      vadSuppressRef.current = true;
      console.log('[VoiceConv] TTS stopped → suppress=true (300ms cooldown)');
      ttsEchoCooldownTimerRef.current = setTimeout(() => {
        vadSuppressRef.current = false;
        console.log('[VoiceConv] 300ms cooldown done → suppress=false');
      }, 300);
    }
    ttsWasSpeakingRef.current = synthesis.isSpeaking;
  }, [synthesis.isSpeaking]);

  // ── Speak voice summary when backend emits voice_summary event ──────────
  // Guard against StrictMode double-invocation: speak() appends to pendingBuffer,
  // so calling it twice with the same text synthesizes every sentence twice.
  useEffect(() => {
    if (!isActive || !voiceSummary) return;
    if (lastSpokenSummaryRef.current === voiceSummary) return;
    lastSpokenSummaryRef.current = voiceSummary;
    synthesisRef.current.speak(voiceSummary);
    synthesisRef.current.flushPending();
  }, [voiceSummary, isActive]); // synthesisRef intentionally omitted (stable ref)

  // ── Stable transcript handler ────────────────────────────────────────────
  // Uses only refs so it never needs to be recreated; deps are session-stable.
  const handleFinal = useCallback(
    (finalText) => {
      if (!isActiveRef.current || !finalText.trim()) return;

      // ── Acoustic echo guard ───────────────────────────────────────────────
      // If TTS is actively playing, this result is the speaker output being
      // picked up by the mic (hardware AEC on laptops is imperfect). Ignore it.
      if (synthesisRef.current.isSpeaking) return;

      // Apply cooldown after TTS stops — residual echo lingers in the room.
      if (Date.now() - ttsEndedAtRef.current < TTS_ECHO_COOLDOWN_MS) return;

      // ── Barge-in: cancel in-flight agent stream ───────────────────────────
      if (statusRef.current === 'loading') {
        activeThunkRef.current?.abort();
        dispatch(stopMessage({ agentId }));
      }

      dispatch(addUserMessage({ agentId, message: finalText }));
      activeThunkRef.current = dispatch(
        sendAgentMessage({
          agentId,
          message: finalText,
          agent: agentRef.current,
          voiceMode: true,
        })
      );
    },
    [dispatch, agentId] // agentId never changes during a session
  );

  // ── Auto-restart recognition if the browser stops it (silence timeout) ──
  // Keep a stable ref to handleFinal so the restart effect never re-runs due
  // to handleFinal changing (it's already stable, but belt-and-suspenders).
  const handleFinalRef = useRef(handleFinal);
  handleFinalRef.current = handleFinal;

  useEffect(() => {
    if (!isActive || recognition.isListening) return;
    const t = setTimeout(() => {
      if (isActiveRef.current) {
        recognition.start((text) => handleFinalRef.current(text), {
          echoCancel: true,
          suppressRef: vadSuppressRef,
          ttsActiveRef: ttsActiveRef,
          onSpeechStarted: () => synthesisRef.current.stop(),
        });
      }
    }, 300);
    return () => clearTimeout(t);
  }, [isActive, recognition.isListening, recognition]);

  // ── Public API ───────────────────────────────────────────────────────────
  const activate = useCallback(() => {
    setError(null);
    isActiveRef.current = true;
    setIsActive(true);
    recognition.start((text) => handleFinalRef.current(text), {
      echoCancel: true,
      suppressRef: vadSuppressRef,
      onSpeechStarted: () => synthesisRef.current.stop(),
    });
  }, [recognition]);

  const deactivate = useCallback(() => {
    isActiveRef.current = false;
    setIsActive(false);
    recognition.stop();
    synthesisRef.current.stop();
    activeThunkRef.current?.abort();
    activeThunkRef.current = null;
    // Clear stale summary so it doesn't re-trigger TTS on next session
    lastSpokenSummaryRef.current = null;
    dispatch(setVoiceSummary({ agentId, summary: null }));
  }, [recognition, dispatch, agentId]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      recognition.stop();
      synthesisRef.current.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    isActive,
    activate,
    deactivate,
    isListening: recognition.isListening,
    isSpeaking: synthesis.isSpeaking,
    transcript: recognition.transcript,
    interimTranscript: recognition.interimTranscript,
    currentSentence: synthesis.currentSentence,
    error: error || recognition.error,
  };
}
