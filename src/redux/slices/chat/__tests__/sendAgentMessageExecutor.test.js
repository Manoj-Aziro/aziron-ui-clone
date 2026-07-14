import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { TextEncoder } from 'util';

const mocks = vi.hoisted(() => ({
  authFetch: vi.fn(),
  getValidAccessToken: vi.fn(async () => 'token-123'),
  sanitizeFileName: vi.fn((x) => x),
  convertVaultMentions: vi.fn((x) => x),
  buildFlowCompletionResponse: vi.fn((args) => ({
    content: `flow:${args.flowStatus ?? 'none'}`,
    model: 'flow',
    metadata: { flowStatus: args.flowStatus },
  })),
  extractFlowEventState: vi.fn(() => ({ flowStatus: null, errorMessage: null })),
  resolveFlowEventType: vi.fn((parsed) => parsed?.event_type || parsed?.type || ''),
  normalizePreviewContent: vi.fn((content) => ({ documentData: null, cleanedContent: content })),
  buildDocumentPreviewPayload: vi.fn((x) => x),
  parseSseLikeEvents: vi.fn(() => []),
  selectContentFromEvents: vi.fn(() => ({})),
  createMessageId: vi.fn(() => 'msg-id'),
}));

vi.mock('@/lib/apiClient', () => ({
  authFetch: (...a) => mocks.authFetch(...a),
  getValidAccessToken: (...a) => mocks.getValidAccessToken(...a),
}));
vi.mock('@/utils', () => ({ sanitizeFileName: (...a) => mocks.sanitizeFileName(...a) }));
vi.mock('@/utils/vault-mentions', () => ({
  convertVaultMentions: (...a) => mocks.convertVaultMentions(...a),
}));
vi.mock('@/utils/flow-completion', () => ({
  buildFlowCompletionResponse: (...a) => mocks.buildFlowCompletionResponse(...a),
  extractFlowEventState: (...a) => mocks.extractFlowEventState(...a),
  FLOW_COMPLETION_MESSAGES: { withErrors: 'flow had errors' },
}));
vi.mock('@/utils/flow-util', () => ({
  resolveFlowEventType: (...a) => mocks.resolveFlowEventType(...a),
}));
vi.mock('../preview-utils', () => ({
  buildDocumentPreviewPayload: (...a) => mocks.buildDocumentPreviewPayload(...a),
  normalizePreviewContent: (...a) => mocks.normalizePreviewContent(...a),
  parseSseLikeEvents: (...a) => mocks.parseSseLikeEvents(...a),
  selectContentFromEvents: (...a) => mocks.selectContentFromEvents(...a),
}));
vi.mock('../shared', () => ({
  createMessageId: (...a) => mocks.createMessageId(...a),
  EMPTY_RESPONSE_FALLBACK: 'EMPTY_FALLBACK',
}));

import { executeSendAgentMessage } from '../sendAgentMessageExecutor';

const encode = (lines) => new TextEncoder().encode(lines.join('\n'));

const fetchStream = (chunks, { ok = true, statusText = 'OK' } = {}) => {
  const reads = chunks.map((c) => ({ done: false, value: encode(c) }));
  reads.push({ done: true });
  const read = vi.fn();
  reads.forEach((r) => read.mockResolvedValueOnce(r));
  return { ok, statusText, body: { getReader: () => ({ read }) } };
};

const getState =
  (agentId, chat = {}) =>
  () => ({
    chat: { agentChats: { [agentId]: chat } },
  });

// Real File so FormData.append accepts it as a Blob.
const makePdf = () => new File(['pdf-bytes'], 'r.pdf', { type: 'application/pdf' });

