import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Mocks for the hook's @/ imports.
// ---------------------------------------------------------------------------

const authFetchMock = vi.fn();

vi.mock('@/lib/apiClient', () => ({
  authFetch: (...args) => authFetchMock(...args),
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: () => 'http://backend.test',
}));

vi.mock('@/constants', () => ({
  API_ENDPOINTS: {
    VOICE: { SYNTHESIZE: '/api/v1/voice/synthesize' },
  },
}));

import { useVoiceSynthesis } from '../use-voice-synthesis';

// ---------------------------------------------------------------------------
// Controllable browser-API fakes.
// ---------------------------------------------------------------------------

// A tiny EventTarget-ish helper for addEventListener('updateend', ...).
function makeEmitter() {
  const listeners = {};
  return {
    addEventListener(type, cb /*, opts */) {
      (listeners[type] = listeners[type] || []).push(cb);
    },
    emit(type, ev) {
      const cbs = listeners[type] || [];
      // {once:true} semantics: clear before invoking so re-adds during the
      // callback survive.
      listeners[type] = [];
      cbs.forEach((cb) => cb(ev));
    },
    _listeners: listeners,
  };
}

// Track the most-recently-created instances so tests can drive them.
let lastMediaSource;
let lastAudio;
let lastSourceBuffer;
let lastReader;
let lastAbortController;
let createObjectURLSpy;
let revokeObjectURLSpy;

function makeSourceBuffer({ updating = false, appendThrows = false } = {}) {
  const emitter = makeEmitter();
  return {
    updating,
    appendBuffer: vi.fn(() => {
      if (appendThrows) throw new Error('append failed');
    }),
    addEventListener: emitter.addEventListener,
    emit: emitter.emit,
    _emitter: emitter,
  };
}

class FakeMediaSource {
  constructor() {
    this._emitter = makeEmitter();
    this.addEventListener = this._emitter.addEventListener;
    this.endOfStream = vi.fn();
    this._addSourceBufferThrows = false;
    this._sourceBufferOpts = {};
    lastMediaSource = this;
  }

  addSourceBuffer() {
    if (this._addSourceBufferThrows) {
      throw new Error('cannot add source buffer');
    }
    lastSourceBuffer = makeSourceBuffer(this._sourceBufferOpts);
    return lastSourceBuffer;
  }

  emit(type, ev) {
    this._emitter.emit(type, ev);
  }
}

class FakeAudio {
  constructor() {
    this.src = '';
    this.onended = null;
    this.onerror = null;
    this.pause = vi.fn();
    this.play = vi.fn().mockResolvedValue(undefined);
    lastAudio = this;
  }
}

class FakeAbortController {
  constructor() {
    this.signal = { aborted: false };
    this.abort = vi.fn(() => {
      this.signal.aborted = true;
    });
    lastAbortController = this;
  }
}

// Build a fake streaming Response body whose reader yields chunks the test
// controls via a queue of {done,value} resolutions.
function makeResponse({ ok = true, readResults = [], readThrows = false } = {}) {
  let idx = 0;
  lastReader = {
    cancel: vi.fn(),
    read: vi.fn(() => {
      if (readThrows) return Promise.reject(new Error('read failed'));
      const next = readResults[idx] ?? { done: true, value: undefined };
      idx += 1;
      return Promise.resolve(next);
    }),
  };
  return {
    ok,
    body: { getReader: () => lastReader },
  };
}

