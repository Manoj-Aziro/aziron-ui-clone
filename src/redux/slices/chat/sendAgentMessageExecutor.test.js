import { beforeEach, describe, expect, it, vi } from 'vitest';

const { authFetchMock, getValidAccessTokenMock } = vi.hoisted(() => ({
  authFetchMock: vi.fn(),
  getValidAccessTokenMock: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  __esModule: true,
  authFetch: authFetchMock,
  getValidAccessToken: getValidAccessTokenMock,
}));

import { executeSendAgentMessage } from './sendAgentMessageExecutor';

describe('executeSendAgentMessage', () => {
  let xhrInstances;

  beforeEach(() => {
    vi.clearAllMocks();
    xhrInstances = [];

    global.XMLHttpRequest = vi.fn(function MockXMLHttpRequest() {
      const listeners = {};
      const xhr = {
        open: vi.fn(),
        send: vi.fn(() => {
          listeners.load?.();
        }),
        setRequestHeader: vi.fn(),
        addEventListener: vi.fn((event, handler) => {
          listeners[event] = handler;
        }),
        abort: vi.fn(() => {
          listeners.abort?.();
        }),
        upload: {
          addEventListener: vi.fn(),
        },
        status: 200,
        statusText: 'OK',
        responseText: '{"content":"uploaded response","conversation_id":"conv-1"}',
      };

      xhrInstances.push(xhr);
      return xhr;
    });
  });

  it('adds an Authorization header to multipart XHR uploads', async () => {
    getValidAccessTokenMock.mockResolvedValue('valid-access-token');

    const result = await executeSendAgentMessage(
      {
        agentId: 'agent-1',
        agent: { isFlow: false },
        message: 'Analyze this file',
        files: [new File(['hello'], 'test.txt', { type: 'text/plain' })],
      },
      {
        getState: () => ({
          chat: {
            agentChats: {},
          },
        }),
        signal: null,
      }
    );

    const xhr = xhrInstances[0];

    expect(getValidAccessTokenMock).toHaveBeenCalledTimes(1);
    expect(xhr.open).toHaveBeenCalledWith(
      'POST',
      expect.stringContaining('/api/v1/agents/agent-1/stream')
    );
    expect(xhr.setRequestHeader).toHaveBeenCalledWith(
      'Authorization',
      'Bearer valid-access-token'
    );
    expect(result).toMatchObject({
      agentId: 'agent-1',
      response: {
        content: 'uploaded response',
      },
      conversationId: 'conv-1',
    });
  });
});
