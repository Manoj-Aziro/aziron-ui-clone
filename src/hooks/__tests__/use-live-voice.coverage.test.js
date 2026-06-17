import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---- Mock @/ dependencies -------------------------------------------------
const mockDoFetch = vi.fn();

vi.mock('@/lib/apiClient', () => ({
  authFetch: (...args) => mockDoFetch(...args),
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: () => 'http://backend.test',
}));

vi.mock('@/lib/live-voice-config', () => ({
  buildLiveVoiceRealtimeSession: ({ conversationKind }) => ({ kind: conversationKind }),
  LIVE_VOICE_REALTIME_MODEL: 'test-model',
  LIVE_VOICE_TTS_VOICE: 'nova',
  LIVE_VOICE_UI_LOCALE: 'en-IN',
}));

vi.mock('@/constants', () => ({
  API_ENDPOINTS: {
    VOICE: {
      SESSION: '/api/v1/voice/session',
      SYNTHESIZE: '/api/v1/voice/synthesize',
    },
  },
}));

import { useLiveVoice } from '../use-live-voice';

// ---- Fakes for browser APIs ----------------------------------------------

class FakeAudio {
  constructor() {
    this.src = '';
    this.muted = false;
    this.currentTime = 0;
    this.onended = null;
    this.onerror = null;
    this.preload = '';
    this.playsInline = false;
    this._attrs = {};
    this.play = vi.fn().mockImplementation(() => {
      // Resolve playback by firing onended on the next microtask so that
      // playAudioElement / unlock resolve.
      Promise.resolve().then(() => {
        if (typeof this.onended === 'function') {
          this.onended();
        }
      });
      return Promise.resolve();
    });
    this.pause = vi.fn();
    this.load = vi.fn();
  }
  setAttribute(name, value) {
    this._attrs[name] = value;
  }
  removeAttribute(name) {
    if (name === 'src') this.src = '';
    delete this._attrs[name];
  }
}

class FakeDataChannel {
  constructor() {
    this.onmessage = null;
    this.onopen = null;
    this.onclose = null;
    this.send = vi.fn();
    this.close = vi.fn();
  }
}

class FakeRTCPeerConnection {
  constructor() {
    lastPc = this;
    this.dc = null;
    this._senders = [];
    this.localDescription = null;
    this.remoteDescription = null;
  }
  addTrack(track) {
    this._senders.push({ track });
  }
  createDataChannel() {
    this.dc = new FakeDataChannel();
    return this.dc;
  }
  createOffer() {
    return Promise.resolve({ type: 'offer', sdp: 'offer-sdp' });
  }
  setLocalDescription(desc) {
    this.localDescription = desc;
    return Promise.resolve();
  }
  setRemoteDescription(desc) {
    this.remoteDescription = desc;
    return Promise.resolve();
  }
  getSenders() {
    return this._senders;
  }
  removeTrack() {}
  close() {}
}

const makeTrack = () => ({ enabled: true, stop: vi.fn() });

const makeMicStream = () => {
  const audioTracks = [makeTrack()];
  return {
    _audioTracks: audioTracks,
    getAudioTracks: () => audioTracks,
    getTracks: () => audioTracks,
  };
};

const jsonResponse = (data, ok = true, status = 200) => ({
  ok,
  status,
  json: vi.fn().mockResolvedValue(data),
});

const blobResponse = (ok = true, status = 200) => {
  const resp = {
    ok,
    status,
    body: { getReader: vi.fn() },
    blob: vi.fn().mockResolvedValue(new Blob(['audio'])),
    clone: vi.fn(),
  };
  resp.clone.mockReturnValue(resp);
  return resp;
};

let lastPc = null;
let getUserMediaMock;
let permissionsQueryMock;
let fetchMock;
let audioInstances = [];

