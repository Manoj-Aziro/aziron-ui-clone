import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const authFetchMock = vi.fn();
const roomConnectMock = vi.fn();
const publishTrackMock = vi.fn();

vi.mock('@/lib/apiClient', () => ({
  authFetch: (...args) => authFetchMock(...args),
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: () => 'http://127.0.0.1:8081',
}));

vi.mock('livekit-client', () => {
  class MockRoom {
    constructor() {
      this.localParticipant = { publishTrack: publishTrackMock };
    }
    on() {}
    async connect(...args) {
      return roomConnectMock(...args);
    }
    async disconnect() {}
  }

  return {
    Room: MockRoom,
    RoomEvent: { Disconnected: 'disconnected' },
    Track: { Source: { Microphone: 'microphone' } },
  };
});

import { useLiveVoice } from '../use-live-voice';

class MockRTCPeerConnection {
  constructor() {
    this.localDescription = null;
  }

  addTrack() {}

  createDataChannel() {
    return {
      close() {},
      send() {},
      onmessage: null,
      onopen: null,
      onclose: null,
    };
  }

  async createOffer() {
    return { type: 'offer', sdp: 'mock-offer-sdp' };
  }

  async setLocalDescription(description) {
    this.localDescription = description;
  }

  async setRemoteDescription() {}

  close() {}
}

describe('useLiveVoice activation', () => {
  beforeEach(() => {
    authFetchMock.mockReset();
    roomConnectMock.mockReset();
    publishTrackMock.mockReset();
    vi.restoreAllMocks();

    window.RTCPeerConnection = MockRTCPeerConnection;
    window.Audio = class {
      constructor() {
        this.src = '';
        this.preload = '';
        this.playsInline = false;
        this.muted = false;
        this.currentTime = 0;
        this.onended = null;
        this.onerror = null;
      }
      setAttribute() {}
      async play() {}
      pause() {}
      removeAttribute() {}
      load() {}
    };

    Object.defineProperty(window, 'MediaSource', {
      configurable: true,
      value: {
        isTypeSupported: () => true,
      },
    });

    Object.defineProperty(globalThis.navigator, 'permissions', {
      configurable: true,
      value: {
        query: vi.fn().mockResolvedValue({ state: 'granted' }),
      },
    });

    Object.defineProperty(globalThis.navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: vi.fn(), enabled: true }],
          getAudioTracks: () => [{ kind: 'audio', enabled: true }],
        }),
      },
    });

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      text: vi.fn().mockResolvedValue('mock-answer-sdp'),
    });
  });

  it('uses the current OpenAI realtime calls endpoint during activation', async () => {
    authFetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        client_secret: { value: 'ephemeral-token' },
        livekit_session: { url: 'ws://127.0.0.1:7880', token: 'livekit-token' },
      }),
    });

    const { result } = renderHook(() =>
      useLiveVoice({
        agentId: 'agent-123',
        webSearchEnabled: true,
        databaseIds: ['db-1'],
        vectordbCollections: ['col-1'],
      })
    );

    await act(async () => {
      await result.current.activate();
    });

    await waitFor(() => {
      expect(result.current.isActive).toBe(true);
    });

    expect(authFetchMock).toHaveBeenCalledTimes(1);
    expect(authFetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:8081/api/v1/voice/session',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          agent_id: 'agent-123',
          web_search_enabled: true,
          database_ids: ['db-1'],
          vectordb_collections: ['col-1'],
          language_mode: 'english',
          language: 'en',
          suppression_profile: 'aggressive',
        }),
      })
    );
    expect(roomConnectMock).toHaveBeenCalledWith('ws://127.0.0.1:7880', 'livekit-token');
    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.openai.com/v1/realtime/calls',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer ephemeral-token',
          'Content-Type': 'application/sdp',
        }),
        body: 'mock-offer-sdp',
      })
    );
  });
});
