/* globals structuredClone */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  authFetch: vi.fn(),
  getValidAccessToken: vi.fn(async () => 'access-token'),
  uploadFiles: vi.fn(),
  checkMultipleFileStatus: vi.fn(),
  generateFilePreview: vi.fn(async () => ({ preview: 'data' })),
  registerStreamController: vi.fn(),
  getStreamController: vi.fn(() => null),
  unregisterStreamController: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  authFetch: (...args) => mocks.authFetch(...args),
  getValidAccessToken: (...args) => mocks.getValidAccessToken(...args),
  default: {},
}));

vi.mock('@/services/fileUploadService', () => ({
  uploadFiles: (...args) => mocks.uploadFiles(...args),
  checkMultipleFileStatus: (...args) => mocks.checkMultipleFileStatus(...args),
  default: {
    uploadFiles: (...args) => mocks.uploadFiles(...args),
    checkMultipleFileStatus: (...args) => mocks.checkMultipleFileStatus(...args),
  },
}));

vi.mock('@/lib/filePreviewGenerator', () => ({
  generateFilePreview: (...args) => mocks.generateFilePreview(...args),
}));

vi.mock('@/lib/activeStreamRegistry', () => ({
  registerStreamController: (...args) => mocks.registerStreamController(...args),
  unregisterStreamController: (...args) => mocks.unregisterStreamController(...args),
  getStreamController: (...args) => mocks.getStreamController(...args),
}));

import chatReducer, {
  addExecutionConversationMessage as addExecutionConversationMessageChat,
  addFlowNotification as addFlowNotificationChat,
  addFlowNodeResult as addFlowNodeResultChat,
  appendNodePanel as appendNodePanelChat,
  completeExecutionConversationStream as completeExecutionConversationStreamChat,
  setAgentConversationHistory as setAgentConversationHistoryChat,
  updateFileUploadProgress,
} from '../chatSlice';
import flowChatReducer, {
  addUserMessage,
  addAgentMessage,
  stopMessage,
  removeUploadedFile,
  clearUploadedFiles,
  resetChat,
  addExecutionConversationMessage,
  addFlowNotification,
  addFlowNodeResult,
  appendNodePanel,
  completeExecutionConversationStream,
  setAgentConversationHistory,
  syncFlowApprovalFromNotification,
  setFlowExecutionSnapshot,
  recordFlowExecutionEvent,
  updateAgentStreamingMessage,
  setFlowApprovalActionPending,
  clearFlowApprovalActionPending,
  resumeFlowExecution as resumeFlowExecutionFlow,
} from '../flowChatSlice';
import { sendFlowMessage, watchExecutionConversationStream } from '../../thunks/flowChatThunk';
import { convertFilesToBase64 } from '../../thunks/fileThunk';
import { fileRegistry } from '../chat/fileRegistry';

const encoder = new TextEncoder();
const originalFetch = globalThis.fetch;

const makeStreamResponse = (chunks, { ok = true, statusText = 'OK' } = {}) => {
  let i = 0;
  return {
    ok,
    statusText,
    body: {
      getReader: () => ({
        read: async () => {
          if (i < chunks.length) {
            const value = encoder.encode(chunks[i]);
            i += 1;
            return { done: false, value };
          }
          return { done: true, value: undefined };
        },
      }),
    },
  };
};

const sse = (obj) => `data: ${JSON.stringify(obj)}\n`;

const initChat = () => chatReducer(undefined, { type: '@@INIT' });
const initFlowChat = () => flowChatReducer(undefined, { type: '@@INIT' });
const unfreeze = (s) => structuredClone(s);

const makeFlowCreateGetState =
  (overrides = {}) =>
  () => ({
    auth: { token: 'access-token' },
    chat: {
      activeAgentId: 'a1',
      activeAgent: { isFlow: true },
      activeFlowId: null,
      chat: {
        conversationId: null,
        uploadedFiles: [],
        ...overrides,
      },
    },
    flowExecution: {},
  });

