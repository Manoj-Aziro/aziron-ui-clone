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

let lastDataChannel = null;

class MockRTCPeerConnection {
  constructor() {
    this.localDescription = null;
  }

  addTrack() {}

  createDataChannel() {
    lastDataChannel = {
      readyState: 'open',
      close() {},
      send: vi.fn(),
      onmessage: null,
      onopen: null,
      onclose: null,
    };
    return lastDataChannel;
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

describe('useLiveVoice realtime tool bridge', () => {
  beforeEach(() => {
    authFetchMock.mockReset();
    roomConnectMock.mockReset();
    publishTrackMock.mockReset();
    vi.restoreAllMocks();
    lastDataChannel = null;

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

  it('discovers tools, executes MCP tool calls, and delivers the final assistant text', async () => {
    const onAssistantResponse = vi.fn();

    authFetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          client_secret: { value: 'ephemeral-token' },
          livekit_session: { url: 'ws://127.0.0.1:7880', token: 'livekit-token' },
          tools: [
            {
              name: 'read_file',
              description: 'Read a file',
              parameters: {
                type: 'object',
                properties: {
                  path: { type: 'string' },
                },
              },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          tool_name: 'read_file',
          result: {
            content: 'tool result text',
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
        }),
      });

    const { result } = renderHook(() =>
      useLiveVoice({
        agentId: 'agent-123',
        conversationId: 'conversation-123',
        onAssistantResponse,
      })
    );

    await act(async () => {
      await result.current.activate();
    });

    await waitFor(() => {
      expect(result.current.isActive).toBe(true);
    });

    await act(async () => {
      lastDataChannel.onopen?.();
    });

    expect(lastDataChannel.send).toHaveBeenCalledWith(expect.stringContaining('"tools"'));
    expect(lastDataChannel.send).toHaveBeenCalledWith(expect.stringContaining('"read_file"'));

    await act(async () => {
      result.current.submitTextTurn('Read the file');
    });

    expect(lastDataChannel.send).toHaveBeenCalledWith(
      expect.stringContaining('"conversation.item.create"')
    );
    expect(lastDataChannel.send).toHaveBeenCalledWith(expect.stringContaining('"response.create"'));

    await act(async () => {
      lastDataChannel.onmessage?.({
        data: JSON.stringify({
          type: 'response.function_call_arguments.delta',
          call_id: 'call-1',
          delta: '{"path":"demo.txt"}',
        }),
      });
      lastDataChannel.onmessage?.({
        data: JSON.stringify({
          type: 'response.function_call_arguments.done',
          call_id: 'call-1',
          name: 'read_file',
        }),
      });
    });

    await waitFor(() => {
      expect(authFetchMock).toHaveBeenCalledWith(
        'http://127.0.0.1:8081/api/v1/agents/agent-123/conversations/conversation-123/voice/realtime/tool-call',
        expect.objectContaining({
          method: 'POST',
        })
      );
    });

    expect(lastDataChannel.send).toHaveBeenCalledWith(
      expect.stringContaining('"function_call_output"')
    );

    await act(async () => {
      lastDataChannel.onmessage?.({
        data: JSON.stringify({
          type: 'response.output_text.delta',
          delta: 'Final answer',
        }),
      });
      lastDataChannel.onmessage?.({
        data: JSON.stringify({
          type: 'response.done',
        }),
      });
    });

    await waitFor(() => {
      expect(onAssistantResponse).toHaveBeenCalledWith('Final answer');
    });
  });

  it('executes knowledge base search with session vectordb scope and keeps agent instructions', async () => {
    authFetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          client_secret: { value: 'ephemeral-token' },
          livekit_session: { url: 'ws://127.0.0.1:7880', token: 'livekit-token' },
          agent_instructions: 'You are the KB agent. A knowledge base is attached to this session.',
          agent_context: {
            agent_id: 'agent-123',
            database_ids: ['db-1'],
            vectordb_collections: ['collection-1'],
          },
          tools: [
            {
              type: 'function',
              name: 'search_knowledge_base',
              description: 'Search the knowledge base',
              parameters: {
                type: 'object',
                properties: { query: { type: 'string' } },
                required: ['query'],
              },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          tool_name: 'search_knowledge_base',
          result: { found: true, context: 'Leave policy: 24 days per year.' },
        }),
      });

    const { result } = renderHook(() =>
      useLiveVoice({
        agentId: 'agent-123',
        conversationId: 'conversation-123',
        onAssistantResponse: vi.fn(),
      })
    );

    await act(async () => {
      await result.current.activate();
    });

    await act(async () => {
      lastDataChannel.onopen?.();
    });

    const sessionUpdateCall = lastDataChannel.send.mock.calls
      .map(([payload]) => JSON.parse(payload))
      .find((payload) => payload.type === 'session.update');
    expect(sessionUpdateCall.session.instructions).toContain('You are the KB agent.');
    expect(sessionUpdateCall.session.tools[0].name).toBe('search_knowledge_base');

    await act(async () => {
      lastDataChannel.onmessage?.({
        data: JSON.stringify({
          type: 'response.function_call_arguments.done',
          call_id: 'call-kb-1',
          name: 'search_knowledge_base',
          arguments: '{"query":"leave policy"}',
        }),
      });
    });

    await waitFor(() => {
      expect(authFetchMock).toHaveBeenCalledWith(
        'http://127.0.0.1:8081/api/v1/agents/agent-123/conversations/conversation-123/voice/realtime/tool-call',
        expect.objectContaining({ method: 'POST' })
      );
    });

    const toolCallBody = JSON.parse(authFetchMock.mock.calls[1][1].body);
    expect(toolCallBody.tool_name).toBe('search_knowledge_base');
    expect(toolCallBody.arguments).toEqual({ query: 'leave policy' });
    expect(toolCallBody.database_ids).toEqual(['db-1']);
    expect(toolCallBody.vectordb_collections).toEqual(['collection-1']);

    const functionOutputCall = lastDataChannel.send.mock.calls
      .map(([payload]) => JSON.parse(payload))
      .find((payload) => payload.item?.type === 'function_call_output');
    expect(functionOutputCall.item.output).toContain('Leave policy: 24 days per year.');
  });
});
