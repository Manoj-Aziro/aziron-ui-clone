import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { useVoiceRecognition } from '@/hooks/use-voice-recognition';
import apiClient from '@/lib/apiClient';

// ── apiClient mock ───────────────────────────────────────────────────────────
vi.mock('@/lib/apiClient', () => ({
  default: { post: vi.fn() },
}));

// ── Fake SpeechRecognition ───────────────────────────────────────────────────
// Stores the handlers the hook assigns so the test can fire them.
let lastRecognition = null;
class FakeSpeechRecognition {
  constructor() {
    this.continuous = false;
    this.interimResults = false;
    this.lang = '';
    this.onresult = null;
    this.onerror = null;
    this.onend = null;
    this.start = vi.fn();
    this.stop = vi.fn();
    this.abort = vi.fn();
    lastRecognition = this;
  }
}

// ── Fake MediaRecorder ───────────────────────────────────────────────────────
// Drivable: track instances, expose state, fire ondataavailable/onstop.
let mediaRecorders = [];
class FakeMediaRecorder {
  constructor(stream) {
    this.stream = stream;
    this.state = 'inactive';
    this.ondataavailable = null;
    this.onstop = null;
    this.start = vi.fn((timeslice) => {
      this.state = 'recording';
      this._timeslice = timeslice;
    });
    this.stop = vi.fn(() => {
      this.state = 'inactive';
      if (this.onstop) this.onstop();
    });
    mediaRecorders.push(this);
  }
  emitData(size = 10) {
    if (this.ondataavailable) this.ondataavailable({ data: { size } });
  }
}

// ── Fake AudioContext ────────────────────────────────────────────────────────
// getRms() reads from analyser.getByteTimeDomainData; we control the RMS by
// filling the array with a value derived from a test-controlled level.
let rmsLevel = 0; // 0..100 controls produced RMS roughly
function makeAnalyser() {
  return {
    fftSize: 2048,
    connect: vi.fn(),
    getByteTimeDomainData: (arr) => {
      // RMS scaled to 0-100 = sqrt(mean(norm^2))*100, norm=(v-128)/128.
      // To produce a target rms T: norm = T/100, v = 128 + norm*128.
      const norm = rmsLevel / 100;
      const v = Math.round(128 + norm * 128);
      for (let i = 0; i < arr.length; i++) arr[i] = v;
    },
  };
}
function makeNode() {
  return {
    connect: vi.fn(),
    type: '',
    frequency: { value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    threshold: { value: 0 },
    knee: { value: 0 },
    ratio: { value: 0 },
    attack: { value: 0 },
    release: { value: 0 },
    gain: { value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    start: vi.fn(),
    stop: vi.fn(),
  };
}
let lastAudioCtx = null;
class FakeAudioContext {
  constructor() {
    this.state = 'running';
    this.currentTime = 0;
    this.destination = {};
    this.createMediaStreamSource = vi.fn(() => makeNode());
    this.createBiquadFilter = vi.fn(() => makeNode());
    this.createDynamicsCompressor = vi.fn(() => makeNode());
    this.createAnalyser = vi.fn(() => makeAnalyser());
    this.createOscillator = vi.fn(() => makeNode());
    this.createGain = vi.fn(() => makeNode());
    this.close = vi.fn(() => {
      this.state = 'closed';
      return Promise.resolve();
    });
    lastAudioCtx = this;
  }
}

// ── Fake media stream ────────────────────────────────────────────────────────
function makeStream() {
  const track = { stop: vi.fn() };
  return { getTracks: () => [track], _track: track };
}

let getUserMediaMock;
let lastStream = null;

beforeEach(() => {
  lastRecognition = null;
  mediaRecorders = [];
  lastAudioCtx = null;
  rmsLevel = 0;
  lastStream = null;

  getUserMediaMock = vi.fn().mockImplementation(() => {
    lastStream = makeStream();
    return Promise.resolve(lastStream);
  });
  // navigator.mediaDevices is not configurable as a whole; define getUserMedia.
  if (!navigator.mediaDevices) {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {},
    });
  }
  navigator.mediaDevices.getUserMedia = getUserMediaMock;

  vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
  vi.stubGlobal(
    'Blob',
    class FakeBlob {
      constructor(parts, opts) {
        this.parts = parts;
        this.type = opts?.type;
        this.size = (parts || []).length;
      }
    }
  );
  vi.stubGlobal(
    'FormData',
    class FakeFormData {
      constructor() {
        this.entries = [];
      }
      append(k, v, name) {
        this.entries.push([k, v, name]);
      }
    }
  );
  apiClient.post.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete navigator.mediaDevices.getUserMedia;
});