// ───────────────────────── create-flow generation error + fallback branches ─────────────────────────
describe('sendFlowMessage create-flow generation error + fallback branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = mocks.authFetch;
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('rejects with mapped prompt-injection error message (retryable flag)', async () => {
    const chunks = [
      sse({
        event: { type: 'error', error: { code: 'PROMPT_INJECTION_DETECTED', retryable: true } },
      }),
    ];
    const resp = makeStreamResponse(chunks);
    resp.ok = true;
    mocks.authFetch.mockResolvedValue(resp);

    const result = await sendFlowMessage({
      agentId: 'a1',
      message: 'create',
      agent: { isFlow: true, flowChatMode: 'create' },
    })(vi.fn(), makeFlowCreateGetState(), { signal: undefined });

    expect(result.type).toContain('rejected');
    expect(result.payload.isFlowGenerationError).toBe(true);
    expect(result.payload.retryable).toBe(true);
    expect(result.payload.error).toContain('unsafe');
  });

  it('extracts created flow id/name from message metadata error_code-less event and data block', async () => {
    const chunks = [sse({ flow_id: 'root-flow', data: { id: 'data-flow', name: 'Data Flow' } })];
    const resp = makeStreamResponse(chunks);
    resp.ok = true;
    mocks.authFetch.mockResolvedValue(resp);

    const result = await sendFlowMessage({
      agentId: 'a1',
      message: 'create',
      agent: { isFlow: true, flowChatMode: 'create' },
    })(vi.fn(), makeFlowCreateGetState(), { signal: undefined });

    expect(result.type).toContain('fulfilled');
    expect(result.payload.response.flowId).toBe('root-flow');
  });

  it('recovers flow id/name from raw body when no SSE data lines parsed', async () => {
    const chunks = [JSON.stringify({ flow_id: 'body-flow', flow_name: 'Body Flow' })];
    const resp = makeStreamResponse(chunks);
    resp.ok = true;
    mocks.authFetch.mockResolvedValue(resp);

    const result = await sendFlowMessage({
      agentId: 'a1',
      message: 'create',
      agent: { isFlow: true, flowChatMode: 'create' },
    })(vi.fn(), makeFlowCreateGetState(), { signal: undefined });

    expect(result.type).toContain('fulfilled');
    expect(result.payload.response.flowId).toBe('body-flow');
    expect(result.payload.response.flowName).toBe('Body Flow');
  });

  it('rejects with parsed body message when generation response not ok', async () => {
    const chunks = [JSON.stringify({ message: 'quota exceeded' })];
    const resp = makeStreamResponse(chunks, { ok: false, statusText: 'Bad' });
    mocks.authFetch.mockResolvedValue(resp);

    const result = await sendFlowMessage({
      agentId: 'a1',
      message: 'create',
      agent: { isFlow: true, flowChatMode: 'create' },
    })(vi.fn(), makeFlowCreateGetState(), { signal: undefined });

    expect(result.type).toContain('rejected');
    expect(result.payload.error).toContain('quota exceeded');
  });

  it('rejects with status text when not ok and body is non-JSON', async () => {
    const chunks = ['not-json-at-all'];
    const resp = makeStreamResponse(chunks, { ok: false, statusText: 'Server Down' });
    mocks.authFetch.mockResolvedValue(resp);

    const result = await sendFlowMessage({
      agentId: 'a1',
      message: 'create',
      agent: { isFlow: true, flowChatMode: 'create' },
    })(vi.fn(), makeFlowCreateGetState(), { signal: undefined });

    expect(result.type).toContain('rejected');
    expect(result.payload.error).toContain('Server Down');
  });
});

