import { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';

import { API_ENDPOINTS } from '@/constants';
import { authFetch } from '@/lib/apiClient';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import {
  buildLiveVoiceResolvedConfig,
  buildLiveVoiceSessionRequest,
  buildLiveVoiceRealtimeSession,
  buildVoiceModeRequestMessage,
  getLiveVoiceSuppressionTuning,
  LIVE_VOICE_LIVEKIT_ENABLED,
  LIVE_VOICE_DEFAULT_PREFERENCES,
  LIVE_VOICE_REALTIME_MODEL,
  LIVE_VOICE_TTS_VOICE,
  resolveLiveVoiceLocale,
  resolveLiveVoicePreferences,
  shouldRejectLiveVoiceTranscript,
} from '@/lib/live-voice-config';

const TTS_ECHO_COOLDOWN_MS = 1500;
const BARGE_IN_COOLDOWN_MS = 220;
const INITIAL_SPEECH_STARTED_GRACE_MS = 900;
const POST_TRANSCRIPT_SPEECH_STARTED_GRACE_MS = 1200;
const SILENT_AUDIO_DATA_URI =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';
const NOISE_GATE_STATUS_CLEAR_MS = 1800;
const VOICE_PLAYBACK_TIMEOUT_MS = 15000;

const isLikelyIosDevice = () => {
  if (typeof navigator === 'undefined') {
    return false;
  }

  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  return /iPad|iPhone|iPod/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);
};

const canUseStreamingTtsPlayback = (response) => {
  if (typeof window === 'undefined' || isLikelyIosDevice()) {
    return false;
  }

  return Boolean(
    typeof window.MediaSource !== 'undefined' &&
    typeof window.MediaSource.isTypeSupported === 'function' &&
    window.MediaSource.isTypeSupported('audio/mpeg') &&
    response?.body &&
    typeof response.body.getReader === 'function'
  );
};

export const shouldIgnoreLiveVoiceSpeechStarted = ({
  now,
  ignoreSpeechStartedUntil = 0,
  suppressUntil = 0,
  isSpeaking = false,
}) => {
  if (!isSpeaking && now < suppressUntil) {
    return true;
  }

  if (!isSpeaking && now < ignoreSpeechStartedUntil) {
    return true;
  }

  return false;
};

const playAudioElement = (audio) =>
  new Promise((resolve, reject) => {
    audio.onended = resolve;
    audio.onerror = () => reject(new Error('Audio playback error'));
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.catch(reject);
    }
  });

const speakWithBrowserTts = ({ text, voiceLocale, isCancelled, onStart, onFinish }) =>
  new Promise((resolve, reject) => {
    if (
      typeof window === 'undefined' ||
      typeof window.speechSynthesis === 'undefined' ||
      typeof window.SpeechSynthesisUtterance === 'undefined'
    ) {
      reject(new Error('Browser speech synthesis is not available'));
      return;
    }

    const trimmed = String(text || '').trim();
    if (!trimmed) {
      resolve(false);
      return;
    }

    const utterance = new window.SpeechSynthesisUtterance(trimmed);
    if (voiceLocale) {
      utterance.lang = voiceLocale;
    }

    let settled = false;
    const finalize = (result, error = null) => {
      if (settled) return;
      settled = true;
      onFinish?.();
      if (error) {
        reject(error);
        return;
      }
      resolve(result);
    };

    utterance.onstart = () => {
      if (isCancelled()) {
        window.speechSynthesis.cancel();
        finalize(false);
        return;
      }
      onStart?.();
    };
    utterance.onend = () => finalize(true);
    utterance.onerror = () => finalize(false, new Error('Browser speech synthesis failed'));

    if (isCancelled()) {
      finalize(false);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      finalize(false, error);
    }
  });

const calculateFrameRms = (samples) => {
  if (!samples || samples.length === 0) {
    return 0;
  }

  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const value = samples[index];
    sum += value * value;
  }

  return Math.sqrt(sum / samples.length);
};

const openNoiseGate = ({ state, now, onNoiseGateStatusChange, syncOutputGain }) => {
  state.gateOpen = true;
  state.speechCandidateSince = 0;
  state.silenceCandidateSince = 0;
  state.lastOpenAt = now;
  onNoiseGateStatusChange('');
  syncOutputGain();
};

const updateClosedNoiseGate = ({
  state,
  rms,
  now,
  tuning,
  openThreshold,
  closeThreshold,
  onNoiseGateStatusChange,
  syncOutputGain,
}) => {
  if (rms >= openThreshold) {
    state.speechCandidateSince = state.speechCandidateSince || now;
    if (now - state.speechCandidateSince >= tuning.minSpeechMs) {
      openNoiseGate({ state, now, onNoiseGateStatusChange, syncOutputGain });
    }
    return;
  }

  state.speechCandidateSince = 0;
  if (rms > closeThreshold && now - state.lastNoiseStatusAt > 500) {
    state.lastNoiseStatusAt = now;
    onNoiseGateStatusChange('Background noise ignored until speech is stable.');
  }
};

const updateOpenNoiseGate = ({ state, rms, now, tuning, closeThreshold, syncOutputGain }) => {
  if (rms > closeThreshold) {
    state.silenceCandidateSince = 0;
    return;
  }

  state.silenceCandidateSince = state.silenceCandidateSince || now;
  if (
    now - state.silenceCandidateSince >= tuning.minSilenceMs &&
    now - state.lastOpenAt >= tuning.holdMs
  ) {
    state.gateOpen = false;
    state.silenceCandidateSince = 0;
    syncOutputGain();
  }
};

const updateNoiseGate = ({ state, rms, now, tuning, onNoiseGateStatusChange, syncOutputGain }) => {
  if (!state.gateOpen) {
    state.noiseFloor = state.noiseFloor * 0.96 + rms * 0.04;
  }

  const openThreshold = Math.max(
    tuning.gateOpenThreshold,
    state.noiseFloor * tuning.noiseFloorMultiplier
  );
  const closeThreshold = Math.max(
    tuning.gateCloseThreshold,
    state.noiseFloor * Math.max(1.25, tuning.noiseFloorMultiplier * 0.48)
  );

  if (!state.gateOpen) {
    updateClosedNoiseGate({
      state,
      rms,
      now,
      tuning,
      openThreshold,
      closeThreshold,
      onNoiseGateStatusChange,
      syncOutputGain,
    });
    return;
  }

  updateOpenNoiseGate({ state, rms, now, tuning, closeThreshold, syncOutputGain });
};

