import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { addAgentMessage } from '@/redux/slices/chatSlice';
import { getStreamController, unregisterStreamController } from '@/lib/activeStreamRegistry';
import ChatStreamer from '../ChatStreamer';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  state: {
    auth: { token: 'token-1' },
    chat: {
      chat: {
        activeStream: {
          requestId: 'request-1',
          streamType: 'agent',
          descriptor: {
            endpoint: '/api/agent/stream',
            method: 'POST',
            body: '{"message":"hello"}',
          },
        },
      },
    },
  },
  controller: {
    abort: vi.fn(),
    signal: {},
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('@/lib/activeStreamRegistry', () => ({
  getStreamController: vi.fn(() => mocks.controller),
  unregisterStreamController: vi.fn(),
}));

const createSseBody = (events) => {
  const encoder = new TextEncoder();
  const chunks = events.map((event) => encoder.encode(`data: ${JSON.stringify(event)}\n`));
  let index = 0;

  return {
    getReader: () => ({
      cancel: vi.fn(),
      read: vi.fn(() => {
        if (index >= chunks.length) {
          return Promise.resolve({ done: true, value: undefined });
        }

        const value = chunks[index];
        index += 1;
        return Promise.resolve({ done: false, value });
      }),
    }),
  };
};

const findAddAgentMessageAction = () =>
  mocks.dispatch.mock.calls
    .map(([action]) => action)
    .find((action) => action.type === addAgentMessage.type);

describe('ChatStreamer', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.controller.abort.mockClear();
    getStreamController.mockClear();
    unregisterStreamController.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('persists sources collected from a mid-stream vector search event on the final message', async () => {
    const sources = [
      {
        title: 'Vector Result',
        url: 'https://docs.example.com/vector-result',
      },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        body: createSseBody([
          {
            type: 'vector_search_complete',
            sources,
          },
          {
            id: 'msg-1',
            type: 'final_response',
            model: 'gpt-test',
            content: 'Here is the sourced answer.',
          },
        ]),
      })
    );

    render(<ChatStreamer />);

    await waitFor(() => {
      expect(findAddAgentMessageAction()).toBeTruthy();
    });

    expect(findAddAgentMessageAction().payload.response).toMatchObject({
      id: 'msg-1',
      content: 'Here is the sourced answer.',
      model: 'gpt-test',
      metadata: { sources },
    });

    await waitFor(() => {
      expect(unregisterStreamController).toHaveBeenCalledWith('request-1');
    });
  });
});