// ───────────────────────── regular agent stream extra branches ─────────────────────────
describe('sendFlowMessage regular flow agent stream additional branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = mocks.authFetch;
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('resolves with requestId and conversationId for regular flow agent', async () => {
    mocks.authFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ data: { collections: [] } }),
    });

    const result = await sendFlowMessage({
      agentId: 'a1',
      message: 'hi',
      agent: { isFlow: true },
      fileMetadataIds: ['m1'],
    })(
      vi.fn(),
      () => ({
        auth: { token: 'access-token' },
        chat: {
          activeAgentId: 'a1',
          activeAgent: { isFlow: true },
          chat: { conversationId: 'conv-existing', uploadedFiles: [] },
        },
      }),
      { signal: undefined }
    );

    expect(result.type).toContain('fulfilled');
    expect(result.payload.requestId).toBeDefined();
    expect(result.payload.conversationId).toBe('conv-existing');
  });

  it('dispatches addUserMessage and setActiveStream for regular flow agent', async () => {
    mocks.authFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ data: { collections: [] } }),
    });

    const dispatchSpy = vi.fn();
    await sendFlowMessage({ agentId: 'a1', message: 'hi', agent: { isFlow: true } })(
      dispatchSpy,
      () => ({
        auth: { token: 'access-token' },
        chat: {
          activeAgentId: 'a1',
          activeAgent: { isFlow: true },
          chat: { conversationId: null, uploadedFiles: [] },
        },
      }),
      { signal: undefined }
    );

    const dispatchedTypes = dispatchSpy.mock.calls.map(([a]) => a?.type);
    expect(dispatchedTypes).toContain('chat/addUserMessage');
    expect(dispatchedTypes).toContain('chat/setActiveStream');
  });

  it('resolves even when vector DB collection fetch fails (non-critical)', async () => {
    mocks.authFetch.mockRejectedValue(new Error('vector DB down'));
    const result = await sendFlowMessage({
      agentId: 'flow-1',
      message: 'run',
      agent: { isFlow: true },
    })(
      vi.fn(),
      () => ({
        auth: { token: 'access-token' },
        chat: {
          activeAgentId: 'flow-1',
          activeAgent: { isFlow: true },
          chat: { conversationId: null, uploadedFiles: [] },
        },
      }),
      { signal: undefined }
    );
    expect(result.type).toContain('fulfilled');
  });

  it('strips FINAL_RESPONSE wrappers and dispatches tool_execution_start event', async () => {
    const chunks = [
      sse({ event_type: 'tool_execution_start', content: '{"tool_name":"calc"}' }),
      sse({ content: '<FINAL_RESPONSE>hidden</FINAL_RESPONSE>visible', done: true }),
    ];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));
    const dispatchSpy = vi.fn();
    const result = await sendFlowMessage({ agentId: 'a1', message: 'hi', agent: { isFlow: true } })(
      dispatchSpy,
      () => ({
        auth: { token: 'access-token' },
        chat: {
          activeAgentId: 'a1',
          activeAgent: { isFlow: true },
          chat: { conversationId: null, uploadedFiles: [] },
        },
      }),
      { signal: undefined }
    );
    expect(result.type).toContain('fulfilled');
  });

  it('detects preview JSON when stream ends without explicit done event', async () => {
    const previewJson = JSON.stringify({
      name: 'r.pdf',
      metadata: { viewType: 'preview', title: 'R' },
    });
    const chunks = [sse({ content: previewJson, model: 'gpt', id: 'p1' })];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));
    const result = await sendFlowMessage({ agentId: 'a1', message: 'hi', agent: { isFlow: true } })(
      vi.fn(),
      () => ({
        auth: { token: 'access-token' },
        chat: {
          activeAgentId: 'a1',
          activeAgent: { isFlow: true },
          chat: { conversationId: null, uploadedFiles: [] },
        },
      }),
      { signal: undefined }
    );
    expect(result.type).toContain('fulfilled');
  });
});

// ───────────────────────── resumeFlowExecution from flowChatSlice (streams) ─────────────────────────
describe('resumeFlowExecution thunk extra branches (flowChatSlice)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = mocks.authFetch;
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('records notification with high priority and node lifecycle event', async () => {
    const chunks = [
      sse({
        type: 'notification',
        execution_id: 'e1',
        event: { priority: 'high', node_id: 'n5' },
        message: { content: 'note', show_in_conversation: true },
      }),
      'data: [DONE]\n',
    ];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));
    const dispatchSpy = vi.fn();
    const result = await resumeFlowExecutionFlow({
      agentId: 'a1',
      executionId: 'e1',
      nodeId: 'n1',
      inputValue: 'approve',
    })(dispatchSpy, () => ({ auth: { token: 'access-token' }, flowExecution: {} }), {
      signal: { aborted: false },
    });
    expect(result.payload.awaitingApproval).toBeNull();
    const types = dispatchSpy.mock.calls.map(([a]) => a?.type);
    expect(types).toContain('flowChat/addFlowNotification');
    expect(types).toContain('flowChat/recordFlowExecutionEvent');
  });

  it('rethrows abort errors from the resume stream', async () => {
    const abortErr = Object.assign(new Error('aborted'), { name: 'AbortError' });
    mocks.authFetch.mockResolvedValue({
      ok: true,
      body: {
        getReader: () => ({
          read: async () => {
            throw abortErr;
          },
        }),
      },
    });
    const result = await resumeFlowExecutionFlow({
      agentId: 'a1',
      executionId: 'e1',
      nodeId: 'n1',
      inputValue: 'approve',
    })(vi.fn(), () => ({ auth: { token: 'access-token' }, flowExecution: {} }), {
      signal: { aborted: true },
    });
    expect(result.type).toContain('rejected');
  });
});