beforeEach(() => {
  vi.clearAllMocks();
  lastPc = null;
  audioInstances = [];

  // window.Audio must be a real constructable function (vi.fn() wrapping an
  // arrow is not constructable under vitest/v8), so use a tracked subclass.
  class TrackedAudio extends FakeAudio {
    constructor() {
      super();
      audioInstances.push(this);
    }
  }
  vi.stubGlobal('Audio', TrackedAudio);

  // RTCPeerConnection captures the instance via its own constructor (lastPc).
  vi.stubGlobal('RTCPeerConnection', FakeRTCPeerConnection);

  // AbortController is provided by jsdom but ensure consistent behaviour.
  // getUserMedia
  getUserMediaMock = vi.fn().mockResolvedValue(makeMicStream());
  permissionsQueryMock = vi.fn().mockResolvedValue({ state: 'granted' });

  Object.defineProperty(global.navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: getUserMediaMock },
  });
  Object.defineProperty(global.navigator, 'permissions', {
    configurable: true,
    value: { query: permissionsQueryMock },
  });
  Object.defineProperty(global.navigator, 'userAgent', {
    configurable: true,
    value: 'Mozilla/5.0 (Windows NT 10.0)',
  });
  Object.defineProperty(global.navigator, 'platform', {
    configurable: true,
    value: 'Win32',
  });
  Object.defineProperty(global.navigator, 'maxTouchPoints', {
    configurable: true,
    value: 0,
  });

  // global fetch (used for SDP exchange to OpenAI)
  fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: vi.fn().mockResolvedValue('answer-sdp'),
  });
  vi.stubGlobal('fetch', fetchMock);

  // URL object url helpers
  global.URL.createObjectURL = vi.fn().mockReturnValue('blob:fake-url');
  global.URL.revokeObjectURL = vi.fn();

  // No MediaSource by default -> forces buffered playback path.
  if ('MediaSource' in window) {
    delete window.MediaSource;
  }

  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const baseProps = () => ({
  conversationKind: 'agent',
  onUserTranscript: vi.fn(),
  onAbortCurrentTurn: vi.fn(),
});

describe('useLiveVoice - activate happy path', () => {
  it('activates a session, wires the data channel, and sets active state', async () => {
    mockDoFetch.mockResolvedValue(
      jsonResponse({ client_secret: { value: 'ephemeral-token' } })
    );

    const { result } = renderHook(() => useLiveVoice(baseProps()));

    await act(async () => {
      await result.current.activate();
    });

    expect(result.current.isActive).toBe(true);
    expect(result.current.error).toBeNull();
    expect(getUserMediaMock).toHaveBeenCalled();
    expect(lastPc).not.toBeNull();
    expect(lastPc.dc).not.toBeNull();

    // session request used the configured session endpoint + locale header
    const sessionCall = mockDoFetch.mock.calls.find((c) =>
      String(c[0]).includes('/voice/session')
    );
    expect(sessionCall).toBeTruthy();
    expect(sessionCall[1].headers['X-User-Language']).toBe('en-IN');

    // SDP exchange via global fetch to OpenAI
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('api.openai.com/v1/realtime?model=test-model'),
      expect.objectContaining({ method: 'POST' })
    );

    // dc.onopen sets listening + sends session.update
    act(() => {
      lastPc.dc.onopen();
    });
    expect(lastPc.dc.send).toHaveBeenCalled();
    expect(result.current.isListening).toBe(true);

    // dc.onclose clears listening
    act(() => {
      lastPc.dc.onclose();
    });
    expect(result.current.isListening).toBe(false);
  });
});

describe('useLiveVoice - activate error paths', () => {
  it('errors when microphone permission is denied via permissions.query', async () => {
    permissionsQueryMock.mockResolvedValue({ state: 'denied' });

    const { result } = renderHook(() => useLiveVoice(baseProps()));

    await act(async () => {
      await result.current.activate();
    });

    expect(result.current.isActive).toBe(false);
    expect(result.current.error).toMatch(/denied in browser settings/i);
  });

  it('swallows non-denial errors from permissions.query and continues', async () => {
    permissionsQueryMock.mockRejectedValue(new Error('not supported'));
    mockDoFetch.mockResolvedValue(
      jsonResponse({ client_secret: { value: 'tok' } })
    );

    const { result } = renderHook(() => useLiveVoice(baseProps()));

    await act(async () => {
      await result.current.activate();
    });

    expect(result.current.isActive).toBe(true);
  });

  it('errors when the session endpoint returns a non-ok status', async () => {
    mockDoFetch.mockResolvedValue(jsonResponse({}, false, 500));

    const { result } = renderHook(() => useLiveVoice(baseProps()));

    await act(async () => {
      await result.current.activate();
    });

    expect(result.current.isActive).toBe(false);
    expect(result.current.error).toMatch(/Session endpoint returned 500/);
  });

  it('errors when the session response has no client_secret', async () => {
    mockDoFetch.mockResolvedValue(jsonResponse({ client_secret: {} }));

    const { result } = renderHook(() => useLiveVoice(baseProps()));

    await act(async () => {
      await result.current.activate();
    });

    expect(result.current.error).toMatch(/No client_secret/);
  });

  it('maps NotAllowedError from getUserMedia to a friendly permission message', async () => {
    mockDoFetch.mockResolvedValue(
      jsonResponse({ client_secret: { value: 'tok' } })
    );
    const err = new Error('blocked');
    err.name = 'NotAllowedError';
    getUserMediaMock.mockRejectedValue(err);

    const { result } = renderHook(() => useLiveVoice(baseProps()));

    await act(async () => {
      await result.current.activate();
    });

    expect(result.current.error).toMatch(/Microphone permission denied/i);
  });

  it('re-throws unexpected getUserMedia errors into the error state', async () => {
    mockDoFetch.mockResolvedValue(
      jsonResponse({ client_secret: { value: 'tok' } })
    );
    getUserMediaMock.mockRejectedValue(new Error('hardware exploded'));

    const { result } = renderHook(() => useLiveVoice(baseProps()));

    await act(async () => {
      await result.current.activate();
    });

    expect(result.current.error).toMatch(/hardware exploded/);
  });

  it('errors when the SDP exchange returns a non-ok status', async () => {
    mockDoFetch.mockResolvedValue(
      jsonResponse({ client_secret: { value: 'tok' } })
    );
    fetchMock.mockResolvedValue({ ok: false, status: 403, text: vi.fn() });

    const { result } = renderHook(() => useLiveVoice(baseProps()));

    await act(async () => {
      await result.current.activate();
    });

    expect(result.current.error).toMatch(/SDP exchange returned 403/);
  });
});

