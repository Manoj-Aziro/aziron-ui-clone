import { useState, useCallback, useRef } from 'react';

import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

// ── VAD constants ────────────────────────────────────────────────────────────
// Thresholds are adaptive — calibrated to ambient noise on mic open.
// These multipliers are applied to the measured noise floor.
const SPEECH_MULTIPLIER = 2.5; // noise floor × 2.0 = speech onset
const SILENCE_MULTIPLIER = 2.0; // noise floor × 1.5 = back to silence
const SPEECH_FLOOR = 6; // absolute minimum noise floor — threshold = SPEECH_FLOOR × SPEECH_MULTIPLIER = 15
const SPEECH_ONSET_TICKS = 3; // consecutive ticks above threshold required — prevents single-spike false triggers
const CALIBRATION_MS = 300; // short wait — time-domain RMS settles fast
const SILENCE_DURATION_MS = 1500; // ms of continuous silence before utterance ends
const MIN_SPEECH_DURATION_MS = 250; // ignore segments shorter than this (clicks, etc.)
const VAD_INTERVAL_MS = 50; // how often we sample audio energy (ms)
const MAX_RECORDING_MS = 30000; // hard cap — prevent stuck recording (30s)

/**
 * useVoiceRecognition — speech-to-text hook.
 *
 * Two modes:
 *
 * 1. Web Speech API (default, echoCancel: false)
 *    Fast real-time transcription with interim results.
 *    Does NOT apply echo cancellation — susceptible to picking up TTS output.
 *
 * 2. Echo-cancel mode (echoCancel: true)
 *    Uses getUserMedia({ echoCancellation: true }) + WebRTC audio processing.
 *    Energy-based VAD detects speech segments and sends them to Whisper.
 *    On mobile (iOS/Android) this activates hardware AEC — same as ChatGPT voice.
 *    No real-time interim transcript; shows ●●● while capturing, … while processing.
 *
 * Returns:
 *  { start, stop, transcript, interimTranscript, isListening, error, mode }
 *
 *  - start(onFinalCallback, options)  — begin listening
 *      options.echoCancel: boolean (default false)
 *  - stop()                           — stop immediately, release mic
 */
