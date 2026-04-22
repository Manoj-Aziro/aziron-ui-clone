import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { API_ENDPOINTS } from '@/constants';
import { authFetch } from '@/lib/apiClient';
import { buildLiveVoiceRealtimeSession } from '@/lib/live-voice-config';

import { shouldIgnoreLiveVoiceSpeechStarted, useLiveVoice } from '../use-live-voice';

vi.mock('@/constants', () => ({
  API_ENDPOINTS: {
    VOICE: {
      SYNTHESIZE: '/voice/synthesize',
      SESSION: '/voice/session',
    },
  },
}));

vi.mock('@/lib/apiClient', () => ({
  authFetch: vi.fn(),
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: vi.fn(() => 'https://backend.test'),
}));

vi.mock('@/lib/live-voice-config', () => ({
  LIVE_VOICE_REALTIME_MODEL: 'tt-1-hd',
  LIVE_VOICE_TTS_VOICE: 'nova',
  LIVE_VOICE_UI_LOCALE: 'en-IN',
  buildLiveVoiceRealtimeSession: vi.fn(() => ({ mode: 'mock-live-session' })),
}));

let mockDc;
let mockPc;
let mockTrack;
let mockAudioTrack;
let mockAudioElement;

class MockRTCPeerConnection {
  constructor() {
    this.addTrack = vi.fn();
    this.createOffer = vi.fn().mockResolvedValue({ sdp: 'offer-sdp' });
    this.setLocalDescription = vi.fn().mockResolvedValue();
    this.setRemoteDescription = vi.fn().mockResolvedValue();
    this.removeTrack = vi.fn();
    this.close = vi.fn();
    this.getSenders = vi.fn(() => [{ id: 'sender-1' }]);
    mockPc = this;
  }

  createDataChannel() {
    mockDc = {
      send: vi.fn(),
      close: vi.fn(),
      onopen: null,
      onclose: null,
      onmessage: null,
    };
    return mockDc;
  }
}

const makeSessionResponse = () => ({
  ok: true,
  json: async () => ({ client_secret: { value: 'token-123' } }),
});

const makeTtsResponse = () => ({
  ok: true,
  blob: async () => new Blob(['audio'], { type: 'audio/mpeg' }),
});

const setupBrowserMocks = () => {
  mockTrack = { stop: vi.fn(), enabled: true };
  mockAudioTrack = { enabled: true };

  Object.defineProperty(window, 'RTCPeerConnection', {
    configurable: true,
    writable: true,
    value: MockRTCPeerConnection,
  });

  Object.defineProperty(navigator, 'permissions', {
    configurable: true,
    value: {
      query: vi.fn().mockResolvedValue({ state: 'granted' }),
    },
  });

  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn().mockResolvedValue({
        getTracks: () => [mockTrack],
        getAudioTracks: () => [mockAudioTrack],
      }),
    },
  });

  const audio = {
    preload: 'none',
    playsInline: false,
    muted: false,
    src: '',
    currentTime: 0,
    onended: null,
    onerror: null,
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
    load: vi.fn(),
    pause: vi.fn(),
    play: vi.fn().mockResolvedValue(),
  };
  mockAudioElement = audio;

  function MockAudio() {
    return audio;
  }

  Object.defineProperty(window, 'Audio', {
    configurable: true,
    writable: true,
    value: MockAudio,
  });

  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:audio-url');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

  vi.spyOn(window, 'fetch').mockResolvedValue({
    ok: true,
    text: async () => 'answer-sdp',
  });
};

