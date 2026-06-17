import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TextEncoder } from 'util';

const mocks = vi.hoisted(() => ({
  convertVaultMentions: vi.fn((x) => x),
  extractErrorMessage: vi.fn(() => 'flow-error'),
  isAbortError: vi.fn(() => false),
  buildVoiceModeRequestMessage: vi.fn((x) => `voice:${x}`),
  buildFlowExecuteStreamUrl: vi.fn(() => '/flow/execute'),
  buildGenerateFlowDynamicUrl: vi.fn(() => '/flow/generate'),
  getFlowGenerationErrorDetails: vi.fn(() => null),
  resolveFlowEventType: vi.fn((event = {}) => {
    const payload = event?.event && typeof event.event === 'object' ? event.event : {};
    return String(
      payload.event_type || payload.type || event.event_type || event.type || ''
    ).trim();
  }),
  buildAwaitingApprovalState: vi.fn(() => ({ awaiting: true })),
  recordFlowExecutionEvent: vi.fn((payload) => ({ type: 'recordFlowExecutionEvent', payload })),
  recordFlowGenerationEvent: vi.fn((payload) => ({ type: 'recordFlowGenerationEvent', payload })),
  upsertFlowProgressEvent: vi.fn((payload) => ({
    type: 'flowChat/upsertFlowProgressEvent',
    payload,
  })),
  addAgentMessage: vi.fn((payload) => ({ type: 'addAgentMessage', payload })),
  addFlowNotification: vi.fn((payload) => ({ type: 'addFlowNotification', payload })),
  addFlowNodeResult: vi.fn((payload) => ({ type: 'addFlowNodeResult', payload })),
  appendNodePanel: vi.fn((payload) => ({ type: 'appendNodePanel', payload })),
  setVoiceSummary: vi.fn((payload) => ({ type: 'setVoiceSummary', payload })),
  buildDocumentPreviewPayload: vi.fn((x) => x),
  normalizePreviewContent: vi.fn((content) => ({ documentData: null, cleanedContent: content })),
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
  buildAwaitingApprovalState: (...args) => mocks.buildAwaitingApprovalState(...args),
  buildFlowExecuteStreamUrl: (...args) => mocks.buildFlowExecuteStreamUrl(...args),
  buildGenerateFlowDynamicUrl: (...args) => mocks.buildGenerateFlowDynamicUrl(...args),
  getFlowGenerationErrorDetails: (...args) => mocks.getFlowGenerationErrorDetails(...args),
  resolveFlowEventType: (...args) => mocks.resolveFlowEventType(...args),
}));
vi.mock('@/redux/slices/flowChatSlice', () => ({
  addAgentMessage: (...args) => mocks.addAgentMessage(...args),
  addFlowNotification: (...args) => mocks.addFlowNotification(...args),
  addFlowNodeResult: (...args) => mocks.addFlowNodeResult(...args),
  appendNodePanel: (...args) => mocks.appendNodePanel(...args),
  recordFlowExecutionEvent: (...args) => mocks.recordFlowExecutionEvent(...args),
  recordFlowGenerationEvent: (...args) => mocks.recordFlowGenerationEvent(...args),
  setVoiceSummary: (...args) => mocks.setVoiceSummary(...args),
  upsertFlowProgressEvent: (...args) => mocks.upsertFlowProgressEvent(...args),
}));
vi.mock('@/utils', () => ({ sanitizeFileName: (x) => x }));
vi.mock('@/redux/slices/chat/preview-utils', () => ({
  buildDocumentPreviewPayload: (...args) => mocks.buildDocumentPreviewPayload(...args),
  normalizePreviewContent: (...args) => mocks.normalizePreviewContent(...args),
}));
vi.mock('@/components/flow-builder/utils', () => ({ generateId: () => 'gid-flow' }));

import { sendFlowMessage } from '../flowChatThunk';

