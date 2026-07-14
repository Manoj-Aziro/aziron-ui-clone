import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TextEncoder } from 'util';

const mocks = vi.hoisted(() => ({
  convertVaultMentions: vi.fn((x) => x),
  extractErrorMessage: vi.fn(() => 'flow-error'),
  isAbortError: vi.fn(() => false),
  buildVoiceModeRequestMessage: vi.fn((x) => `voice:${x}`),
  buildFlowExecuteStreamUrl: vi.fn(() => '/flow/execute'),
  buildGenerateFlowDynamicUrl: vi.fn(() => '/flow/generate'),
  getFlowGenerationErrorDetails: vi.fn(() => null),
  prepareFlowStream: vi.fn(() =>
    Promise.resolve({
      endpoint: '/flow/execute',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variables: {} }),
      streamType: 'flow',
    })
  ),
  registerStreamController: vi.fn(),
  unregisterStreamController: vi.fn(),
  getStreamController: vi.fn(),
  buildDocumentPreviewPayload: vi.fn((x) => x),
  generateId: vi.fn(() => 'gid-flow'),
  joinBackendUrl: vi.fn((p) => p),
}));

vi.mock('@/utils/vault-mentions', () => ({
  convertVaultMentions: (...args) => mocks.convertVaultMentions(...args),
}));
vi.mock('@/utils/chat-error-utils', () => ({
  extractErrorMessage: (...args) => mocks.extractErrorMessage(...args),
  isAbortError: (...args) => mocks.isAbortError(...args),
}));
vi.mock('@/lib/live-voice-config', () => ({
  buildVoiceModeRequestMessage: (...args) => mocks.buildVoiceModeRequestMessage(...args),
}));
vi.mock('@/utils/flow-util', () => ({
  buildFlowExecuteStreamUrl: (...args) => mocks.buildFlowExecuteStreamUrl(...args),
  buildGenerateFlowDynamicUrl: (...args) => mocks.buildGenerateFlowDynamicUrl(...args),
  getFlowGenerationErrorDetails: (...args) => mocks.getFlowGenerationErrorDetails(...args),
}));
vi.mock('@/utils/flow-stream-request', () => ({
  prepareFlowStream: (...args) => mocks.prepareFlowStream(...args),
}));
vi.mock('@/lib/activeStreamRegistry', () => ({
  registerStreamController: (...args) => mocks.registerStreamController(...args),
  unregisterStreamController: (...args) => mocks.unregisterStreamController(...args),
  getStreamController: (...args) => mocks.getStreamController(...args),
}));
vi.mock('@/utils', () => ({ sanitizeFileName: (x) => x }));
vi.mock('@/redux/slices/chat/preview-utils', () => ({
  buildDocumentPreviewPayload: (...args) => mocks.buildDocumentPreviewPayload(...args),
}));
vi.mock('@/components/flow-builder/utils', () => ({ generateId: () => mocks.generateId() }));
vi.mock('@/lib/backendUrl', () => ({ joinBackendUrl: (...args) => mocks.joinBackendUrl(...args) }));

import {
  sendFlowMessage,
  resumeFlowExecution,
  watchExecutionConversationStream,
} from '../flowChatThunk';

const makeState =
  (conversationId = null) =>
  () => ({
    auth: { token: 'tok' },
    chat: { chat: { conversationId } },
  });

const makeReader = (chunks) => {
  let i = 0;
  return {
    read: vi.fn().mockImplementation(() => {
      if (i < chunks.length) {
        return Promise.resolve({ done: false, value: chunks[i++] });
      }
      return Promise.resolve({ done: true });
    }),
    cancel: vi.fn().mockResolvedValue(undefined),
  };
};

const encode = (lines) => new TextEncoder().encode(lines.join('\n'));