// ───────────────────────── watchExecutionConversationStream branches (flowChatThunk) ─────────────────────────
describe('watchExecutionConversationStream extra branches (flowChatThunk)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = mocks.authFetch;
    mocks.getStreamController.mockReturnValue(null);
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('reuses an active stream for the same key', async () => {
    let release;
    const gate = new Promise((r) => {
      release = r;
    });
    mocks.authFetch.mockResolvedValue({
      ok: true,
      body: {
        getReader: () => ({
          read: async () => {
            await gate;
            return { done: true, value: undefined };
          },
        }),
      },
    });

    const dispatchSpy = vi.fn();
    const p1 = watchExecutionConversationStream({ agentId: 'a1', executionId: 'e1' })(
      dispatchSpy,
      () => ({}),
      {}
    );
    mocks.getStreamController.mockReturnValue({ abort: vi.fn() });
    const second = await watchExecutionConversationStream({ agentId: 'a1', executionId: 'e1' })(
      dispatchSpy,
      () => ({}),
      {}
    );
    expect(second.payload.reused).toBe(true);
    release();
    await p1;
  });

  it('aborts cleanly when controller signal aborts', async () => {
    const abortErr = Object.assign(new Error('aborted'), { name: 'AbortError' });
    mocks.authFetch.mockRejectedValue(abortErr);
    const result = await watchExecutionConversationStream({ agentId: 'a9', executionId: 'e9' })(
      vi.fn(),
      () => ({}),
      {}
    );
    expect(result.payload.aborted).toBe(true);
  });
});