const enc = new TextEncoder();
const dataLine = (o) => `data: ${JSON.stringify(o)}`;

// Build a reader that yields each chunk string then done.
function readerFromChunks(chunks) {
  const queue = chunks.map((c) => enc.encode(c));
  let i = 0;
  return {
    read: () =>
      i < queue.length
        ? Promise.resolve({ done: false, value: queue[i++] })
        : Promise.resolve({ done: true, value: undefined }),
    cancel: vi.fn(),
  };
}

function fetchResolving(reader, { ok = true, statusText = 'OK' } = {}) {
  return vi.fn().mockResolvedValue({
    ok,
    statusText,
    body: { getReader: () => reader },
  });
}

const baseState = (agentId) => ({
  auth: { token: 'tok' },
  flowChat: { chats: { [agentId]: {} } },
});

function run(arg, { dispatch = vi.fn((a) => a), agentId } = {}) {
  return sendFlowMessage(arg)(dispatch, () => baseState(agentId ?? arg.agentId), undefined);
}

describe('flowChatThunk extra coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    mocks.isAbortError.mockReturnValue(false);
    mocks.getFlowGenerationErrorDetails.mockReturnValue(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ── Branch 1: Flow generation (create mode) ──────────────────────────────
  describe('create mode (flow generation)', () => {
    it('returns created flow id/name extracted from SSE generation stream', async () => {
      const dispatch = vi.fn((a) => a);
      const stream = [
        dataLine({ event: { details: { flow_id: 'flow-77', name: 'My Flow' } } }),
        'data: not-json-skip-me',
        '',
      ].join('\n');
      global.fetch = fetchResolving(readerFromChunks([stream]), { ok: true });

      const action = await run(
        {
          agentId: 'c1',
          message: 'build flow',
          agent: { flowChatMode: 'create' },
        },
        { dispatch }
      );

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload).toEqual({
        agentId: 'c1',
        response: {
          content: null,
          model: 'flow-generation-done',
          flowId: 'flow-77',
          flowName: 'My Flow',
        },
        conversationId: null,
      });
      expect(mocks.recordFlowGenerationEvent).toHaveBeenCalledWith(
        expect.objectContaining({ agentId: 'c1' })
      );
    });

    it('falls back to parsing the full raw body when stream lacks flow id/name', async () => {
      // No "data:" prefix so streaming parse yields nothing; whole body is JSON.
      const body = JSON.stringify({ flow_id: 'flow-raw', flow_name: 'Raw Flow' });
      global.fetch = fetchResolving(readerFromChunks([body]), { ok: true });

      const action = await run({
        agentId: 'c2',
        message: 'build flow',
        agent: { flowChatMode: 'create' },
      });

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.flowId).toBe('flow-raw');
      expect(action.payload.response.flowName).toBe('Raw Flow');
    });

    it('rejects with flow generation error details when detected', async () => {
      mocks.getFlowGenerationErrorDetails.mockReturnValue({
        message: 'gen boom',
        code: 'GEN_500',
        retryable: true,
      });
      const stream = dataLine({ status: 'failed' }) + '\n';
      global.fetch = fetchResolving(readerFromChunks([stream]), { ok: true });

      const action = await run({
        agentId: 'c3',
        message: 'build flow',
        agent: { flowChatMode: 'create' },
      });

      expect(action.type).toBe('flowChat/sendFlowMessage/rejected');
      expect(action.payload).toEqual({
        error: 'gen boom',
        code: 'GEN_500',
        retryable: true,
        isFlowGenerationError: true,
      });
    });

    it('rejects with parsed message when response is not ok', async () => {
      const body = JSON.stringify({ message: 'server exploded' });
      global.fetch = fetchResolving(readerFromChunks([body]), {
        ok: false,
        statusText: 'Internal',
      });

      const action = await run({
        agentId: 'c4',
        message: 'build flow',
        agent: { flowChatMode: 'create' },
      });

      expect(action.type).toBe('flowChat/sendFlowMessage/rejected');
      expect(action.payload).toEqual({
        agentId: 'c4',
        error: 'Flow generation failed: server exploded',
      });
    });

    it('rejects with status text when not ok and body is unparseable', async () => {
      global.fetch = fetchResolving(readerFromChunks(['totally not json']), {
        ok: false,
        statusText: 'Service Unavailable',
      });

      const action = await run({
        agentId: 'c5',
        message: 'build flow',
        agent: { flowChatMode: 'create' },
      });

      expect(action.type).toBe('flowChat/sendFlowMessage/rejected');
      expect(action.payload).toEqual({
        agentId: 'c5',
        error: 'Flow generation failed: Service Unavailable',
      });
    });
  });

  // ── Branch 2: File upload via XHR multipart ──────────────────────────────
  describe('file upload via XHR', () => {
    function installXhr({ status = 200, responseText = '', fail = false, abort = false } = {}) {
      const listeners = {};
      const xhr = {
        status,
        responseText,
        addEventListener: vi.fn((event, cb) => {
          listeners[event] = cb;
        }),
        open: vi.fn(),
        setRequestHeader: vi.fn(),
        abort: vi.fn(),
        send: vi.fn(() =>
          queueMicrotask(() => {
            if (fail) {
              listeners.error?.();
              return;
            }
            if (abort) {
              listeners.abort?.();
              return;
            }
            listeners.progress?.();
            listeners.load?.();
          })
        ),
      };
      globalThis.XMLHttpRequest = function XMLHttpRequestMock() {
        return xhr;
      };
      return { xhr, listeners };
    }

    it('builds a document preview payload from a successful upload stream', async () => {
      const docContent = { foo: 'bar', metadata: { title: 't' } };
      const responseText = [
        dataLine({ event: { type: 'resume_json_preview' }, message: { content: JSON.stringify(docContent) } }),
        ': comment line ignored',
        'data: [DONE]',
        '',
      ].join('\n');
      installXhr({ status: 200, responseText });
      const dispatch = vi.fn((a) => a);

      const action = await run(
        {
          agentId: 'u1',
          message: 'parse doc',
          agent: { isFlow: true },
          files: [new File(['x'], 'report.pdf', { type: 'application/pdf' })],
        },
        { dispatch }
      );

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.model).toBe('document-processor');
      // buildDocumentPreviewPayload is mocked to echo its arg
      const built = JSON.parse(action.payload.response.content);
      expect(built.documentData).toEqual(docContent);
      expect(built.fileName).toBe('report.pdf');
      expect(mocks.addFlowNotification).toHaveBeenCalledWith(
        expect.objectContaining({ agentId: 'u1' })
      );
    });

    it('dispatches high priority notification events during upload', async () => {
      const responseText = [
        dataLine({ type: 'notification', event: { priority: 'high' } }),
        dataLine({
          event: { type: 'resume_json_preview' },
          message: { content: JSON.stringify({ ok: true }) },
        }),
        '',
      ].join('\n');
      installXhr({ status: 200, responseText });
      const dispatch = vi.fn((a) => a);

      const action = await run(
        {
          agentId: 'u2',
          message: 'parse',
          agent: { isFlow: true },
          files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })],
        },
        { dispatch }
      );

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      const notifications = dispatch.mock.calls
        .map(([a]) => a)
        .filter((a) => a.type === 'addFlowNotification');
      expect(notifications.length).toBeGreaterThanOrEqual(2);
    });

    it('returns a processing-failed message when upload status is non-2xx', async () => {
      installXhr({ status: 500, responseText: '' });
      // status check in load handler rejects -> caught -> network error branch off,
      // but xhr.status 500 makes load reject with Error => caught branch sets isNetworkError.
      const action = await run({
        agentId: 'u3',
        message: 'parse',
        agent: { isFlow: true },
        files: [new File(['x'], 'broken.pdf', { type: 'application/pdf' })],
      });

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.model).toBe('document-processor-error');
      expect(action.payload.response.content).toContain('Document Processing Failed');
      expect(action.payload.response.content).toContain('broken.pdf');
    });

    it('returns a network-error message when xhr errors out', async () => {
      installXhr({ fail: true });

      const action = await run({
        agentId: 'u4',
        message: 'parse',
        agent: { isFlow: true },
        files: [new File(['x'], 'net.pdf', { type: 'application/pdf' })],
      });

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.model).toBe('document-processor-error');
      expect(action.payload.response.content).toContain('Network error occurred');
    });

    it('returns parse-failure message when stream yields no document data', async () => {
      const responseText = [
        dataLine({ type: 'notification', event: { priority: 'low' } }),
        'data: [DONE]',
        '',
      ].join('\n');
      installXhr({ status: 200, responseText });

      const action = await run({
        agentId: 'u5',
        message: 'parse',
        agent: { isFlow: true },
        files: [new File(['x'], 'empty.pdf', { type: 'application/pdf' })],
      });

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.model).toBe('document-processor-error');
      expect(action.payload.response.content).toContain('could not be parsed');
    });

    it('handles malformed message content during resume_json_preview without crashing', async () => {
      const responseText = [
        dataLine({ event: { type: 'resume_json_preview' }, message: { content: '{bad json' } }),
        '',
      ].join('\n');
      installXhr({ status: 200, responseText });

      const action = await run({
        agentId: 'u6',
        message: 'parse',
        agent: { isFlow: true },
        files: [new File(['x'], 'm.pdf', { type: 'application/pdf' })],
      });

      // content parse failed -> documentData stays null -> parse failure message
      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.model).toBe('document-processor-error');
    });
  });

  // ── Branch 3: Regular flow SSE execution (detailed events) ───────────────
  describe('execute stream events', () => {
    it('throws (rejects) when fetch response is not ok', async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: false, statusText: 'Boom' });

      const action = await run({
        agentId: 'e1',
        message: 'go',
        agent: { isFlow: true },
      });

      expect(action.type).toBe('flowChat/sendFlowMessage/rejected');
      expect(action.payload).toEqual({ agentId: 'e1', error: 'flow-error' });
    });

    it('dispatches setVoiceSummary for voice_summary events', async () => {
      const stream = [
        dataLine({ type: 'voice_summary', content: 'spoken summary' }),
        '',
      ].join('\n');
      global.fetch = fetchResolving(readerFromChunks([stream]), { ok: true });
      const dispatch = vi.fn((a) => a);

      const action = await run(
        { agentId: 'e2', message: 'go', agent: { isFlow: true } },
        { dispatch }
      );

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(mocks.setVoiceSummary).toHaveBeenCalledWith({
        agentId: 'e2',
        summary: 'spoken summary',
      });
    });

    it('dispatches a node result card for rich node_completed output (notification type)', async () => {
      // code_block nodes wrap the return value inside .output -> effectiveOutput is unwrapped.
      const nodeOutput = JSON.stringify({ output: { result: { value: 42 } } });
      const stream = [
        dataLine({
          type: 'notification',
          event: {
            event_type: 'node_completed',
            node_id: 'n1',
            node_name: 'Compute',
            node_type: 'code_block',
            node_output: nodeOutput,
          },
          execution_id: 'exec-9',
        }),
        '',
      ].join('\n');
      global.fetch = fetchResolving(readerFromChunks([stream]), { ok: true });
      const dispatch = vi.fn((a) => a);

      const action = await run(
        { agentId: 'e3', message: 'go', agent: { isFlow: true } },
        { dispatch }
      );

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(mocks.addFlowNodeResult).toHaveBeenCalledWith(
        expect.objectContaining({
          agentId: 'e3',
          nodeId: 'n1',
          nodeName: 'Compute',
          executionId: 'exec-9',
          nodeOutput: { result: { value: 42 } },
        })
      );
    });

    it('captures node_input from node_started and merges adaptive card on node_completed (event type)', async () => {
      const adaptive = { type: 'AdaptiveCard', body: [] };
      const stream = [
        dataLine({
          type: 'event',
          event: {
            event_type: 'node_started',
            node_id: 'card_node',
            node_input: {
              node_config: {
                body: { attachments: [{ content: { type: 'AdaptiveCard', ...adaptive } }] },
              },
            },
          },
        }),
        dataLine({
          type: 'event',
          event: {
            event_type: 'node_completed',
            node_id: 'card_node',
            node_name: 'Card',
            node_type: 'agent_call',
            node_output: { metrics: { score: 1 } },
          },
          execution_id: 'exec-10',
        }),
        '',
      ].join('\n');
      global.fetch = fetchResolving(readerFromChunks([stream]), { ok: true });
      const dispatch = vi.fn((a) => a);

      const action = await run(
        { agentId: 'e4', message: 'go', agent: { isFlow: true } },
        { dispatch }
      );

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      const nodeResultCall = mocks.addFlowNodeResult.mock.calls.find(
        ([p]) => p.nodeId === 'card_node'
      );
      expect(nodeResultCall[0].nodeOutput.adaptive_card).toEqual(
        expect.objectContaining({ type: 'AdaptiveCard' })
      );
    });

    it('dispatches node panel for node_progress events (notification type)', async () => {
      const stream = [
        dataLine({
          type: 'notification',
          event: {
            event_type: 'node_progress',
            node_id: 'p1',
            node_name: 'Panelizer',
            node_type: 'ml_notebook',
            panel: { kind: 'log', text: 'hi' },
          },
          execution_id: 'exec-11',
        }),
        '',
      ].join('\n');
      global.fetch = fetchResolving(readerFromChunks([stream]), { ok: true });
      const dispatch = vi.fn((a) => a);

      const action = await run(
        { agentId: 'e5', message: 'go', agent: { isFlow: true } },
        { dispatch }
      );

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(mocks.appendNodePanel).toHaveBeenCalledWith(
        expect.objectContaining({ agentId: 'e5', nodeId: 'p1', panel: { kind: 'log', text: 'hi' } })
      );
    });

    it('emits an agent message prompt and awaiting approval for input_required (notification type)', async () => {
      mocks.buildAwaitingApprovalState.mockReturnValueOnce({ awaiting: 'yes' });
      const stream = [
        dataLine({
          type: 'notification',
          event: {
            event_type: 'input_required',
            node_id: 'approve',
            input_request: { prompt: 'Approve please?' },
          },
          execution_id: 'exec-12',
        }),
        '',
      ].join('\n');
      global.fetch = fetchResolving(readerFromChunks([stream]), { ok: true });
      const dispatch = vi.fn((a) => a);

      const action = await run(
        { agentId: 'e6', message: 'go', agent: { isFlow: true } },
        { dispatch }
      );

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response).toMatchObject({
        awaitingApproval: { awaiting: 'yes' },
        model: 'flow-pending',
      });
      expect(mocks.addAgentMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          agentId: 'e6',
          response: expect.objectContaining({ content: 'Approve please?', model: 'flow' }),
        })
      );
    });

    it('returns completed payload for parsed.type === complete', async () => {
      const stream = [dataLine({ type: 'complete', foo: 1 }), ''].join('\n');
      global.fetch = fetchResolving(readerFromChunks([stream]), { ok: true });

      const action = await run({ agentId: 'e7', message: 'go', agent: { isFlow: true } });

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response).toMatchObject({
        content: '✅ Flow execution completed',
        model: 'flow',
      });
      expect(action.payload.response.data).toMatchObject({ type: 'complete', foo: 1 });
    });

    it('handles parsed.type === error (thrown then caught locally, logs, keeps streaming)', async () => {
      const errorSpy = vi.spyOn(console, 'error');
      const stream = [dataLine({ type: 'error', error: 'kaput' }), ''].join('\n');
      global.fetch = fetchResolving(readerFromChunks([stream]), { ok: true });

      const action = await run({ agentId: 'e8', message: 'go', agent: { isFlow: true } });

      // The thrown error is caught by the inner SSE parse try/catch and logged.
      // hasReceivedData becomes true for the parsed event, so completion message is returned.
      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.content).toBe('✅ Flow execution completed');
      expect(errorSpy).toHaveBeenCalledWith(
        'Failed to parse SSE data:',
        expect.any(Error),
        expect.any(String)
      );
    });

    it('returns document preview when final response normalizes to preview content', async () => {
      mocks.normalizePreviewContent.mockReturnValueOnce({
        documentData: { metadata: { viewType: 'preview', title: 'Doc', type: 'pdf', size: 10 } },
        cleanedContent: 'cleaned',
      });
      const stream = [
        dataLine({
          event_type: 'final_response',
          content: 'some final text',
          id: 'msg-99',
          model: 'm-1',
          done: true,
        }),
        '',
      ].join('\n');
      global.fetch = fetchResolving(readerFromChunks([stream]), { ok: true });

      const action = await run({ agentId: 'e9', message: 'go', agent: { isFlow: true } });

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.model).toBe('m-1');
      const content = JSON.parse(action.payload.response.content);
      expect(content.documentData.metadata.viewType).toBe('preview');
      expect(content.fileName).toBe('Doc');
    });

    it('returns fallback when final response has no content (EMPTY_RESPONSE_FALLBACK)', async () => {
      const stream = [
        dataLine({ event_type: 'final_response', content: '', id: 'm2', model: 'mm' }),
        '',
      ].join('\n');
      global.fetch = fetchResolving(readerFromChunks([stream]), { ok: true });

      const action = await run({ agentId: 'e10', message: 'go', agent: { isFlow: true } });

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(typeof action.payload.response.content).toBe('string');
      expect(action.payload.response.content.length).toBeGreaterThan(0);
    });

    it('returns "completed with errors" when stream errors after data received', async () => {
      // First chunk delivers content (hasReceivedData=true), then reader.read throws.
      let call = 0;
      const reader = {
        read: vi.fn(() => {
          call += 1;
          if (call === 1) {
            return Promise.resolve({
              done: false,
              value: enc.encode(dataLine({ content: 'partial' }) + '\n'),
            });
          }
          return Promise.reject(new Error('stream blew up'));
        }),
        cancel: vi.fn(),
      };
      global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });

      const action = await run({ agentId: 'e11', message: 'go', agent: { isFlow: true } });

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.content).toBe('⚠️ Flow execution completed with errors');
    });

    it('returns plain completed message when content accumulated but no terminal event', async () => {
      const stream = [
        dataLine({ content: 'chunk one ' }),
        dataLine({ content: 'chunk two' }),
        '',
      ].join('\n');
      global.fetch = fetchResolving(readerFromChunks([stream]), { ok: true });

      const action = await run({ agentId: 'e12', message: 'go', agent: { isFlow: true } });

      expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
      expect(action.payload.response.content).toContain('chunk one');
    });

    it('uses voice mode message builder when voiceMode is true', async () => {
      const stream = [dataLine({ content: 'ok' }), ''].join('\n');
      global.fetch = fetchResolving(readerFromChunks([stream]), { ok: true });

      await run({
        agentId: 'e13',
        message: 'hello',
        agent: { isFlow: true },
        voiceMode: true,
      });

      expect(mocks.buildVoiceModeRequestMessage).toHaveBeenCalledWith('hello');
      const body = JSON.parse(global.fetch.mock.calls[0][1].body);
      expect(body.variables.user_prompt).toBe('voice:hello');
    });
  });
});