describe('flowChatThunk', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isAbortError.mockReturnValue(false);
    mocks.prepareFlowStream.mockResolvedValue({
      endpoint: '/flow/execute',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variables: {} }),
      streamType: 'flow',
    });
    mocks.generateId.mockReturnValue('gid-flow');
    mocks.getStreamController.mockReturnValue(undefined);
  });

  describe('sendFlowMessage', () => {
    it('rejects when create-mode fetch throws', async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error('broken'));

      const action = await sendFlowMessage({
        agentId: 'f1',
        message: 'go',
        agent: { flowChatMode: 'create' },
      })(vi.fn(), makeState(), undefined);

      expect(action.type).toBe('chat/sendFlowMessage/rejected');
      expect(action.error.message).toContain('broken');
    });

    it('rejects when prepareFlowStream throws a non-abort error', async () => {
      mocks.prepareFlowStream.mockRejectedValue(new Error('prep failed'));

      const action = await sendFlowMessage({
        agentId: 'f2',
        message: 'go',
        agent: { isFlow: true },
      })(vi.fn(), makeState(), undefined);

      expect(action.type).toBe('chat/sendFlowMessage/rejected');
      expect(action.payload).toEqual({ agentId: 'f2', error: 'flow-error' });
    });

    it('rejects with null error when prepareFlowStream throws an abort error', async () => {
      mocks.isAbortError.mockReturnValue(true);
      mocks.prepareFlowStream.mockRejectedValue(new Error('aborted'));

      const action = await sendFlowMessage({
        agentId: 'f2b',
        message: 'go',
        agent: { isFlow: true },
      })(vi.fn(), makeState(), undefined);

      expect(action.type).toBe('chat/sendFlowMessage/rejected');
      expect(action.payload).toEqual({ aborted: true });
    });

    it('dispatches setActiveAgent at the start', async () => {
      const dispatch = vi.fn();
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        body: { getReader: () => ({ read: vi.fn().mockResolvedValue({ done: true }) }) },
      });

      await sendFlowMessage({ agentId: 'f1', message: 'go', agent: { id: 'a1' } })(
        dispatch,
        makeState(),
        undefined
      );

      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'chat/setActiveAgent',
          payload: { agent: { id: 'a1' } },
        })
      );
    });

    describe('create mode (flow generation)', () => {
      it('returns the created flow id and name', async () => {
        const reader = makeReader([
          encode(['data: {"event":{"details":{"flow_id":"flow-99","name":"My Flow"}}}', '']),
        ]);
        global.fetch = vi.fn().mockResolvedValue({
          ok: true,
          statusText: 'OK',
          body: { getReader: () => reader },
        });

        const action = await sendFlowMessage({
          agentId: 'f3',
          message: 'build flow',
          agent: { flowChatMode: 'create' },
        })(vi.fn(), makeState('conv-existing'), undefined);

        expect(action.type).toBe('chat/sendFlowMessage/fulfilled');
        expect(action.payload.response).toMatchObject({
          model: 'flow-generation-done',
          flowId: 'flow-99',
          flowName: 'My Flow',
        });
        expect(action.payload.conversationId).toBe('conv-existing');
      });

      it('rejects when the response body is unreadable', async () => {
        global.fetch = vi.fn().mockResolvedValue({ statusText: 'Bad request', body: null });

        const action = await sendFlowMessage({
          agentId: 'f3',
          message: 'build flow',
          agent: { flowChatMode: 'create' },
        })(vi.fn(), makeState(), undefined);

        expect(action.type).toBe('chat/sendFlowMessage/rejected');
        expect(action.payload).toEqual({
          agentId: 'f3',
          error: 'Flow generation failed: Bad request',
        });
      });

      it('rejects with flow generation error details when present', async () => {
        mocks.getFlowGenerationErrorDetails.mockReturnValue({
          message: 'generation blew up',
          code: 'GEN_ERR',
          retryable: true,
        });
        const reader = makeReader([encode(['data: {"error":"x"}', ''])]);
        global.fetch = vi.fn().mockResolvedValue({
          ok: true,
          statusText: 'OK',
          body: { getReader: () => reader },
        });

        const action = await sendFlowMessage({
          agentId: 'f3',
          message: 'build',
          agent: { flowChatMode: 'create' },
        })(vi.fn(), makeState(), undefined);

        expect(action.type).toBe('chat/sendFlowMessage/rejected');
        expect(action.payload).toMatchObject({
          error: 'generation blew up',
          code: 'GEN_ERR',
          retryable: true,
          isFlowGenerationError: true,
        });
      });

      it('rejects with HTTP status fallback when response is not ok', async () => {
        const reader = makeReader([new TextEncoder().encode('{"message":"server says no"}')]);
        global.fetch = vi.fn().mockResolvedValue({
          ok: false,
          statusText: 'Internal Error',
          body: { getReader: () => reader },
        });

        const action = await sendFlowMessage({
          agentId: 'f3',
          message: 'build',
          agent: { flowChatMode: 'create' },
        })(vi.fn(), makeState(), undefined);

        expect(action.type).toBe('chat/sendFlowMessage/rejected');
        expect(action.payload.error).toBe('Flow generation failed: server says no');
      });
    });

    describe('file upload (XHR) branch', () => {
      const RealXHR = global.XMLHttpRequest;

      const installXHR = ({ status = 200, responseText = '', loadOnly = false }) => {
        const listeners = {};
        const xhrInstance = {
          responseText,
          status,
          addEventListener: vi.fn((type, fn) => {
            listeners[type] = fn;
          }),
          open: vi.fn(),
          setRequestHeader: vi.fn(),
          send: vi.fn(() => {
            queueMicrotask(() => {
              if (!loadOnly) listeners.progress?.();
              listeners.load?.();
            });
          }),
          abort: vi.fn(),
        };
        function FakeXHR() {
          return xhrInstance;
        }
        global.XMLHttpRequest = FakeXHR;
        return xhrInstance;
      };

      const restoreXHR = () => {
        global.XMLHttpRequest = RealXHR;
      };

      it('builds a document preview payload from a successful upload stream', async () => {
        const docContent = JSON.stringify({ metadata: { title: 'Doc' }, rows: [1, 2] });
        installXHR({
          status: 200,
          responseText: [
            `data: {"event":{"type":"resume_json_preview"},"message":{"content":${JSON.stringify(
              docContent
            )}}}`,
            'data: [DONE]',
            '',
          ].join('\n'),
        });

        const file = new File(['pdf-bytes'], 'report.pdf', { type: 'application/pdf' });
        const action = await sendFlowMessage({
          agentId: 'f4',
          message: 'process this',
          agent: { isFlow: true },
          files: [file],
        })(vi.fn(), makeState(), undefined);

        restoreXHR();
        expect(action.type).toBe('chat/sendFlowMessage/fulfilled');
        expect(action.payload.response.model).toBe('document-processor');
        expect(typeof action.payload.response.content).toBe('string');
      });

      it('returns a processing-failed message when the upload stream yields no document', async () => {
        installXHR({
          status: 200,
          responseText: ['data: {"type":"notification","priority":"low"}', ''].join('\n'),
        });

        const file = new File(['x'], 'broken.pdf', { type: 'application/pdf' });
        const action = await sendFlowMessage({
          agentId: 'f4',
          message: 'process',
          agent: { isFlow: true },
          files: [file],
        })(vi.fn(), makeState(), undefined);

        restoreXHR();
        expect(action.type).toBe('chat/sendFlowMessage/fulfilled');
        expect(action.payload.response.model).toBe('document-processor-error');
        expect(action.payload.response.content).toContain('Document Processing Failed');
      });

      it('returns a status-code error message when the upload returns a non-2xx status', async () => {
        installXHR({ status: 500, responseText: '', loadOnly: true });

        const file = new File(['y'], 'x.pdf', { type: 'application/pdf' });
        const action = await sendFlowMessage({
          agentId: 'f4',
          message: 'process',
          agent: { isFlow: true },
          files: [file],
        })(vi.fn(), makeState(), undefined);

        restoreXHR();
        expect(action.type).toBe('chat/sendFlowMessage/fulfilled');
        expect(action.payload.response.model).toBe('document-processor-error');
        expect(action.payload.response.content).toContain('Failed to process');
      });
    });

    describe('regular SSE execution branch', () => {
      it('prepares the stream, registers a controller, and dispatches setActiveStream', async () => {
        const dispatch = vi.fn();
        global.fetch = vi.fn().mockResolvedValue({
          ok: true,
          body: { getReader: () => ({ read: vi.fn().mockResolvedValue({ done: true }) }) },
        });

        const action = await sendFlowMessage({
          agentId: 'f5',
          message: 'run flow',
          agent: { isFlow: true },
        })(dispatch, makeState('conv-5'), undefined);

        expect(action.type).toBe('chat/sendFlowMessage/fulfilled');
        expect(action.payload).toMatchObject({ requestId: 'gid-flow', conversationId: 'conv-5' });
        expect(mocks.registerStreamController).toHaveBeenCalledWith(
          'gid-flow',
          expect.any(AbortController)
        );
        expect(dispatch).toHaveBeenCalledWith(
          expect.objectContaining({
            type: 'chat/setActiveStream',
            payload: expect.objectContaining({
              requestId: 'gid-flow',
              streamType: 'flow',
              descriptor: expect.objectContaining({ streamType: 'flow' }),
            }),
          })
        );
      });

      it('adds a user message before starting the stream', async () => {
        const dispatch = vi.fn();
        global.fetch = vi.fn().mockResolvedValue({
          ok: true,
          body: { getReader: () => ({ read: vi.fn().mockResolvedValue({ done: true }) }) },
        });

        await sendFlowMessage({
          agentId: 'f5',
          message: 'run flow',
          agent: { isFlow: true },
        })(dispatch, makeState(), undefined);

        expect(dispatch).toHaveBeenCalledWith(
          expect.objectContaining({
            type: 'chat/addUserMessage',
            payload: expect.objectContaining({ message: 'run flow' }),
          })
        );
      });

      it('passes web search and vector overrides into prepareFlowStream', async () => {
        global.fetch = vi.fn().mockResolvedValue({
          ok: true,
          body: { getReader: () => ({ read: vi.fn().mockResolvedValue({ done: true }) }) },
        });

        await sendFlowMessage({
          agentId: 'f5b',
          message: 'run with knowledge',
          agent: { isFlow: true },
          webSearchEnabled: true,
          databaseIds: ['db-1', 'db-2'],
          vectordbCollections: ['col-1'],
        })(vi.fn(), makeState(), undefined);

        expect(mocks.prepareFlowStream).toHaveBeenCalledWith(
          expect.objectContaining({
            agentId: 'f5b',
            message: 'run with knowledge',
            webSearchEnabled: true,
            databaseIds: ['db-1', 'db-2'],
            vectordbCollections: ['col-1'],
          })
        );
      });

      it('applies voice-mode transformation to the prompt', async () => {
        global.fetch = vi.fn().mockResolvedValue({
          ok: true,
          body: { getReader: () => ({ read: vi.fn().mockResolvedValue({ done: true }) }) },
        });

        await sendFlowMessage({
          agentId: 'f5c',
          message: 'speak this',
          agent: { isFlow: true },
          voiceMode: true,
        })(vi.fn(), makeState(), undefined);

        expect(mocks.prepareFlowStream).toHaveBeenCalledWith(
          expect.objectContaining({
            message: 'voice:speak this',
          })
        );
      });

      it('rejects when prepareFlowStream throws a non-abort error', async () => {
        mocks.prepareFlowStream.mockRejectedValue(new Error('prep failed'));

        const action = await sendFlowMessage({
          agentId: 'f5d',
          message: 'run',
          agent: { isFlow: true },
        })(vi.fn(), makeState(), undefined);

        expect(action.type).toBe('chat/sendFlowMessage/rejected');
      });
    });
  });

  describe('resumeFlowExecution', () => {
    it('registers a controller and dispatches setActiveStream', async () => {
      const dispatch = vi.fn();

      const action = await resumeFlowExecution({
        agentId: 'f6',
        executionId: 'exec-1',
        nodeId: 'node-1',
        inputValue: 'yes',
      })(dispatch, makeState(), undefined);

      expect(action.type).toBe('chat/resumeFlowExecution/fulfilled');
      expect(action.payload).toMatchObject({
        requestId: 'gid-flow',
        executionId: 'exec-1',
        nodeId: 'node-1',
      });
      expect(mocks.registerStreamController).toHaveBeenCalledWith(
        'gid-flow',
        expect.any(AbortController)
      );
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'chat/setActiveStream',
          payload: expect.objectContaining({
            requestId: 'gid-flow',
            streamType: 'flow',
            descriptor: expect.objectContaining({
              endpoint: '/api/v1/executions/exec-1/resume/node-1/stream',
              method: 'POST',
              body: JSON.stringify({ input_value: 'yes' }),
            }),
          }),
        })
      );
    });
  });

  describe('watchExecutionConversationStream', () => {
    it('returns reused when a controller already exists', async () => {
      mocks.getStreamController.mockReturnValue(new AbortController());

      const action = await watchExecutionConversationStream({
        agentId: 'f7',
        executionId: 'exec-2',
      })(vi.fn(), makeState(), undefined);

      expect(action.type).toBe('chat/watchExecutionConversationStream/fulfilled');
      expect(action.payload.reused).toBe(true);
    });

    it('dispatches addExecutionConversationMessage and complete stream on done', async () => {
      const reader = makeReader([
        encode([
          'event: message',
          'data: {"id":"m1","content":"hello","event_type":"agent_message"}',
          'event: done',
          'data: {"status":"completed"}',
          '',
        ]),
      ]);
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        body: { getReader: () => reader },
      });
      const dispatch = vi.fn();

      const action = await watchExecutionConversationStream({
        agentId: 'f7',
        executionId: 'exec-3',
      })(dispatch, makeState(), undefined);

      expect(action.type).toBe('chat/watchExecutionConversationStream/fulfilled');
      expect(action.payload.aborted).toBeUndefined();
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'chat/addExecutionConversationMessage',
          payload: expect.objectContaining({ message: expect.objectContaining({ id: 'm1' }) }),
        })
      );
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'chat/completeExecutionConversationStream',
          payload: expect.objectContaining({ executionId: 'exec-3', status: 'completed' }),
        })
      );
    });

    it('rejects when the fetch response is not ok', async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: false, statusText: 'Not Found' });

      const action = await watchExecutionConversationStream({
        agentId: 'f7',
        executionId: 'exec-4',
      })(vi.fn(), makeState(), undefined);

      expect(action.type).toBe('chat/watchExecutionConversationStream/rejected');
    });
  });
});