const createMicPreprocessingPipeline = ({
  rawStream,
  suppressionProfile,
  onNoiseGateStatusChange,
}) => {
  const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextCtor) {
    return {
      processedStream: rawStream,
      cleanup: () => {},
      setTransmitEnabled: () => {},
    };
  }

  try {
    const tuning = getLiveVoiceSuppressionTuning(suppressionProfile);
    const audioContext = new AudioContextCtor({ sampleRate: 24000 });
    if (audioContext.state === 'suspended') {
      audioContext.resume().catch(() => {});
    }

    const source = audioContext.createMediaStreamSource(rawStream);
    const highPass = audioContext.createBiquadFilter();
    highPass.type = 'highpass';
    highPass.frequency.value = 120;

    const lowPass = audioContext.createBiquadFilter();
    lowPass.type = 'lowpass';
    lowPass.frequency.value = 7800;

    const compressor = audioContext.createDynamicsCompressor();
    compressor.threshold.value = -34;
    compressor.knee.value = 18;
    compressor.ratio.value = 10;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.22;

    const speechGain = audioContext.createGain();
    speechGain.gain.value = tuning.gainBoost;

    const outputGain = audioContext.createGain();
    outputGain.gain.value = 1;

    const analyser = audioContext.createAnalyser();
    analyser.fftSize = tuning.analyserFftSize;
    analyser.smoothingTimeConstant = 0.78;

    const destination = audioContext.createMediaStreamDestination();

    source.connect(highPass);
    highPass.connect(lowPass);
    lowPass.connect(compressor);
    compressor.connect(speechGain);
    speechGain.connect(outputGain);
    outputGain.connect(destination);
    speechGain.connect(analyser);

    const processedTracks = destination.stream.getAudioTracks();
    if (processedTracks.length === 0) {
      throw new Error('Processed stream is missing audio tracks');
    }

    const samples = new Float32Array(analyser.fftSize);
    let rafId = 0;
    let transmitEnabled = true;
    const gateState = {
      gateOpen: true,
      noiseFloor: 0.008,
      speechCandidateSince: 0,
      silenceCandidateSince: 0,
      lastOpenAt: performance.now(),
      lastNoiseStatusAt: 0,
    };

    const syncOutputGain = () => {
      const targetGain = transmitEnabled && gateState.gateOpen ? 1 : 0;
      outputGain.gain.setTargetAtTime(targetGain, audioContext.currentTime, 0.015);
    };

    const loop = () => {
      if (audioContext.state === 'suspended') {
        audioContext.resume().catch(() => {});
      }

      analyser.getFloatTimeDomainData(samples);
      const now = performance.now();
      const rms = calculateFrameRms(samples);

      updateNoiseGate({
        state: gateState,
        rms,
        now,
        tuning,
        onNoiseGateStatusChange,
        syncOutputGain,
      });

      rafId = window.requestAnimationFrame(loop);
    };

    syncOutputGain();
    rafId = window.requestAnimationFrame(loop);

    return {
      processedStream: destination.stream,
      cleanup: () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
        }
        try {
          source.disconnect();
          highPass.disconnect();
          lowPass.disconnect();
          compressor.disconnect();
          speechGain.disconnect();
          outputGain.disconnect();
          analyser.disconnect();
          destination.disconnect();
        } catch {
          /* ignore */
        }
        try {
          audioContext.close();
        } catch {
          /* ignore */
        }
      },
      setTransmitEnabled: (enabled) => {
        transmitEnabled = enabled;
        syncOutputGain();
      },
    };
  } catch (error) {
    console.warn('[LiveVoice] Falling back to raw microphone stream:', error);
    return {
      processedStream: rawStream,
      cleanup: () => {},
      setTransmitEnabled: () => {},
    };
  }
};

const playBufferedTtsAudio = async ({
  blob,
  isCancelled,
  controller,
  ensurePlaybackAudio,
  activeAudioRef,
  activeAudioUrlRef,
}) => {
  if (isCancelled() || controller.signal.aborted) {
    return;
  }

  const url = URL.createObjectURL(blob);
  const audio = ensurePlaybackAudio();
  if (!audio) {
    URL.revokeObjectURL(url);
    throw new Error('Audio playback is not supported in this browser');
  }

  activeAudioRef.current = audio;
  activeAudioUrlRef.current = url;
  audio.src = url;

  await playAudioElement(audio);
};

const endOpenMediaSource = (mediaSource) => {
  try {
    if (mediaSource.readyState === 'open') {
      mediaSource.endOfStream();
    }
  } catch {
    /* ignore */
  }
};

const cancelStreamReader = async (reader) => {
  try {
    await reader?.cancel();
  } catch {
    /* ignore */
  }
};

const endStreamingTts = ({ state, mediaSource, finish }) => {
  if (state.sourceBuffer?.updating) {
    state.sourceBuffer.addEventListener('updateend', () => endOpenMediaSource(mediaSource), {
      once: true,
    });
    return;
  }

  endOpenMediaSource(mediaSource);
  finish();
};

const appendStreamingTtsChunk = ({ state, value, audio, fail, pump }) => {
  if (state.settled || !state.sourceBuffer) return;
  try {
    state.sourceBuffer.appendBuffer(value);
  } catch (err) {
    fail(err);
    return;
  }

  state.sourceBuffer.addEventListener(
    'updateend',
    () => {
      if (!state.playbackStarted) {
        state.playbackStarted = true;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise.catch((err) => fail(err));
        }
      }
      pump();
    },
    { once: true }
  );
};

const pumpStreamingTts = async ({
  state,
  mediaSource,
  audio,
  controller,
  isCancelled,
  finish,
  fail,
}) => {
  if (!state.reader || state.settled) return;

  if (isCancelled() || controller.signal.aborted) {
    await cancelStreamReader(state.reader);
    endOpenMediaSource(mediaSource);
    finish();
    return;
  }

  let packet;
  try {
    packet = await state.reader.read();
  } catch (err) {
    fail(err);
    return;
  }

  const { done, value } = packet;
  if (done) {
    endStreamingTts({ state, mediaSource, finish });
    return;
  }

  const pump = () =>
    pumpStreamingTts({ state, mediaSource, audio, controller, isCancelled, finish, fail });
  const appendChunk = () => appendStreamingTtsChunk({ state, value, audio, fail, pump });

  if (state.sourceBuffer?.updating) {
    state.sourceBuffer.addEventListener('updateend', appendChunk, { once: true });
    return;
  }

  appendChunk();
};

const playStreamingTtsAudio = ({
  streamingResponse,
  controller,
  isCancelled,
  ensurePlaybackAudio,
  activeAudioRef,
  activeAudioUrlRef,
}) =>
  new Promise((resolve, reject) => {
    const audio = ensurePlaybackAudio();
    if (!audio) {
      reject(new Error('Audio playback is not supported in this browser'));
      return;
    }

    const mediaSource = new window.MediaSource();
    const audioUrl = URL.createObjectURL(mediaSource);
    const state = {
      reader: null,
      settled: false,
      sourceBuffer: null,
      playbackStarted: false,
    };

    activeAudioRef.current = audio;
    activeAudioUrlRef.current = audioUrl;
    audio.src = audioUrl;

    const cleanup = () => {
      audio.onended = null;
      audio.onerror = null;
    };
    const finish = () => {
      if (state.settled) return;
      state.settled = true;
      cleanup();
      resolve();
    };
    const fail = (err) => {
      if (state.settled) return;
      state.settled = true;
      cleanup();
      reject(err);
    };
    const pump = () =>
      pumpStreamingTts({ state, mediaSource, audio, controller, isCancelled, finish, fail });

    mediaSource.addEventListener(
      'sourceopen',
      () => {
        try {
          state.sourceBuffer = mediaSource.addSourceBuffer('audio/mpeg');
        } catch {
          fail(new Error('MSE: cannot add audio/mpeg source buffer'));
          return;
        }

        state.reader = streamingResponse.body.getReader();
        pump();
      },
      { once: true }
    );

    controller.signal.addEventListener(
      'abort',
      () => {
        if (state.settled) return;
        cancelStreamReader(state.reader);
        endOpenMediaSource(mediaSource);
        finish();
      },
      { once: true }
    );

    audio.onended = finish;
    audio.onerror = () => fail(new Error('Audio playback error'));
  });