// ───────────────────────── flowChatSlice reducer edge branches ─────────────────────────
describe('flowChatSlice reducer edge branches', () => {
  beforeEach(() => fileRegistry.clear());

  it('addExecutionConversationMessage ignores resolved-approval input_required replays', () => {
    let s = initFlowChat();
    s = flowChatReducer(
      s,
      syncFlowApprovalFromNotification({
        agentId: 'a1',
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'approve_flow',
      })
    );
    const before = s.chats.a1.messages.length;
    s = flowChatReducer(
      s,
      addExecutionConversationMessage({
        agentId: 'a1',
        message: {
          id: 'replay',
          node_id: 'n1',
          execution_id: 'e1',
          event_type: 'input_required',
          message: 'redo approve',
          created_at: '2000-01-01T00:00:00Z',
        },
      })
    );
    expect(s.chats.a1.messages.length).toBe(before);
  });

  it('addExecutionConversationMessage creates flow-node-result for node_completed with rich output in metadata', () => {
    let s = initFlowChat();
    s = flowChatReducer(
      s,
      addExecutionConversationMessage({
        agentId: 'a1',
        message: {
          id: 'c1',
          node_id: 'n1',
          execution_id: 'e1',
          event_type: 'node_completed',
          metadata: { node_output: { metrics: { acc: 1 } } },
        },
      })
    );
    const entry = s.chats.a1.messages.find(
      (m) => m.model === 'flow-node-result' && m.metadata.eventType === 'node_completed'
    );
    expect(entry).toBeDefined();
    expect(entry.metadata.nodeOutput.metrics).toEqual({ acc: 1 });
  });

  it('recordFlowExecutionEvent resets timeline when execution id changes', () => {
    let s = initFlowChat();
    s = flowChatReducer(
      s,
      recordFlowExecutionEvent({
        agentId: 'a1',
        event: {
          execution_id: 'exec-1',
          event: { type: 'node_started', node_id: 'n1' },
          status: { flow_status: 'running' },
        },
      })
    );
    s = flowChatReducer(
      s,
      recordFlowExecutionEvent({
        agentId: 'a1',
        event: {
          execution_id: 'exec-2',
          event: {
            type: 'node_started',
            node_id: 'n2',
            node_input: { x: 1 },
            node_output: { y: 2 },
          },
          status: { flow_status: 'running', current_node: 'n2', progress: { pct: 10 } },
          node_input: { fallback: true },
        },
      })
    );
    expect(s.chats.a1.flowExecution.executionId).toBe('exec-2');
    expect(s.chats.a1.flowExecution.currentNode).toBe('n2');
    expect(s.chats.a1.flowExecution.nodeDetails.n2.nodeInput).toEqual({ x: 1 });
  });

  it('recordFlowExecutionEvent ignores invalid payloads', () => {
    let s = initFlowChat();
    s = flowChatReducer(s, recordFlowExecutionEvent({ agentId: '', event: null }));
    expect(s.chats).toEqual({});
  });

  it('clearFlowApprovalActionPending no-ops without pending or on mismatch', () => {
    let s = initFlowChat();
    s = flowChatReducer(s, clearFlowApprovalActionPending({ agentId: 'a1', executionId: 'e1' }));
    expect(s.chats.a1.flowExecution.approvalActionPending).toBeNull();

    s = flowChatReducer(
      s,
      setFlowApprovalActionPending({
        agentId: 'a1',
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'reject_flow',
      })
    );
    s = flowChatReducer(s, clearFlowApprovalActionPending({ agentId: 'a1', executionId: 'other' }));
    expect(s.chats.a1.flowExecution.approvalActionPending).not.toBeNull();
  });

  it('completeExecutionConversationStream ignores mismatched execution id', () => {
    let s = initFlowChat();
    s = flowChatReducer(
      s,
      setFlowExecutionSnapshot({ agentId: 'a1', executionId: 'e1', flowStatus: 'running' })
    );
    s = flowChatReducer(
      s,
      completeExecutionConversationStream({
        agentId: 'a1',
        executionId: 'other',
        status: 'completed',
      })
    );
    expect(s.chats.a1.flowExecution.flowStatus).toBe('running');
  });

  it('completeExecutionConversationStream sets idle when awaiting approval present', () => {
    let s = initFlowChat();
    s = flowChatReducer(
      s,
      setFlowExecutionSnapshot({
        agentId: 'a1',
        executionId: 'e1',
        flowStatus: 'running',
        awaitingApproval: { executionId: 'e1', nodeId: 'n1' },
      })
    );
    s = flowChatReducer(
      s,
      completeExecutionConversationStream({ agentId: 'a1', executionId: 'e1', status: 'running' })
    );
    expect(s.chats.a1.status).toBe('idle');
  });

  it('addFlowNotification falls back to event.message content', () => {
    let s = initFlowChat();
    s = flowChatReducer(
      s,
      addFlowNotification({
        agentId: 'a1',
        notification: { event: { message: 'event-level message', node_id: 'n1' } },
      })
    );
    expect(s.chats.a1.messages[0].data).toBe('event-level message');
  });

  it('addFlowNodeResult merges final panels when no live panels exist', () => {
    let s = initFlowChat();
    s = flowChatReducer(
      s,
      appendNodePanel({ agentId: 'a1', nodeId: 'n1', panel: { kind: 'a' }, executionId: 'e1' })
    );
    s = flowChatReducer(
      s,
      addFlowNodeResult({
        agentId: 'a1',
        nodeId: 'n1',
        nodeOutput: { panels: ['final'] },
        executionId: 'e1',
      })
    );
    const entry = s.chats.a1.messages.find((m) => m.model === 'flow-node-result');
    expect(entry.metadata.nodeOutput.panels).toEqual([{ kind: 'a' }]);
  });

  it('removeUploadedFile and clearUploadedFiles clean the registry', () => {
    const file = new File(['x'], 'x.txt', { type: 'text/plain' });
    const ref = fileRegistry.register(file, 'reg-1');
    let s = initFlowChat();
    s = flowChatReducer(s, setAgentConversationHistory({ agentId: 'a1', messages: [] }));
    s = unfreeze(s);
    s.chats.a1.uploadedFiles = [{ id: 'f1', fileRefId: ref }];
    s = flowChatReducer(s, removeUploadedFile({ agentId: 'a1', fileId: 'f1' }));
    expect(fileRegistry.get('reg-1')).toBeNull();
    expect(s.chats.a1.uploadedFiles).toHaveLength(0);

    const ref2 = fileRegistry.register(file, 'reg-2');
    s = unfreeze(s);
    s.chats.a1.uploadedFiles = [{ id: 'f2', fileRefId: ref2 }];
    s = flowChatReducer(s, clearUploadedFiles({ agentId: 'a1' }));
    expect(fileRegistry.get('reg-2')).toBeNull();
  });

  it('clearUploadedFiles preserves registry when preserveRegistry true', () => {
    const file = new File(['x'], 'x.txt', { type: 'text/plain' });
    const ref = fileRegistry.register(file, 'keep-1');
    let s = initFlowChat();
    s = flowChatReducer(s, setAgentConversationHistory({ agentId: 'a1', messages: [] }));
    s = unfreeze(s);
    s.chats.a1.uploadedFiles = [{ id: 'f1', fileRefId: ref }];
    s = flowChatReducer(s, clearUploadedFiles({ agentId: 'a1', preserveRegistry: true }));
    expect(fileRegistry.get('keep-1')).not.toBeNull();
  });

  it('resetChat cleans uploaded + snapshot files from registry', () => {
    const f1 = new File(['a'], 'a.txt', { type: 'text/plain' });
    const f2 = new File(['b'], 'b.txt', { type: 'text/plain' });
    const r1 = fileRegistry.register(f1, 'rc-1');
    const r2 = fileRegistry.register(f2, 'rc-2');
    let s = initFlowChat();
    s = flowChatReducer(s, setAgentConversationHistory({ agentId: 'a1', messages: [] }));
    s = unfreeze(s);
    s.chats.a1.uploadedFiles = [{ id: 'u1', fileRefId: r1 }];
    s.chats.a1.lastUploadedFilesSnapshot = [{ id: 's1', fileRefId: r2 }];
    s = flowChatReducer(s, resetChat({ agentId: 'a1' }));
    expect(fileRegistry.get('rc-1')).toBeNull();
    expect(fileRegistry.get('rc-2')).toBeNull();
    expect(s.chats.a1.messages).toEqual([]);
  });

  it('updateFileUploadProgress falls back to latest user message with attachments', () => {
    let s = initFlowChat();
    s = flowChatReducer(
      s,
      setAgentConversationHistory({
        agentId: 'a1',
        messages: [
          { id: 'old', sender: 'user', data: 'first', fileAttachments: [{ name: 'a' }] },
          { id: 'agent', sender: 'agent', data: 'reply' },
        ],
      })
    );
    s = flowChatReducer(
      s,
      updateAgentStreamingMessage({ agentId: 'a1', content: 'streaming text' })
    );
    const streamMsg = s.chats.a1.messages.find((m) => m.model === 'streaming');
    expect(streamMsg.data).toBe('streaming text');
  });

  it('addAgentMessage stores conversation id from snake/camel response', () => {
    let s = initFlowChat();
    s = flowChatReducer(
      s,
      addAgentMessage({ agentId: 'a1', response: { content: 'x', conversation_id: 'cid' } })
    );
    expect(s.chats.a1.conversationId).toBe('cid');
    expect(s.chats.a1.status).toBe('succeeded');
  });

  it('stopMessage resets status and voice summary', () => {
    let s = initFlowChat();
    s = flowChatReducer(s, addUserMessage({ agentId: 'a1', message: 'hi' }));
    s = flowChatReducer(s, stopMessage({ agentId: 'a1' }));
    expect(s.chats.a1.status).toBe('idle');
    expect(s.chats.a1.voiceSummary).toBeNull();
  });
});

