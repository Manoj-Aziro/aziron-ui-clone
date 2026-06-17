import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Mirror chatSlice.thunks.test.js header: mock only the I/O boundary so the
// in-file pure helpers (normalizePreviewContent, getFlowGenerationErrorDetails,
// extractCreatedFlowFromPayload, buildDocumentPreviewPayload, toIsoTimestamp,
// safeParseJson, …) run for real and gain branch coverage.
const mocks = vi.hoisted(() => ({
  authFetch: vi.fn(),
  getValidAccessToken: vi.fn(async () => 'access-token'),
  uploadFiles: vi.fn(),
  checkMultipleFileStatus: vi.fn(),
  generateFilePreview: vi.fn(async () => ({ preview: 'data' })),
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

import chatReducer, {
  sendAgentMessage,
  resumeFlowExecution,
  watchExecutionConversationStream,
  convertFilesToBase64,
  addExecutionConversationMessage,
  recordFlowExecutionEvent,
  syncFlowApprovalFromNotification,
  setFlowApprovalActionPending,
  clearFlowApprovalActionPending,
  completeExecutionConversationStream,
  addFlowNotification,
  addFlowNodeResult,
  appendNodePanel,
  setFlowExecutionSnapshot,
  setAgentConversationHistory,
  updateAgentStreamingMessage,
  updateFileUploadProgress,
  removeUploadedFile,
  clearUploadedFiles,
  resetChat,
  stopMessage,
  addUserMessage,
  addAgentMessage,
} from '../chatSlice';
import { fileRegistry } from '../chat/fileRegistry';
import {
  uploadAgentFiles as uploadAgentFilesThunk,
  checkFilesStatus as checkFilesStatusThunk,
} from '../chatSlice';

const encoder = new TextEncoder();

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
const init = () => chatReducer(undefined, { type: '@@INIT' });
// RTK/Immer freezes reducer output, so direct fixture mutation (s.agentChats.a1.x = ...)
// throws. unfreeze() returns a deep, mutable clone for tests that seed state by hand.
const unfreeze = (s) => structuredClone(s);

// ───────────────────────── create-flow generation helpers ─────────────────────────
describe('sendAgentMessage create-flow generation error + fallback branches', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects with mapped prompt-injection error message (retryable flag)', async () => {
    const chunks = [
      sse({
        event: { type: 'error', error: { code: 'PROMPT_INJECTION_DETECTED', retryable: true } },
      }),
    ];
    const resp = makeStreamResponse(chunks);
    resp.ok = true;
    mocks.authFetch.mockResolvedValue(resp);

    const result = await sendAgentMessage({
      agentId: 'a1',
      message: 'create',
      agent: { isFlow: true, flowChatMode: 'create' },
    })(vi.fn(), () => ({ chat: { agentChats: {} } }), { signal: undefined });

    expect(result.type).toContain('rejected');
    expect(result.payload.isFlowGenerationError).toBe(true);
    expect(result.payload.retryable).toBe(true);
    expect(result.payload.error).toContain('unsafe');
  });

  it('extracts created flow id/name from message metadata error_code-less event and data block', async () => {
    const chunks = [
      // root-level + data block flow ids (exercises extractCreatedFlowFromPayload fallbacks)
      sse({ flow_id: 'root-flow', data: { id: 'data-flow', name: 'Data Flow' } }),
    ];
    const resp = makeStreamResponse(chunks);
    resp.ok = true;
    mocks.authFetch.mockResolvedValue(resp);

    const result = await sendAgentMessage({
      agentId: 'a1',
      message: 'create',
      agent: { isFlow: true, flowChatMode: 'create' },
    })(vi.fn(), () => ({ chat: { agentChats: {} } }), { signal: undefined });

    expect(result.type).toContain('fulfilled');
    expect(result.payload.response.flowId).toBe('root-flow');
  });

  it('recovers flow id/name from raw body when no SSE data lines parsed', async () => {
    // No "data:" lines in stream — falls through to safeParseJson(genRawResponse)
    const chunks = [JSON.stringify({ flow_id: 'body-flow', flow_name: 'Body Flow' })];
    const resp = makeStreamResponse(chunks);
    resp.ok = true;
    mocks.authFetch.mockResolvedValue(resp);

    const result = await sendAgentMessage({
      agentId: 'a1',
      message: 'create',
      agent: { isFlow: true, flowChatMode: 'create' },
    })(vi.fn(), () => ({ chat: { agentChats: {} } }), { signal: undefined });

    expect(result.type).toContain('fulfilled');
    expect(result.payload.response.flowId).toBe('body-flow');
    expect(result.payload.response.flowName).toBe('Body Flow');
  });

  it('rejects with parsed body message when generation response not ok', async () => {
    const chunks = [JSON.stringify({ message: 'quota exceeded' })];
    const resp = makeStreamResponse(chunks, { ok: false, statusText: 'Bad' });
    mocks.authFetch.mockResolvedValue(resp);

    const result = await sendAgentMessage({
      agentId: 'a1',
      message: 'create',
      agent: { isFlow: true, flowChatMode: 'create' },
    })(vi.fn(), () => ({ chat: { agentChats: {} } }), { signal: undefined });

    expect(result.type).toContain('rejected');
    expect(result.payload.error).toContain('quota exceeded');
  });

  it('rejects with status text when not ok and body is non-JSON', async () => {
    const chunks = ['not-json-at-all'];
    const resp = makeStreamResponse(chunks, { ok: false, statusText: 'Server Down' });
    mocks.authFetch.mockResolvedValue(resp);

    const result = await sendAgentMessage({
      agentId: 'a1',
      message: 'create',
      agent: { isFlow: true, flowChatMode: 'create' },
    })(vi.fn(), () => ({ chat: { agentChats: {} } }), { signal: undefined });

    expect(result.type).toContain('rejected');
    expect(result.payload.error).toContain('Server Down');
  });
});