const withTimeout = async (promise, timeoutMs, onTimeout) => {
  let timeoutId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      onTimeout?.();
      reject(new Error(`Operation timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
};

const stopMediaStreamTracks = (stream) => {
  if (!stream) {
    return;
  }

  try {
    stream.getTracks().forEach((track) => track.stop());
  } catch {
    /* ignore */
  }
};

const closeDataChannel = (dataChannel) => {
  if (!dataChannel) {
    return;
  }

  try {
    dataChannel.close();
  } catch {
    /* ignore */
  }
};

const closePeerConnection = (pc) => {
  if (!pc) {
    return;
  }

  try {
    const senders = pc.getSenders?.() || [];
    senders.forEach((sender) => {
      try {
        pc.removeTrack(sender);
      } catch {
        /* ignore */
      }
    });
  } catch {
    /* ignore */
  }

  try {
    pc.close();
  } catch {
    /* ignore */
  }
};

const disconnectLiveKitRoom = (room) => {
  if (!room) {
    return;
  }

  try {
    room.disconnect();
  } catch {
    /* ignore */
  }
};

const cancelSpeechSynthesis = () => {
  if (typeof window === 'undefined' || typeof window.speechSynthesis === 'undefined') {
    return;
  }

  try {
    window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
};

const releaseActiveAudio = ({ activeAudioRef, activeAudioUrlRef }) => {
  if (activeAudioRef.current) {
    try {
      activeAudioRef.current.onended = null;
      activeAudioRef.current.onerror = null;
      activeAudioRef.current.pause();
    } catch {
      /* ignore */
    }
    activeAudioRef.current = null;
  }

  if (activeAudioUrlRef.current) {
    URL.revokeObjectURL(activeAudioUrlRef.current);
    activeAudioUrlRef.current = null;
  }
};

const cancelStalledVoiceSummaryPlayback = ({ controller, activeAudioRef, activeAudioUrlRef }) => {
  controller.abort();
  cancelSpeechSynthesis();
  releaseActiveAudio({ activeAudioRef, activeAudioUrlRef });
};

const markVoiceSummaryPlayed = ({
  isCancelled,
  controller,
  speechKey,
  lastPlayedSpeechKeyRef,
  summaryRetryStateRef,
}) => {
  if (isCancelled() || controller.signal.aborted) {
    return;
  }

  lastPlayedSpeechKeyRef.current = speechKey;
  summaryRetryStateRef.current = { summary: null, attempts: 0 };
};

const playVoiceSummaryResponse = async ({
  response,
  controller,
  isCancelled,
  ensurePlaybackAudio,
  activeAudioRef,
  activeAudioUrlRef,
  cancelStalledPlayback,
}) => {
  let didStartStreamingPlayback = false;
  const canStreamMse = canUseStreamingTtsPlayback(response);
  const streamingResponse = canStreamMse ? response.clone() : null;

  if (streamingResponse) {
    // Stream MP3 chunks into MediaSource so playback can start as soon as
    // the first bytes arrive, instead of waiting for full-file download.
    try {
      await withTimeout(
        playStreamingTtsAudio({
          streamingResponse,
          controller,
          isCancelled,
          ensurePlaybackAudio,
          activeAudioRef,
          activeAudioUrlRef,
        }),
        VOICE_PLAYBACK_TIMEOUT_MS,
        cancelStalledPlayback
      );
      didStartStreamingPlayback = true;
    } catch (streamErr) {
      console.warn(
        '[LiveVoice] Streaming TTS playback failed, falling back to buffered audio:',
        streamErr
      );
    }
  }

  if (didStartStreamingPlayback) {
    return;
  }

  const blob = await response.blob();
  await withTimeout(
    playBufferedTtsAudio({
      blob,
      isCancelled,
      controller,
      ensurePlaybackAudio,
      activeAudioRef,
      activeAudioUrlRef,
    }),
    VOICE_PLAYBACK_TIMEOUT_MS,
    cancelStalledPlayback
  );
};

const playBrowserVoiceSummaryFallback = async ({
  voiceSummarySource,
  controller,
  isCancelled,
  setSpeakingState,
  cancelStalledPlayback,
}) => {
  await withTimeout(
    speakWithBrowserTts({
      text: voiceSummarySource,
      voiceLocale: resolveLiveVoiceLocale(),
      isCancelled: () => isCancelled() || controller.signal.aborted,
      onStart: () => {
        setSpeakingState(true);
      },
      onFinish: () => {
        /* handled in finally */
      },
    }),
    VOICE_PLAYBACK_TIMEOUT_MS,
    cancelStalledPlayback
  );
};

const handleVoiceSummaryPlaybackError = async ({
  error,
  voiceSummarySource,
  controller,
  isCancelled,
  setSpeakingState,
  setSummaryRetryToken,
  cancelStalledPlayback,
  speechKey,
  lastPlayedSpeechKeyRef,
  summaryRetryStateRef,
}) => {
  if (error?.name === 'AbortError') {
    return;
  }

  console.warn('[LiveVoice] TTS playback failed, trying browser fallback:', error);
  try {
    await playBrowserVoiceSummaryFallback({
      voiceSummarySource,
      controller,
      isCancelled,
      setSpeakingState,
      cancelStalledPlayback,
    });
    markVoiceSummaryPlayed({
      isCancelled,
      controller,
      speechKey,
      lastPlayedSpeechKeyRef,
      summaryRetryStateRef,
    });
  } catch (fallbackError) {
    console.warn('[LiveVoice] Browser speech synthesis fallback failed:', fallbackError);
    const previous = summaryRetryStateRef.current;
    const attempts = previous.summary === voiceSummarySource ? previous.attempts + 1 : 1;
    summaryRetryStateRef.current = { summary: voiceSummarySource, attempts };
    if (attempts < 2) {
      setSummaryRetryToken((value) => value + 1);
    }
  }
};

const parseRealtimeMessage = (event) => {
  try {
    return JSON.parse(event.data);
  } catch {
    return null;
  }
};

const appendAssistantResponseBuffer = (activeAssistantResponseRef, text) => {
  activeAssistantResponseRef.current = {
    ...activeAssistantResponseRef.current,
    buffer: `${activeAssistantResponseRef.current.buffer}${text}`,
  };
};

const setAssistantResponseBufferIfEmpty = (activeAssistantResponseRef, text) => {
  activeAssistantResponseRef.current = {
    ...activeAssistantResponseRef.current,
    buffer: activeAssistantResponseRef.current.buffer || text,
  };
};

const getRealtimeResponseOutput = (message) =>
  Array.isArray(message?.response?.output) ? message.response.output : [];

const getSynthesizedRealtimeResponseText = (responseOutput) =>
  responseOutput
    .flatMap((item) => item?.content || [])
    .map((content) => content?.text || content?.transcript || '')
    .filter(Boolean)
    .join('');

const handleRealtimeResponseDoneMessage = ({
  message,
  activeAssistantResponseRef,
  handleRealtimeFunctionCall,
  finalizeAssistantResponse,
}) => {
  const responseOutput = getRealtimeResponseOutput(message);
  const functionCalls = responseOutput.filter((item) => item?.type === 'function_call');
  if (functionCalls.length > 0) {
    functionCalls.forEach((item) => {
      handleRealtimeFunctionCall({ item });
    });
    return;
  }

  if (!activeAssistantResponseRef.current.buffer && responseOutput.length > 0) {
    const synthesizedText = getSynthesizedRealtimeResponseText(responseOutput);
    if (synthesizedText) {
      setAssistantResponseBufferIfEmpty(activeAssistantResponseRef, synthesizedText);
    }
  }

  finalizeAssistantResponse();
};

const isRealtimeFunctionCallDoneMessage = (message) =>
  message.type === 'response.function_call_arguments.done' ||
  (message.type === 'response.output_item.done' && message?.item?.type === 'function_call');

const handleRealtimeSpeechStartedMessage = ({
  ignoreSpeechStartedUntilRef,
  suppressUntilRef,
  isSpeakingRef,
  cancelRealtimeResponse,
  stopPlayback,
  setInterimTranscript,
  setNoiseGateFeedback,
  onAbortCurrentTurnRef,
}) => {
  const now = Date.now();
  if (
    shouldIgnoreLiveVoiceSpeechStarted({
      now,
      ignoreSpeechStartedUntil: ignoreSpeechStartedUntilRef.current,
      suppressUntil: suppressUntilRef.current,
      isSpeaking: isSpeakingRef.current,
    })
  ) {
    return;
  }

  // Real barge-in support: allow user speech to interrupt active playback immediately.
  // Use a short cooldown so the very next user transcript is accepted quickly.
  cancelRealtimeResponse();
  stopPlayback({ cooldownMs: BARGE_IN_COOLDOWN_MS });
  setInterimTranscript('●●●');
  setNoiseGateFeedback('');
  onAbortCurrentTurnRef.current?.();
};

const handleRealtimeTranscriptCompletedMessage = ({
  message,
  isSpeakingRef,
  suppressUntilRef,
  setInterimTranscript,
  setNoiseGateFeedback,
  setTranscript,
  ignoreSpeechStartedUntilRef,
  onUserTranscriptRef,
  pendingUserTurnsRef,
  maxPendingUserTurnsBeforeCutoff,
  deactivateRef,
  setError,
}) => {
  const text = message.transcript?.trim();
  if (!text) {
    return;
  }

  if (isSpeakingRef.current || Date.now() < suppressUntilRef.current) {
    return;
  }

  const transcriptCheck = shouldRejectLiveVoiceTranscript(text);
  if (transcriptCheck.rejected) {
    setInterimTranscript('');
    setNoiseGateFeedback('Ignored unstable or low-value speech. Try a fuller phrase.');
    return;
  }

  setTranscript(text);
  setInterimTranscript('');
  setNoiseGateFeedback('');
  ignoreSpeechStartedUntilRef.current = Date.now() + POST_TRANSCRIPT_SPEECH_STARTED_GRACE_MS;
  onUserTranscriptRef.current?.(text);

  pendingUserTurnsRef.current += 1;
  if (pendingUserTurnsRef.current >= maxPendingUserTurnsBeforeCutoff) {
    pendingUserTurnsRef.current = 0;
    deactivateRef.current?.();
    setError(
      `Voice input stopped after ${maxPendingUserTurnsBeforeCutoff} messages while waiting for the assistant response.`
    );
  }
};

const handleRealtimeFunctionCallDeltaMessage = ({ message, pendingToolCallArgsRef }) => {
  const callId = message?.call_id || message?.item_id;
  if (!callId) {
    return;
  }

  const previous = pendingToolCallArgsRef.current.get(callId) || '';
  const delta = message?.delta || '';
  pendingToolCallArgsRef.current.set(callId, `${previous}${delta}`);
};

const handleRealtimeTextDeltaMessage = ({ message, activeAssistantResponseRef }) => {
  const delta = message?.delta || '';
  if (delta) {
    appendAssistantResponseBuffer(activeAssistantResponseRef, delta);
  }
};

const handleRealtimeTextDoneMessage = ({ message, activeAssistantResponseRef }) => {
  const finalText = message?.text || message?.output_text || '';
  if (finalText) {
    setAssistantResponseBufferIfEmpty(activeAssistantResponseRef, finalText);
  }
};

const resolveConversationIdForVoiceSession = async ({
  onResolveConversationId,
  currentConversationIdRef,
  conversationId,
}) =>
  (await onResolveConversationId?.()) || currentConversationIdRef.current || conversationId || '';

const ensureMicrophonePermission = async () => {
  if (!navigator.permissions || typeof navigator.permissions.query !== 'function') {
    return;
  }

  try {
    const permission = await navigator.permissions.query({ name: 'microphone' });
    if (permission.state === 'denied') {
      throw new Error('Microphone access is denied in browser settings');
    }
  } catch (permissionError) {
    if (permissionError?.message === 'Microphone access is denied in browser settings') {
      throw permissionError;
    }
  }
};

const getVoiceSessionPath = ({ resolvedConversationId, agentId, sessionEndpoint }) =>
  resolvedConversationId
    ? API_ENDPOINTS.VOICE.CONTEXT({
        agentId,
        conversationId: resolvedConversationId,
      })
    : sessionEndpoint;

const loadResolvedSessionCollections = async ({ vectordbCollections, databaseIds, doFetch }) => {
  const initialCollections = Array.isArray(vectordbCollections)
    ? vectordbCollections.filter(Boolean)
    : [];
  if (initialCollections.length > 0 || !Array.isArray(databaseIds) || databaseIds.length === 0) {
    return initialCollections;
  }

  const collectionResponses = await Promise.all(
    databaseIds.map(async (databaseId) => {
      const response = await doFetch(
        `${getBackendBaseUrl()}/api/v1/vectordb/${databaseId}/collections`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );
      if (!response.ok) {
        throw new Error(`Failed to load collections for vector DB ${databaseId}`);
      }
      const payload = await response.json();
      return Array.isArray(payload?.data?.collections) ? payload.data.collections : [];
    })
  );

  return collectionResponses
    .flat()
    .map((collection) => collection?.id)
    .filter(Boolean);
};

const fetchVoiceSessionData = async ({
  doFetch,
  sessionPath,
  userLocale,
  agentId,
  resolvedConversationId,
  requestedVoicePreferences,
  webSearchEnabled,
  databaseIds,
  resolvedSessionCollections,
}) => {
  const sessionResponse = await doFetch(`${getBackendBaseUrl()}${sessionPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-User-Language': userLocale,
    },
    body: JSON.stringify(
      buildLiveVoiceSessionRequest({
        agentId,
        conversationId: resolvedConversationId,
        voicePreferences: requestedVoicePreferences,
        webSearchEnabled,
        databaseIds,
        vectordbCollections: resolvedSessionCollections,
      })
    ),
  });
  if (!sessionResponse.ok) {
    throw new Error(`Session endpoint returned ${sessionResponse.status}`);
  }

  return sessionResponse.json();
};