// ── mode detection ───────────────────────────────────────────────────────────
describe('mode detection', () => {
  it('mode is webspeech when SpeechRecognition exists', () => {
    vi.stubGlobal('SpeechRecognition', FakeSpeechRecognition);
    const { result } = renderHook(() => useVoiceRecognition());
    expect(result.current.mode).toBe('webspeech');
  });

  it('mode is webspeech when webkitSpeechRecognition exists', () => {
    vi.stubGlobal('webkitSpeechRecognition', FakeSpeechRecognition);
    const { result } = renderHook(() => useVoiceRecognition());
    expect(result.current.mode).toBe('webspeech');
  });

  it('mode is whisper when only getUserMedia exists', () => {
    // ensure no SpeechRecognition globals
    expect(window.SpeechRecognition).toBeUndefined();
    expect(window.webkitSpeechRecognition).toBeUndefined();
    const { result } = renderHook(() => useVoiceRecognition());
    expect(result.current.mode).toBe('whisper');
  });

  it('mode is null when nothing is supported', () => {
    const original = navigator.mediaDevices.getUserMedia;
    delete navigator.mediaDevices.getUserMedia;
    const { result } = renderHook(() => useVoiceRecognition());
    expect(result.current.mode).toBe(null);
    navigator.mediaDevices.getUserMedia = original;
  });

  it('exposes initial return shape', () => {
    vi.stubGlobal('SpeechRecognition', FakeSpeechRecognition);
    const { result } = renderHook(() => useVoiceRecognition());
    expect(result.current.transcript).toBe('');
    expect(result.current.interimTranscript).toBe('');
    expect(result.current.isListening).toBe(false);
    expect(result.current.error).toBe(null);
    expect(typeof result.current.start).toBe('function');
    expect(typeof result.current.stop).toBe('function');
  });
});

// ── Web Speech API mode ──────────────────────────────────────────────────────
describe('Web Speech API mode', () => {
  beforeEach(() => {
    vi.stubGlobal('SpeechRecognition', FakeSpeechRecognition);
  });

  it('starts recognition and sets isListening', async () => {
    const { result } = renderHook(() => useVoiceRecognition());
    await act(async () => {
      await result.current.start(vi.fn());
    });
    expect(result.current.isListening).toBe(true);
    expect(lastRecognition.start).toHaveBeenCalled();
    expect(lastRecognition.continuous).toBe(true);
    expect(lastRecognition.interimResults).toBe(true);
  });

  it('handles interim and final results, calls onFinal callback', async () => {
    const onFinal = vi.fn();
    const { result } = renderHook(() => useVoiceRecognition());
    await act(async () => {
      await result.current.start(onFinal);
    });

    // interim result
    act(() => {
      lastRecognition.onresult({
        resultIndex: 0,
        results: [{ isFinal: false, 0: { transcript: 'hello' } }],
      });
    });
    expect(result.current.interimTranscript).toBe('hello');

    // final result
    act(() => {
      lastRecognition.onresult({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: 'hello world' } }],
      });
    });
    expect(result.current.transcript).toBe('hello world');
    expect(result.current.interimTranscript).toBe('');
    expect(onFinal).toHaveBeenCalledWith('hello world');
  });

  it('accumulates final transcripts across multiple results', async () => {
    const { result } = renderHook(() => useVoiceRecognition());
    await act(async () => {
      await result.current.start(vi.fn());
    });
    act(() => {
      lastRecognition.onresult({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: 'one ' } }],
      });
    });
    act(() => {
      lastRecognition.onresult({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: 'two' } }],
      });
    });
    expect(result.current.transcript).toBe('one two');
  });

  it('handles onerror', async () => {
    const { result } = renderHook(() => useVoiceRecognition());
    await act(async () => {
      await result.current.start(vi.fn());
    });
    act(() => {
      lastRecognition.onerror({ error: 'no-speech' });
    });
    expect(result.current.error).toBe('no-speech');
    expect(result.current.isListening).toBe(false);
  });

  it('handles onerror with no error field (fallback message)', async () => {
    const { result } = renderHook(() => useVoiceRecognition());
    await act(async () => {
      await result.current.start(vi.fn());
    });
    act(() => {
      lastRecognition.onerror({});
    });
    expect(result.current.error).toBe('speech recognition error');
  });

  it('handles onend', async () => {
    const { result } = renderHook(() => useVoiceRecognition());
    await act(async () => {
      await result.current.start(vi.fn());
    });
    act(() => {
      lastRecognition.onend();
    });
    expect(result.current.isListening).toBe(false);
  });

  it('stop() calls recognition.stop and resets state', async () => {
    const { result } = renderHook(() => useVoiceRecognition());
    await act(async () => {
      await result.current.start(vi.fn());
    });
    const rec = lastRecognition;
    act(() => {
      result.current.stop();
    });
    expect(rec.stop).toHaveBeenCalled();
    expect(result.current.isListening).toBe(false);
    expect(result.current.interimTranscript).toBe('');
  });

  it('start resets transcript/interim/error', async () => {
    const { result } = renderHook(() => useVoiceRecognition());
    await act(async () => {
      await result.current.start(vi.fn());
    });
    act(() => {
      lastRecognition.onerror({ error: 'boom' });
    });
    expect(result.current.error).toBe('boom');
    await act(async () => {
      await result.current.start(vi.fn());
    });
    expect(result.current.error).toBe(null);
    expect(result.current.transcript).toBe('');
  });
});