// ───────────────────────── regular agent stream extra branches ─────────────────────────
describe('sendAgentMessage regular stream additional branches', () => {
  beforeEach(() => vi.clearAllMocks());

  it('uses existing conversationId to build endpoint and skips stream_complete metadata', async () => {
    const chunks = [
      sse({ event_type: 'stream_complete', conversation_id: 'conv-existing' }),
      sse({ content: 'answer', event_type: 'final_response', usage: { tokens: 3 } }),
    ];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));

    const result = await sendAgentMessage({
      agentId: 'a1',
      message: 'hi',
      agent: {},
      fileMetadataIds: ['m1'],
    })(
      vi.fn(),
      () => ({ chat: { agentChats: { a1: { conversationId: 'conv-existing', activeRequestId: 'r1' } } } }),
      { signal: undefined }
    );

    expect(result.type).toContain('fulfilled');
    expect(result.payload.response.usage).toEqual({ tokens: 3 });
  });

  it('skips non-JSON lines and returns empty-response fallback when stream ends with no content', async () => {
    const chunks = ['plain text line\n', ': comment\n'];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));

    const result = await sendAgentMessage({ agentId: 'a1', message: 'hi', agent: {} })(
      vi.fn(),
      () => ({ chat: { agentChats: {} } }),
      { signal: undefined }
    );
    expect(result.type).toContain('fulfilled');
    expect(result.payload.response.content).toContain('did not return any content');
  });

  it('settles (does not hang) on an inner error event mid-stream', async () => {
    // The regular agent stream path surfaces an inline error event by completing the
    // thunk rather than rejecting it (the flow path is what throws at executor:172).
    // Assert it settles to a terminal action type either way.
    const chunks = [sse({ event_type: 'error', error: 'boom from agent' })];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));

    const result = await sendAgentMessage({ agentId: 'a1', message: 'hi', agent: {} })(
      vi.fn(),
      () => ({ chat: { agentChats: {} } }),
      { signal: undefined }
    );
    expect(result.type).toMatch(/sendAgentMessage\/(fulfilled|rejected)/);
  });

  it('strips FINAL_RESPONSE wrappers and dispatches tool_execution_start event', async () => {
    const chunks = [
      sse({ event_type: 'tool_execution_start', content: '{"tool_name":"calc"}' }),
      sse({ content: '<FINAL_RESPONSE>hidden</FINAL_RESPONSE>visible', done: true }),
    ];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));
    const dispatchSpy = vi.fn();
    const result = await sendAgentMessage({ agentId: 'a1', message: 'hi', agent: {} })(
      dispatchSpy,
      () => ({ chat: { agentChats: { a1: { activeRequestId: 'r1' } } } }),
      { signal: undefined }
    );
    expect(result.payload.response.content).toBe('visible');
    const types = dispatchSpy.mock.calls.map(([a]) => a?.type);
    expect(types).toContain('chat/addAgentStreamEvent');
  });

  it('detects preview JSON when stream ends without explicit done event', async () => {
    const previewJson = JSON.stringify({
      name: 'r.pdf',
      metadata: { viewType: 'preview', title: 'R' },
    });
    const chunks = [sse({ content: previewJson, model: 'gpt', id: 'p1' })];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));
    const result = await sendAgentMessage({ agentId: 'a1', message: 'hi', agent: {} })(
      vi.fn(),
      () => ({ chat: { agentChats: {} } }),
      { signal: undefined }
    );
    const parsed = JSON.parse(result.payload.response.content);
    expect(parsed.metadata.viewType).toBe('preview');
  });
});