const getEphemeralToken = (sessionData) => {
  const ephemeralToken = sessionData?.client_secret?.value || sessionData?.value;
  if (!ephemeralToken) {
    throw new Error('No client_secret in session response');
  }
  return ephemeralToken;
};

const getServerVoiceConfig = ({ sessionData, requestedVoicePreferences }) =>
  sessionData?.voice_config
    ? resolveLiveVoicePreferences({
        languageMode: sessionData.voice_config.language_mode,
        language: sessionData.voice_config.language,
        suppressionProfile: sessionData.voice_config.suppression_profile,
      })
    : requestedVoicePreferences;

const getSessionHistoryMessages = ({ sessionData, conversationHistory }) => {
  const serverHistoryMessages = Array.isArray(sessionData?.history_messages)
    ? sessionData.history_messages
    : [];
  return serverHistoryMessages.length > 0 ? serverHistoryMessages : conversationHistory;
};

const getMicrophoneStream = async (suppressionTuning) => {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: suppressionTuning.autoGainControl,
        sampleRate: 24000,
        channelCount: 1,
        latency: 0,
      },
    });
  } catch (err) {
    if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) {
      throw new Error(
        'Microphone permission denied. Please allow microphone access in your browser settings.'
      );
    }
    throw err;
  }
};

const getLiveKitSession = (sessionData) =>
  sessionData?.livekit_session || sessionData?.liveKitSession || sessionData?.livekit || null;

