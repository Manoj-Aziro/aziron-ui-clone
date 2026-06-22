import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TextEncoder } from 'util';

// Strategy: keep the thunk's real dependencies (slice actions, agent-util, flow
// utilities, preview-utils) so the branch-heavy stream parser runs end-to-end.
// Only the URL builders and flow-generation error detector are stubbed, plus the
// non-deterministic id generator.
const mocks = vi.hoisted(() => ({
  buildFlowExecuteStreamUrl: vi.fn(() => '/flow/execute'),
  buildGenerateFlowDynamicUrl: vi.fn(() => '/flow/generate'),
  getFlowGenerationErrorDetails: vi.fn(() => null),
}));

vi.mock('@/utils/flow-util', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    buildFlowExecuteStreamUrl: (...args) => mocks.buildFlowExecuteStreamUrl(...args),
    buildGenerateFlowDynamicUrl: (...args) => mocks.buildGenerateFlowDynamicUrl(...args),
    getFlowGenerationErrorDetails: (...args) => mocks.getFlowGenerationErrorDetails(...args),
  };
});

vi.mock('@/components/flow-builder/utils', () => ({ generateId: () => 'gen-id' }));

import { sendFlowMessage } from '../flowChatThunk';

const encode = (lines) => new TextEncoder().encode(lines.join('\n'));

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

const dispatchedTypes = (dispatch) => dispatch.mock.calls.map(([a]) => a?.type);

const getState = (agentId) => () => ({
  auth: { token: 'tok' },
  flowChat: { chats: { [agentId]: { conversationId: 'conv-existing' } } },
});