describe('useLiveVoice', () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    setupBrowserMocks();
  });

  it('activates, handles data channel messages, and enforces pending user turn cutoff', async () => {
    vi.mocked(authFetch)
      .mockResolvedValueOnce(makeSessionResponse())
      .mockResolvedValueOnce(makeTtsResponse());

    const onUserTranscript = vi.fn();
    const onAbortCurrentTurn = vi.fn();

    const { result } = renderHook(() =>
      useLiveVoice({
        conversationKind: 'agent',
        maxPendingUserTurnsBeforeCutoff: 1,
        onUserTranscript,
        onAbortCurrentTurn,
      })
    );

    await act(async () => {
      await result.current.activate();
    });

    expect(result.current.isActive).toBe(true);

    const nowSpy = vi.spyOn(Date, 'now');

    act(() => {
      nowSpy.mockReturnValue(1000);
      mockDc.onopen();
    });

    expect(buildLiveVoiceRealtimeSession).toHaveBeenCalledWith({ conversationKind: 'agent' });

    expect(result.current.isListening).toBe(true);
    expect(mockDc.send).toHaveBeenCalledWith(
      JSON.stringify({
        type: 'session.update',
        session: { mode: 'mock-live-session' },
      })
    );

    act(() => {
      nowSpy.mockReturnValue(2500);
      mockDc.onmessage({
        data: JSON.stringify({ type: 'input_audio_buffer.speech_started' }),
      });
    });

    expect(onAbortCurrentTurn).toHaveBeenCalled();
    expect(result.current.interimTranscript).toBe('●●●');

    act(() => {
      nowSpy.mockReturnValue(3000);
      mockDc.onmessage({
        data: JSON.stringify({
          type: 'conversation.item.input_audio_transcription.completed',
          transcript: ' hello there ',
        }),
      });
    });

    await waitFor(() => {
      expect(onUserTranscript).toHaveBeenCalledWith('hello there');
      expect(result.current.isActive).toBe(false);
      expect(result.current.error).toContain('Voice input stopped after 1 messages');
    });

    nowSpy.mockRestore();
  });

  it('deactivates and tears down media/data channel resources after activation', async () => {
    vi.mocked(authFetch).mockResolvedValueOnce(makeSessionResponse());

    const { result } = renderHook(() => useLiveVoice({}));

    await act(async () => {
      await result.current.activate();
    });

    act(() => {
      mockDc.onopen();
    });

    expect(result.current.isActive).toBe(true);
    expect(result.current.isListening).toBe(true);

    act(() => {
      result.current.deactivate();
    });

    expect(mockDc.close).toHaveBeenCalled();
    expect(mockTrack.stop).toHaveBeenCalled();
    expect(mockPc.removeTrack).toHaveBeenCalled();
    expect(mockPc.close).toHaveBeenCalled();
    expect(result.current.isActive).toBe(false);
    expect(result.current.isListening).toBe(false);
    expect(result.current.transcript).toBe('');
    expect(result.current.currentSentence).toBe('');
  });

  it('surfaces session endpoint failures while activating', async () => {
    vi.mocked(authFetch).mockResolvedValueOnce({ ok: false, status: 503 });

    const { result } = renderHook(() => useLiveVoice({}));

    await act(async () => {
      await result.current.activate();
    });

    expect(result.current.isActive).toBe(false);
    expect(result.current.error).toBe('Session endpoint returned 503');
  });

  it('maps getUserMedia denial into a user-friendly microphone error', async () => {
    vi.mocked(authFetch).mockResolvedValueOnce(makeSessionResponse());
    navigator.mediaDevices.getUserMedia.mockRejectedValueOnce({ name: 'NotAllowedError' });

    const { result } = renderHook(() => useLiveVoice({}));

    await act(async () => {
      await result.current.activate();
    });

    expect(result.current.isActive).toBe(false);
    expect(result.current.error).toBe(
      'Microphone permission denied. Please allow microphone access in your browser settings.'
    );
  });

  it('surfaces missing realtime session token errors', async () => {
    vi.mocked(authFetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({}),
    });

    const { result } = renderHook(() => useLiveVoice({}));

    await act(async () => {
      await result.current.activate();
    });

    expect(result.current.isActive).toBe(false);
    expect(result.current.error).toBe('No client_secret in session response');
  });

  it('surfaces permission-denied error from browser microphone permissions', async () => {
    navigator.permissions.query.mockResolvedValueOnce({ state: 'denied' });

    const { result } = renderHook(() => useLiveVoice({}));

    await act(async () => {
      await result.current.activate();
    });

    expect(result.current.isActive).toBe(false);
    expect(result.current.error).toBe('Microphone access is denied in browser settings');
  });

  it('handles data channel close, malformed payloads, and explicit realtime errors safely', async () => {
    vi.mocked(authFetch).mockResolvedValueOnce(makeSessionResponse());
    const onUserTranscript = vi.fn();

    const { result } = renderHook(() => useLiveVoice({ onUserTranscript }));

    await act(async () => {
      await result.current.activate();
    });

    act(() => {
      mockDc.onopen();
      mockDc.onclose();
    });

    expect(result.current.isListening).toBe(false);

    act(() => {
      mockDc.onmessage({ data: '{not-json}' });
      mockDc.onmessage({
        data: JSON.stringify({
          type: 'conversation.item.input_audio_transcription.completed',
          transcript: '   ',
        }),
      });
      mockDc.onmessage({
        data: JSON.stringify({ type: 'error', error: { message: 'test realtime error' } }),
      });
    });

    expect(onUserTranscript).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(
      '[LiveVoice] Realtime error event:',
      expect.objectContaining({ message: 'test realtime error' })
    );
  });

  it('plays voice summary via TTS when active and avoids replaying same summary', async () => {
    vi.mocked(authFetch)
      .mockResolvedValueOnce(makeSessionResponse())
      .mockResolvedValueOnce(makeTtsResponse());

    const { result, rerender } = renderHook(
      ({ summary }) => useLiveVoice({ voiceSummarySource: summary }),
      { initialProps: { summary: null } }
    );

    await act(async () => {
      await result.current.activate();
    });

    act(() => {
      rerender({ summary: 'Summary to speak' });
    });

    await waitFor(() => {
      expect(authFetch).toHaveBeenCalledWith(
        `https://backend.test${API_ENDPOINTS.VOICE.SYNTHESIZE}`,
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ text: 'Summary to speak', voice: 'nova' }),
        })
      );
      expect(result.current.currentSentence).toBe('Summary to speak');
    });

    act(() => {
      mockAudioElement.onended?.();
    });

    await waitFor(() => {
      expect(result.current.currentSentence).toBe('');
    });

    const ttsCallsAfterFirstPlay = vi
      .mocked(authFetch)
      .mock.calls.filter(([url]) => String(url).includes(API_ENDPOINTS.VOICE.SYNTHESIZE)).length;

    act(() => {
      rerender({ summary: 'Summary to speak' });
    });

    const ttsCallsAfterSecondRender = vi
      .mocked(authFetch)
      .mock.calls.filter(([url]) => String(url).includes(API_ENDPOINTS.VOICE.SYNTHESIZE)).length;

    expect(ttsCallsAfterSecondRender).toBe(ttsCallsAfterFirstPlay);
  });
});