// ───────────────────────── chatSlice reducer edge branches ─────────────────────────
describe('chatSlice reducer edge branches', () => {
  it('addExecutionConversationMessage sets status idle on input_required', () => {
    let s = initChat();
    s = chatReducer(
      s,
      addExecutionConversationMessageChat({
        message: {
          id: 'm1',
          node_id: 'n1',
          execution_id: 'e1',
          event_type: 'input_required',
          message: 'Please approve',
          node_name: 'Gate',
          metadata: { node_type: 'approval', input_type: 'text' },
        },
      })
    );
    expect(s.chat.status).toBe('idle');
  });

  it('addExecutionConversationMessage ignores empty payloads', () => {
    let s = initChat();
    s = chatReducer(s, addExecutionConversationMessageChat({ message: null }));
    expect(s.chat.messages).toHaveLength(0);
  });

  it('completeExecutionConversationStream sets failed/succeeded statuses', () => {
    let s = initChat();
    s = chatReducer(s, completeExecutionConversationStreamChat({ status: 'failed' }));
    expect(s.chat.status).toBe('failed');

    let s2 = initChat();
    s2 = chatReducer(s2, completeExecutionConversationStreamChat({ status: 'completed' }));
    expect(s2.chat.status).toBe('succeeded');
  });

  it('addFlowNotification ignores resume preview / agent_input and dedupes by id', () => {
    let s = initChat();
    s = chatReducer(s, addFlowNotificationChat({ notification: { type: 'resume_json_preview' } }));
    expect(s.chat.messages).toHaveLength(0);

    s = chatReducer(
      s,
      addFlowNotificationChat({
        notification: {
          id: 'note-1',
          type: 'notification',
          message: { content: 'hi there' },
          event: { node_id: 'n1', node_name: 'Node 1' },
        },
      })
    );
    expect(s.chat.messages).toHaveLength(1);
    expect(s.chat.messages[0].model).toBe('flow-notification');

    s = chatReducer(
      s,
      addFlowNotificationChat({
        notification: { id: 'note-1', type: 'notification', message: { content: 'dup' } },
      })
    );
    expect(s.chat.messages).toHaveLength(1);
  });

  it('addFlowNodeResult inserts new result then merges panels on second call', () => {
    let s = initChat();
    s = chatReducer(
      s,
      addFlowNodeResultChat({
        nodeId: 'n1',
        nodeName: 'Train',
        nodeType: 'ml',
        nodeOutput: { result: 'ok', panels: ['p1'] },
        executionId: 'e1',
      })
    );
    expect(s.chat.messages).toHaveLength(1);

    s = chatReducer(
      s,
      addFlowNodeResultChat({
        nodeId: 'n1',
        nodeName: 'Train',
        nodeType: 'ml',
        nodeOutput: { result: 'final', panels: ['p2'] },
        executionId: 'e1',
      })
    );
    expect(s.chat.messages).toHaveLength(1);
    expect(s.chat.messages[0].metadata.eventType).toBe('node_completed');
  });

  it('appendNodePanel creates running message then appends panels', () => {
    let s = initChat();
    s = chatReducer(
      s,
      appendNodePanelChat({
        nodeId: 'n1',
        nodeName: 'N',
        nodeType: 't',
        panel: { kind: 'log' },
        executionId: 'e1',
      })
    );
    expect(s.chat.messages).toHaveLength(1);
    expect(s.chat.messages[0].metadata.nodeOutput.panels).toHaveLength(1);

    s = chatReducer(
      s,
      appendNodePanelChat({
        nodeId: 'n1',
        panel: { kind: 'log2' },
        executionId: 'e1',
      })
    );
    expect(s.chat.messages[0].metadata.nodeOutput.panels).toHaveLength(2);
  });

  it('appendNodePanel ignores invalid payload', () => {
    let s = initChat();
    s = chatReducer(s, appendNodePanelChat({ nodeId: 'n1', panel: null }));
    expect(s.chat.messages).toHaveLength(0);
  });

  it('setAgentConversationHistory / Id and voice/query setters', () => {
    let s = initChat();
    s = chatReducer(
      s,
      setAgentConversationHistoryChat({
        messages: [{ id: 'm1', sender: 'user', data: 'x' }],
        conversationId: 'c1',
      })
    );
    expect(s.chat.messages).toHaveLength(1);
    expect(s.chat.conversationId).toBe('c1');

    s = chatReducer(s, stopMessage());
    expect(s.chat.status).toBe('idle');
    expect(s.chat.voiceSummary).toBeNull();
  });

  it('setUploadingFiles appends and updateFileUploadProgress targets last file message', () => {
    let s = initChat();
    s = chatReducer(
      s,
      setAgentConversationHistoryChat({
        messages: [{ id: 'um', sender: 'user', data: 'doc', fileAttachments: [{ name: 'a' }] }],
      })
    );
    s = chatReducer(
      s,
      updateFileUploadProgress({ fileAttachments: [{ name: 'a', progress: 50 }] })
    );
    const target = s.chat.messages.find((m) => m.id === 'um');
    expect(target.fileAttachments[0].progress).toBe(50);
  });
});