describe('flowChatThunk additional coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.buildFlowExecuteStreamUrl.mockReturnValue('/flow/execute');
    mocks.buildGenerateFlowDynamicUrl.mockReturnValue('/flow/generate');
    mocks.getFlowGenerationErrorDetails.mockReturnValue(null);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  describe('create mode (flow generation)', () => {
    it('returns the created flow id/name from streamed data events', async () => {
      const reader = makeReader([
        encode(['data: {"event":{"details":{"flow_id":"flow-99","name":"My Flow"}}}', '']),
      ]);
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        statusText: 'OK',
        body: { getReader: () => reader },
      });

      const action = await sendFlowMessage({
        agentId: 'a1',
        message: 'build a flow',
        agent: { flowChatMode: 'create' },
      })(vi.fn(), getState('a1'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response).toMatchObject({
        model: 'flow-generation-done',
        flowId: 'flow-99',
        flowName: 'My Flow',
      });
      expect(action.payload.conversationId).toBe('conv-existing');
    });

    it('falls back to parsing the raw body when no stream event yielded ids', async () => {
      const reader = makeReader([
        new TextEncoder().encode('{"flow_id":"flow-raw","flow_name":"Raw Flow"}'),
      ]);
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        statusText: 'OK',
        body: { getReader: () => reader },
      });

      const action = await sendFlowMessage({
        agentId: 'a1',
        message: 'build',
        agent: { flowChatMode: 'create' },
      })(vi.fn(), getState('a1'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response).toMatchObject({ flowId: 'flow-raw', flowName: 'Raw Flow' });
    });

    it('rejects when the generation response body is unreadable', async () => {
      global.fetch = vi.fn().mockResolvedValue({ statusText: 'Bad request', body: null });

      const action = await sendFlowMessage({
        agentId: 'a1',
        message: 'build',
        agent: { flowChatMode: 'create' },
      })(vi.fn(), getState('a1'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/rejected');
      expect(action.payload.error).toBe('Flow generation failed: Bad request');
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
        agentId: 'a1',
        message: 'build',
        agent: { flowChatMode: 'create' },
      })(vi.fn(), getState('a1'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/rejected');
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
        agentId: 'a1',
        message: 'build',
        agent: { flowChatMode: 'create' },
      })(vi.fn(), getState('a1'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/rejected');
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
      // A real constructor (not an arrow) so `new XMLHttpRequest()` works.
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
        agentId: 'a2',
        message: 'process this',
        agent: { isFlow: true },
        files: [file],
      })(vi.fn(), getState('a2'), undefined);

      restoreXHR();
      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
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
        agentId: 'a2',
        message: 'process',
        agent: { isFlow: true },
        files: [file],
      })(vi.fn(), getState('a2'), undefined);

      restoreXHR();
      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.model).toBe('document-processor-error');
      expect(action.payload.response.content).toContain('Document Processing Failed');
    });

    it('returns a status-code error message when the upload returns a non-2xx status', async () => {
      installXHR({ status: 500, responseText: '', loadOnly: true });

      const file = new File(['y'], 'x.pdf', { type: 'application/pdf' });
      const action = await sendFlowMessage({
        agentId: 'a2',
        message: 'process',
        agent: { isFlow: true },
        files: [file],
      })(vi.fn(), getState('a2'), undefined);

      restoreXHR();
      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.model).toBe('document-processor-error');
      // network error path from the thrown "Upload failed with status 500"
      expect(action.payload.response.content).toContain('Failed to process');
    });
  });

  describe('regular SSE execution branch', () => {
    it('throws (then rejects) when the response is not ok', async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: false, statusText: 'Bad Gateway' });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(vi.fn(), getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/rejected');
    });

    it('returns a failed completion response on flow_failed events', async () => {
      const reader = makeReader([
        encode([
          'data: {"type":"event","event":{"event_type":"flow_failed","error":"node crashed"},"status":{"flow_status":"failed"}}',
          '',
        ]),
      ]);
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(vi.fn(), getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.metadata.flowStatus).toBe('failed');
      expect(reader.cancel).toHaveBeenCalled();
    });

    it('returns a completed response on flow_completed events', async () => {
      const reader = makeReader([
        encode([
          'data: {"type":"event","event":{"event_type":"flow_completed"},"status":{"flow_status":"completed"}}',
          '',
        ]),
      ]);
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(vi.fn(), getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.metadata.flowStatus).toBe('completed');
    });

    it('dispatches a rich node_completed result with metrics', async () => {
      const event = {
        event_type: 'node_completed',
        node_id: 'n1',
        node_name: 'Train',
        node_type: 'ml',
        node_output: { inference_metrics: { acc: 0.9 } },
      };
      const reader = makeReader([
        encode([`data: ${JSON.stringify({ type: 'event', event, execution_id: 'exec-1' })}`, '']),
      ]);
      const dispatch = vi.fn();
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(dispatch, getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      const nodeResultDispatches = dispatch.mock.calls
        .map(([a]) => a)
        .filter((a) => a.type === 'flowChat/addFlowNodeResult');
      expect(nodeResultDispatches).toHaveLength(1);
      expect(nodeResultDispatches[0].payload).toMatchObject({ nodeId: 'n1' });
    });

    it('dispatches voice summary events and continues to completion', async () => {
      const reader = makeReader([
        encode([
          'data: {"type":"voice_summary","content":"the spoken bit"}',
          'data: {"type":"complete","status":"completed"}',
          '',
        ]),
      ]);
      const dispatch = vi.fn();
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(dispatch, getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(dispatchedTypes(dispatch)).toContain('flowChat/setVoiceSummary');
    });

    it('returns an error-completion when the reader rejects after data was received', async () => {
      // First read delivers a usable event (hasReceivedData becomes true); the
      // second read rejects, surfacing through the processStream catch which, when
      // data has already arrived, returns an error-completion instead of rejecting.
      const read = vi
        .fn()
        .mockResolvedValueOnce({
          done: false,
          value: encode([
            'data: {"type":"event","event":{"event_type":"node_started","node_id":"n0"}}',
            '',
          ]),
        })
        .mockRejectedValueOnce(new Error('stream torn'));
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        body: { getReader: () => ({ read, cancel: vi.fn() }) },
      });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(vi.fn(), getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.metadata.flowStatus).toBe('error');
    });

    it('rejects when the reader fails before any data is received', async () => {
      const read = vi.fn().mockRejectedValueOnce(new Error('immediate tear'));
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        body: { getReader: () => ({ read, cancel: vi.fn() }) },
      });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(vi.fn(), getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/rejected');
    });

    it('returns a completion fallback when the stream ends with no terminal status', async () => {
      const reader = makeReader([
        encode(['data: {"type":"event","event":{"event_type":"node_started","node_id":"n0"}}', '']),
      ]);
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(vi.fn(), getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.model).toBe('flow');
    });

    it('dispatches high-priority notifications', async () => {
      const reader = makeReader([
        encode([
          'data: {"type":"notification","event":{"priority":"high","event_type":"info"}}',
          'data: {"type":"complete","status":"completed"}',
          '',
        ]),
      ]);
      const dispatch = vi.fn();
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(dispatch, getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(dispatchedTypes(dispatch)).toContain('flowChat/addFlowNotification');
    });

    it('captures awaiting approval state and prompts via input_required (event block)', async () => {
      const reader = makeReader([
        encode([
          'data: {"type":"event","event":{"event_type":"input_required","node_id":"approve","node_type":"human_approval","input_request":{"prompt":"Approve?","input_type":"choice","options":["yes","no"]}},"execution_id":"exec-9"}',
          '',
        ]),
      ]);
      const dispatch = vi.fn();
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(dispatch, getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response).toMatchObject({ content: null, model: 'flow-pending' });
      expect(dispatchedTypes(dispatch)).toContain('flowChat/addAgentMessage');
    });

    it('appends a node panel on node_progress events (event block)', async () => {
      const reader = makeReader([
        encode([
          'data: {"type":"event","event":{"event_type":"node_progress","node_id":"n5","node_name":"Stream","node_type":"ml","panel":{"kind":"log","text":"line"}},"execution_id":"exec-5"}',
          'data: {"type":"complete","status":"completed"}',
          '',
        ]),
      ]);
      const dispatch = vi.fn();
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(dispatch, getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(dispatchedTypes(dispatch)).toContain('flowChat/appendNodePanel');
    });

    it('handles node lifecycle inside the notification block (panel + result + input)', async () => {
      const reader = makeReader([
        encode([
          'data: {"type":"notification","event":{"priority":"high","event_type":"node_started","node_id":"nA","node_type":"input","node_input":{"node_config":{"prompt":"Provide value"}}}}',
          'data: {"type":"notification","event":{"priority":"high","event_type":"node_progress","node_id":"nA","node_name":"In","node_type":"input","panel":{"kind":"log"}}}',
          'data: {"type":"notification","event":{"priority":"high","event_type":"node_completed","node_id":"nB","node_name":"Calc","node_type":"code_block","node_output":{"output":{"result":42}}}}',
          'data: {"type":"notification","event":{"priority":"high","event_type":"input_required","node_id":"nA"}}',
          'data: {"type":"complete","status":"completed"}',
          '',
        ]),
      ]);
      const dispatch = vi.fn();
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(dispatch, getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      const types = dispatchedTypes(dispatch);
      expect(types).toContain('flowChat/appendNodePanel');
      expect(types).toContain('flowChat/addFlowNodeResult');
      // input_required reused the input node's config -> prompt -> addAgentMessage
      expect(types).toContain('flowChat/addAgentMessage');
    });

    it('returns a final agent_response_complete response with id, model and usage', async () => {
      const reader = makeReader([
        encode([
          `data: ${JSON.stringify({
            id: 'r1',
            content: 'All done.',
            model: 'm1',
            usage: { total_tokens: 7 },
            event_type: 'agent_response_complete',
            done: true,
          })}`,
          '',
        ]),
      ]);
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(vi.fn(), getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response).toMatchObject({
        id: 'r1',
        content: 'All done.',
        model: 'm1',
        usage: { total_tokens: 7 },
      });
    });

    it('accumulates plain streamed content chunks into the final response', async () => {
      const reader = makeReader([
        encode([
          'data: {"content":"Hello "}',
          'data: {"content":"Hello world"}',
          '',
        ]),
      ]);
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(vi.fn(), getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.content).toContain('Hello');
      expect(action.payload.response.model).toBe('flow');
    });

    it('applies voice-mode request transformation to the prompt', async () => {
      const reader = makeReader([
        encode(['data: {"type":"complete","status":"completed"}', '']),
      ]);
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      await sendFlowMessage({
        agentId: 'a3',
        message: 'speak this',
        agent: { isFlow: true },
        voiceMode: true,
      })(vi.fn(), getState('a3'), undefined);

      const body = JSON.parse(global.fetch.mock.calls[0][1].body);
      expect(body.variables.user_prompt).toContain('speak this');
    });

    it('enriches a node_completed result with an adaptive card from node_started input', async () => {
      const adaptiveCard = { type: 'AdaptiveCard', version: '1.5', body: [] };
      const reader = makeReader([
        encode([
          `data: ${JSON.stringify({
            type: 'event',
            event: {
              event_type: 'node_started',
              node_id: 'card-node',
              node_input: {
                node_config: { body: { attachments: [{ content: adaptiveCard }] } },
              },
            },
          })}`,
          `data: ${JSON.stringify({
            type: 'event',
            event: {
              event_type: 'node_completed',
              node_id: 'card-node',
              node_name: 'Card',
              node_type: 'input',
              node_output: { result: 'ok' },
            },
            execution_id: 'exec-card',
          })}`,
          'data: {"type":"complete","status":"completed"}',
          '',
        ]),
      ]);
      const dispatch = vi.fn();
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(dispatch, getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      const nodeResult = dispatch.mock.calls
        .map(([a]) => a)
        .find((a) => a.type === 'flowChat/addFlowNodeResult');
      expect(nodeResult.payload.nodeOutput).toMatchObject({
        result: 'ok',
        adaptive_card: { type: 'AdaptiveCard' },
      });
    });

    it('dispatches a resume_json_preview notification from the regular stream', async () => {
      const reader = makeReader([
        encode([
          'data: {"event":{"event_type":"resume_json_preview"}}',
          'data: {"type":"complete","status":"completed"}',
          '',
        ]),
      ]);
      const dispatch = vi.fn();
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(dispatch, getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(dispatchedTypes(dispatch)).toContain('flowChat/addFlowNotification');
    });

    it('skips malformed lines during flow generation but still resolves', async () => {
      const reader = makeReader([
        encode([
          'data: not-json',
          'data: {"flow_id":"f-ok","name":"Ok Flow"}',
          '',
        ]),
      ]);
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        statusText: 'OK',
        body: { getReader: () => reader },
      });

      const action = await sendFlowMessage({
        agentId: 'a1',
        message: 'build',
        agent: { flowChatMode: 'create' },
      })(vi.fn(), getState('a1'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.flowId).toBe('f-ok');
    });

    it('rejects flow generation with status text when the body is unparseable', async () => {
      const reader = makeReader([new TextEncoder().encode('totally not json')]);
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        statusText: 'Service Unavailable',
        body: { getReader: () => reader },
      });

      const action = await sendFlowMessage({
        agentId: 'a1',
        message: 'build',
        agent: { flowChatMode: 'create' },
      })(vi.fn(), getState('a1'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/rejected');
      expect(action.payload.error).toBe('Flow generation failed: Service Unavailable');
    });
  });

  describe('helper edge behavior via the regular stream', () => {
    it('ignores flow variables that lack a name and coerces values', async () => {
      const reader = makeReader([
        encode(['data: {"type":"complete","status":"completed"}', '']),
      ]);
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
        flowVariables: [
          { name: '   ', value: 'dropped' },
          { name: 'kept', default_value: 'fallback' },
        ],
      })(vi.fn(), getState('a3'), undefined);

      const body = JSON.parse(global.fetch.mock.calls[0][1].body);
      expect(body.variables.kept).toBe('fallback');
      expect(Object.keys(body.variables)).not.toContain('   ');
    });

    it('handles a node_completed event whose output is a non-JSON string (no rich output)', async () => {
      const reader = makeReader([
        encode([
          'data: {"type":"event","event":{"event_type":"node_completed","node_id":"n9","node_output":"plain string"}}',
          'data: {"type":"complete","status":"completed"}',
          '',
        ]),
      ]);
      const dispatch = vi.fn();
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(dispatch, getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(dispatchedTypes(dispatch)).not.toContain('flowChat/addFlowNodeResult');
    });

    it('emits a rich node result for artifact/panels output and prompts on input_required (event block)', async () => {
      const reader = makeReader([
        encode([
          `data: ${JSON.stringify({
            type: 'event',
            event: {
              event_type: 'node_completed',
              node_id: 'art',
              node_name: 'Artifact',
              node_type: 'ml',
              node_output: { output: { artifact_path: '/a.bin', panels: [{ k: 1 }] } },
            },
            execution_id: 'exec-art',
          })}`,
          `data: ${JSON.stringify({
            type: 'event',
            event: {
              event_type: 'input_required',
              node_id: 'inp',
              input_request: { prompt: 'Type something' },
            },
            execution_id: 'exec-inp',
          })}`,
          '',
        ]),
      ]);
      const dispatch = vi.fn();
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(dispatch, getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      const types = dispatchedTypes(dispatch);
      expect(types).toContain('flowChat/addFlowNodeResult');
      expect(types).toContain('flowChat/addAgentMessage');
      expect(action.payload.response.model).toBe('flow-pending');
    });

    it('captures node_started node_input then enriches node_completed in the event block', async () => {
      const reader = makeReader([
        encode([
          `data: ${JSON.stringify({
            type: 'event',
            event: {
              event_type: 'node_started',
              node_id: 'm',
              node_input: {
                node_config: {
                  body: {
                    attachments: [
                      { contentType: 'application/vnd.microsoft.card.adaptive', content: { type: 'AdaptiveCard', v: 1 } },
                    ],
                  },
                },
              },
            },
          })}`,
          `data: ${JSON.stringify({
            type: 'event',
            event: {
              event_type: 'node_completed',
              node_id: 'm',
              node_name: 'M',
              node_type: 'input',
              node_output: { media_type: 'image' },
            },
          })}`,
          'data: {"type":"complete","status":"completed"}',
          '',
        ]),
      ]);
      const dispatch = vi.fn();
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(dispatch, getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      const nodeResult = dispatch.mock.calls
        .map(([a]) => a)
        .find((a) => a.type === 'flowChat/addFlowNodeResult');
      expect(nodeResult.payload.nodeOutput.adaptive_card).toMatchObject({ type: 'AdaptiveCard' });
    });

    it('emits a rich node result with adaptive card inside the notification block', async () => {
      const adaptiveCard = { type: 'AdaptiveCard', version: '1.5' };
      const reader = makeReader([
        encode([
          `data: ${JSON.stringify({
            type: 'notification',
            event: {
              priority: 'high',
              event_type: 'node_started',
              node_id: 'nc',
              node_input: { node_config: { body: { attachments: [{ content: adaptiveCard }] } } },
            },
          })}`,
          `data: ${JSON.stringify({
            type: 'notification',
            event: {
              priority: 'high',
              event_type: 'node_completed',
              node_id: 'nc',
              node_name: 'NC',
              node_type: 'ml',
              node_output: { metrics: { f1: 0.8 } },
            },
            execution_id: 'exec-nc',
          })}`,
          'data: {"type":"complete","status":"completed"}',
          '',
        ]),
      ]);
      const dispatch = vi.fn();
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(dispatch, getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      const nodeResult = dispatch.mock.calls
        .map(([a]) => a)
        .find((a) => a.type === 'flowChat/addFlowNodeResult');
      expect(nodeResult.payload.nodeOutput).toMatchObject({
        metrics: { f1: 0.8 },
        adaptive_card: { type: 'AdaptiveCard' },
      });
    });

    it('dispatches show_in_conversation notifications regardless of priority', async () => {
      const reader = makeReader([
        encode([
          'data: {"type":"notification","message":{"show_in_conversation":true},"event":{"event_type":"info"}}',
          'data: {"type":"complete","status":"completed"}',
          '',
        ]),
      ]);
      const dispatch = vi.fn();
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await sendFlowMessage({
        agentId: 'a3',
        message: 'run',
        agent: { isFlow: true },
      })(dispatch, getState('a3'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(dispatchedTypes(dispatch)).toContain('flowChat/addFlowNotification');
    });

    it('extracts created flow from root-level and data-block payloads during generation', async () => {
      const reader = makeReader([
        encode([
          'data: {"data":{"id":"data-flow","name":"Data Flow"}}',
          '',
        ]),
      ]);
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        statusText: 'OK',
        body: { getReader: () => reader },
      });

      const action = await sendFlowMessage({
        agentId: 'a1',
        message: 'build',
        agent: { flowChatMode: 'create' },
      })(vi.fn(), getState('a1'), undefined);

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response).toMatchObject({
        flowId: 'data-flow',
        flowName: 'Data Flow',
      });
    });
  });
});