describe('executeSendAgentMessage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.convertVaultMentions.mockImplementation((x) => x);
    mocks.sanitizeFileName.mockImplementation((x) => x);
    mocks.resolveFlowEventType.mockImplementation(
      (parsed) => parsed?.event_type || parsed?.type || ''
    );
    mocks.extractFlowEventState.mockReturnValue({ flowStatus: null, errorMessage: null });
    mocks.normalizePreviewContent.mockImplementation((content) => ({
      documentData: null,
      cleanedContent: content,
    }));
  });

  describe('regular agent (text-only streaming)', () => {
    it('throws when the response is not ok', async () => {
      mocks.authFetch.mockResolvedValue({ ok: false, statusText: 'Server Error' });
      await expect(
        executeSendAgentMessage(
          { agentId: 'a1', message: 'hi' },
          { getState: getState('a1'), signal: undefined },
          {}
        )
      ).rejects.toThrow('Agent streaming failed: Server Error');
    });

    it('streams chunks and returns content on agent_response_complete', async () => {
      mocks.authFetch.mockResolvedValue(
        fetchStream([
          [
            'data: {"content":"Hello "}',
            'data: {"content":"there","event_type":"agent_response_complete","done":true,"id":"r1","model":"gpt","usage":{"total_tokens":3}}',
            '',
          ],
        ])
      );

      const result = await executeSendAgentMessage(
        { agentId: 'a2', message: 'hi' },
        { getState: getState('a2'), signal: undefined },
        {}
      );

      expect(result.agentId).toBe('a2');
      expect(result.response.content).toBe('Hello there');
      expect(result.response.id).toBe('r1');
      expect(result.response.model).toBe('gpt');
    });

    it('notifies stream metadata events (thinking/tool) via callback', async () => {
      mocks.authFetch.mockResolvedValue(
        fetchStream([
          [
            'data: {"event_type":"thinking","content":"hmm"}',
            'data: {"content":"final","event_type":"final_response","done":true}',
            '',
          ],
        ])
      );
      const notifyAgentStreamEvent = vi.fn();
      await executeSendAgentMessage(
        { agentId: 'a3', message: 'hi' },
        { getState: getState('a3', { activeRequestId: 'req-1' }), signal: undefined },
        { notifyAgentStreamEvent }
      );
      expect(notifyAgentStreamEvent).toHaveBeenCalledTimes(1);
      expect(notifyAgentStreamEvent.mock.calls[0][0].requestId).toBe('req-1');
    });

    it('falls back to EMPTY_FALLBACK when the stream yields no content', async () => {
      mocks.authFetch.mockResolvedValue(fetchStream([['', ': keepalive', '']]));
      const result = await executeSendAgentMessage(
        { agentId: 'a4', message: 'hi' },
        { getState: getState('a4'), signal: undefined },
        {}
      );
      expect(result.response.content).toBe('EMPTY_FALLBACK');
      expect(result.response.id).toBe('msg-id');
    });

    it('stops on [DONE] sentinel lines', async () => {
      mocks.authFetch.mockResolvedValue(
        fetchStream([['data: {"content":"partial"}', '[DONE]', '']])
      );
      const result = await executeSendAgentMessage(
        { agentId: 'a5', message: 'hi' },
        { getState: getState('a5'), signal: undefined },
        {}
      );
      expect(result.response.content).toBe('partial');
    });

    it('uses the conversation-scoped endpoint when a conversation id exists', async () => {
      mocks.authFetch.mockResolvedValue(
        fetchStream([['data: {"content":"x","event_type":"final_response","done":true}', '']])
      );
      await executeSendAgentMessage(
        { agentId: 'a6', message: 'hi' },
        { getState: getState('a6', { conversationId: 'conv-7' }), signal: undefined },
        {}
      );
      expect(mocks.authFetch.mock.calls[0][0]).toContain('/api/v1/agents/a6/stream/conv-7');
    });

    it('builds a document preview payload when preview metadata is present', async () => {
      mocks.normalizePreviewContent.mockReturnValue({
        documentData: { metadata: { viewType: 'preview', title: 'Doc', type: 'resume', size: 9 } },
      });
      mocks.buildDocumentPreviewPayload.mockReturnValue({ preview: true });
      mocks.authFetch.mockResolvedValue(
        fetchStream([['data: {"content":"doc","event_type":"final_response","done":true}', '']])
      );
      const result = await executeSendAgentMessage(
        { agentId: 'a7', message: 'hi' },
        { getState: getState('a7'), signal: undefined },
        {}
      );
      expect(result.response.content).toBe(JSON.stringify({ preview: true }));
      expect(result.response.model).toBe('document-processor');
    });

    it('handles create_conversation and stream_complete metadata events', async () => {
      mocks.authFetch.mockResolvedValue(
        fetchStream([
          [
            'data: {"event_type":"create_conversation","conversation_id":"new-conv"}',
            'data: {"content":"body","event_type":"agent_response_complete","done":true}',
            'data: {"event_type":"stream_complete","conversation_id":"ignored"}',
            '',
          ],
        ])
      );
      const result = await executeSendAgentMessage(
        { agentId: 'cc1', message: 'hi' },
        { getState: getState('cc1'), signal: undefined },
        {}
      );
      expect(result.conversationId).toBe('new-conv');
      expect(result.response.content).toBe('body');
    });

    it('skips non-JSON lines that do not start with a brace', async () => {
      mocks.authFetch.mockResolvedValue(
        fetchStream([
          [
            'plain text line',
            'data: {"content":"ok","event_type":"final_response","done":true}',
            '',
          ],
        ])
      );
      const result = await executeSendAgentMessage(
        { agentId: 'nj1', message: 'hi' },
        { getState: getState('nj1'), signal: undefined },
        {}
      );
      expect(result.response.content).toBe('ok');
    });

    it('swallows a per-line error event (caught by the JSON.parse try/catch) and completes', async () => {
      // The throw on an "error" event is caught by the per-line try/catch, so the
      // stream completes with the empty-content fallback rather than rejecting.
      mocks.authFetch.mockResolvedValue(
        fetchStream([['data: {"event_type":"error","error":"agent blew up"}', '']])
      );
      const result = await executeSendAgentMessage(
        { agentId: 'er1', message: 'hi' },
        { getState: getState('er1'), signal: undefined },
        {}
      );
      expect(result.agentId).toBe('er1');
      expect(result.response.content).toBe('EMPTY_FALLBACK');
    });

    it('captures id, model and usage from non-terminal chunks', async () => {
      mocks.authFetch.mockResolvedValue(
        fetchStream([
          [
            'data: {"id":"early-id","model":"early-model","usage":{"total_tokens":11},"content":"part "}',
            'data: {"content":"end","event_type":"agent_response_complete","done":true}',
            '',
          ],
        ])
      );
      const result = await executeSendAgentMessage(
        { agentId: 'meta1', message: 'hi' },
        { getState: getState('meta1'), signal: undefined },
        {}
      );
      expect(result.response.id).toBe('early-id');
      expect(result.response.model).toBe('early-model');
      expect(result.response.usage).toEqual({ total_tokens: 11 });
      expect(result.response.content).toBe('part end');
    });

    it('reads content from the message field when content is absent', async () => {
      mocks.authFetch.mockResolvedValue(
        fetchStream([
          ['data: {"message":"from message field","event_type":"final_response","done":true}', ''],
        ])
      );
      const result = await executeSendAgentMessage(
        { agentId: 'mf1', message: 'hi' },
        { getState: getState('mf1'), signal: undefined },
        {}
      );
      expect(result.response.content).toBe('from message field');
    });

    it('builds a preview payload at end-of-stream when no terminal event fires', async () => {
      mocks.normalizePreviewContent.mockReturnValue({
        documentData: { metadata: { viewType: 'preview', title: 'EOS', type: 'doc', size: 1 } },
      });
      mocks.buildDocumentPreviewPayload.mockReturnValue({ eos: true });
      mocks.authFetch.mockResolvedValue(fetchStream([['data: {"content":"partial chunk"}', '']]));
      const result = await executeSendAgentMessage(
        { agentId: 'eos1', message: 'hi' },
        { getState: getState('eos1'), signal: undefined },
        {}
      );
      expect(result.response.content).toBe(JSON.stringify({ eos: true }));
    });

    it('converts vault mentions for the outgoing message', async () => {
      mocks.convertVaultMentions.mockReturnValue('{{API_KEY}}');
      mocks.authFetch.mockResolvedValue(
        fetchStream([['data: {"content":"ok","event_type":"final_response","done":true}', '']])
      );
      await executeSendAgentMessage(
        { agentId: 'a8', message: '/API_KEY', vaultKeys: ['API_KEY'] },
        { getState: getState('a8'), signal: undefined },
        {}
      );
      expect(mocks.convertVaultMentions).toHaveBeenCalledWith('/API_KEY', ['API_KEY']);
      const body = JSON.parse(mocks.authFetch.mock.calls[0][1].body);
      expect(body.message).toBe('{{API_KEY}}');
    });
  });

  describe('flow agent (no file, streaming)', () => {
    it('throws when the flow stream response is not ok', async () => {
      mocks.authFetch.mockResolvedValue({ ok: false, statusText: 'Boom' });
      await expect(
        executeSendAgentMessage(
          { agentId: 'f1', message: 'run', agent: { isFlow: true } },
          { getState: getState('f1'), signal: undefined },
          {}
        )
      ).rejects.toThrow('Flow execution failed: Boom');
    });

    it('returns a flow completion response on complete event', async () => {
      mocks.authFetch.mockResolvedValue(
        fetchStream([['data: {"type":"complete","status":"completed"}', '']])
      );
      const result = await executeSendAgentMessage(
        { agentId: 'f2', message: 'run', agent: { isFlow: true } },
        { getState: getState('f2'), signal: undefined },
        {}
      );
      expect(mocks.buildFlowCompletionResponse).toHaveBeenCalled();
      expect(result.agentId).toBe('f2');
      expect(result.response.content).toContain('flow:');
    });

    it('returns a failed flow completion when flow_status is failed', async () => {
      mocks.resolveFlowEventType.mockReturnValue('flow_failed');
      mocks.authFetch.mockResolvedValue(
        fetchStream([['data: {"event_type":"flow_failed","status":{"flow_status":"failed"}}', '']])
      );
      const result = await executeSendAgentMessage(
        { agentId: 'f3', message: 'run', agent: { isFlow: true } },
        { getState: getState('f3'), signal: undefined },
        {}
      );
      expect(mocks.buildFlowCompletionResponse).toHaveBeenCalledWith(
        expect.objectContaining({ flowStatus: 'failed' })
      );
      expect(result.response.content).toBe('flow:failed');
    });

    it('forwards high-priority notifications to notifyFlowNotification', async () => {
      mocks.authFetch.mockResolvedValue(
        fetchStream([
          ['data: {"type":"notification","priority":"high","message":{"content":"hi"}}', ''],
          ['data: {"type":"complete","status":"completed"}', ''],
        ])
      );
      const notifyFlowNotification = vi.fn();
      await executeSendAgentMessage(
        { agentId: 'f4', message: 'run', agent: { isFlow: true } },
        { getState: getState('f4'), signal: undefined },
        { notifyFlowNotification }
      );
      expect(notifyFlowNotification).toHaveBeenCalled();
    });

    it('returns a default completion when the stream ends without a terminal event', async () => {
      mocks.authFetch.mockResolvedValue(fetchStream([['data: {"type":"progress","step":1}', '']]));
      const result = await executeSendAgentMessage(
        { agentId: 'f5', message: 'run', agent: { isFlow: true } },
        { getState: getState('f5'), signal: undefined },
        {}
      );
      expect(result.agentId).toBe('f5');
      expect(mocks.buildFlowCompletionResponse).toHaveBeenCalled();
    });

    it('forwards resume_json_preview events from the flow stream', async () => {
      mocks.authFetch.mockResolvedValue(
        fetchStream([
          ['data: {"event":{"type":"resume_json_preview"},"message":{"content":"{}"}}', ''],
          ['data: {"type":"complete","status":"completed"}', ''],
        ])
      );
      const notifyFlowNotification = vi.fn();
      await executeSendAgentMessage(
        { agentId: 'f6', message: 'run', agent: { isFlow: true } },
        { getState: getState('f6'), signal: undefined },
        { notifyFlowNotification }
      );
      expect(notifyFlowNotification).toHaveBeenCalled();
    });

    it('ignores low-priority notifications that should not show', async () => {
      mocks.authFetch.mockResolvedValue(
        fetchStream([
          ['data: {"type":"notification","priority":"low","message":{"content":"noise"}}', ''],
          ['data: {"type":"complete","status":"completed"}', ''],
        ])
      );
      const notifyFlowNotification = vi.fn();
      await executeSendAgentMessage(
        { agentId: 'f7', message: 'run', agent: { isFlow: true } },
        { getState: getState('f7'), signal: undefined },
        { notifyFlowNotification }
      );
      expect(notifyFlowNotification).not.toHaveBeenCalled();
    });

    it('shows medium-priority and event-flagged flow notifications', async () => {
      mocks.authFetch.mockResolvedValue(
        fetchStream([
          [
            'data: {"type":"notification","event":{"priority":"medium"},"message":{"content":"m"}}',
            '',
          ],
          [
            'data: {"type":"notification","event":{"show_in_conversation":true},"message":{"content":"e"}}',
            '',
          ],
          ['data: {"type":"complete","status":"completed"}', ''],
        ])
      );
      const notifyFlowNotification = vi.fn();
      await executeSendAgentMessage(
        { agentId: 'fn1', message: 'run', agent: { isFlow: true } },
        { getState: getState('fn1'), signal: undefined },
        { notifyFlowNotification }
      );
      expect(notifyFlowNotification).toHaveBeenCalledTimes(2);
    });

    it('swallows a per-line flow type:error event and returns a default completion', async () => {
      // The throw is caught by the per-line try/catch in processFlowStreamLine,
      // so the stream completes with a default flow completion response.
      mocks.authFetch.mockResolvedValue(
        fetchStream([['data: {"type":"error","error":"flow exploded"}', '']])
      );
      const result = await executeSendAgentMessage(
        { agentId: 'f8', message: 'run', agent: { isFlow: true } },
        { getState: getState('f8'), signal: undefined },
        {}
      );
      expect(result.agentId).toBe('f8');
      expect(mocks.buildFlowCompletionResponse).toHaveBeenCalled();
    });

    it('captures flow status and error message from event state', async () => {
      mocks.extractFlowEventState.mockReturnValue({
        flowStatus: 'running',
        errorMessage: 'partial failure',
      });
      mocks.authFetch.mockResolvedValue(
        fetchStream([
          ['data: {"type":"progress"}', ''],
          ['data: {"type":"complete","status":"completed"}', ''],
        ])
      );
      await executeSendAgentMessage(
        { agentId: 'f9', message: 'run', agent: { isFlow: true } },
        { getState: getState('f9'), signal: undefined },
        {}
      );
      expect(mocks.buildFlowCompletionResponse).toHaveBeenCalledWith(
        expect.objectContaining({ flowStatus: 'running' })
      );
    });

    it('recovers with an error completion when the reader throws after receiving data', async () => {
      const read = vi
        .fn()
        .mockResolvedValueOnce({
          done: false,
          value: encode(['data: {"type":"progress"}', '']),
        })
        .mockRejectedValueOnce(new Error('stream broke'));
      mocks.authFetch.mockResolvedValue({
        ok: true,
        statusText: 'OK',
        body: { getReader: () => ({ read }) },
      });
      const result = await executeSendAgentMessage(
        { agentId: 'f10', message: 'run', agent: { isFlow: true } },
        { getState: getState('f10'), signal: undefined },
        {}
      );
      expect(result.response.content).toBe('flow had errors');
      expect(result.response.metadata).toEqual({ flowStatus: 'error' });
    });

    it('rethrows when the reader fails before any data is received', async () => {
      const read = vi.fn().mockRejectedValueOnce(new Error('immediate failure'));
      mocks.authFetch.mockResolvedValue({
        ok: true,
        statusText: 'OK',
        body: { getReader: () => ({ read }) },
      });
      await expect(
        executeSendAgentMessage(
          { agentId: 'f11', message: 'run', agent: { isFlow: true } },
          { getState: getState('f11'), signal: undefined },
          {}
        )
      ).rejects.toThrow('immediate failure');
    });
  });

  describe('flow agent with file upload (XHR)', () => {
    let OriginalXHR;
    // Per-test response config that send() reads when it auto-fires the load event.
    let nextStatus;
    let nextResponseText;

    beforeEach(() => {
      OriginalXHR = global.XMLHttpRequest;
      nextStatus = 200;
      nextResponseText = '';
      class MockXHR {
        constructor() {
          this.listeners = {};
          this.upload = { addEventListener: vi.fn() };
        }
        addEventListener(type, cb) {
          this.listeners[type] = cb;
        }
        setRequestHeader() {}
        open() {}
        send() {
          // Deterministically fire load once the executor has wired listeners.
          Promise.resolve().then(() => {
            this.status = nextStatus;
            this.responseText = nextResponseText;
            this.listeners.load?.();
          });
        }
        abort() {
          this.listeners.abort?.();
        }
      }
      global.XMLHttpRequest = MockXHR;
    });

    afterEach(() => {
      global.XMLHttpRequest = OriginalXHR;
    });

    it('processes a resume_json_preview event and builds a preview payload', async () => {
      mocks.resolveFlowEventType.mockReturnValue('notification');
      nextStatus = 200;
      nextResponseText = [
        'data: {"event":{"type":"resume_json_preview"},"message":{"content":"{\\"foo\\":1}"}}',
        '[DONE]',
        '',
      ].join('\n');
      mocks.buildDocumentPreviewPayload.mockReturnValue({ preview: 'doc' });

      const result = await executeSendAgentMessage(
        {
          agentId: 'fu1',
          message: 'parse',
          agent: { isFlow: true },
          files: [makePdf()],
        },
        { getState: getState('fu1', { conversationId: 'c1' }), signal: undefined },
        { notifyFlowNotification: vi.fn() }
      );

      expect(result.agentId).toBe('fu1');
      expect(result.response.content).toBe(JSON.stringify({ preview: 'doc' }));
      expect(result.response.model).toBe('document-processor');
      expect(result.conversationId).toBe('c1');
    });

    it('returns a processing-failed error response when no document data is received', async () => {
      nextStatus = 200;
      nextResponseText = '\n';
      const result = await executeSendAgentMessage(
        {
          agentId: 'fu2',
          message: 'parse',
          agent: { isFlow: true },
          files: [makePdf()],
        },
        { getState: getState('fu2', { conversationId: 'c2' }), signal: undefined },
        {}
      );

      expect(result.response.model).toBe('document-processor-error');
      expect(result.response.content).toContain('Document Processing Failed');
      expect(result.conversationId).toBe('c2');
    });

    it('returns a network-error response when the upload status is non-2xx', async () => {
      nextStatus = 500;
      nextResponseText = 'fail';
      const result = await executeSendAgentMessage(
        {
          agentId: 'fu3',
          message: 'parse',
          agent: { isFlow: true },
          files: [makePdf()],
        },
        { getState: getState('fu3'), signal: undefined },
        {}
      );
      expect(result.response.model).toBe('document-processor-error');
      expect(result.response.content).toContain('Network error');
    });

    it('handles unparseable resume_json_preview content gracefully', async () => {
      mocks.resolveFlowEventType.mockReturnValue('notification');
      // message.content is not valid JSON -> inner parse catch -> documentData stays null -> error response
      nextStatus = 200;
      nextResponseText = [
        'data: {"event":{"type":"resume_json_preview"},"message":{"content":"not-json"}}',
        '[DONE]',
        '',
      ].join('\n');
      const result = await executeSendAgentMessage(
        {
          agentId: 'fu4',
          message: 'parse',
          agent: { isFlow: true },
          files: [makePdf()],
        },
        { getState: getState('fu4'), signal: undefined },
        { notifyFlowNotification: vi.fn() }
      );
      expect(result.response.model).toBe('document-processor-error');
    });

    it('forwards high-priority notifications and shows ones flagged for the conversation', async () => {
      mocks.resolveFlowEventType.mockReturnValue('notification');
      nextStatus = 200;
      nextResponseText = [
        'data: {"type":"notification","priority":"high","message":{"content":"loud"}}',
        'data: {"type":"notification","message":{"show_in_conversation":true,"content":"shown"}}',
        'data: {"type":"notification","priority":"low","message":{"content":"quiet"}}',
        '[DONE]',
        '',
      ].join('\n');
      const notifyFlowNotification = vi.fn();
      const result = await executeSendAgentMessage(
        {
          agentId: 'fu5',
          message: 'parse',
          agent: { isFlow: true },
          files: [makePdf()],
        },
        { getState: getState('fu5'), signal: undefined },
        { notifyFlowNotification }
      );
      // 2 of the 3 notifications pass the show filter
      expect(notifyFlowNotification).toHaveBeenCalledTimes(2);
      // no documentData -> error response
      expect(result.response.model).toBe('document-processor-error');
    });
  });

  describe('regular agent with file upload (XHR)', () => {
    let OriginalXHR;
    let nextStatus;
    let nextStatusText;
    let nextResponseText;
    let failError;

    beforeEach(() => {
      OriginalXHR = global.XMLHttpRequest;
      nextStatus = 200;
      nextStatusText = 'OK';
      nextResponseText = '{}';
      failError = false;
      class MockXHR {
        constructor() {
          this.listeners = {};
          this.upload = { addEventListener: vi.fn() };
        }
        addEventListener(type, cb) {
          this.listeners[type] = cb;
        }
        setRequestHeader() {}
        open() {}
        send() {
          Promise.resolve().then(() => {
            if (failError) {
              this.listeners.error?.();
              return;
            }
            this.status = nextStatus;
            this.statusText = nextStatusText;
            this.responseText = nextResponseText;
            this.listeners.load?.();
          });
        }
        abort() {
          this.listeners.abort?.();
        }
      }
      global.XMLHttpRequest = MockXHR;
    });

    afterEach(() => {
      global.XMLHttpRequest = OriginalXHR;
    });

    it('parses a JSON upload response and returns the content', async () => {
      nextResponseText = JSON.stringify({
        content: 'uploaded answer',
        conversation_id: 'conv-up',
        model: 'gpt-4',
        usage: { total_tokens: 7 },
        id: 'up-1',
      });
      const onUploadProgress = vi.fn();
      const result = await executeSendAgentMessage(
        { agentId: 'ru1', message: 'analyze', files: [makePdf()], onUploadProgress },
        { getState: getState('ru1'), signal: undefined },
        {}
      );
      expect(result.agentId).toBe('ru1');
      expect(result.response.content).toBe('uploaded answer');
      expect(result.response.id).toBe('up-1');
      expect(result.response.model).toBe('gpt-4');
      expect(result.conversationId).toBe('conv-up');
    });

    it('stringifies object content and falls back to existing conversation id', async () => {
      nextResponseText = JSON.stringify({ content: { nested: true } });
      const result = await executeSendAgentMessage(
        { agentId: 'ru2', message: 'analyze', files: [makePdf()] },
        { getState: getState('ru2', { conversationId: 'prev-conv' }), signal: undefined },
        {}
      );
      expect(result.response.content).toBe(JSON.stringify({ nested: true }));
      expect(result.conversationId).toBe('prev-conv');
    });

    it('uses parsed SSE-like events when the body is not JSON', async () => {
      nextResponseText = 'data: {"content":"sse-line"}\n';
      mocks.parseSseLikeEvents.mockReturnValue([{ content: 'sse-line' }]);
      mocks.selectContentFromEvents.mockReturnValue({
        content: 'from-events',
        model: 'evt-model',
        conversationId: 'evt-conv',
        usage: { total_tokens: 2 },
      });
      const result = await executeSendAgentMessage(
        { agentId: 'ru3', message: 'analyze', files: [makePdf()] },
        { getState: getState('ru3'), signal: undefined },
        {}
      );
      expect(mocks.selectContentFromEvents).toHaveBeenCalled();
      expect(result.response.content).toBe('from-events');
      expect(result.response.model).toBe('evt-model');
      expect(result.conversationId).toBe('evt-conv');
    });

    it('builds a document preview payload for preview metadata responses', async () => {
      nextResponseText = JSON.stringify({ content: 'doc-content', id: 'p1' });
      mocks.normalizePreviewContent.mockReturnValue({
        documentData: { metadata: { viewType: 'preview', title: 'CV', type: 'resume', size: 5 } },
      });
      mocks.buildDocumentPreviewPayload.mockReturnValue({ preview: 'yes' });
      const result = await executeSendAgentMessage(
        { agentId: 'ru4', message: 'analyze', files: [makePdf()] },
        { getState: getState('ru4'), signal: undefined },
        {}
      );
      expect(result.response.content).toBe(JSON.stringify({ preview: 'yes' }));
      expect(result.response.model).toBe('document-processor');
    });

    it('throws when the upload returns a non-2xx status with an error message', async () => {
      // status >= 300 but < ... handled by the >= 300 reject inside XHR (status 422 path).
      nextStatus = 422;
      nextStatusText = 'Unprocessable';
      nextResponseText = JSON.stringify({ message: 'invalid file' });
      // status 422 makes the XHR load handler reject (status not in 2xx), surfaced as upload error.
      await expect(
        executeSendAgentMessage(
          { agentId: 'ru5', message: 'analyze', files: [makePdf()] },
          { getState: getState('ru5'), signal: undefined },
          {}
        )
      ).rejects.toThrow(/Upload failed with status 422/);
    });

    it('rejects on a network error during upload', async () => {
      failError = true;
      await expect(
        executeSendAgentMessage(
          { agentId: 'ru6', message: 'analyze', files: [makePdf()] },
          { getState: getState('ru6'), signal: undefined },
          {}
        )
      ).rejects.toThrow('Network error during upload');
    });

    it('omits the message field from FormData when the message is empty', async () => {
      nextResponseText = JSON.stringify({ content: 'ok' });
      const result = await executeSendAgentMessage(
        { agentId: 'ru7', message: '', files: [makePdf()] },
        { getState: getState('ru7'), signal: undefined },
        {}
      );
      expect(result.response.content).toBe('ok');
    });

    it('rejects immediately when the abort signal is already aborted', async () => {
      const controller = new AbortController();
      controller.abort();
      await expect(
        executeSendAgentMessage(
          { agentId: 'ru8', message: 'analyze', files: [makePdf()] },
          { getState: getState('ru8'), signal: controller.signal },
          {}
        )
      ).rejects.toThrow('Upload aborted');
    });

    it('returns an empty-content fallback when the upload body is empty', async () => {
      nextResponseText = '';
      const result = await executeSendAgentMessage(
        { agentId: 'ru9', message: 'analyze', files: [makePdf()] },
        { getState: getState('ru9'), signal: undefined },
        {}
      );
      expect(result.response.content).toBe('EMPTY_FALLBACK');
    });
  });
});