// ── Whisper / MediaRecorder fallback ─────────────────────────────────────────
describe('Whisper / MediaRecorder fallback mode', () => {
  // No SpeechRecognition globals → falls into getUserMedia branch.
  it('starts mediaRecorder and transcribes on stop', async () => {
    apiClient.post.mockResolvedValue({ data: { transcript: '  hi there  ' } });
    const onFinal = vi.fn();
    const { result } = renderHook(() => useVoiceRecognition());

    await act(async () => {
      await result.current.start(onFinal);
    });
    expect(result.current.isListening).toBe(true);
    expect(getUserMediaMock).toHaveBeenCalled();
    const rec = mediaRecorders[mediaRecorders.length - 1];
    expect(rec.start).toHaveBeenCalledWith(1000);

    // simulate data + stop
    act(() => {
      rec.emitData(20);
    });
    await act(async () => {
      result.current.stop();
      await Promise.resolve();
      await Promise.resolve();
    });

    await waitFor(() => expect(apiClient.post).toHaveBeenCalled());
    await waitFor(() => expect(result.current.transcript).toBe('hi there'));
    expect(onFinal).toHaveBeenCalledWith('hi there');
  });

  it('sets error when transcription request fails', async () => {
    apiClient.post.mockRejectedValue(new Error('server down'));
    const { result } = renderHook(() => useVoiceRecognition());
    await act(async () => {
      await result.current.start(vi.fn());
    });
    const rec = mediaRecorders[mediaRecorders.length - 1];
    act(() => {
      rec.emitData(20);
    });
    await act(async () => {
      result.current.stop();
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.error).toBe('server down'));
  });

  it('does not set transcript when transcript is empty', async () => {
    apiClient.post.mockResolvedValue({ data: { transcript: '   ' } });
    const onFinal = vi.fn();
    const { result } = renderHook(() => useVoiceRecognition());
    await act(async () => {
      await result.current.start(onFinal);
    });
    const rec = mediaRecorders[mediaRecorders.length - 1];
    await act(async () => {
      result.current.stop();
      await Promise.resolve();
    });
    await waitFor(() => expect(apiClient.post).toHaveBeenCalled());
    expect(result.current.transcript).toBe('');
    expect(onFinal).not.toHaveBeenCalled();
  });

  it('sets error when getUserMedia is denied', async () => {
    getUserMediaMock.mockRejectedValue(new Error('mic denied'));
    const { result } = renderHook(() => useVoiceRecognition());
    await act(async () => {
      await result.current.start(vi.fn());
    });
    expect(result.current.error).toBe('mic denied');
    expect(result.current.isListening).toBe(false);
  });

  it('sets unsupported error when nothing is available', async () => {
    const original = navigator.mediaDevices.getUserMedia;
    delete navigator.mediaDevices.getUserMedia;
    const { result } = renderHook(() => useVoiceRecognition());
    await act(async () => {
      await result.current.start(vi.fn());
    });
    expect(result.current.error).toBe('Voice recognition is not supported in this browser');
    navigator.mediaDevices.getUserMedia = original;
  });
});