describe('useLiveVoice - deactivate', () => {
  it('tears down the session and resets all state', async () => {
    mockDoFetch.mockResolvedValue(
      jsonResponse({ client_secret: { value: 'tok' } })
    );

    const { result } = renderHook(() => useLiveVoice(baseProps()));

    await act(async () => {
      await result.current.activate();
    });
    expect(result.current.isActive).toBe(true);
    const micStream = lastPc._senders[0].track;

    act(() => {
      result.current.deactivate();
    });

    expect(result.current.isActive).toBe(false);
    expect(result.current.isListening).toBe(false);
    expect(result.current.transcript).toBe('');
    expect(micStream.stop).toHaveBeenCalled();
  });
});

describe('useLiveVoice - data channel messages', () => {
  const activateHook = async (props = baseProps()) => {
    mockDoFetch.mockResolvedValue(
      jsonResponse({ client_secret: { value: 'tok' } })
    );
    const utils = renderHook(() => useLiveVoice(props));
    await act(async () => {
      await utils.result.current.activate();
    });
    return utils;
  };

  it('ignores messages with invalid JSON', async () => {
    const { result } = await activateHook();
    act(() => {
      lastPc.dc.onmessage({ data: 'not-json{' });
    });
    expect(result.current.transcript).toBe('');
  });

  it('handles a completed transcription and forwards it to onUserTranscript', async () => {
    const props = baseProps();
    const { result } = await activateHook(props);

    act(() => {
      lastPc.dc.onmessage({
        data: JSON.stringify({
          type: 'conversation.item.input_audio_transcription.completed',
          transcript: '  hello world  ',
        }),
      });
    });

    expect(result.current.transcript).toBe('hello world');
    expect(props.onUserTranscript).toHaveBeenCalledWith('hello world');
  });

  it('ignores empty transcripts', async () => {
    const props = baseProps();
    const { result } = await activateHook(props);

    act(() => {
      lastPc.dc.onmessage({
        data: JSON.stringify({
          type: 'conversation.item.input_audio_transcription.completed',
          transcript: '   ',
        }),
      });
    });

    expect(result.current.transcript).toBe('');
    expect(props.onUserTranscript).not.toHaveBeenCalled();
  });

  it('deactivates and surfaces an error after too many pending user turns', async () => {
    const props = { ...baseProps(), maxPendingUserTurnsBeforeCutoff: 2 };
    const { result } = await activateHook(props);

    const sendTranscript = (text) =>
      act(() => {
        lastPc.dc.onmessage({
          data: JSON.stringify({
            type: 'conversation.item.input_audio_transcription.completed',
            transcript: text,
          }),
        });
      });

    sendTranscript('first');
    sendTranscript('second');

    await waitFor(() => {
      expect(result.current.error).toMatch(/Voice input stopped after 2 messages/);
    });
    expect(result.current.isActive).toBe(false);
  });

  it('handles speech_started barge-in: warms TTS, aborts current turn, shows interim dots', async () => {
    const props = baseProps();
    const { result } = await activateHook(props);

    // Do NOT call onopen here: the initial grace window (ignoreSpeechStartedUntil)
    // stays at 0, so a speech_started event is treated as a genuine barge-in.
    act(() => {
      lastPc.dc.onmessage({
        data: JSON.stringify({ type: 'input_audio_buffer.speech_started' }),
      });
    });

    await waitFor(() => {
      expect(result.current.interimTranscript).toBe('●●●');
    });
    expect(props.onAbortCurrentTurn).toHaveBeenCalled();
    // warmup synthesize request fired
    const warm = mockDoFetch.mock.calls.find((c) =>
      String(c[0]).includes('/voice/synthesize')
    );
    expect(warm).toBeTruthy();
  });

  it('ignores speech_started during the post-activation grace window', async () => {
    const props = baseProps();
    const { result } = await activateHook(props);

    // onopen sets ignoreSpeechStartedUntil to ~now+900ms (grace window).
    act(() => {
      lastPc.dc.onopen();
    });

    act(() => {
      lastPc.dc.onmessage({
        data: JSON.stringify({ type: 'input_audio_buffer.speech_started' }),
      });
    });

    // Within grace window => barge-in suppressed, no interim dots.
    expect(result.current.interimTranscript).toBe('');
    expect(props.onAbortCurrentTurn).not.toHaveBeenCalled();
  });

  it('logs realtime error events without throwing', async () => {
    const { result } = await activateHook();
    act(() => {
      lastPc.dc.onmessage({
        data: JSON.stringify({ type: 'error', error: { message: 'boom' } }),
      });
    });
    // No state change; just exercising the branch.
    expect(result.current.isActive).toBe(true);
  });
});