export function useVoiceRecognition() {
  const [isListening, setIsListening] = useState(false);
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState(null);
  const [mode] = useState(() => {
    if (window.SpeechRecognition || window.webkitSpeechRecognition) return 'webspeech';
    if (navigator.mediaDevices?.getUserMedia) return 'whisper';
    return null;
  });

  // Web Speech API refs
  const recognitionRef = useRef(null);

  // Whisper / MediaRecorder refs (legacy one-shot mode)
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  // Echo-cancel mode refs
  const echoCancelActiveRef = useRef(false);
  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const vadIntervalRef = useRef(null);
  const echoMediaRecorderRef = useRef(null);
  const echoAudioChunksRef = useRef([]);
  const silenceTimerRef = useRef(null);
  const vadStateRef = useRef('idle'); // 'idle' | 'recording' | 'processing'
  const speechStartRef = useRef(0);
  const onFinalRef = useRef(null);

  // ── Echo-cancel mode stop (internal) ────────────────────────────────────
  const stopEchoCancel = useCallback(() => {
    echoCancelActiveRef.current = false;

    clearInterval(vadIntervalRef.current);
    vadIntervalRef.current = null;

    clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = null;

    if (echoMediaRecorderRef.current && echoMediaRecorderRef.current.state !== 'inactive') {
      // Suppress the onstop handler so we don't send a partial clip
      echoMediaRecorderRef.current.onstop = null;
      echoMediaRecorderRef.current.stop();
    }
    echoMediaRecorderRef.current = null;
    vadStateRef.current = 'idle';

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    setIsListening(false);
    setInterimTranscript('');
  }, []);

  // ── Echo-cancel mode start ───────────────────────────────────────────────
  const startEchoCancel = useCallback(
    async (onFinal, options = {}) => {
      // Guard: if already active (e.g. auto-restart useEffect fired during calibration),
      // just update the callback and return — don't create a second competing VAD interval.
      if (echoCancelActiveRef.current) {
        console.log('[VAD] startEchoCancel called while already active — updating callback only');
        onFinalRef.current = onFinal;
        return;
      }
      console.log('[VAD] startEchoCancel — starting fresh session');
      onFinalRef.current = onFinal;
      echoCancelActiveRef.current = true;

      // suppressRef — true during first 500ms of TTS (AEC convergence) + 300ms post-TTS.
      // Onset is blocked entirely during this window.
      const suppressRef = options.suppressRef ?? { current: false };
      // ttsActiveRef — true while TTS is actively playing (phase 2: after 500ms).
      // Onset is allowed but recording is delayed 200ms to let TTS stop + AEC settle.
      const ttsActiveRef = options.ttsActiveRef ?? { current: false };

      // onSpeechStarted — called at speech onset, before MediaRecorder starts.
      // The caller uses this to stop TTS immediately so the recording doesn't
      // contain TTS audio (barge-in: user speaks → TTS stops → mic captures only user).
      const onSpeechStartedFn = options.onSpeechStarted ?? (() => {});

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch (err) {
        setError(err?.message ?? 'Microphone access denied');
        echoCancelActiveRef.current = false;
        return;
      }

      streamRef.current = stream;

      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);

      // High-pass filter: removes low-frequency rumble (HVAC, desk vibration) below 120 Hz.
      const highPass = audioCtx.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.value = 120;

      // Low-pass filter: removes high-frequency hiss (fans, AC, electronics) above 8 kHz.
      // Speech intelligibility lives in 100 Hz–8 kHz so this is safe.
      const lowPass = audioCtx.createBiquadFilter();
      lowPass.type = 'lowpass';
      lowPass.frequency.value = 8000;

      // Dynamics compressor: squashes quiet background noise harder relative to speech peaks.
      const compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -30;
      compressor.knee.value = 10;
      compressor.ratio.value = 8;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.15;

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(highPass);
      highPass.connect(lowPass);
      lowPass.connect(compressor);
      compressor.connect(analyser);
      analyserRef.current = analyser;
      // Time-domain buffer — measures actual waveform amplitude, not frequency energy.
      // Silence ≈ 0-3, ambient noise ≈ 3-8, speech ≈ 15-60.
      // Much more reliable than getByteFrequencyData which measures digital noise floor.
      const timeDomainArray = new Uint8Array(analyser.fftSize);

      const getRms = () => {
        analyser.getByteTimeDomainData(timeDomainArray);
        let sum = 0;
        for (let i = 0; i < timeDomainArray.length; i++) {
          const norm = (timeDomainArray[i] - 128) / 128; // center around 0, range -1..1
          sum += norm * norm;
        }
        return Math.sqrt(sum / timeDomainArray.length) * 100; // scale to 0-100
      };

      // ── Calibrate ambient noise floor ───────────────────────────────────
      console.log('[VAD] calibrating…');
      await new Promise((resolve) => setTimeout(resolve, CALIBRATION_MS));
      if (!echoCancelActiveRef.current) {
        console.log('[VAD] cancelled during calibration');
        return;
      }

      const calibrationSamples = [];
      for (let i = 0; i < 20; i++) {
        calibrationSamples.push(getRms());
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
      // Use the median of calibration samples to get a stable quiet floor.
      // With time-domain RMS, true silence ≈ 0-2, so cap at SPEECH_FLOOR
      // so the threshold is always reachable even in a perfectly quiet room.
      calibrationSamples.sort((a, b) => a - b);
      const median = calibrationSamples[Math.floor(calibrationSamples.length / 2)];
      const noiseFloor = Math.max(SPEECH_FLOOR, median);
      const speechThreshold = Math.max(
        SPEECH_FLOOR * SPEECH_MULTIPLIER,
        noiseFloor * SPEECH_MULTIPLIER
      );
      const silenceThreshold = noiseFloor * SILENCE_MULTIPLIER;
      console.log(
        `[VAD] calibrated — noiseFloor=${noiseFloor.toFixed(2)} speechThreshold=${speechThreshold.toFixed(2)} silenceThreshold=${silenceThreshold.toFixed(2)}`
      );

      if (!echoCancelActiveRef.current) return;
      setIsListening(true);
      setInterimTranscript('');

      // Play a soft ascending "ready" tone so the user knows the mic is live.
      // Uses the already-open AudioContext — no extra mic permission needed.
      try {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, audioCtx.currentTime);
        osc.frequency.linearRampToValueAtTime(1047, audioCtx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.22);
        osc.start(audioCtx.currentTime);
        osc.stop(audioCtx.currentTime + 0.22);
      } catch {
        /* non-critical */
      }

      let _vadLogThrottle = 0;
      let _onsetTickCount = 0; // consecutive ticks above threshold before declaring onset

      // ── VAD polling loop ────────────────────────────────────────────────
      // A fresh MediaRecorder starts at each speech onset — every recording is
      // an independent, self-contained WebM file (no cross-utterance contamination).
      vadIntervalRef.current = setInterval(() => {
        if (!echoCancelActiveRef.current) return;

        const rms = getRms();
        const vadState = vadStateRef.current;

        // Log RMS every ~500ms so we can see if audio is flowing
        if (Date.now() - _vadLogThrottle > 500) {
          console.log(
            `[VAD] rms=${rms.toFixed(2)} state=${vadState} suppress=${suppressRef.current}`
          );
          _vadLogThrottle = Date.now();
        }

        // During TTS playback hardware AEC attenuates the mic, so speech RMS is
        // ~40-60% of its normal level. Use a reduced threshold for barge-in so
        // onset fires even through AEC suppression.
        const duringTTS = ttsActiveRef.current;
        const effectiveThreshold = duringTTS
          ? Math.max(SPEECH_FLOOR * SPEECH_MULTIPLIER, speechThreshold * 0.55)
          : speechThreshold;

        if (vadState === 'idle' && rms > effectiveThreshold) {
          // Require SPEECH_ONSET_TICKS consecutive above-threshold readings before
          // declaring onset — prevents single spikes from triggering a recording.
          _onsetTickCount++;
          if (_onsetTickCount < SPEECH_ONSET_TICKS) return;
          _onsetTickCount = 0;

          // ── Speech onset ────────────────────────────────────────────
          console.log(
            `[VAD] speech onset — rms=${rms.toFixed(2)} effectiveThreshold=${effectiveThreshold.toFixed(2)} duringTTS=${duringTTS}`
          );

          // Stop TTS immediately for barge-in regardless of suppress state.
          // If TTS was active, we delay recorder start by 200ms to let the
          // speaker output fade and AEC settle — prevents TTS echo from being
          // captured at the start of the recording.
          onSpeechStartedFn();

          // Lock state to 'recording' now so the VAD doesn't fire a second onset
          // during the delay window.
          vadStateRef.current = 'recording';
          speechStartRef.current = Date.now();
          echoAudioChunksRef.current = [];
          setInterimTranscript('●●●');
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;

          const startDelay = duringTTS ? 200 : 0;

          setTimeout(() => {
            if (!echoCancelActiveRef.current || vadStateRef.current !== 'recording') return;

            const mr = new window.MediaRecorder(stream);
            echoMediaRecorderRef.current = mr;

            mr.ondataavailable = (e) => {
              if (e.data.size > 0) echoAudioChunksRef.current.push(e.data);
            };

            mr.onstop = async () => {
              if (!echoCancelActiveRef.current) return;

              const speechDuration = Date.now() - speechStartRef.current;
              if (speechDuration < MIN_SPEECH_DURATION_MS) {
                vadStateRef.current = 'idle';
                setInterimTranscript('');
                return;
              }

              vadStateRef.current = 'processing';
              setInterimTranscript('…');

              const blob = new Blob(echoAudioChunksRef.current, { type: 'audio/webm' });
              echoAudioChunksRef.current = [];

              try {
                const formData = new FormData();
                formData.append('audio', blob, 'speech.webm');
                const resp = await apiClient.post(API_ENDPOINTS.VOICE.TRANSCRIBE, formData, {
                  headers: { 'Content-Type': 'multipart/form-data' },
                });
                const text = resp.data?.transcript?.trim() ?? '';
                if (text && echoCancelActiveRef.current) {
                  setTranscript((prev) => prev + (prev ? ' ' : '') + text);
                  onFinalRef.current?.(text);
                }
              } catch (err) {
                console.warn('[useVoiceRecognition] Whisper transcription failed:', err);
              }

              if (echoCancelActiveRef.current) {
                vadStateRef.current = 'idle';
                setInterimTranscript('');
              }
            };

            mr.start();

            // Hard cap: stop after MAX_RECORDING_MS to prevent stuck recordings
            setTimeout(() => {
              if (
                vadStateRef.current === 'recording' &&
                echoMediaRecorderRef.current?.state === 'recording'
              ) {
                echoMediaRecorderRef.current.stop();
              }
            }, MAX_RECORDING_MS);
          }, startDelay);
        } else if (vadState === 'idle' && rms <= effectiveThreshold) {
          // Reset onset counter when signal drops — prevents accumulating across gaps
          _onsetTickCount = 0;
        } else if (vadState === 'recording' && rms < silenceThreshold) {
          // ── Silence detected — begin countdown to end utterance ─────
          if (!silenceTimerRef.current) {
            silenceTimerRef.current = setTimeout(() => {
              silenceTimerRef.current = null;
              if (
                vadStateRef.current === 'recording' &&
                echoMediaRecorderRef.current?.state === 'recording'
              ) {
                echoMediaRecorderRef.current.stop();
              }
            }, SILENCE_DURATION_MS);
          }
        } else if (vadState === 'recording' && rms >= silenceThreshold) {
          // ── Still speaking — reset silence countdown ─────────────────
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
      }, VAD_INTERVAL_MS);
    },
    [stopEchoCancel]
  );

  // ── Public start ─────────────────────────────────────────────────────────
  const start = useCallback(
    async (onFinal, options = {}) => {
      setError(null);
      setTranscript('');
      setInterimTranscript('');

      if (options.echoCancel) {
        await startEchoCancel(onFinal, options);
        return;
      }

      onFinalRef.current = onFinal;

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

      if (SpeechRecognition) {
        // ── Web Speech API mode ─────────────────────────────────────────
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        // Use browser/OS locale so Indian English, British English etc. are
        // recognised correctly. Empty string defaulted to en-US on Chrome
        // regardless of the user's actual location.
        recognition.lang = navigator.language || navigator.userLanguage || 'en-US';

        recognition.onresult = (event) => {
          let interim = '';
          let final = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            if (result.isFinal) {
              final += result[0].transcript;
            } else {
              interim += result[0].transcript;
            }
          }
          if (interim) setInterimTranscript(interim);
          if (final) {
            setTranscript((prev) => prev + final);
            setInterimTranscript('');
            onFinalRef.current?.(final.trim());
          }
        };

        recognition.onerror = (event) => {
          setError(event.error || 'speech recognition error');
          setIsListening(false);
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognitionRef.current = recognition;
        recognition.start();
        setIsListening(true);
      } else if (navigator.mediaDevices?.getUserMedia) {
        // ── MediaRecorder / Whisper fallback ────────────────────────────
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
          const mediaRecorder = new MediaRecorder(stream);
          audioChunksRef.current = [];

          mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) audioChunksRef.current.push(e.data);
          };

          mediaRecorder.onstop = async () => {
            stream.getTracks().forEach((t) => t.stop());
            const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
            audioChunksRef.current = [];
            try {
              const formData = new FormData();
              formData.append('audio', blob, 'recording.webm');
              const response = await apiClient.post(API_ENDPOINTS.VOICE.TRANSCRIBE, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
              });
              const text = response.data?.transcript?.trim() ?? '';
              if (text) {
                setTranscript(text);
                onFinalRef.current?.(text);
              }
            } catch (err) {
              setError(err?.message ?? 'transcription failed');
            }
          };

          mediaRecorderRef.current = mediaRecorder;
          mediaRecorder.start(1000);
          setIsListening(true);
        } catch (err) {
          setError(err?.message ?? 'microphone access denied');
        }
      } else {
        setError('Voice recognition is not supported in this browser');
      }
    },
    [startEchoCancel]
  );

  // ── Public stop ──────────────────────────────────────────────────────────
  const stop = useCallback(() => {
    if (echoCancelActiveRef.current) {
      stopEchoCancel();
      return;
    }

    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }
    setIsListening(false);
    setInterimTranscript('');
  }, [stopEchoCancel]);

  return {
    start,
    stop,
    transcript,
    interimTranscript,
    isListening,
    error,
    mode,
  };
}