beforeEach(() => {
  lastMediaSource = undefined;
  lastAudio = undefined;
  lastSourceBuffer = undefined;
  lastReader = undefined;
  lastAbortController = undefined;

  authFetchMock.mockReset();

  vi.stubGlobal('MediaSource', FakeMediaSource);
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('AbortController', FakeAbortController);
  // Ensure window.* references resolve to our fakes too.
  window.MediaSource = FakeMediaSource;
  window.Audio = FakeAudio;
  window.AbortController = FakeAbortController;

  createObjectURLSpy = vi.fn(() => 'blob:fake-url');
  revokeObjectURLSpy = vi.fn();
  if (!window.URL) window.URL = {};
  window.URL.createObjectURL = createObjectURLSpy;
  window.URL.revokeObjectURL = revokeObjectURLSpy;
  // global URL too (the hook uses bare URL.createObjectURL)
  globalThis.URL.createObjectURL = createObjectURLSpy;
  globalThis.URL.revokeObjectURL = revokeObjectURLSpy;

  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Flush microtasks so awaited promises in the hook settle.
const flush = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

describe('useVoiceSynthesis - speak buffering & sentence splitting', () => {
  it('ignores empty text (early return)', () => {
    authFetchMock.mockResolvedValue(makeResponse({ ok: false }));
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.speak(''));

    expect(authFetchMock).not.toHaveBeenCalled();
    expect(result.current.isSpeaking).toBe(false);
  });

  it('buffers an incomplete sentence without speaking', () => {
    authFetchMock.mockResolvedValue(makeResponse({ ok: false }));
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.speak('partial text no end'));

    // No sentence-ending delimiter yet -> nothing enqueued/fetched.
    expect(authFetchMock).not.toHaveBeenCalled();
  });

  it('does not speak a complete sentence shorter than MIN_SENTENCE_LENGTH', () => {
    authFetchMock.mockResolvedValue(makeResponse({ ok: false }));
    const { result } = renderHook(() => useVoiceSynthesis());

    // "Hi. " -> "Hi" is < 8 chars, filtered out.
    act(() => result.current.speak('Hi. '));

    expect(authFetchMock).not.toHaveBeenCalled();
  });

  it('enqueues and fetches a complete sentence >= MIN_SENTENCE_LENGTH', async () => {
    authFetchMock.mockResolvedValue(makeResponse({ ok: false }));
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.speak('Hello world here. '));

    await waitFor(() => expect(authFetchMock).toHaveBeenCalledTimes(1));
    const [url, opts] = authFetchMock.mock.calls[0];
    expect(url).toBe('http://backend.test/api/v1/voice/synthesize');
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body)).toEqual({ text: 'Hello world here.', voice: 'alloy' });
  });
});

describe('useVoiceSynthesis - flushPending', () => {
  it('does nothing when buffer is empty', () => {
    authFetchMock.mockResolvedValue(makeResponse({ ok: false }));
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.flushPending());

    expect(authFetchMock).not.toHaveBeenCalled();
  });

  it('force-speaks remaining buffered tail', async () => {
    authFetchMock.mockResolvedValue(makeResponse({ ok: false }));
    const { result } = renderHook(() => useVoiceSynthesis());

    // Tail too short to auto-speak but flushPending speaks whatever remains.
    act(() => result.current.speak('Buffered tail remaining'));
    expect(authFetchMock).not.toHaveBeenCalled();

    act(() => result.current.flushPending());

    await waitFor(() => expect(authFetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(authFetchMock.mock.calls[0][1].body).text).toBe('Buffered tail remaining');
  });
});