describe('useLiveVoice - voice summary TTS playback', () => {
  it('plays a buffered TTS summary and records it as last played', async () => {
    mockDoFetch.mockImplementation((url) => {
      if (String(url).includes('/voice/synthesize')) {
        return Promise.resolve(blobResponse());
      }
      return Promise.resolve(jsonResponse({ client_secret: { value: 'tok' } }));
    });

    const props = { ...baseProps(), voiceSummarySource: 'Read this aloud' };
    const { result } = renderHook((p) => useLiveVoice(p), { initialProps: props });

    await act(async () => {
      await result.current.activate();
    });

    await waitFor(() => {
      expect(result.current.isSpeaking).toBe(false);
    });

    // synthesize fetch happened for the summary
    const synthCall = mockDoFetch.mock.calls.find(
      (c) =>
        String(c[0]).includes('/voice/synthesize') &&
        JSON.parse(c[1].body).text === 'Read this aloud'
    );
    expect(synthCall).toBeTruthy();
  });

  it('retries via summaryRetryToken when buffered TTS fetch returns non-ok', async () => {
    let synthCalls = 0;
    mockDoFetch.mockImplementation((url) => {
      if (String(url).includes('/voice/synthesize')) {
        synthCalls += 1;
        return Promise.resolve(blobResponse(false, 502));
      }
      return Promise.resolve(jsonResponse({ client_secret: { value: 'tok' } }));
    });

    const props = { ...baseProps(), voiceSummarySource: 'Retry me' };
    const { result } = renderHook((p) => useLiveVoice(p), { initialProps: props });

    await act(async () => {
      await result.current.activate();
    });

    // first attempt fails -> retry token bumps -> second attempt -> stops at attempt 2
    await waitFor(() => {
      expect(synthCalls).toBeGreaterThanOrEqual(2);
    });
    expect(result.current.isSpeaking).toBe(false);
  });

  it('does not replay the same summary that was already played', async () => {
    mockDoFetch.mockImplementation((url) => {
      if (String(url).includes('/voice/synthesize')) {
        return Promise.resolve(blobResponse());
      }
      return Promise.resolve(jsonResponse({ client_secret: { value: 'tok' } }));
    });

    const props = { ...baseProps(), voiceSummarySource: 'Same text' };
    const { result, rerender } = renderHook((p) => useLiveVoice(p), {
      initialProps: props,
    });

    await act(async () => {
      await result.current.activate();
    });

    await waitFor(() => expect(result.current.isSpeaking).toBe(false));

    const callsAfterFirst = mockDoFetch.mock.calls.filter((c) =>
      String(c[0]).includes('/voice/synthesize')
    ).length;

    // Re-render with the SAME summary -> should not synthesize again.
    rerender({ ...props });
    await act(async () => {
      await Promise.resolve();
    });

    const callsAfterRerender = mockDoFetch.mock.calls.filter((c) =>
      String(c[0]).includes('/voice/synthesize')
    ).length;

    expect(callsAfterRerender).toBe(callsAfterFirst);
  });
});

