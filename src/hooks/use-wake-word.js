import { useCallback, useEffect, useRef } from 'react';

// Wake word — direct spellings only (no phonetic variants).
// Fires on FINAL results only to avoid substring false positives.
const WAKE_NAMES = ['aziron', 'azeron'];

// Natural address words — fires on the FIRST interim result that matches:
//   "hey" alone OR "hey <anything>" — gives instant response without
//   waiting for the full sentence to be finalised.
// Uses whole-word start: text === word OR text.startsWith(word + ' ')
const WAKE_STARTS = ['hey', 'hi', 'hello', 'ok', 'okay'];

// Rival AI names — triggers onRivalDetected with a snarky response
const RIVAL_NAMES = ['siri', 'seri', 'alexa', 'cortana', 'bixby', 'gemini', 'copilot', 'google'];

const getWakeWordMatch = (text, isFinal) => {
  const rivalHit = isFinal && RIVAL_NAMES.find((name) => text.includes(name));
  if (rivalHit) {
    return { type: 'rival', rivalHit };
  }

  const isWakeName = isFinal && WAKE_NAMES.some((name) => text.includes(name));
  const isWakeStart = WAKE_STARTS.some((word) => text === word || text.startsWith(word + ' '));

  if (isWakeName || isWakeStart) {
    return { type: 'wake', isFinal };
  }

  return { type: 'none' };
};

/**
 * useWakeWord — always-on background listener that calls onDetected()
 * when the user says "hey aziron" (or just "hi" / "hello" / "hey").
 *
 * If the user calls a rival AI name, calls onRivalDetected(name) instead.
 *
 * Uses the browser's SpeechRecognition API in continuous mode.
 * Automatically restarts after each recognition session ends.
 * Stops when `disabled` is true (i.e. voice session is already active).
 *
 * @param {object} params
 * @param {function} params.onDetected      - called when wake word is heard
 * @param {function} [params.onRivalDetected] - called with rival name (e.g. 'alexa')
 * @param {boolean}  params.disabled        - set true to pause listening
 */
export function useWakeWord({ onDetected, onRivalDetected, disabled = false }) {
  const recognitionRef = useRef(null);
  const disabledRef = useRef(disabled);
  const onDetectedRef = useRef(onDetected);
  const onRivalDetectedRef = useRef(onRivalDetected);
  const startRef = useRef(null);
  // Session counter: incremented on every stop(). An onend callback that holds
  // a stale session ID will not restart — fixes the React StrictMode double-mount
  // cascade where cleanup aborts recognition but the old onend still fires.
  const sessionRef = useRef(0);

  disabledRef.current = disabled;
  onDetectedRef.current = onDetected;
  onRivalDetectedRef.current = onRivalDetected;

  const stop = useCallback(() => {
    sessionRef.current += 1; // invalidate any pending onend restart
    if (import.meta.env.DEV) {
      console.log('[WakeWord] stop() — session now', sessionRef.current);
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    recognitionRef.current = null;
  }, []);

  const start = useCallback(() => {
    if (disabledRef.current) {
      if (import.meta.env.DEV) {
        console.log('[WakeWord] start() skipped — disabled');
      }
      return;
    }
    if (recognitionRef.current) {
      if (import.meta.env.DEV) {
        console.log('[WakeWord] start() skipped — already running');
      }
      return;
    }

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      console.warn('[WakeWord] SpeechRecognition not supported in this browser');
      return;
    }

    const mySession = sessionRef.current;
    const lang = navigator.language || navigator.userLanguage || 'en-US';
    if (import.meta.env.DEV) {
      console.log('[WakeWord] starting session', mySession, '— lang:', lang);
    }

    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = lang;
    recognitionRef.current = rec;

    rec.onstart = () => {
      if (import.meta.env.DEV) {
        console.log('[WakeWord] listening — session', mySession, '— lang:', lang);
      }
    };

    rec.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i][0].transcript.toLowerCase().trim();
        const isFinal = event.results[i].isFinal;
        if (import.meta.env.DEV) {
          console.log(`[WakeWord] heard (${isFinal ? 'final' : 'interim'}):`, JSON.stringify(text));
        }

        // Bail out so we don't process stale sessions
        if (disabledRef.current || sessionRef.current !== mySession) continue;

        // Rival AI check — notify but don't activate wake.
        // Only fires once per rival per utterance (isFinal) to avoid interim spam.
        const match = getWakeWordMatch(text, isFinal);
        if (match.type === 'rival') {
          if (import.meta.env.DEV) {
            console.log('[WakeWord] 😤 rival detected:', match.rivalHit);
          }
          onRivalDetectedRef.current?.(match.rivalHit, text);
          continue;
        }

        // Wake-name check (aziron / azeron): fire on final results only to
        // avoid substring false positives from interim partials like "a".
        if (match.type === 'wake') {
          if (import.meta.env.DEV) {
            console.log('[WakeWord] ✅ WAKE WORD DETECTED', isFinal ? '(final)' : '(interim)');
          }
          stop();
          onDetectedRef.current?.();
          return;
        }
      }
    };

    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') {
        if (import.meta.env.DEV) {
          console.log('[WakeWord] session', mySession, 'error (expected):', e.error);
        }
      } else {
        console.warn('[WakeWord] recognition error:', e.error);
      }
    };

    rec.onend = () => {
      if (import.meta.env.DEV) {
        console.log(
          '[WakeWord] session',
          mySession,
          'ended — current session:',
          sessionRef.current
        );
      }
      if (recognitionRef.current === rec) recognitionRef.current = null;

      // Only restart if this is still the current session and not disabled
      if (sessionRef.current !== mySession) {
        if (import.meta.env.DEV) {
          console.log('[WakeWord] stale session — not restarting');
        }
        return;
      }
      if (!disabledRef.current) {
        if (import.meta.env.DEV) {
          console.log('[WakeWord] restarting in 500ms...');
        }
        window.setTimeout(() => startRef.current?.(), 500);
      }
    };

    try {
      rec.start();
    } catch (err) {
      console.error('[WakeWord] rec.start() threw:', err);
      recognitionRef.current = null;
    }
  }, [stop]);

  useEffect(() => {
    startRef.current = start;
  }, [start]);

  useEffect(() => {
    if (import.meta.env.DEV) {
      console.log('[WakeWord] effect — disabled:', disabled);
    }
    if (disabled) {
      stop();
    } else {
      // Small delay to avoid fighting with React StrictMode's double-mount cleanup
      const t = window.setTimeout(start, 200);
      return () => window.clearTimeout(t);
    }
  }, [disabled, start, stop]);

  // Clean up on unmount
  useEffect(() => {
    return () => stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