describe('useVoiceSynthesis - playSentence response handling', () => {
  it('returns early without playing when response is not ok', async () => {
    authFetchMock.mockResolvedValue(makeResponse({ ok: false }));
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.speak('Hello there friend. '));

    await waitFor(() => expect(authFetchMock).toHaveBeenCalled());
    await flush();

    // Never constructed MediaSource/Audio because resp.ok was false.
    expect(lastMediaSource).toBeUndefined();
    expect(lastAudio).toBeUndefined();
    // Drain finished -> not speaking.
    await waitFor(() => expect(result.current.isSpeaking).toBe(false));
  });

  it('plays a sentence: sourceopen -> append chunk -> audio.play -> done -> onended', async () => {
    authFetchMock.mockResolvedValue(
      makeResponse({
        ok: true,
        readResults: [
          { done: false, value: new Uint8Array([1, 2, 3]) },
          { done: true, value: undefined },
        ],
      })
    );
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.speak('Hello world spoken. '));

    await waitFor(() => expect(lastMediaSource).toBeDefined());
    await waitFor(() => expect(result.current.isSpeaking).toBe(true));
    expect(result.current.currentSentence).toBe('Hello world spoken.');
    expect(createObjectURLSpy).toHaveBeenCalled();

    // Fire sourceopen -> registers reader & pumps first chunk.
    await act(async () => {
      lastMediaSource.emit('sourceopen');
      await Promise.resolve();
    });

    await waitFor(() => expect(lastSourceBuffer).toBeDefined());
    await waitFor(() => expect(lastSourceBuffer.appendBuffer).toHaveBeenCalledTimes(1));

    // updateend after first append -> play() called, then next read (done).
    await act(async () => {
      lastSourceBuffer.emit('updateend');
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(lastAudio.play).toHaveBeenCalledTimes(1);
    // done branch -> endOfStream eventually.
    await waitFor(() => expect(lastMediaSource.endOfStream).toHaveBeenCalled());

    // Trigger audio.onended -> resolves playback, drain completes.
    await act(async () => {
      lastAudio.onended();
      await Promise.resolve();
    });

    expect(revokeObjectURLSpy).toHaveBeenCalled();
    await waitFor(() => expect(result.current.isSpeaking).toBe(false));
    await waitFor(() => expect(result.current.currentSentence).toBe(''));
  });

  it('rejects when addSourceBuffer throws (logs warning)', async () => {
    authFetchMock.mockResolvedValue(makeResponse({ ok: true, readResults: [{ done: true }] }));
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.speak('Another spoken sentence. '));

    await waitFor(() => expect(lastMediaSource).toBeDefined());
    lastMediaSource._addSourceBufferThrows = true;

    await act(async () => {
      lastMediaSource.emit('sourceopen');
      await Promise.resolve();
    });

    await waitFor(() => expect(console.warn).toHaveBeenCalled());
    await waitFor(() => expect(result.current.isSpeaking).toBe(false));
  });

  it('handles audio.onerror -> rejects and logs warning', async () => {
    authFetchMock.mockResolvedValue(makeResponse({ ok: true, readResults: [{ done: true }] }));
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.speak('Yet another spoken line. '));

    await waitFor(() => expect(lastAudio).toBeDefined());

    await act(async () => {
      lastAudio.onerror();
      await Promise.resolve();
    });

    expect(revokeObjectURLSpy).toHaveBeenCalled();
    await waitFor(() => expect(console.warn).toHaveBeenCalled());
    await waitFor(() => expect(result.current.isSpeaking).toBe(false));
  });

  it('swallows AbortError without logging a warning', async () => {
    const abortErr = Object.assign(new Error('aborted'), { name: 'AbortError' });
    authFetchMock.mockRejectedValue(abortErr);
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.speak('Aborted sentence here. '));

    await waitFor(() => expect(authFetchMock).toHaveBeenCalled());
    await flush();

    expect(console.warn).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.isSpeaking).toBe(false));
  });

  it('logs a warning for a non-abort fetch error', async () => {
    authFetchMock.mockRejectedValue(new Error('network down'));
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.speak('Failing sentence here. '));

    await waitFor(() => expect(console.warn).toHaveBeenCalled());
    await waitFor(() => expect(result.current.isSpeaking).toBe(false));
  });
});