const connectLiveKitRoom = async ({
  sessionData,
  micStream,
  micPipeline,
  liveKitRoomRef,
  setLiveKitState,
}) => {
  const liveKitSession = getLiveKitSession(sessionData);

  if (!liveKitSession) {
    throw new Error('LiveKit session is not available in voice session response');
  }

  const liveKitUrl = liveKitSession?.url;
  const liveKitToken = liveKitSession?.token;
  if (!liveKitUrl || !liveKitToken) {
    throw new Error('LiveKit session response is missing url or token');
  }

  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
  });
  liveKitRoomRef.current = room;

  room.on(RoomEvent.Disconnected, () => {
    setLiveKitState((current) => ({
      ...current,
      connected: false,
      mode: 'disconnected',
    }));
  });

  await room.connect(liveKitUrl, liveKitToken);

  const [firstAudioTrack] = micStream.getAudioTracks();
  const [processedAudioTrack] = micPipeline.processedStream.getAudioTracks();
  if (processedAudioTrack || firstAudioTrack) {
    await room.localParticipant.publishTrack(processedAudioTrack || firstAudioTrack, {
      source: Track.Source.Microphone,
    });
  }

  setLiveKitState({
    enabled: true,
    connected: true,
    roomName: liveKitSession?.room_name ?? null,
    participantName: liveKitSession?.participant_name ?? null,
    mode: 'connected',
    error: null,
  });
};

const startLiveKitConnection = ({
  sessionData,
  micStream,
  micPipeline,
  liveKitRoomRef,
  setLiveKitState,
}) => {
  setLiveKitState((current) => ({
    ...current,
    mode: 'connecting',
    error: null,
  }));

  connectLiveKitRoom({
    sessionData,
    micStream,
    micPipeline,
    liveKitRoomRef,
    setLiveKitState,
  }).catch((liveKitError) => {
    console.warn(
      '[LiveVoice] LiveKit connect failed, continuing with OpenAI Realtime only:',
      liveKitError
    );
    setLiveKitState({
      enabled: true,
      connected: false,
      roomName: null,
      participantName: null,
      mode: 'degraded',
      error: liveKitError?.message || 'LiveKit connection failed',
    });
  });
};

const configureRealtimeDataChannel = ({
  pc,
  dcRef,
  handleDataChannelMessage,
  ignoreSpeechStartedUntilRef,
  setIsConnecting,
  playReadyTone,
  conversationKind,
  userLocale,
  sessionHistoryMessages,
  serverVoiceConfig,
  sessionAgentInstructionsRef,
  realtimeToolsRef,
  useRealtimeAgentLoop,
  setIsListening,
}) => {
  const dc = pc.createDataChannel('oai-events');
  dcRef.current = dc;
  dc.onmessage = handleDataChannelMessage;
  dc.onopen = () => {
    ignoreSpeechStartedUntilRef.current = Date.now() + INITIAL_SPEECH_STARTED_GRACE_MS;
    setIsConnecting(false);
    playReadyTone();
    dc.send(
      JSON.stringify({
        type: 'session.update',
        session: buildLiveVoiceRealtimeSession({
          conversationKind,
          userLocale,
          historyMessages: sessionHistoryMessages,
          voicePreferences: buildLiveVoiceResolvedConfig({
            userLocale,
            voicePreferences: serverVoiceConfig,
          }),
          agentInstructions: sessionAgentInstructionsRef.current,
          tools: realtimeToolsRef.current,
          toolChoice:
            useRealtimeAgentLoop && realtimeToolsRef.current.length > 0 ? 'auto' : undefined,
        }),
      })
    );
    setIsListening(true);
  };
  dc.onclose = () => {
    setIsListening(false);
  };
};