describe('useLiveVoice - streaming TTS playback path', () => {
  it('uses MediaSource streaming when supported, then resolves', async () => {
    // Build a fake MediaSource. The hook calls appendBuffer(value) and THEN
    // registers the 'updateend' listener, so the fake must read the listener at
    // fire-time (inside the microtask), not at appendBuffer() call-time.
    class FakeSourceBuffer {
      constructor() {
        this.updating = false;
        this._listeners = {};
      }
      appendBuffer() {
        // fire updateend on the next microtask, reading the (by-then registered)
        // once-listener and consuming it.
        Promise.resolve().then(() => {
          const handler = this._listeners.updateend;
          this._listeners.updateend = undefined;
          if (handler) {
            handler();
          }
        });
      }
      addEventListener(type, cb) {
        this._listeners[type] = cb;
      }
    }
    class FakeMediaSource {
      constructor() {
        this.readyState = 'open';
        this._sb = new FakeSourceBuffer();
        this._open = null;
      }
      addEventListener(type, cb) {
        if (type === 'sourceopen') {
          this._open = cb;
          // fire on next tick
          Promise.resolve().then(() => cb());
        }
      }
      addSourceBuffer() {
        return this._sb;
      }
      endOfStream() {
        this.readyState = 'ended';
      }
    }
    FakeMediaSource.isTypeSupported = vi.fn().mockReturnValue(true);
    vi.stubGlobal('MediaSource', FakeMediaSource);
    window.MediaSource = FakeMediaSource;

    // streaming reader: one chunk then done
    let read = 0;
    const reader = {
      read: vi.fn().mockImplementation(() => {
        read += 1;
        if (read === 1) {
          return Promise.resolve({ done: false, value: new Uint8Array([1, 2, 3]) });
        }
        return Promise.resolve({ done: true, value: undefined });
      }),
      cancel: vi.fn().mockResolvedValue(undefined),
    };

    mockDoFetch.mockImplementation((url) => {
      if (String(url).includes('/voice/synthesize')) {
        const resp = {
          ok: true,
          status: 200,
          body: { getReader: () => reader },
          blob: vi.fn().mockResolvedValue(new Blob(['x'])),
        };
        resp.clone = vi.fn().mockReturnValue(resp);
        return Promise.resolve(resp);
      }
      return Promise.resolve(jsonResponse({ client_secret: { value: 'tok' } }));
    });

    const props = { ...baseProps(), voiceSummarySource: 'Stream this' };
    const { result } = renderHook((p) => useLiveVoice(p), { initialProps: props });

    await act(async () => {
      await result.current.activate();
    });

    await waitFor(() => {
      expect(reader.read).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(result.current.isSpeaking).toBe(false);
    });
  });
});

describe('useLiveVoice - iOS detection disables streaming', () => {
  it('treats an iPad-class device as iOS and uses buffered playback', async () => {
    Object.defineProperty(global.navigator, 'platform', {
      configurable: true,
      value: 'MacIntel',
    });
    Object.defineProperty(global.navigator, 'maxTouchPoints', {
      configurable: true,
      value: 5,
    });

    class FakeMediaSource {}
    FakeMediaSource.isTypeSupported = vi.fn().mockReturnValue(true);
    vi.stubGlobal('MediaSource', FakeMediaSource);
    window.MediaSource = FakeMediaSource;

    mockDoFetch.mockImplementation((url) => {
      if (String(url).includes('/voice/synthesize')) {
        return Promise.resolve(blobResponse());
      }
      return Promise.resolve(jsonResponse({ client_secret: { value: 'tok' } }));
    });

    const props = { ...baseProps(), voiceSummarySource: 'iOS summary' };
    const { result } = renderHook((p) => useLiveVoice(p), { initialProps: props });

    await act(async () => {
      await result.current.activate();
    });

    await waitFor(() => expect(result.current.isSpeaking).toBe(false));
    // streaming wasn't attempted -> isTypeSupported never reached because iOS short-circuits
  });
});

describe('useLiveVoice - cleanup on unmount', () => {
  it('tears down the playback audio element on unmount', async () => {
    mockDoFetch.mockResolvedValue(
      jsonResponse({ client_secret: { value: 'tok' } })
    );
    const { result, unmount } = renderHook(() => useLiveVoice(baseProps()));

    await act(async () => {
      await result.current.activate();
    });

    // unmount should not throw and should run teardown
    expect(() => unmount()).not.toThrow();
  });
});