describe('useVoiceSynthesis - pumpAudioStream branches', () => {
  it('cancels reader when stop requested before pumping', async () => {
    authFetchMock.mockResolvedValue(
      makeResponse({ ok: true, readResults: [{ done: false, value: new Uint8Array([9]) }] })
    );
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.speak('Stop me mid stream now. '));

    await waitFor(() => expect(lastMediaSource).toBeDefined());

    // Request stop so the first pump iteration takes the cancel branch.
    act(() => result.current.stop());

    await act(async () => {
      lastMediaSource.emit('sourceopen');
      await Promise.resolve();
    });

    expect(lastReader.cancel).toHaveBeenCalled();
    expect(lastMediaSource.endOfStream).toHaveBeenCalled();
  });

  it('resolves when reader.read throws', async () => {
    authFetchMock.mockResolvedValue(makeResponse({ ok: true, readThrows: true }));
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.speak('Reader will throw here. '));

    await waitFor(() => expect(lastMediaSource).toBeDefined());

    await act(async () => {
      lastMediaSource.emit('sourceopen');
      await Promise.resolve();
      await Promise.resolve();
    });

    // playback promise resolved; drain finishes.
    await waitFor(() => expect(result.current.isSpeaking).toBe(false));
  });

  it('waits for updating sourceBuffer before appending the chunk', async () => {
    authFetchMock.mockResolvedValue(
      makeResponse({
        ok: true,
        readResults: [
          { done: false, value: new Uint8Array([1]) },
          { done: true, value: undefined },
        ],
      })
    );
    const { result } = renderHook(() => useVoiceSynthesis());
    // Force sourceBuffer.updating === true initially.
    const { result: _ } = { result: null };
    void _;

    act(() => result.current.speak('Updating buffer branch test. '));

    await waitFor(() => expect(lastMediaSource).toBeDefined());
    lastMediaSource._sourceBufferOpts = { updating: true };

    await act(async () => {
      lastMediaSource.emit('sourceopen');
      await Promise.resolve();
    });

    // updating === true -> appendChunk deferred to 'updateend' on the buffer.
    expect(lastSourceBuffer.updating).toBe(true);
    expect(lastSourceBuffer.appendBuffer).not.toHaveBeenCalled();

    // Make it no longer updating and fire updateend -> appendChunk runs.
    lastSourceBuffer.updating = false;
    await act(async () => {
      lastSourceBuffer.emit('updateend');
      await Promise.resolve();
    });

    expect(lastSourceBuffer.appendBuffer).toHaveBeenCalled();
  });

  it('resolves when appendBuffer throws', async () => {
    authFetchMock.mockResolvedValue(
      makeResponse({ ok: true, readResults: [{ done: false, value: new Uint8Array([5]) }] })
    );
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.speak('Append will throw error. '));

    await waitFor(() => expect(lastMediaSource).toBeDefined());
    lastMediaSource._sourceBufferOpts = { appendThrows: true };

    await act(async () => {
      lastMediaSource.emit('sourceopen');
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(lastSourceBuffer.appendBuffer).toHaveBeenCalled();
    // playback resolved despite append failure.
    await waitFor(() => expect(result.current.isSpeaking).toBe(false));
  });

  it('endOfStream waits for updateend when sourceBuffer is updating at done', async () => {
    authFetchMock.mockResolvedValue(
      makeResponse({ ok: true, readResults: [{ done: true, value: undefined }] })
    );
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.speak('Done while updating now. '));

    await waitFor(() => expect(lastMediaSource).toBeDefined());
    lastMediaSource._sourceBufferOpts = { updating: true };

    await act(async () => {
      lastMediaSource.emit('sourceopen');
      await Promise.resolve();
      await Promise.resolve();
    });

    // done branch with updating buffer -> endOfStream deferred to updateend.
    expect(lastMediaSource.endOfStream).not.toHaveBeenCalled();

    await act(async () => {
      lastSourceBuffer.emit('updateend');
      await Promise.resolve();
    });

    expect(lastMediaSource.endOfStream).toHaveBeenCalled();
  });
});

describe('useVoiceSynthesis - stop', () => {
  it('aborts in-flight fetch, pauses audio and resets state', async () => {
    authFetchMock.mockResolvedValue(makeResponse({ ok: true, readResults: [{ done: true }] }));
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.speak('Sentence to be stopped. '));

    await waitFor(() => expect(lastAudio).toBeDefined());
    await waitFor(() => expect(lastAbortController).toBeDefined());

    act(() => result.current.stop());

    expect(lastAbortController.abort).toHaveBeenCalled();
    expect(lastAudio.pause).toHaveBeenCalled();
    expect(revokeObjectURLSpy).toHaveBeenCalled();
    expect(result.current.isSpeaking).toBe(false);
    expect(result.current.currentSentence).toBe('');
  });

  it('is safe to call when nothing is active', () => {
    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => result.current.stop());

    expect(result.current.isSpeaking).toBe(false);
    expect(result.current.currentSentence).toBe('');
  });
});