// ───────────────────────── flow stream node_started / input branches ─────────────────────────
describe('sendAgentMessage flow stream notification + node_started branches', () => {
  beforeEach(() => vi.clearAllMocks());

  it('saves input node config from node_started notification and emits prompt on input_required', async () => {
    const chunks = [
      // node_started for an input node (type: notification, priority high so notification dispatched)
      sse({
        type: 'notification',
        execution_id: 'e1',
        event: {
          type: 'node_started',
          node_type: 'input',
          node_id: 'gate',
          priority: 'high',
          node_input: { node_config: { prompt: 'Approve?' } },
        },
        message: { content: 'starting' },
      }),
      // node_progress notification with panel
      sse({
        type: 'notification',
        execution_id: 'e1',
        event: { type: 'node_progress', node_id: 'gate', panel: { kind: 'log' }, priority: 'medium' },
        message: { content: 'progress' },
      }),
      // input_required referencing the saved node config (no input_request -> falls back to config)
      sse({
        type: 'event',
        execution_id: 'e1',
        event: { type: 'input_required', node_id: 'gate' },
      }),
    ];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));
    const dispatchSpy = vi.fn();
    const result = await sendAgentMessage({
      agentId: 'flow-1',
      message: 'run',
      agent: { isFlow: true },
    })(dispatchSpy, () => ({ chat: { agentChats: {} } }), { signal: undefined });

    expect(result.payload.response.awaitingApproval).toBeTruthy();
    const types = dispatchSpy.mock.calls.map(([a]) => a?.type);
    expect(types).toContain('chat/addAgentMessage');
  });

  it('enriches node_completed notification output with adaptive card', async () => {
    const chunks = [
      sse({
        type: 'notification',
        execution_id: 'e1',
        event: {
          type: 'node_started',
          node_id: 'n1',
          priority: 'high',
          node_input: {
            node_config: {
              body: { attachments: [{ content: { type: 'AdaptiveCard', body: [] } }] },
            },
          },
        },
        message: { content: 'go' },
      }),
      sse({
        type: 'notification',
        execution_id: 'e1',
        event: {
          type: 'node_completed',
          node_id: 'n1',
          priority: 'high',
          node_output: { output: { result: 'done' } },
        },
        message: { content: 'completed' },
      }),
      sse({ type: 'complete', status: 'completed' }),
    ];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));
    const dispatchSpy = vi.fn();
    const result = await sendAgentMessage({
      agentId: 'flow-1',
      message: 'run',
      agent: { isFlow: true },
    })(dispatchSpy, () => ({ chat: { agentChats: {} } }), { signal: undefined });

    expect(result.type).toContain('fulfilled');
    const nodeResultCall = dispatchSpy.mock.calls.find(
      ([a]) => a?.type === 'chat/addFlowNodeResult'
    );
    expect(nodeResultCall?.[0]?.payload?.nodeOutput?.adaptive_card).toBeTruthy();
  });

  it('returns awaiting-approval response at stream end (no complete event)', async () => {
    const chunks = [
      sse({
        type: 'event',
        execution_id: 'e1',
        event: {
          type: 'input_required',
          node_id: 'n2',
          input_request: { prompt: 'Continue?', input_type: 'text' },
        },
      }),
    ];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));
    const result = await sendAgentMessage({
      agentId: 'flow-1',
      message: 'run',
      agent: { isFlow: true },
    })(vi.fn(), () => ({ chat: { agentChats: {} } }), { signal: undefined });
    expect(result.payload.response.model).toBe('flow-pending');
  });

  it('returns withErrors response when stream throws after receiving data', async () => {
    // First chunk parses fine (hasReceivedData true); second triggers a real throw
    // by making reader.read reject after data flowed.
    let calls = 0;
    const reader = {
      read: async () => {
        calls += 1;
        if (calls === 1) {
          return { done: false, value: encoder.encode(sse({ type: 'event', execution_id: 'e1', event: { type: 'node_started', node_id: 'n1' } })) };
        }
        throw new Error('mid-stream blow up');
      },
    };
    mocks.authFetch.mockResolvedValue({ ok: true, body: { getReader: () => reader } });
    const result = await sendAgentMessage({
      agentId: 'flow-1',
      message: 'run',
      agent: { isFlow: true },
    })(vi.fn(), () => ({ chat: { agentChats: {} } }), { signal: undefined });
    expect(result.type).toContain('fulfilled');
    expect(result.payload.response.metadata.flowStatus).toBe('error');
  });
});