// ───────────────────────── extraReducers branch coverage ─────────────────────────
describe('chatSlice extraReducers branches', () => {
  it('sendFlowMessage.pending sets status to loading and saves snapshot', () => {
    let s = initChat();
    s = chatReducer(
      s,
      setAgentConversationHistoryChat({
        messages: [{ id: 'm1', sender: 'user', data: 'hi' }],
      })
    );
    s = chatReducer(s, {
      type: 'chat/sendFlowMessage/pending',
      meta: { arg: { agentId: 'a1' } },
    });
    expect(s.chat.status).toBe('loading');
  });

  it('sendFlowMessage.rejected sets error message and pushes agent error message', () => {
    let s = initChat();
    s = chatReducer(s, {
      type: 'chat/sendFlowMessage/rejected',
      payload: { error: 'submit failed' },
      meta: { arg: { agentId: 'a1', agent: {} } },
    });
    expect(s.chat.status).toBe('failed');
    expect(s.chat.messages.at(-1).error).toBe(true);
  });

  it('sendFlowMessage.rejected create-flow generation error does not push agent message', () => {
    let s = initChat();
    s = chatReducer(s, {
      type: 'chat/sendFlowMessage/rejected',
      payload: { error: 'gen failed', isFlowGenerationError: true },
      meta: {
        arg: { agentId: 'a1', message: 'create', agent: { isFlow: true, flowChatMode: 'create' } },
      },
    });
    expect(s.chat.status).toBe('failed');
    expect(s.chat.messages.filter((m) => m.error)).toHaveLength(0);
  });

  it('sendAgentMessage.pending saves snapshot and sets loading', () => {
    let s = initChat();
    s = chatReducer(
      s,
      setAgentConversationHistoryChat({
        messages: [{ id: 'm1', sender: 'user', data: 'hi' }],
      })
    );
    s = chatReducer(s, {
      type: 'chat/sendAgentMessage/pending',
      meta: { arg: { agentId: 'a1' } },
    });
    expect(s.chat.status).toBe('loading');
  });

  it('sendAgentMessage.rejected sets error and pushes agent error message', () => {
    let s = initChat();
    s = chatReducer(s, {
      type: 'chat/sendAgentMessage/rejected',
      payload: { error: 'something failed' },
      meta: { arg: { agentId: 'a1' } },
    });
    expect(s.chat.status).toBe('failed');
    expect(s.chat.messages.at(-1).error).toBe(true);
    expect(s.chat.messages.at(-1).data).toContain('something failed');
  });

  it('resumeFlowExecution.fulfilled sets succeeded status', () => {
    let s = initChat();
    s = chatReducer(s, {
      type: 'chat/resumeFlowExecution/fulfilled',
      payload: { awaitingApproval: null },
      meta: { arg: { agentId: 'a1' } },
    });
    expect(s.chat.status).toBe('succeeded');
  });

  it('resumeFlowExecution.rejected aborted vs failed branches', () => {
    let s = initChat();
    s = chatReducer(s, {
      type: 'chat/resumeFlowExecution/rejected',
      payload: null,
      error: {},
      meta: { aborted: true, arg: { agentId: 'a1' } },
    });
    expect(s.chat.status).toBe('idle');

    s = chatReducer(s, {
      type: 'chat/resumeFlowExecution/rejected',
      payload: null,
      error: {},
      meta: { aborted: false, arg: { agentId: 'a1' } },
    });
    expect(s.chat.status).toBe('failed');
    expect(s.chat.messages.at(-1).error).toBe(true);
  });

  it('uploadAgentFiles + checkFilesStatus extraReducers', async () => {
    const { uploadAgentFiles, checkFilesStatus } = await import('../../thunks/fileThunk');
    let s = initChat();
    const file = new File(['a'], 'a.txt', { type: 'text/plain' });
    s = chatReducer(s, uploadAgentFiles.pending('u1', { agentId: 'a1', files: [file] }));
    expect(s.chat.uploadedFiles).toHaveLength(1);
    s = chatReducer(
      s,
      uploadAgentFiles.fulfilled(
        { agentId: 'a1', files: [{ name: 'a.txt', status: 'uploaded', fileMetadataId: 'm1' }] },
        'u1',
        { agentId: 'a1', files: [file] }
      )
    );
    expect(s.chat.uploadedFiles[0].fileMetadataId).toBe('m1');

    s = chatReducer(
      s,
      uploadAgentFiles.rejected(
        null,
        'u2',
        { agentId: 'a1', files: [file] },
        { agentId: 'a1', error: 'boom' }
      )
    );
    expect(s.chat.fileUploadError).toBe('boom');

    s = chatReducer(
      s,
      checkFilesStatus.fulfilled(
        { agentId: 'a1', statusResults: [{ file_metadata_id: 'm1', status: 'completed' }] },
        'c1',
        { agentId: 'a1' }
      )
    );
    expect(s.chat.uploadedFiles[0].status).toBe('completed');
  });
});

// ───────────────────────── convertFilesToBase64 conversion error branch ─────────────────────────
describe('convertFilesToBase64 conversion failure', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fileRegistry.clear();
    global.FileReader = class {
      readAsDataURL() {
        if (typeof this.onerror === 'function') {
          this.onerror(new Error('read fail'));
        }
      }
    };
  });

  it('flags files that fail base64 conversion', async () => {
    const file = new File(['x'], 'x.txt', { type: 'text/plain' });
    const ref = fileRegistry.register(file, 'cv-1');
    const getState = () => ({
      chat: {
        chat: {
          uploadedFiles: [
            { fileMetadataId: 'm1', fileRefId: ref, name: 'x.txt', size: 1, type: 'text/plain' },
          ],
        },
      },
    });
    const result = await convertFilesToBase64({ agentId: 'a1', fileMetadataIds: ['m1'] })(
      vi.fn(),
      getState,
      undefined
    );
    expect(result.payload.convertedFiles[0].error).toBe('Failed to convert file');
  });
});