// ── Echo-cancel mode ─────────────────────────────────────────────────────────
describe('Echo-cancel (Whisper VAD) mode', () => {
  beforeEach(() => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function startEcho(result, onFinal = vi.fn(), options = {}) {
    let p;
    await act(async () => {
      p = result.current.start(onFinal, { echoCancel: true, ...options });
      // advance through CALIBRATION_MS (300) + 20*30 calibration loop = ~900ms
      await vi.advanceTimersByTimeAsync(1500);
      await p;
    });
  }

  it('calibrates, sets listening, runs full VAD speech cycle', async () => {
    apiClient.post.mockResolvedValue({ data: { transcript: 'voice input' } });
    const onFinal = vi.fn();
    const { result } = renderHook(() => useVoiceRecognition());

    await startEcho(result, onFinal);
    expect(result.current.isListening).toBe(true);
    expect(getUserMediaMock).toHaveBeenCalledWith({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });

    // Drive speech onset: rms above threshold for SPEECH_ONSET_TICKS (3) ticks.
    rmsLevel = 50;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50 * 4); // > 3 ticks at 50ms interval
    });
    expect(result.current.interimTranscript).toBe('●●●');

    // recorder should have started (startDelay 0 then setTimeout)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    const rec = mediaRecorders[mediaRecorders.length - 1];
    expect(rec).toBeTruthy();
    expect(rec.start).toHaveBeenCalled();

    // emit some audio data
    act(() => {
      rec.emitData(50);
    });

    // Spend enough recording time so speechDuration >= MIN_SPEECH_DURATION_MS.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    // Now drop rms below silence threshold → silence timer (1500ms) → stop recorder.
    // handleEchoRecorderStop runs async; flush microtasks via advanceTimersByTimeAsync.
    rmsLevel = 0;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50); // a tick to register silence, starts timer
      await vi.advanceTimersByTimeAsync(1600); // silence duration elapses → stop → onstop
      await vi.advanceTimersByTimeAsync(0); // flush resolved transcribe promise
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(apiClient.post).toHaveBeenCalled();
    expect(onFinal).toHaveBeenCalledWith('voice input');
    expect(result.current.transcript).toContain('voice input');
  });

  it('ignores very short speech segments (< MIN_SPEECH_DURATION_MS)', async () => {
    apiClient.post.mockResolvedValue({ data: { transcript: 'should not send' } });
    const { result } = renderHook(() => useVoiceRecognition());
    await startEcho(result);

    // onset
    rmsLevel = 50;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50 * 4);
      await vi.advanceTimersByTimeAsync(10);
    });
    const rec = mediaRecorders[mediaRecorders.length - 1];
    expect(rec).toBeTruthy();

    // Stop immediately (speechDuration ~0 < 250ms) → handler returns early
    await act(async () => {
      rec.stop();
      await Promise.resolve();
    });
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(result.current.interimTranscript).toBe('');
  });

  it('logs a warning when echo transcription fails', async () => {
    apiClient.post.mockRejectedValue(new Error('whisper boom'));
    const { result } = renderHook(() => useVoiceRecognition());
    await startEcho(result);

    rmsLevel = 50;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50 * 4);
      await vi.advanceTimersByTimeAsync(10);
    });
    const rec = mediaRecorders[mediaRecorders.length - 1];
    act(() => rec.emitData(40));

    // Make speech duration long enough by advancing time before stop
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    await act(async () => {
      rec.stop();
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(apiClient.post).toHaveBeenCalled();
    // transcript stays empty since call failed
    expect(result.current.transcript).toBe('');
  });

  it('updates callback only when start called while already active', async () => {
    const { result } = renderHook(() => useVoiceRecognition());
    await startEcho(result, vi.fn());
    expect(result.current.isListening).toBe(true);
    const callsBefore = getUserMediaMock.mock.calls.length;

    // call start again with echoCancel while active
    const newCb = vi.fn();
    await act(async () => {
      await result.current.start(newCb, { echoCancel: true });
    });
    // should NOT call getUserMedia again
    expect(getUserMediaMock.mock.calls.length).toBe(callsBefore);
    expect(result.current.isListening).toBe(true);
  });

  it('sets error and aborts when getUserMedia is denied in echo mode', async () => {
    getUserMediaMock.mockRejectedValue(new Error('echo mic denied'));
    const { result } = renderHook(() => useVoiceRecognition());
    await act(async () => {
      const p = result.current.start(vi.fn(), { echoCancel: true });
      await vi.advanceTimersByTimeAsync(10);
      await p;
    });
    expect(result.current.error).toBe('echo mic denied');
    expect(result.current.isListening).toBe(false);
  });

  it('cancels cleanly during calibration when stop is called', async () => {
    const { result } = renderHook(() => useVoiceRecognition());
    let p;
    await act(async () => {
      p = result.current.start(vi.fn(), { echoCancel: true });
      // partway through the initial CALIBRATION_MS wait
      await vi.advanceTimersByTimeAsync(100);
    });
    // stop while still calibrating
    await act(async () => {
      result.current.stop();
      await vi.advanceTimersByTimeAsync(1500);
      await p;
    });
    expect(result.current.isListening).toBe(false);
    // no recorder ever started
    expect(mediaRecorders.length).toBe(0);
  });

  it('stop() during active echo session releases resources', async () => {
    const { result } = renderHook(() => useVoiceRecognition());
    await startEcho(result);
    expect(result.current.isListening).toBe(true);
    const ctx = lastAudioCtx;
    const stream = streamFromGetUserMedia();

    await act(async () => {
      result.current.stop();
    });
    expect(result.current.isListening).toBe(false);
    expect(result.current.interimTranscript).toBe('');
    expect(ctx.close).toHaveBeenCalled();
    if (stream) expect(stream._track.stop).toHaveBeenCalled();
  });

  it('uses provided ttsActiveRef to lower the onset threshold (barge-in)', async () => {
    const onSpeechStarted = vi.fn();
    const ttsActiveRef = { current: true };
    const suppressRef = { current: false };
    const { result } = renderHook(() => useVoiceRecognition());
    await startEcho(result, vi.fn(), { ttsActiveRef, suppressRef, onSpeechStarted });

    // moderate rms — high enough vs reduced threshold during TTS
    rmsLevel = 40;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50 * 4);
    });
    expect(onSpeechStarted).toHaveBeenCalled();
    expect(result.current.interimTranscript).toBe('●●●');

    // startDelay is 200ms during TTS
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    const rec = mediaRecorders[mediaRecorders.length - 1];
    expect(rec).toBeTruthy();
    expect(rec.start).toHaveBeenCalled();
  });

  it('stop() during active recording suppresses onstop and stops recorder', async () => {
    apiClient.post.mockResolvedValue({ data: { transcript: 'should not arrive' } });
    const { result } = renderHook(() => useVoiceRecognition());
    await startEcho(result);

    // onset → recorder starts and is in 'recording' state
    rmsLevel = 50;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50 * 4);
      await vi.advanceTimersByTimeAsync(10);
    });
    const rec = mediaRecorders[mediaRecorders.length - 1];
    expect(rec).toBeTruthy();
    expect(rec.state).toBe('recording');

    // stop while the recorder is mid-recording → onstop nulled, recorder stopped
    await act(async () => {
      result.current.stop();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(rec.stop).toHaveBeenCalled();
    expect(rec.onstop).toBe(null);
    expect(result.current.isListening).toBe(false);
    // partial clip never transcribed
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it('resets silence countdown when speech resumes', async () => {
    apiClient.post.mockResolvedValue({ data: { transcript: 'resumed' } });
    const { result } = renderHook(() => useVoiceRecognition());
    await startEcho(result);

    rmsLevel = 50;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50 * 4);
      await vi.advanceTimersByTimeAsync(10);
    });
    const rec = mediaRecorders[mediaRecorders.length - 1];
    expect(rec).toBeTruthy();

    // brief silence (start timer)
    rmsLevel = 0;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    // speech resumes before silence duration → timer cleared
    rmsLevel = 50;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    // recorder still recording
    expect(rec.state).toBe('recording');
  });
});

// Helper: returns the stream the most recent getUserMedia resolved with.
function streamFromGetUserMedia() {
  return lastStream;
}