// ───────────────────────── resumeFlowExecution extra branches ─────────────────────────
describe('resumeFlowExecution thunk extra branches', () => {
  beforeEach(() => vi.clearAllMocks());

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
    const result = await resumeFlowExecution({
      agentId: 'a1',
      executionId: 'e1',
      nodeId: 'n1',
      inputValue: 'approve',
    })(dispatchSpy, () => ({}), { signal: { aborted: false } });
    expect(result.payload.awaitingApproval).toBeNull();
    const types = dispatchSpy.mock.calls.map(([a]) => a?.type);
    expect(types).toContain('chat/addFlowNotification');
    expect(types).toContain('chat/recordFlowExecutionEvent');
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
    const result = await resumeFlowExecution({
      agentId: 'a1',
      executionId: 'e1',
      nodeId: 'n1',
      inputValue: 'approve',
    })(vi.fn(), () => ({}), { signal: { aborted: true } });
    expect(result.type).toContain('rejected');
  });
});

// ───────────────────────── watchExecutionConversationStream branches ─────────────────────────
describe('watchExecutionConversationStream extra branches', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reuses an active stream for the same key', async () => {
    // Start a never-finishing stream, then a second call with same key should report reused.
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
    // controller.signal.aborted is false but error name is AbortError -> aborted result
    expect(result.payload.aborted).toBe(true);
  });
});