describe('shouldIgnoreLiveVoiceSpeechStarted', () => {
  it('ignores speech_started during the initial post-activation grace window', () => {
    expect(
      shouldIgnoreLiveVoiceSpeechStarted({
        now: 1000,
        ignoreSpeechStartedUntil: 1500,
        suppressUntil: 0,
        isSpeaking: false,
      })
    ).toBe(true);
  });

  it('ignores speech_started during cooldown when the assistant is not speaking', () => {
    expect(
      shouldIgnoreLiveVoiceSpeechStarted({
        now: 1000,
        ignoreSpeechStartedUntil: 0,
        suppressUntil: 1500,
        isSpeaking: false,
      })
    ).toBe(true);
  });

  it('still allows true barge-in while the assistant is speaking', () => {
    expect(
      shouldIgnoreLiveVoiceSpeechStarted({
        now: 1000,
        ignoreSpeechStartedUntil: 1500,
        suppressUntil: 1500,
        isSpeaking: true,
      })
    ).toBe(false);
  });

  it('allows speech_started once the grace window has passed', () => {
    expect(
      shouldIgnoreLiveVoiceSpeechStarted({
        now: 2000,
        ignoreSpeechStartedUntil: 1500,
        suppressUntil: 1500,
        isSpeaking: false,
      })
    ).toBe(false);
  });
});