const exchangeRealtimeSdp = async ({ pc, ephemeralToken }) => {
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  const sdpResponse = await fetch('https://api.openai.com/v1/realtime/calls', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ephemeralToken}`,
      'Content-Type': 'application/sdp',
    },
    body: offer.sdp,
  });

  if (!sdpResponse.ok) {
    const errorText = (await sdpResponse.text()).trim();
    throw new Error(
      `SDP exchange returned ${sdpResponse.status}${errorText ? `: ${errorText}` : ''}`
    );
  }

  const answerSdp = await sdpResponse.text();
  await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
};

export function useLiveVoice({
  agentId = null,
  conversationId = null,
  conversationHistory = [],
  conversationKind = 'agent',
  voicePreferences = LIVE_VOICE_DEFAULT_PREFERENCES,
  webSearchEnabled = undefined,
  databaseIds = undefined,
  vectordbCollections = undefined,
  voiceSummarySource = null,
  responseAcknowledgementKey = null,
  maxPendingUserTurnsBeforeCutoff = 3,
  onUserTranscript,
  onAssistantResponse,
  onAbortCurrentTurn,
  onResolveConversationId = null,
  // Optional overrides for the candidate interview room (no-login flow): a
  // tokenized session/synthesize path and a bare-fetch implementation. Defaults
  // preserve the authenticated operator behaviour exactly.
  sessionEndpointOverride = null,
  synthesizeEndpointOverride = null,
  fetchImpl = null,
}) {
  const sessionEndpoint = sessionEndpointOverride || API_ENDPOINTS.VOICE.SESSION;
  const synthesizeEndpoint = synthesizeEndpointOverride || API_ENDPOINTS.VOICE.SYNTHESIZE;
  const doFetch = fetchImpl || authFetch;
  const [isActive, setIsActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [currentSentence, setCurrentSentence] = useState('');
  const [noiseGateStatus, setNoiseGateStatus] = useState('');
  const [error, setError] = useState(null);
  const [summaryRetryToken, setSummaryRetryToken] = useState(0);
  const [liveKitState, setLiveKitState] = useState({
    enabled: LIVE_VOICE_LIVEKIT_ENABLED,
    connected: false,
    roomName: null,
    participantName: null,
    mode: LIVE_VOICE_LIVEKIT_ENABLED ? 'idle' : 'disabled',
    error: null,
  });

  const onUserTranscriptRef = useRef(onUserTranscript);
  const onAssistantResponseRef = useRef(onAssistantResponse);
  const onAbortCurrentTurnRef = useRef(onAbortCurrentTurn);
  useEffect(() => {
    onUserTranscriptRef.current = onUserTranscript;
  }, [onUserTranscript]);
  useEffect(() => {
    onAssistantResponseRef.current = onAssistantResponse;
  }, [onAssistantResponse]);
  useEffect(() => {
    onAbortCurrentTurnRef.current = onAbortCurrentTurn;
  }, [onAbortCurrentTurn]);

  const pcRef = useRef(null);
  const dcRef = useRef(null);
  const micStreamRef = useRef(null);
  const processedMicStreamRef = useRef(null);
  const micPipelineCleanupRef = useRef(null);
  const micTransmitEnabledRef = useRef(() => {});
  const activeTtsAbortRef = useRef(null);
  const activeAudioRef = useRef(null);
  const activeAudioUrlRef = useRef(null);
  const playbackAudioRef = useRef(null);
  const lastPlayedSpeechKeyRef = useRef(null);
  const summaryRetryStateRef = useRef({ summary: null, attempts: 0 });
  const isSpeakingRef = useRef(false);
  const suppressUntilRef = useRef(0);
  const ignoreSpeechStartedUntilRef = useRef(0);
  const pendingUserTurnsRef = useRef(0);
  const deactivateRef = useRef(null);
  const liveKitRoomRef = useRef(null);
  const realtimeToolsRef = useRef([]);
  const pendingToolCallArgsRef = useRef(new Map());
  const lastSubmittedUserTurnRef = useRef('');
  const currentConversationIdRef = useRef(conversationId);
  const currentAgentIdRef = useRef(agentId);
  const sessionAgentContextRef = useRef(null);
  const sessionAgentInstructionsRef = useRef('');
  const noiseGateClearTimeoutRef = useRef(null);
  const activeAssistantResponseRef = useRef({
    buffer: '',
    delivered: false,
  });
  const resolvedVoicePreferencesRef = useRef(resolveLiveVoicePreferences(voicePreferences));

  useEffect(() => {
    if (conversationId) {
      currentConversationIdRef.current = conversationId;
    }
  }, [conversationId]);

  useEffect(() => {
    currentAgentIdRef.current = agentId;
  }, [agentId]);

  useEffect(() => {
    resolvedVoicePreferencesRef.current = resolveLiveVoicePreferences(voicePreferences);
  }, [voicePreferences]);

  const useRealtimeAgentLoop = Boolean(
    agentId && conversationKind === 'agent' && onAssistantResponse
  );

  const resetLiveKitState = useCallback(() => {
    setLiveKitState({
      enabled: LIVE_VOICE_LIVEKIT_ENABLED,
      connected: false,
      roomName: null,
      participantName: null,
      mode: LIVE_VOICE_LIVEKIT_ENABLED ? 'idle' : 'disabled',
      error: null,
    });
  }, []);

  const playReadyTone = useCallback(() => {
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (typeof window === 'undefined' || !AudioContextCtor) {
      return;
    }

    try {
      const audioContext = new AudioContextCtor();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, audioContext.currentTime);
      oscillator.frequency.linearRampToValueAtTime(1047, audioContext.currentTime + 0.12);
      gain.gain.setValueAtTime(0.08, audioContext.currentTime);
      gain.gain.linearRampToValueAtTime(0, audioContext.currentTime + 0.2);
      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.2);
      oscillator.onended = () => {
        audioContext.close().catch(() => {});
      };
    } catch {
      /* ignore ready tone failures */
    }
  }, []);

  const setMicInputEnabled = useCallback((enabled) => {
    micTransmitEnabledRef.current?.(enabled);

    const stream = micStreamRef.current;
    if (!stream) {
      return;
    }

    try {
      stream.getAudioTracks().forEach((track) => {
        track.enabled = enabled;
      });
    } catch {
      /* ignore */
    }
  }, []);

  const ensurePlaybackAudio = useCallback(() => {
    if (typeof window === 'undefined' || typeof window.Audio === 'undefined') {
      return null;
    }

    let audio = playbackAudioRef.current;
    if (!audio) {
      audio = new window.Audio();
      audio.preload = 'auto';
      audio.playsInline = true;
      audio.setAttribute('playsinline', '');
      audio.setAttribute('webkit-playsinline', '');
      playbackAudioRef.current = audio;
    }

    return audio;
  }, []);

  const unlockPlaybackAudio = useCallback(async () => {
    const audio = ensurePlaybackAudio();
    if (!audio) {
      return;
    }

    try {
      audio.muted = true;
      audio.src = SILENT_AUDIO_DATA_URI;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        await playPromise;
      }
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // Best effort only. Playback may still work on browsers that don't need unlocking.
    } finally {
      audio.muted = false;
      audio.onended = null;
      audio.onerror = null;
      if (audio.src === SILENT_AUDIO_DATA_URI) {
        audio.removeAttribute('src');
        try {
          audio.load();
        } catch {
          /* ignore */
        }
      }
    }
  }, [ensurePlaybackAudio]);

  useEffect(() => {
    pendingUserTurnsRef.current = 0;
  }, [responseAcknowledgementKey]);

  const setSpeakingState = useCallback((speaking, { cooldownMs = 0 } = {}) => {
    isSpeakingRef.current = speaking;

    if (speaking) {
      suppressUntilRef.current = 0;
    } else if (cooldownMs > 0) {
      suppressUntilRef.current = Date.now() + cooldownMs;
    }

    setIsSpeaking(speaking);
  }, []);

  const setNoiseGateFeedback = useCallback((message) => {
    if (noiseGateClearTimeoutRef.current) {
      window.clearTimeout(noiseGateClearTimeoutRef.current);
      noiseGateClearTimeoutRef.current = null;
    }

    setNoiseGateStatus(message || '');
    if (message) {
      noiseGateClearTimeoutRef.current = window.setTimeout(() => {
        setNoiseGateStatus('');
        noiseGateClearTimeoutRef.current = null;
      }, NOISE_GATE_STATUS_CLEAR_MS);
    }
  }, []);

  const stopPlayback = useCallback(
    (options = {}) => {
      const { cooldownMs = TTS_ECHO_COOLDOWN_MS } = options;

      activeTtsAbortRef.current?.abort();
      activeTtsAbortRef.current = null;
      cancelSpeechSynthesis();
      releaseActiveAudio({ activeAudioRef, activeAudioUrlRef });

      setSpeakingState(false, { cooldownMs });
      setCurrentSentence('');
    },
    [setSpeakingState]
  );

  const resetRealtimeTurnState = useCallback(() => {
    pendingToolCallArgsRef.current.clear();
    activeAssistantResponseRef.current = {
      buffer: '',
      delivered: false,
    };
  }, []);

  const cancelRealtimeResponse = useCallback(() => {
    try {
      dcRef.current?.send(JSON.stringify({ type: 'response.cancel' }));
    } catch {
      /* ignore */
    }
    resetRealtimeTurnState();
  }, [resetRealtimeTurnState]);

  const teardown = useCallback(() => {
    cancelRealtimeResponse();
    stopPlayback();

    // Stop mic tracks first — severs hardware capture before closing the PC.
    // The WebRTC sender holds its own reference to the hardware; stopping the
    // MediaStreamTrack on micStreamRef alone is not enough once the track has
    // been handed to the RTCPeerConnection via addTrack(). We must stop it here
    // AND close the PC to fully release the OS mic indicator.
    stopMediaStreamTracks(micStreamRef.current);
    micStreamRef.current = null;
    stopMediaStreamTracks(processedMicStreamRef.current);
    processedMicStreamRef.current = null;
    micTransmitEnabledRef.current = () => {};
    micPipelineCleanupRef.current?.();
    micPipelineCleanupRef.current = null;

    closeDataChannel(dcRef.current);
    dcRef.current = null;

    const pc = pcRef.current;
    pcRef.current = null;
    closePeerConnection(pc);

    const room = liveKitRoomRef.current;
    liveKitRoomRef.current = null;
    disconnectLiveKitRoom(room);
    if (noiseGateClearTimeoutRef.current) {
      window.clearTimeout(noiseGateClearTimeoutRef.current);
      noiseGateClearTimeoutRef.current = null;
    }
    setNoiseGateStatus('');
    resetLiveKitState();
  }, [cancelRealtimeResponse, resetLiveKitState, stopPlayback]);

  const sendRealtimeEvent = useCallback((payload) => {
    const dc = dcRef.current;
    if (!dc || dc.readyState !== 'open') {
      return false;
    }

    dc.send(JSON.stringify(payload));
    return true;
  }, []);

  const finalizeAssistantResponse = useCallback(() => {
    const current = activeAssistantResponseRef.current;
    const finalText = current.buffer.trim();
    if (!finalText || current.delivered) {
      return;
    }

    activeAssistantResponseRef.current = {
      ...current,
      delivered: true,
    };
    pendingUserTurnsRef.current = 0;
    const persistedAgentId = currentAgentIdRef.current;
    const persistedConversationId = currentConversationIdRef.current;
    if (persistedAgentId && persistedConversationId && lastSubmittedUserTurnRef.current) {
      doFetch(
        `${getBackendBaseUrl()}${API_ENDPOINTS.VOICE.CONTEXT_TURN({
          agentId: persistedAgentId,
          conversationId: persistedConversationId,
        })}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            agent_id: persistedAgentId,
            conversation_id: persistedConversationId,
            user_message: lastSubmittedUserTurnRef.current,
            assistant_text: finalText,
            model: LIVE_VOICE_REALTIME_MODEL,
            metadata: {
              voice_mode: true,
              realtime: true,
              ...(sessionAgentContextRef.current?.web_search_enabled !== undefined
                ? { web_search_enabled: sessionAgentContextRef.current.web_search_enabled }
                : {}),
              ...(Array.isArray(sessionAgentContextRef.current?.database_ids)
                ? { database_ids: sessionAgentContextRef.current.database_ids }
                : {}),
              ...(Array.isArray(sessionAgentContextRef.current?.vectordb_collections)
                ? { vectordb_collections: sessionAgentContextRef.current.vectordb_collections }
                : {}),
            },
          }),
        }
      ).catch((error) => {
        console.warn('[LiveVoice] Failed to persist realtime voice turn:', error);
      });
    }
    onAssistantResponseRef.current?.(finalText);
  }, [doFetch]);

  const executeRealtimeTool = useCallback(
    async ({ toolName, callId, rawArguments = '{}' }) => {
      const persistedAgentId = currentAgentIdRef.current || agentId;
      const persistedConversationId = currentConversationIdRef.current;
      if (!persistedAgentId || !persistedConversationId || !toolName || !callId) {
        return;
      }

      let parsedArguments = {};
      try {
        parsedArguments = rawArguments ? JSON.parse(rawArguments) : {};
      } catch (parseError) {
        parsedArguments = { _raw_arguments: rawArguments };
        console.warn('[LiveVoice] Failed to parse Realtime tool arguments:', parseError);
      }

      let outputPayload;
      try {
        const sessionContext = sessionAgentContextRef.current;
        const response = await doFetch(
          `${getBackendBaseUrl()}${API_ENDPOINTS.VOICE.CONTEXT_TOOL_CALL({
            agentId: persistedAgentId,
            conversationId: persistedConversationId,
          })}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              agent_id: persistedAgentId,
              conversation_id: persistedConversationId,
              tool_name: toolName,
              arguments: parsedArguments,
              // Scope knowledge base search to the session's selected sources,
              // mirroring the text chat database/collection overrides.
              ...(Array.isArray(sessionContext?.database_ids) &&
              sessionContext.database_ids.length > 0
                ? { database_ids: sessionContext.database_ids }
                : {}),
              ...(Array.isArray(sessionContext?.vectordb_collections) &&
              sessionContext.vectordb_collections.length > 0
                ? { vectordb_collections: sessionContext.vectordb_collections }
                : {}),
            }),
          }
        );

        const payload = await response.json().catch(() => ({}));
        outputPayload = response.ok
          ? payload
          : {
              error: payload?.error || `Tool execution returned ${response.status}`,
              status: response.status,
              payload,
            };
      } catch (toolError) {
        outputPayload = {
          error: toolError?.message || 'Tool execution failed',
        };
      }

      const output =
        typeof outputPayload === 'string' ? outputPayload : JSON.stringify(outputPayload);

      sendRealtimeEvent({
        type: 'conversation.item.create',
        item: {
          type: 'function_call_output',
          call_id: callId,
          output,
        },
      });

      sendRealtimeEvent({
        type: 'response.create',
        response: {
          output_modalities: ['text'],
        },
      });
    },
    [agentId, doFetch, sendRealtimeEvent]
  );

  const handleRealtimeFunctionCall = useCallback(
    (message) => {
      const item = message?.item || message;
      const callId = item?.call_id || message?.call_id || item?.id || message?.item_id;
      const toolName = item?.name || message?.name;
      const directArgs = item?.arguments || message?.arguments || '';
      const bufferedArgs = callId ? pendingToolCallArgsRef.current.get(callId) || '' : '';
      const rawArguments = directArgs || bufferedArgs || '{}';

      if (!callId || !toolName) {
        return;
      }

      pendingToolCallArgsRef.current.delete(callId);
      executeRealtimeTool({ toolName, callId, rawArguments });
    },
    [executeRealtimeTool]
  );

  const submitTextTurn = useCallback(
    (text, options = {}) => {
      const trimmed = typeof text === 'string' ? text.trim() : '';
      if (!trimmed) {
        return false;
      }

      const providedConversationId =
        typeof options?.conversationId === 'string' ? options.conversationId.trim() : '';
      if (providedConversationId) {
        currentConversationIdRef.current = providedConversationId;
      }

      const sentUserMessage = sendRealtimeEvent({
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: 'user',
          content: [
            {
              type: 'input_text',
              text: buildVoiceModeRequestMessage(trimmed),
            },
          ],
        },
      });

      if (!sentUserMessage) {
        return false;
      }

      lastSubmittedUserTurnRef.current = trimmed;
      resetRealtimeTurnState();
      sendRealtimeEvent({
        type: 'response.create',
        response: {
          output_modalities: ['text'],
        },
      });
      return true;
    },
    [resetRealtimeTurnState, sendRealtimeEvent]
  );

  useEffect(() => {
    if (!isActive || !voiceSummarySource) {
      return undefined;
    }

    const speechKey = responseAcknowledgementKey || voiceSummarySource;
    if (lastPlayedSpeechKeyRef.current === speechKey) {
      return undefined;
    }

    let cancelled = false;
    const controller = new window.AbortController();

    const playVoiceSummary = async () => {
      stopPlayback();
      // Mute the outgoing mic while assistant audio plays so the realtime
      // session does not hear its own TTS and immediately cut itself off.
      setMicInputEnabled(false);
      activeTtsAbortRef.current = controller;
      setSpeakingState(true);
      setCurrentSentence(voiceSummarySource);

      const cancelStalledPlayback = () => {
        cancelStalledVoiceSummaryPlayback({ controller, activeAudioRef, activeAudioUrlRef });
      };

      try {
        const response = await doFetch(`${getBackendBaseUrl()}${synthesizeEndpoint}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            text: voiceSummarySource,
            voice: LIVE_VOICE_TTS_VOICE,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`TTS returned ${response.status}`);
        }

        const isCancelled = () => cancelled;
        await playVoiceSummaryResponse({
          response,
          controller,
          isCancelled,
          ensurePlaybackAudio,
          activeAudioRef,
          activeAudioUrlRef,
          cancelStalledPlayback,
        });
        markVoiceSummaryPlayed({
          isCancelled,
          controller,
          speechKey,
          lastPlayedSpeechKeyRef,
          summaryRetryStateRef,
        });
      } catch (err) {
        await handleVoiceSummaryPlaybackError({
          error: err,
          voiceSummarySource,
          controller,
          isCancelled: () => cancelled,
          setSpeakingState,
          setSummaryRetryToken,
          cancelStalledPlayback,
          speechKey,
          lastPlayedSpeechKeyRef,
          summaryRetryStateRef,
        });
      } finally {
        if (activeTtsAbortRef.current === controller) {
          activeTtsAbortRef.current = null;
        }
        setMicInputEnabled(true);
        if (!cancelled && !controller.signal.aborted) {
          setSpeakingState(false, { cooldownMs: TTS_ECHO_COOLDOWN_MS });
          setCurrentSentence('');
        }
      }
    };

    playVoiceSummary();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    conversationKind,
    doFetch,
    ensurePlaybackAudio,
    isActive,
    setMicInputEnabled,
    setSpeakingState,
    stopPlayback,
    summaryRetryToken,
    synthesizeEndpoint,
    voiceSummarySource,
    responseAcknowledgementKey,
  ]);

  const handleDataChannelMessage = useCallback(
    (event) => {
      const message = parseRealtimeMessage(event);
      if (!message) {
        return;
      }

      if (message.type === 'input_audio_buffer.speech_started') {
        handleRealtimeSpeechStartedMessage({
          ignoreSpeechStartedUntilRef,
          suppressUntilRef,
          isSpeakingRef,
          cancelRealtimeResponse,
          stopPlayback,
          setInterimTranscript,
          setNoiseGateFeedback,
          onAbortCurrentTurnRef,
        });
        return;
      }

      if (message.type === 'conversation.item.input_audio_transcription.completed') {
        handleRealtimeTranscriptCompletedMessage({
          message,
          isSpeakingRef,
          suppressUntilRef,
          setInterimTranscript,
          setNoiseGateFeedback,
          setTranscript,
          ignoreSpeechStartedUntilRef,
          onUserTranscriptRef,
          pendingUserTurnsRef,
          maxPendingUserTurnsBeforeCutoff,
          deactivateRef,
          setError,
        });
        return;
      }

      if (message.type === 'error') {
        console.warn('[LiveVoice] Realtime error event:', message.error);
        return;
      }

      if (message.type === 'response.function_call_arguments.delta') {
        handleRealtimeFunctionCallDeltaMessage({ message, pendingToolCallArgsRef });
        return;
      }

      if (isRealtimeFunctionCallDoneMessage(message)) {
        handleRealtimeFunctionCall(message);
        return;
      }

      if (message.type === 'response.output_text.delta' || message.type === 'response.text.delta') {
        handleRealtimeTextDeltaMessage({ message, activeAssistantResponseRef });
        return;
      }

      if (message.type === 'response.output_text.done' || message.type === 'response.text.done') {
        handleRealtimeTextDoneMessage({ message, activeAssistantResponseRef });
        return;
      }

      if (message.type === 'response.done') {
        handleRealtimeResponseDoneMessage({
          message,
          activeAssistantResponseRef,
          handleRealtimeFunctionCall,
          finalizeAssistantResponse,
        });
      }
    },
    [
      cancelRealtimeResponse,
      finalizeAssistantResponse,
      handleRealtimeFunctionCall,
      maxPendingUserTurnsBeforeCutoff,
      stopPlayback,
      setNoiseGateFeedback,
    ]
  );

  const activate = useCallback(async () => {
    setError(null);
    setIsConnecting(true);

    try {
      const userLocale = resolveLiveVoiceLocale();
      const requestedVoicePreferences = resolveLiveVoicePreferences(
        resolvedVoicePreferencesRef.current
      );
      const suppressionTuning = getLiveVoiceSuppressionTuning(
        requestedVoicePreferences.suppressionProfile
      );
      const resolvedConversationId = await resolveConversationIdForVoiceSession({
        onResolveConversationId,
        currentConversationIdRef,
        conversationId,
      });
      if (resolvedConversationId) {
        currentConversationIdRef.current = resolvedConversationId;
      }

      await unlockPlaybackAudio();
      await ensureMicrophonePermission();

      const sessionPath = getVoiceSessionPath({
        resolvedConversationId,
        agentId,
        sessionEndpoint,
      });
      const resolvedSessionCollections = await loadResolvedSessionCollections({
        vectordbCollections,
        databaseIds,
        doFetch,
      });
      const sessionData = await fetchVoiceSessionData({
        doFetch,
        sessionPath,
        userLocale,
        agentId,
        resolvedConversationId,
        requestedVoicePreferences,
        webSearchEnabled,
        databaseIds,
        resolvedSessionCollections,
      });

      sessionAgentContextRef.current =
        sessionData?.agent_context || sessionData?.livekit_session?.agent_context || null;
      sessionAgentInstructionsRef.current =
        typeof sessionData?.agent_instructions === 'string' ? sessionData.agent_instructions : '';
      const ephemeralToken = getEphemeralToken(sessionData);
      realtimeToolsRef.current = Array.isArray(sessionData?.tools) ? sessionData.tools : [];

      const serverVoiceConfig = getServerVoiceConfig({
        sessionData,
        requestedVoicePreferences,
      });
      const sessionHistoryMessages = getSessionHistoryMessages({
        sessionData,
        conversationHistory,
      });

      const pc = new window.RTCPeerConnection();
      pcRef.current = pc;

      const micStream = await getMicrophoneStream(suppressionTuning);
      micStreamRef.current = micStream;
      const micPipeline = createMicPreprocessingPipeline({
        rawStream: micStream,
        suppressionProfile: serverVoiceConfig.suppressionProfile,
        onNoiseGateStatusChange: setNoiseGateFeedback,
      });
      processedMicStreamRef.current = micPipeline.processedStream;
      micPipelineCleanupRef.current = micPipeline.cleanup;
      micTransmitEnabledRef.current = micPipeline.setTransmitEnabled;
      micPipeline.processedStream
        .getTracks()
        .forEach((track) => pc.addTrack(track, micPipeline.processedStream));
      setIsActive(true);

      if (LIVE_VOICE_LIVEKIT_ENABLED) {
        startLiveKitConnection({
          sessionData,
          micStream,
          micPipeline,
          liveKitRoomRef,
          setLiveKitState,
        });
      }

      configureRealtimeDataChannel({
        pc,
        dcRef,
        handleDataChannelMessage,
        ignoreSpeechStartedUntilRef,
        setIsConnecting,
        playReadyTone,
        conversationKind,
        userLocale,
        sessionHistoryMessages,
        serverVoiceConfig,
        sessionAgentInstructionsRef,
        realtimeToolsRef,
        useRealtimeAgentLoop,
        setIsListening,
      });
      await exchangeRealtimeSdp({ pc, ephemeralToken });
    } catch (err) {
      console.error('[LiveVoice] activate failed:', err);
      setError(err?.message || 'Failed to start voice session');
      teardown();
      setIsActive(false);
      setIsListening(false);
      setIsConnecting(false);
    }
  }, [
    onResolveConversationId,
    doFetch,
    sessionEndpoint,
    agentId,
    conversationId,
    conversationHistory,
    conversationKind,
    handleDataChannelMessage,
    playReadyTone,
    teardown,
    unlockPlaybackAudio,
    useRealtimeAgentLoop,
    setNoiseGateFeedback,
    webSearchEnabled,
    databaseIds,
    vectordbCollections,
  ]);

  const deactivate = useCallback(() => {
    teardown();
    setIsActive(false);
    setIsConnecting(false);
    setIsListening(false);
    setIsSpeaking(false);
    setTranscript('');
    setInterimTranscript('');
    setCurrentSentence('');
    setNoiseGateStatus('');
    lastPlayedSpeechKeyRef.current = null;
    summaryRetryStateRef.current = { summary: null, attempts: 0 };
    ignoreSpeechStartedUntilRef.current = 0;
    pendingUserTurnsRef.current = 0;
    resetLiveKitState();
  }, [resetLiveKitState, teardown]);

  useEffect(() => {
    deactivateRef.current = deactivate;
  }, [deactivate]);

  useEffect(() => {
    return () => {
      teardown();
      if (playbackAudioRef.current) {
        try {
          playbackAudioRef.current.pause();
          playbackAudioRef.current.removeAttribute('src');
          playbackAudioRef.current.load();
        } catch {
          /* ignore */
        }
        playbackAudioRef.current = null;
      }
    };
  }, [teardown]);

  return {
    isActive,
    isConnecting,
    activate,
    submitTextTurn,
    cancelRealtimeResponse,
    deactivate,
    isListening: isListening && !isSpeaking,
    isSpeaking,
    transcript,
    interimTranscript,
    currentSentence,
    currentConversationId: currentConversationIdRef.current,
    noiseGateStatus,
    error,
    liveKit: liveKitState,
  };
}