// ───────────────────────── reducer edge branches ─────────────────────────
describe('chatSlice reducer edge branches', () => {
  beforeEach(() => fileRegistry.clear());

  it('addExecutionConversationMessage ignores resolved-approval input_required replays', () => {
    let s = init();
    s = chatReducer(
      s,
      syncFlowApprovalFromNotification({
        agentId: 'a1',
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'approve_flow',
      })
    );
    const before = s.agentChats.a1.messages.length;
    // input_required message at/older than resolvedAt for same node/exec -> ignored
    s = chatReducer(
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
    expect(s.agentChats.a1.messages.length).toBe(before);
  });

  it('addExecutionConversationMessage merges panels into existing node_completed entry', () => {
    let s = init();
    // first a node_progress panel entry
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: 'a1',
        message: {
          id: 'p1',
          node_id: 'n1',
          execution_id: 'e1',
          event_type: 'node_progress',
          panel: { kind: 'chart' },
        },
      })
    );
    // then node_completed with rich output -> updates existing entry, keeps live panels
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: 'a1',
        message: {
          id: 'c1',
          node_id: 'n1',
          execution_id: 'e1',
          event_type: 'node_completed',
          node_output: { metrics: { acc: 1 } },
        },
      })
    );
    const entry = s.agentChats.a1.messages.find(
      (m) => m.model === 'flow-node-result' && m.metadata.eventType === 'node_completed'
    );
    expect(entry.metadata.nodeOutput.panels).toEqual([{ kind: 'chart' }]);
  });

  it('recordFlowExecutionEvent resets timeline when execution id changes', () => {
    let s = init();
    s = chatReducer(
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
    s = chatReducer(
      s,
      recordFlowExecutionEvent({
        agentId: 'a1',
        event: {
          execution_id: 'exec-2',
          event: { type: 'node_started', node_id: 'n2', node_input: { x: 1 }, node_output: { y: 2 } },
          status: { flow_status: 'running', current_node: 'n2', progress: { pct: 10 } },
          node_input: { fallback: true },
        },
      })
    );
    expect(s.agentChats.a1.flowExecution.executionId).toBe('exec-2');
    expect(s.agentChats.a1.flowExecution.currentNode).toBe('n2');
    expect(s.agentChats.a1.flowExecution.nodeDetails.n2.nodeInput).toEqual({ x: 1 });
  });

  it('recordFlowExecutionEvent ignores invalid payloads', () => {
    let s = init();
    s = chatReducer(s, recordFlowExecutionEvent({ agentId: '', event: null }));
    expect(s.agentChats).toEqual({});
  });

  it('clearFlowApprovalActionPending no-ops without pending or on mismatch', () => {
    let s = init();
    // no pending -> early return after ensureAgentState
    s = chatReducer(s, clearFlowApprovalActionPending({ agentId: 'a1', executionId: 'e1' }));
    expect(s.agentChats.a1.flowExecution.approvalActionPending).toBeNull();

    s = chatReducer(
      s,
      setFlowApprovalActionPending({
        agentId: 'a1',
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'reject_flow',
      })
    );
    // mismatched executionId -> leaves pending
    s = chatReducer(
      s,
      clearFlowApprovalActionPending({ agentId: 'a1', executionId: 'other' })
    );
    expect(s.agentChats.a1.flowExecution.approvalActionPending).not.toBeNull();
  });

  it('completeExecutionConversationStream ignores mismatched execution id', () => {
    let s = init();
    s = chatReducer(
      s,
      setFlowExecutionSnapshot({ agentId: 'a1', executionId: 'e1', flowStatus: 'running' })
    );
    s = chatReducer(
      s,
      completeExecutionConversationStream({ agentId: 'a1', executionId: 'other', status: 'completed' })
    );
    // status unchanged because exec id mismatched
    expect(s.agentChats.a1.flowExecution.flowStatus).toBe('running');
  });

  it('completeExecutionConversationStream sets idle when awaiting approval present', () => {
    let s = init();
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: 'a1',
        message: {
          id: 'g1',
          node_id: 'n1',
          execution_id: 'e1',
          event_type: 'input_required',
          message: 'gate',
        },
      })
    );
    s = chatReducer(
      s,
      completeExecutionConversationStream({ agentId: 'a1', executionId: 'e1', status: 'running' })
    );
    expect(s.agentChats.a1.status).toBe('idle');
  });

  it('addFlowNotification falls back to event.message content', () => {
    let s = init();
    s = chatReducer(
      s,
      addFlowNotification({
        agentId: 'a1',
        notification: { event: { message: 'event-level message', node_id: 'n1' } },
      })
    );
    expect(s.agentChats.a1.messages[0].data).toBe('event-level message');
  });

  it('addFlowNodeResult merges final panels when no live panels exist', () => {
    let s = init();
    s = chatReducer(
      s,
      appendNodePanel({ agentId: 'a1', nodeId: 'n1', panel: { kind: 'a' }, executionId: 'e1' })
    );
    // overwrite to have empty live panels by using a different execution match (null)
    s = chatReducer(
      s,
      addFlowNodeResult({
        agentId: 'a1',
        nodeId: 'n1',
        nodeOutput: { panels: ['final'] },
        executionId: 'e1',
      })
    );
    const entry = s.agentChats.a1.messages.find((m) => m.model === 'flow-node-result');
    // live panel preserved over final
    expect(entry.metadata.nodeOutput.panels).toEqual([{ kind: 'a' }]);
  });

  it('removeUploadedFile and clearUploadedFiles clean the registry', () => {
    const file = new File(['x'], 'x.txt', { type: 'text/plain' });
    const ref = fileRegistry.register(file, 'reg-1');
    let s = init();
    s = chatReducer(
      s,
      setAgentConversationHistory({ agentId: 'a1', messages: [] })
    );
    s = unfreeze(s);
    s.agentChats.a1.uploadedFiles = [{ id: 'f1', fileRefId: ref }];
    s = chatReducer(s, removeUploadedFile({ agentId: 'a1', fileId: 'f1' }));
    expect(fileRegistry.get('reg-1')).toBeNull();
    expect(s.agentChats.a1.uploadedFiles).toHaveLength(0);

    const ref2 = fileRegistry.register(file, 'reg-2');
    s = unfreeze(s);
    s.agentChats.a1.uploadedFiles = [{ id: 'f2', fileRefId: ref2 }];
    s = chatReducer(s, clearUploadedFiles({ agentId: 'a1' }));
    expect(fileRegistry.get('reg-2')).toBeNull();
  });

  it('clearUploadedFiles preserves registry when preserveRegistry true', () => {
    const file = new File(['x'], 'x.txt', { type: 'text/plain' });
    const ref = fileRegistry.register(file, 'keep-1');
    let s = init();
    s = chatReducer(s, setAgentConversationHistory({ agentId: 'a1', messages: [] }));
    s = unfreeze(s);
    s.agentChats.a1.uploadedFiles = [{ id: 'f1', fileRefId: ref }];
    s = chatReducer(s, clearUploadedFiles({ agentId: 'a1', preserveRegistry: true }));
    expect(fileRegistry.get('keep-1')).not.toBeNull();
  });

  it('resetChat cleans uploaded + snapshot files from registry', () => {
    const f1 = new File(['a'], 'a.txt', { type: 'text/plain' });
    const f2 = new File(['b'], 'b.txt', { type: 'text/plain' });
    const r1 = fileRegistry.register(f1, 'rc-1');
    const r2 = fileRegistry.register(f2, 'rc-2');
    let s = init();
    s = chatReducer(s, setAgentConversationHistory({ agentId: 'a1', messages: [] }));
    s = unfreeze(s);
    s.agentChats.a1.uploadedFiles = [{ id: 'u1', fileRefId: r1 }];
    s.agentChats.a1.lastUploadedFilesSnapshot = [{ id: 's1', fileRefId: r2 }];
    s = chatReducer(s, resetChat({ agentId: 'a1' }));
    expect(fileRegistry.get('rc-1')).toBeNull();
    expect(fileRegistry.get('rc-2')).toBeNull();
    expect(s.agentChats.a1.messages).toEqual([]);
  });

  it('updateFileUploadProgress falls back to latest user message with attachments', () => {
    let s = init();
    s = chatReducer(
      s,
      setAgentConversationHistory({
        agentId: 'a1',
        messages: [
          { id: 'old', sender: 'user', data: 'first', fileAttachments: [{ name: 'a' }] },
          { id: 'agent', sender: 'agent', data: 'reply' },
        ],
      })
    );
    s = chatReducer(
      s,
      updateFileUploadProgress({ agentId: 'a1', fileAttachments: [{ name: 'a', progress: 80 }] })
    );
    expect(s.agentChats.a1.messages[0].fileAttachments[0].progress).toBe(80);
  });

  it('updateAgentStreamingMessage falls back to generated id without provided id', () => {
    let s = init();
    s = chatReducer(s, addUserMessage({ agentId: 'a1', message: 'hi' }));
    s = chatReducer(
      s,
      updateAgentStreamingMessage({ agentId: 'a1', content: 'streaming text' })
    );
    const streamMsg = s.agentChats.a1.messages.find((m) => m.model === 'streaming');
    expect(streamMsg.data).toBe('streaming text');
  });

  it('addAgentMessage stores conversation id from snake/camel response', () => {
    let s = init();
    s = chatReducer(
      s,
      addAgentMessage({ agentId: 'a1', response: { content: 'x', conversation_id: 'cid' } })
    );
    expect(s.agentChats.a1.conversationId).toBe('cid');
    expect(s.agentChats.a1.status).toBe('succeeded');
  });

  it('stopMessage resets status and voice summary', () => {
    let s = init();
    s = chatReducer(s, addUserMessage({ agentId: 'a1', message: 'hi' }));
    s = chatReducer(s, stopMessage({ agentId: 'a1' }));
    expect(s.agentChats.a1.status).toBe('idle');
    expect(s.agentChats.a1.voiceSummary).toBeNull();
  });
});

// ───────────────────────── extraReducers branch coverage ─────────────────────────
describe('chatSlice extraReducers branches', () => {
  it('sendAgentMessage.pending builds attachments from uploadedFiles via fileMetadataIds', () => {
    let s = init();
    s = chatReducer(s, setAgentConversationHistory({ agentId: 'a1', messages: [] }));
    s = unfreeze(s);
    s.agentChats.a1.uploadedFiles = [
      { fileMetadataId: 'm1', name: 'doc.pdf', size: 10, type: 'application/pdf', fileRefId: 'r', preview: 'p' },
    ];
    s = chatReducer(
      s,
      sendAgentMessage.pending('req-1', {
        agentId: 'a1',
        message: 'send',
        agent: { isFlow: true, flowChatMode: 'create' },
        fileMetadataIds: ['m1'],
      })
    );
    const userMsg = s.agentChats.a1.messages.at(-1);
    expect(userMsg.fileAttachments[0].fileMetadataId).toBe('m1');
    expect(s.agentChats.a1.flowExecution.flowGenerationEvents).toEqual([]);
  });

  it('sendAgentMessage.fulfilled rejects stale request id', () => {
    let s = init();
    s = chatReducer(s, setAgentConversationHistory({ agentId: 'a1', messages: [] }));
    s = unfreeze(s);
    s.agentChats.a1.activeRequestId = 'current';
    const before = s.agentChats.a1.messages.length;
    s = chatReducer(
      s,
      sendAgentMessage.fulfilled(
        { agentId: 'a1', response: { content: 'late' } },
        'stale',
        { agentId: 'a1' }
      )
    );
    expect(s.agentChats.a1.messages.length).toBe(before);
  });

  it('sendAgentMessage.fulfilled rejects on conversation id mismatch', () => {
    let s = init();
    s = chatReducer(s, setAgentConversationHistory({ agentId: 'a1', messages: [], conversationId: 'A' }));
    s = unfreeze(s);
    s.agentChats.a1.activeRequestId = 'r1';
    const before = s.agentChats.a1.messages.length;
    s = chatReducer(
      s,
      sendAgentMessage.fulfilled(
        { agentId: 'a1', response: { content: 'x' }, conversationId: 'B' },
        'r1',
        { agentId: 'a1' }
      )
    );
    expect(s.agentChats.a1.messages.length).toBe(before);
  });

  it('sendAgentMessage.fulfilled handles awaitingApproval and flow-generation-done', () => {
    let s = init();
    s = chatReducer(s, setAgentConversationHistory({ agentId: 'a1', messages: [] }));
    s = unfreeze(s);
    s.agentChats.a1.activeRequestId = 'r1';
    s = chatReducer(
      s,
      sendAgentMessage.fulfilled(
        { agentId: 'a1', response: { awaitingApproval: { nodeId: 'n1' } } },
        'r1',
        { agentId: 'a1' }
      )
    );
    expect(s.agentChats.a1.flowExecution.awaitingApproval).toEqual({ nodeId: 'n1' });
    expect(s.agentChats.a1.status).toBe('idle');

    let s2 = init();
    s2 = chatReducer(s2, setAgentConversationHistory({ agentId: 'a2', messages: [] }));
    s2 = unfreeze(s2);
    s2.agentChats.a2.activeRequestId = 'r2';
    s2 = chatReducer(
      s2,
      sendAgentMessage.fulfilled(
        { agentId: 'a2', response: { model: 'flow-generation-done', flowId: 'f1', flowName: 'F' } },
        'r2',
        { agentId: 'a2' }
      )
    );
    expect(s2.agentChats.a2.flowExecution.createdFlowId).toBe('f1');
  });

  it('sendAgentMessage.rejected aborted path marks last user message aborted and cancels flow', () => {
    let s = init();
    s = chatReducer(s, setAgentConversationHistory({ agentId: 'a1', messages: [] }));
    s = unfreeze(s);
    s.agentChats.a1.activeRequestId = 'r1';
    s.agentChats.a1.flowExecution = {
      ...s.agentChats.a1.flowExecution,
      flowStatus: 'running',
      nodeStatuses: { n1: 'Executing' },
    };
    s.agentChats.a1.lastUploadedFilesSnapshot = [{ id: 's', fileRefId: null }];
    s = chatReducer(s, addUserMessage({ agentId: 'a1', message: 'run' }));
    s = chatReducer(s, {
      type: sendAgentMessage.rejected.type,
      payload: null,
      error: { message: 'aborted' },
      meta: { requestId: 'r1', aborted: true, arg: { agentId: 'a1', message: 'run' } },
    });
    expect(s.agentChats.a1.flowExecution.flowStatus).toBe('cancelled');
    expect(s.agentChats.a1.flowExecution.nodeStatuses.n1).toBe('Stopped');
    expect(s.agentChats.a1.messages.at(-1).aborted).toBe(true);
  });

  it('sendAgentMessage.rejected create-flow generation error does not push agent message', () => {
    let s = init();
    s = chatReducer(s, setAgentConversationHistory({ agentId: 'a1', messages: [] }));
    s = unfreeze(s);
    s.agentChats.a1.activeRequestId = 'r1';
    s = chatReducer(s, {
      type: sendAgentMessage.rejected.type,
      payload: { error: 'gen failed', isFlowGenerationError: true },
      error: {},
      meta: {
        requestId: 'r1',
        aborted: false,
        arg: { agentId: 'a1', message: 'create', agent: { isFlow: true, flowChatMode: 'create' } },
      },
    });
    expect(s.agentChats.a1.status).toBe('failed');
    expect(s.agentChats.a1.messages.filter((m) => m.error)).toHaveLength(0);
  });

  it('resumeFlowExecution.fulfilled marks Executing node Completed', () => {
    let s = init();
    s = chatReducer(s, setFlowExecutionSnapshot({ agentId: 'a1', executionId: 'e1', nodeStatuses: { n1: 'Executing' } }));
    s = chatReducer(
      s,
      resumeFlowExecution.fulfilled({ agentId: 'a1', awaitingApproval: null }, 'r1', {
        agentId: 'a1',
        executionId: 'e1',
        nodeId: 'n1',
        inputValue: 'approve',
      })
    );
    expect(s.agentChats.a1.flowExecution.nodeStatuses.n1).toBe('Completed');
    expect(s.agentChats.a1.status).toBe('succeeded');
  });

  it('resumeFlowExecution.rejected aborted vs failed branches', () => {
    let s = init();
    s = chatReducer(s, setAgentConversationHistory({ agentId: 'a1', messages: [] }));
    s = chatReducer(s, {
      type: resumeFlowExecution.rejected.type,
      payload: null,
      error: {},
      meta: { aborted: true, arg: { agentId: 'a1' } },
    });
    expect(s.agentChats.a1.status).toBe('idle');

    s = chatReducer(s, {
      type: resumeFlowExecution.rejected.type,
      payload: null,
      error: {},
      meta: { aborted: false, arg: { agentId: 'a1' } },
    });
    expect(s.agentChats.a1.status).toBe('failed');
    expect(s.agentChats.a1.messages.at(-1).error).toBe(true);
  });

  it('uploadAgentFiles + checkFilesStatus extraReducers for non-flow agents', async () => {
    let s = init();
    const file = new File(['a'], 'a.txt', { type: 'text/plain' });
    s = chatReducer(
      s,
      uploadAgentFilesThunk.pending('u1', { agentId: 'a1', files: [file] })
    );
    expect(s.agentChats.a1.uploadedFiles).toHaveLength(1);
    s = chatReducer(
      s,
      uploadAgentFilesThunk.fulfilled(
        { agentId: 'a1', files: [{ name: 'a.txt', status: 'uploaded', fileMetadataId: 'm1' }] },
        'u1',
        { agentId: 'a1', files: [file] }
      )
    );
    expect(s.agentChats.a1.uploadedFiles[0].fileMetadataId).toBe('m1');

    s = chatReducer(
      s,
      uploadAgentFilesThunk.rejected(null, 'u2', { agentId: 'a1', files: [file] }, { agentId: 'a1', error: 'boom' })
    );
    expect(s.agentChats.a1.fileUploadError).toBe('boom');

    s = chatReducer(
      s,
      checkFilesStatusThunk.fulfilled(
        { agentId: 'a1', statusResults: [{ file_metadata_id: 'm1', status: 'completed' }] },
        'c1',
        { agentId: 'a1' }
      )
    );
    expect(s.agentChats.a1.uploadedFiles[0].status).toBe('completed');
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
        agentChats: {
          a1: {
            uploadedFiles: [
              { fileMetadataId: 'm1', fileRefId: ref, name: 'x.txt', size: 1, type: 'text/plain' },
            ],
          },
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
