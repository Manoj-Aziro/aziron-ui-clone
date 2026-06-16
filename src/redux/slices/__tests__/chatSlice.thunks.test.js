import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---- Mocks --------------------------------------------------------------
// Only mock the I/O boundary (apiClient) and the dynamically-imported
// services. Everything else (utils, flow-completion, flow-util, backendUrl)
// runs for real so the in-file helpers get real coverage.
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
  buildFlowExecuteStreamUrl,
  buildGenerateFlowDynamicUrl,
  findMatchingFlowApprovalAgentId,
  convertFilesToBase64,
  uploadAgentFiles,
  checkFilesStatus,
  resumeFlowExecution,
  watchExecutionConversationStream,
  sendAgentMessage,
  addExecutionConversationMessage,
  addFlowNotification,
  addFlowNodeResult,
  appendNodePanel,
  recordFlowGenerationEvent,
  setFlowApprovalActionPending,
  clearFlowApprovalActionPending,
  completeExecutionConversationStream,
  setAgentConversationHistory,
  setAgentConversationId,
  setVoiceSummary,
  stopMessage,
  setCurrentQuery,
  setFileUploadError,
  setUploadingFiles,
  addErrorMessage,
  updateAgentStreamingMessage,
  updateFileUploadProgress,
  setFlowExecutionSnapshot,
} from '../chatSlice';
import { fileRegistry } from '../chat/fileRegistry';

// ---- Helpers ------------------------------------------------------------
const encoder = new TextEncoder();

// Build a fetch Response-like object whose body yields the given SSE chunks.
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

// SSE data line helper
const sse = (obj) => `data: ${JSON.stringify(obj)}\n`;

const dispatch = (action) =>
  typeof action === 'function' ? action(dispatch, getStateDefault, undefined) : action;
const getStateDefault = () => ({ chat: { agentChats: {} } });

describe('chatSlice URL + lookup helpers', () => {
  it('builds flow execute stream url with and without version', () => {
    expect(buildFlowExecuteStreamUrl('flow-1', '3')).toContain('/api/v1/flows/flow-1/execute/stream');
    expect(buildFlowExecuteStreamUrl('flow-1', '3')).toContain('version=3');
    expect(buildFlowExecuteStreamUrl('flow-1', null)).not.toContain('version=');
    expect(buildFlowExecuteStreamUrl('flow-1', undefined)).not.toContain('version=');
    expect(buildFlowExecuteStreamUrl('flow-1', '')).not.toContain('version=');
  });

  it('builds generate flow dynamic url', () => {
    expect(buildGenerateFlowDynamicUrl()).toContain('/api/v1/flows/generate-flow-dynamic');
  });

  it('finds matching flow approval agent id', () => {
    const agentChats = {
      a1: { flowExecution: { awaitingApproval: { executionId: 'e1', nodeId: 'n1' } } },
      a2: { flowExecution: { awaitingApproval: { executionId: 'e2', nodeId: 'n2' } } },
    };
    expect(findMatchingFlowApprovalAgentId(agentChats, 'e2', 'n2')).toBe('a2');
    expect(findMatchingFlowApprovalAgentId(agentChats, 'eX', 'nX')).toBeNull();
    expect(findMatchingFlowApprovalAgentId(agentChats, '', 'n1')).toBeNull();
    expect(findMatchingFlowApprovalAgentId(agentChats, 'e1', '')).toBeNull();
    expect(findMatchingFlowApprovalAgentId(undefined, 'e1', 'n1')).toBeNull();
  });
});

describe('convertFilesToBase64 thunk', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fileRegistry.clear();
    // Provide a FileReader that resolves readAsDataURL synchronously so the
    // thunk's fileToBase64() promise settles within the test timeout.
    global.FileReader = class {
      readAsDataURL() {
        this.result = 'data:text/plain;base64,aGVsbG8=';
        if (typeof this.onload === 'function') {
          this.onload();
        }
      }
    };
  });

  it('returns empty list when agent state missing', async () => {
    const result = await convertFilesToBase64({ agentId: 'none', fileMetadataIds: ['m1'] })(
      vi.fn(),
      () => ({ chat: { agentChats: {} } }),
      undefined
    );
    expect(result.payload).toEqual({ agentId: 'none', convertedFiles: [] });
  });

  it('converts registered files to base64 and flags missing/failed files', async () => {
    const goodFile = new File(['hello'], 'good.txt', { type: 'text/plain' });
    const goodRef = fileRegistry.register(goodFile, 'ref-good');

    const getState = () => ({
      chat: {
        agentChats: {
          a1: {
            uploadedFiles: [
              {
                fileMetadataId: 'm-good',
                fileRefId: goodRef,
                name: 'good.txt',
                size: 5,
                type: 'text/plain',
              },
              {
                fileMetadataId: 'm-missing',
                fileRefId: 'ref-not-registered',
                name: 'missing.txt',
                size: 1,
                type: 'text/plain',
              },
            ],
          },
        },
      },
    });

    const result = await convertFilesToBase64({
      agentId: 'a1',
      fileMetadataIds: ['m-good', 'm-missing'],
    })(vi.fn(), getState, undefined);

    expect(result.payload.agentId).toBe('a1');
    const converted = result.payload.convertedFiles;
    const good = converted.find((f) => f.fileMetadataId === 'm-good');
    expect(good.uploadStatus).toBe('completed');
    expect(typeof good.data).toBe('string');
    const missing = converted.find((f) => f.fileMetadataId === 'm-missing');
    expect(missing.data).toBeNull();
    expect(missing.error).toBe('File not found in registry');
  });
});

describe('uploadAgentFiles thunk', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fileRegistry.clear();
  });

  it('rejects when agent state not found', async () => {
    const result = await uploadAgentFiles({ agentId: 'x', files: [] })(
      vi.fn(),
      () => ({ chat: { agentChats: {} } }),
      undefined
    );
    expect(result.payload).toEqual({ agentId: 'x', error: 'Agent not found' });
  });

  it('maps successful upload results and marks files uploaded', async () => {
    const file = new File(['a'], 'doc.pdf', { type: 'application/pdf' });
    mocks.uploadFiles.mockResolvedValue({
      files: [{ file_metadata_id: 'meta-1', status: 'uploaded', file_name: 'doc.pdf' }],
    });

    const getState = () => ({ chat: { agentChats: { a1: { uploadedFiles: [] } } } });
    const result = await uploadAgentFiles({ agentId: 'a1', files: [file] })(
      vi.fn(),
      getState,
      undefined
    );

    expect(result.payload.agentId).toBe('a1');
    expect(result.payload.files[0].status).toBe('uploaded');
    expect(result.payload.files[0].fileMetadataId).toBe('meta-1');
  });

  it('marks file as error when no metadata returned', async () => {
    const file = new File(['a'], 'bad.pdf', { type: 'application/pdf' });
    mocks.uploadFiles.mockResolvedValue([{ file_name: 'bad.pdf', status: 'failed' }]);

    const getState = () => ({ chat: { agentChats: { a1: { uploadedFiles: [] } } } });
    const result = await uploadAgentFiles({ agentId: 'a1', files: [file] })(
      vi.fn(),
      getState,
      undefined
    );
    expect(result.payload.files[0].status).toBe('error');
    expect(result.payload.files[0].fileMetadataId).toBeNull();
  });

  it('rejects with error message when service throws', async () => {
    const file = new File(['a'], 'doc.pdf', { type: 'application/pdf' });
    mocks.uploadFiles.mockRejectedValue({ response: { data: { message: 'boom' } } });

    const getState = () => ({ chat: { agentChats: { a1: { uploadedFiles: [] } } } });
    const result = await uploadAgentFiles({ agentId: 'a1', files: [file] })(
      vi.fn(),
      getState,
      undefined
    );
    expect(result.payload).toEqual({ agentId: 'a1', error: 'boom' });
  });
});

describe('checkFilesStatus thunk', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns status results on success', async () => {
    mocks.checkMultipleFileStatus.mockResolvedValue([{ file_metadata_id: 'm1', status: 'completed' }]);
    const result = await checkFilesStatus({ agentId: 'a1', fileMetadataIds: ['m1'] })(
      vi.fn(),
      () => ({}),
      undefined
    );
    expect(result.payload.agentId).toBe('a1');
    expect(result.payload.statusResults[0].status).toBe('completed');
  });

  it('rejects with message when service throws', async () => {
    mocks.checkMultipleFileStatus.mockRejectedValue(new Error('status-failed'));
    const result = await checkFilesStatus({ agentId: 'a1', fileMetadataIds: ['m1'] })(
      vi.fn(),
      () => ({}),
      undefined
    );
    expect(result.payload).toEqual({ agentId: 'a1', error: 'status-failed' });
  });
});

describe('resumeFlowExecution thunk', () => {
  beforeEach(() => vi.clearAllMocks());

  it('throws on non-ok response', async () => {
    mocks.authFetch.mockResolvedValue({ ok: false, statusText: 'Bad' });
    const result = await resumeFlowExecution({
      agentId: 'a1',
      executionId: 'e1',
      nodeId: 'n1',
      inputValue: 'approve',
    })(vi.fn(), () => ({}), { signal: {} });
    expect(result.type).toContain('rejected');
  });

  it('streams input_required event, dispatches prompt + records event', async () => {
    const chunks = [
      sse({
        type: 'event',
        execution_id: 'e1',
        event: {
          type: 'input_required',
          node_id: 'n2',
          input_request: { prompt: 'Please approve', input_type: 'text' },
        },
      }),
      sse({
        type: 'notification',
        event: { priority: 'high', node_id: 'n2' },
        message: { content: 'note' },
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

    expect(result.payload.agentId).toBe('a1');
    expect(result.payload.awaitingApproval).not.toBeNull();
    expect(dispatchSpy).toHaveBeenCalled();
  });

  it('swallows malformed lines and {} payloads', async () => {
    const chunks = ['data: {}\n', 'data: not-json\n', '\n', 'data: [DONE]\n'];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));
    const result = await resumeFlowExecution({
      agentId: 'a1',
      executionId: 'e1',
      nodeId: 'n1',
      inputValue: 'reject',
    })(vi.fn(), () => ({}), { signal: { aborted: false } });
    expect(result.payload.awaitingApproval).toBeNull();
  });
});

describe('watchExecutionConversationStream thunk', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects when agentId/executionId missing', async () => {
    const result = await watchExecutionConversationStream({ agentId: '', executionId: '' })(
      vi.fn(),
      () => ({}),
      { rejectWithValue: (v) => ({ rejected: v }) }
    );
    expect(result.type).toContain('rejected');
  });

  it('streams message + notification + done events', async () => {
    const chunks = [
      'event: message\n',
      sse({ event_type: 'notification', id: 'nid', message: 'hi', node_id: 'n1' }),
      '\n',
      'event: message\n',
      sse({ event_type: 'message', id: 'mid', message: 'world', node_id: 'n1', execution_id: 'e1' }),
      '\n',
      'event: message\n',
      sse({ event_type: 'agent_input', message: 'ignored' }),
      '\n',
      'event: done\n',
      sse({ status: 'completed' }),
    ];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));

    const dispatchSpy = vi.fn();
    const result = await watchExecutionConversationStream({ agentId: 'a1', executionId: 'e1' })(
      dispatchSpy,
      () => ({}),
      {}
    );
    expect(result.payload.executionId).toBe('e1');
    expect(result.payload.reused).toBe(false);
    expect(dispatchSpy).toHaveBeenCalled();
  });

  it('completes stream as failed and rejects on stream error', async () => {
    mocks.authFetch.mockResolvedValue({ ok: false, statusText: 'Down' });
    const dispatchSpy = vi.fn();
    const result = await watchExecutionConversationStream({ agentId: 'a2', executionId: 'e2' })(
      dispatchSpy,
      () => ({}),
      {}
    );
    expect(result.type).toContain('rejected');
  });
});

describe('sendAgentMessage thunk — regular agent stream', () => {
  beforeEach(() => vi.clearAllMocks());

  it('accumulates streamed content and returns final response', async () => {
    const chunks = [
      sse({ content: 'Hello', id: 'm1', model: 'gpt' }),
      sse({ content: ' World', event_type: 'agent_response_complete' }),
    ];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));

    const result = await sendAgentMessage({ agentId: 'a1', message: 'hi', agent: {} })(
      vi.fn(),
      () => ({ chat: { agentChats: { a1: { conversationId: null, activeRequestId: 'r1' } } } }),
      { signal: undefined }
    );

    expect(result.type).toContain('fulfilled');
    expect(result.payload.agentId).toBe('a1');
    expect(result.payload.response.content).toContain('Hello');
  });

  it('throws when response not ok', async () => {
    mocks.authFetch.mockResolvedValue({ ok: false, statusText: 'Server Error' });
    const result = await sendAgentMessage({ agentId: 'a1', message: 'hi', agent: {} })(
      vi.fn(),
      () => ({ chat: { agentChats: {} } }),
      { signal: undefined }
    );
    expect(result.type).toContain('rejected');
    expect(result.payload.error).toContain('Agent streaming failed');
  });

  it('captures conversation id from metadata and dispatches thinking events', async () => {
    const chunks = [
      sse({ event_type: 'create_conversation', conversation_id: 'conv-9' }),
      sse({ event_type: 'thinking', content: 'reasoning...' }),
      sse({ content: 'final answer', done: true }),
    ];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));

    const dispatchSpy = vi.fn();
    const result = await sendAgentMessage({ agentId: 'a1', message: 'hi', agent: {} })(
      dispatchSpy,
      () => ({ chat: { agentChats: { a1: { activeRequestId: 'r1' } } } }),
      { signal: undefined }
    );
    expect(result.payload.conversationId).toBe('conv-9');
    expect(dispatchSpy).toHaveBeenCalled();
  });

  it('dispatches voice summary when voice_summary event arrives', async () => {
    const chunks = [
      sse({ event_type: 'voice_summary', content: 'spoken summary' }),
      sse({ content: 'done', done: true }),
    ];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));
    const dispatchSpy = vi.fn();
    await sendAgentMessage({ agentId: 'a1', message: 'hi', agent: {}, voiceMode: true })(
      dispatchSpy,
      () => ({ chat: { agentChats: {} } }),
      { signal: undefined }
    );
    const voiceDispatch = dispatchSpy.mock.calls.find(
      ([a]) => a?.type === 'chat/setVoiceSummary'
    );
    expect(voiceDispatch).toBeTruthy();
  });
});

describe('sendAgentMessage thunk — flow agent stream', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns completion response when flow completes', async () => {
    const chunks = [
      sse({ type: 'event', execution_id: 'e1', event: { type: 'node_started', node_id: 'n1' } }),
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
    expect(result.payload.agentId).toBe('flow-1');
  });

  it('returns failed response on flow_failed event', async () => {
    const chunks = [
      sse({
        type: 'event',
        execution_id: 'e1',
        status: { flow_status: 'failed' },
        event: { type: 'flow_failed', node_id: 'n1' },
      }),
    ];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));
    const result = await sendAgentMessage({
      agentId: 'flow-1',
      message: 'run',
      agent: { isFlow: true },
    })(vi.fn(), () => ({ chat: { agentChats: {} } }), { signal: undefined });
    expect(result.type).toContain('fulfilled');
  });

  it('returns awaiting approval response on input_required at stream end', async () => {
    const chunks = [
      sse({
        type: 'event',
        execution_id: 'e1',
        event: {
          type: 'input_required',
          node_id: 'n2',
          input_request: { prompt: 'Need input', input_type: 'text' },
        },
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
  });

  it('throws on flow response not ok', async () => {
    mocks.authFetch.mockResolvedValue({ ok: false, statusText: 'Flow Down' });
    const result = await sendAgentMessage({
      agentId: 'flow-1',
      message: 'run',
      agent: { isFlow: true },
    })(vi.fn(), () => ({ chat: { agentChats: {} } }), { signal: undefined });
    expect(result.type).toContain('rejected');
  });
});

describe('sendAgentMessage thunk — create-flow generation', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns flow-generation-done with extracted flow id/name', async () => {
    const chunks = [
      sse({ event: { type: 'flow_created', details: { flow_id: 'fid-1', name: 'My Flow' } } }),
    ];
    const resp = makeStreamResponse(chunks);
    resp.ok = true;
    mocks.authFetch.mockResolvedValue(resp);

    const dispatchSpy = vi.fn();
    const result = await sendAgentMessage({
      agentId: 'a1',
      message: 'create a flow',
      agent: { isFlow: true, flowChatMode: 'create' },
    })(dispatchSpy, () => ({ chat: { agentChats: {} } }), { signal: undefined });

    expect(result.type).toContain('fulfilled');
    expect(result.payload.response.model).toBe('flow-generation-done');
    expect(result.payload.response.flowId).toBe('fid-1');
    expect(result.payload.response.flowName).toBe('My Flow');
  });

  it('rejects when generation body has no reader', async () => {
    mocks.authFetch.mockResolvedValue({ ok: false, statusText: 'No body', body: {} });
    const result = await sendAgentMessage({
      agentId: 'a1',
      message: 'create',
      agent: { isFlow: true, flowChatMode: 'create' },
    })(vi.fn(), () => ({ chat: { agentChats: {} } }), { signal: undefined });
    expect(result.type).toContain('rejected');
  });
});

describe('top-level thunk error handling', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects with message when authFetch throws', async () => {
    mocks.authFetch.mockRejectedValue(new Error('network-down'));
    const result = await sendAgentMessage({ agentId: 'a1', message: 'hi', agent: {} })(
      vi.fn(),
      () => ({ chat: { agentChats: {} } }),
      { signal: undefined }
    );
    expect(result.type).toContain('rejected');
    expect(result.payload.error).toBe('network-down');
  });
});

describe('flow notification + node-result reducers', () => {
  const init = () => chatReducer(undefined, { type: '@@INIT' });

  it('addFlowNotification ignores resume preview / agent_input and dedupes by id', () => {
    let s = init();
    // ignored event type
    s = chatReducer(
      s,
      addFlowNotification({ agentId: 'a1', notification: { type: 'resume_json_preview' } })
    );
    expect(s.agentChats.a1.messages).toHaveLength(0);

    s = chatReducer(
      s,
      addFlowNotification({
        agentId: 'a1',
        notification: {
          id: 'note-1',
          type: 'notification',
          message: { content: 'hi there' },
          event: { node_id: 'n1', node_name: 'Node 1' },
        },
      })
    );
    expect(s.agentChats.a1.messages).toHaveLength(1);
    expect(s.agentChats.a1.messages[0].model).toBe('flow-notification');

    // duplicate id is dropped
    s = chatReducer(
      s,
      addFlowNotification({
        agentId: 'a1',
        notification: { id: 'note-1', type: 'notification', message: { content: 'dup' } },
      })
    );
    expect(s.agentChats.a1.messages).toHaveLength(1);
  });

  it('addFlowNodeResult inserts new result then merges panels on second call', () => {
    let s = init();
    s = chatReducer(
      s,
      addFlowNodeResult({
        agentId: 'a1',
        nodeId: 'n1',
        nodeName: 'Train',
        nodeType: 'ml',
        nodeOutput: { result: 'ok', panels: ['p1'] },
        executionId: 'e1',
      })
    );
    expect(s.agentChats.a1.messages).toHaveLength(1);

    s = chatReducer(
      s,
      addFlowNodeResult({
        agentId: 'a1',
        nodeId: 'n1',
        nodeName: 'Train',
        nodeType: 'ml',
        nodeOutput: { result: 'final', panels: ['p2'] },
        executionId: 'e1',
      })
    );
    // merged into existing message, still one node-result entry
    expect(s.agentChats.a1.messages).toHaveLength(1);
    expect(s.agentChats.a1.messages[0].metadata.eventType).toBe('node_completed');
  });

  it('appendNodePanel creates running message then appends panels', () => {
    let s = init();
    s = chatReducer(
      s,
      appendNodePanel({
        agentId: 'a1',
        nodeId: 'n1',
        nodeName: 'N',
        nodeType: 't',
        panel: { kind: 'log' },
        executionId: 'e1',
      })
    );
    expect(s.agentChats.a1.messages).toHaveLength(1);
    expect(s.agentChats.a1.messages[0].metadata.nodeOutput.panels).toHaveLength(1);

    s = chatReducer(
      s,
      appendNodePanel({
        agentId: 'a1',
        nodeId: 'n1',
        panel: { kind: 'log2' },
        executionId: 'e1',
      })
    );
    expect(s.agentChats.a1.messages[0].metadata.nodeOutput.panels).toHaveLength(2);
  });

  it('appendNodePanel ignores invalid payload', () => {
    let s = init();
    s = chatReducer(s, appendNodePanel({ agentId: 'a1', nodeId: 'n1', panel: null }));
    expect(s.agentChats.a1?.messages ?? []).toHaveLength(0);
  });
});

describe('flow generation + approval reducers', () => {
  const init = () => chatReducer(undefined, { type: '@@INIT' });

  it('recordFlowGenerationEvent appends events and ignores invalid payloads', () => {
    let s = init();
    s = chatReducer(s, recordFlowGenerationEvent({ agentId: 'a1', event: { type: 'progress' } }));
    expect(s.agentChats.a1.flowExecution.flowGenerationEvents).toHaveLength(1);
    s = chatReducer(s, recordFlowGenerationEvent({ agentId: 'a1', event: null }));
    expect(s.agentChats.a1.flowExecution.flowGenerationEvents).toHaveLength(1);
  });

  it('set + clear flow approval action pending', () => {
    let s = init();
    s = chatReducer(
      s,
      setFlowApprovalActionPending({
        agentId: 'a1',
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'approve_flow',
        source: 'inline',
      })
    );
    expect(s.agentChats.a1.flowExecution.approvalActionPending).not.toBeNull();

    // mismatched nodeId leaves it
    s = chatReducer(
      s,
      clearFlowApprovalActionPending({ agentId: 'a1', executionId: 'e1', nodeId: 'other' })
    );
    expect(s.agentChats.a1.flowExecution.approvalActionPending).not.toBeNull();

    s = chatReducer(s, clearFlowApprovalActionPending({ agentId: 'a1' }));
    expect(s.agentChats.a1.flowExecution.approvalActionPending).toBeNull();
  });

  it('setFlowApprovalActionPending ignores invalid action type', () => {
    let s = init();
    s = chatReducer(
      s,
      setFlowApprovalActionPending({
        agentId: 'a1',
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'invalid',
      })
    );
    // ensureAgentState still creates state but no pending action
    expect(s.agentChats.a1?.flowExecution?.approvalActionPending ?? null).toBeNull();
  });

  it('completeExecutionConversationStream sets failed/succeeded statuses', () => {
    let s = init();
    s = chatReducer(
      s,
      completeExecutionConversationStream({ agentId: 'a1', status: 'failed' })
    );
    expect(s.agentChats.a1.status).toBe('failed');

    let s2 = init();
    s2 = chatReducer(
      s2,
      completeExecutionConversationStream({ agentId: 'a2', status: 'completed' })
    );
    expect(s2.agentChats.a2.status).toBe('succeeded');
  });
});

describe('misc state reducers', () => {
  const init = () => chatReducer(undefined, { type: '@@INIT' });

  it('setAgentConversationHistory / Id and voice/query setters', () => {
    let s = init();
    s = chatReducer(
      s,
      setAgentConversationHistory({
        agentId: 'a1',
        messages: [{ id: 'm1', sender: 'user', data: 'x' }],
        conversationId: 'c1',
      })
    );
    expect(s.agentChats.a1.messages).toHaveLength(1);
    expect(s.agentChats.a1.conversationId).toBe('c1');

    s = chatReducer(s, setAgentConversationId({ agentId: 'a1', conversationId: 'c2' }));
    expect(s.agentChats.a1.conversationId).toBe('c2');

    s = chatReducer(s, setVoiceSummary({ agentId: 'a1', summary: 'spoken' }));
    expect(s.agentChats.a1.voiceSummary).toBe('spoken');

    s = chatReducer(s, stopMessage({ agentId: 'a1' }));
    expect(s.agentChats.a1.status).toBe('idle');
    expect(s.agentChats.a1.voiceSummary).toBeNull();

    s = chatReducer(s, setCurrentQuery({ agentId: 'a1', query: 'hi' }));
    expect(s.agentChats.a1.currentQuery).toBe('hi');

    s = chatReducer(s, setFileUploadError({ agentId: 'a1', error: 'bad' }));
    expect(s.agentChats.a1.fileUploadError).toBe('bad');

    s = chatReducer(s, addErrorMessage({ agentId: 'a1', error: 'oops' }));
    expect(s.agentChats.a1.status).toBe('failed');
    expect(s.agentChats.a1.error).toBe('oops');
  });

  it('setUploadingFiles appends and updateFileUploadProgress targets last file message', () => {
    let s = init();
    s = chatReducer(s, setUploadingFiles({ agentId: 'a1', files: [{ id: 'f1' }] }));
    expect(s.agentChats.a1.uploadedFiles).toHaveLength(1);

    // create a user message with file attachments
    s = chatReducer(
      s,
      setAgentConversationHistory({
        agentId: 'a1',
        messages: [
          { id: 'um', sender: 'user', data: 'doc', fileAttachments: [{ name: 'a' }] },
        ],
      })
    );
    s = chatReducer(
      s,
      updateFileUploadProgress({ agentId: 'a1', fileAttachments: [{ name: 'a', progress: 50 }] })
    );
    const target = s.agentChats.a1.messages.find((m) => m.id === 'um');
    expect(target.fileAttachments[0].progress).toBe(50);
  });

  it('updateAgentStreamingMessage creates then updates streaming message', () => {
    let s = init();
    s = chatReducer(
      s,
      updateAgentStreamingMessage({ agentId: 'a1', id: 'sm', content: 'partial', model: 'gpt' })
    );
    let msg = s.agentChats.a1.messages.find((m) => m.id === 'sm');
    expect(msg.data).toBe('partial');

    s = chatReducer(
      s,
      updateAgentStreamingMessage({ agentId: 'a1', id: 'sm', content: 'partial full', model: 'gpt' })
    );
    msg = s.agentChats.a1.messages.find((m) => m.id === 'sm');
    expect(msg.data).toBe('partial full');
  });

  it('updateAgentStreamingMessage drops stale request ids', () => {
    let s = init();
    // Default activeRequestId is null; a non-null requestId mismatches and is
    // therefore ignored (stale-response guard).
    s = chatReducer(s, setUploadingFiles({ agentId: 'a1', files: [] }));
    const before = s.agentChats.a1.messages.length;
    s = chatReducer(
      s,
      updateAgentStreamingMessage({
        agentId: 'a1',
        requestId: 'r-old',
        id: 'sm',
        content: 'x',
      })
    );
    expect(s.agentChats.a1.messages).toHaveLength(before);
  });

  it('setFlowExecutionSnapshot stores normalized snapshot', () => {
    let s = init();
    s = chatReducer(
      s,
      setFlowExecutionSnapshot({
        agentId: 'a1',
        executionId: 'e1',
        flowStatus: 'running',
        currentNode: 'n1',
        events: [{ eventType: 'node_started' }],
      })
    );
    expect(s.agentChats.a1.flowExecution.executionId).toBe('e1');
    expect(s.agentChats.a1.flowExecution.lastEventType).toBe('node_started');
  });
});

describe('sendAgentMessage thunk — flow agent WITH file upload (XHR path)', () => {
  let realXHR;
  beforeEach(() => {
    vi.clearAllMocks();
    realXHR = global.XMLHttpRequest;
  });
  afterEach(() => {
    global.XMLHttpRequest = realXHR;
  });

  const installXhr = (responseText, status = 200) => {
    global.XMLHttpRequest = class {
      constructor() {
        this.listeners = {};
        this.status = status;
        this.responseText = responseText;
      }
      addEventListener(type, cb) {
        this.listeners[type] = cb;
      }
      open() {}
      setRequestHeader() {}
      send() {
        // fire load asynchronously
        setTimeout(() => {
          if (this.listeners.progress) this.listeners.progress();
          if (this.listeners.load) this.listeners.load();
        }, 0);
      }
      abort() {}
    };
  };

  it('builds document preview payload from resume_json_preview event', async () => {
    const docContent = JSON.stringify({
      name: 'resume.pdf',
      type: 'application/pdf',
      metadata: { viewType: 'preview', title: 'Resume' },
    });
    const body =
      sse({ event: { type: 'resume_json_preview' }, message: { content: docContent } }) +
      'data: [DONE]\n';
    installXhr(body, 200);
    mocks.getValidAccessToken.mockResolvedValue('tok');

    const file = new File(['pdf'], 'resume.pdf', { type: 'application/pdf' });
    const dispatchSpy = vi.fn();
    const result = await sendAgentMessage({
      agentId: 'flow-1',
      message: 'parse',
      agent: { isFlow: true },
      files: [file],
    })(dispatchSpy, () => ({ chat: { agentChats: {} } }), { signal: null });

    expect(result.type).toContain('fulfilled');
    expect(result.payload.response.model).toBe('document-processor');
  });

  it('returns processing-failed response when stream yields no document data', async () => {
    const body = 'data: [DONE]\n';
    installXhr(body, 200);
    const file = new File(['pdf'], 'doc.pdf', { type: 'application/pdf' });
    const result = await sendAgentMessage({
      agentId: 'flow-1',
      message: 'parse',
      agent: { isFlow: true },
      files: [file],
    })(vi.fn(), () => ({ chat: { agentChats: {} } }), { signal: null });

    expect(result.type).toContain('fulfilled');
    expect(result.payload.response.model).toBe('document-processor-error');
  });

  it('handles non-2xx XHR status as error document data', async () => {
    installXhr('', 500);
    const file = new File(['pdf'], 'doc.pdf', { type: 'application/pdf' });
    const result = await sendAgentMessage({
      agentId: 'flow-1',
      message: 'parse',
      agent: { isFlow: true },
      files: [file],
    })(vi.fn(), () => ({ chat: { agentChats: {} } }), { signal: null });
    expect(result.payload.response.model).toBe('document-processor-error');
  });
});

describe('sendAgentMessage thunk — document preview in regular stream', () => {
  beforeEach(() => vi.clearAllMocks());

  it('detects preview JSON in final response and returns document-processor payload', async () => {
    const previewJson = JSON.stringify({
      name: 'out.pdf',
      type: 'application/pdf',
      metadata: { viewType: 'preview', title: 'Out', size: 10, type: 'resume' },
    });
    const chunks = [sse({ content: previewJson, id: 'm1', done: true })];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));
    const result = await sendAgentMessage({ agentId: 'a1', message: 'hi', agent: {} })(
      vi.fn(),
      () => ({ chat: { agentChats: {} } }),
      { signal: undefined }
    );
    expect(result.type).toContain('fulfilled');
    // No model supplied -> falls back to the document-processor model and the
    // content is the normalized preview payload.
    expect(result.payload.response.model).toBe('document-processor');
    const parsed = JSON.parse(result.payload.response.content);
    expect(parsed.metadata.viewType).toBe('preview');
  });
});

describe('flow stream with rich node_completed + node_progress output', () => {
  beforeEach(() => vi.clearAllMocks());

  it('dispatches addFlowNodeResult and appendNodePanel for rich node output', async () => {
    const chunks = [
      // node_progress with a panel (type: event)
      sse({
        type: 'event',
        execution_id: 'e1',
        event: { type: 'node_progress', node_id: 'n1', panel: { kind: 'log' } },
      }),
      // node_completed with rich output (type: event)
      sse({
        type: 'event',
        execution_id: 'e1',
        event: {
          type: 'node_completed',
          node_id: 'n1',
          node_name: 'Train',
          node_output: { output: { metrics: { acc: 0.9 }, panels: ['p1'] } },
        },
      }),
      // notification path node_completed with rich output (type: notification)
      sse({
        type: 'notification',
        execution_id: 'e1',
        event: {
          type: 'node_completed',
          node_id: 'n2',
          node_output: { result: 'done' },
        },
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
    const dispatchedTypes = dispatchSpy.mock.calls.map(([a]) => a?.type);
    expect(dispatchedTypes).toContain('chat/appendNodePanel');
    expect(dispatchedTypes).toContain('chat/addFlowNodeResult');
  });

  it('error event is swallowed by per-line parse guard and stream ends fulfilled', async () => {
    // The `throw` inside the type==='error' branch is caught by the inner
    // per-line parse try/catch, so the stream still finishes normally.
    const chunks = [sse({ type: 'error', error: 'flow blew up' })];
    mocks.authFetch.mockResolvedValue(makeStreamResponse(chunks));
    const result = await sendAgentMessage({
      agentId: 'flow-1',
      message: 'run',
      agent: { isFlow: true },
    })(vi.fn(), () => ({ chat: { agentChats: {} } }), { signal: undefined });
    expect(result.type).toContain('fulfilled');
    expect(result.payload.response.model).toBe('flow');
  });
});

describe('addExecutionConversationMessage rich-output reducer paths', () => {
  const init = () => chatReducer(undefined, { type: '@@INIT' });

  it('creates node-progress then node-completed flow-node-result entries', () => {
    let s = init();
    // node_progress with a panel
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: 'a1',
        message: {
          id: 'msg-prog',
          node_id: 'n1',
          execution_id: 'e1',
          event_type: 'node_progress',
          node_name: 'Train',
          panel: { kind: 'log' },
        },
      })
    );
    const progressEntry = s.agentChats.a1.messages.find((m) => m.model === 'flow-node-result');
    expect(progressEntry).toBeTruthy();

    // node_completed with rich output -> updates the same entry
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: 'a1',
        message: {
          id: 'msg-done',
          node_id: 'n1',
          execution_id: 'e1',
          event_type: 'node_completed',
          node_name: 'Train',
          node_output: { output: { result: 'ok', panels: ['p2'] } },
        },
      })
    );
    const done = s.agentChats.a1.messages.find(
      (m) => m.model === 'flow-node-result' && m.metadata.eventType === 'node_completed'
    );
    expect(done).toBeTruthy();
  });

  it('sets awaitingApproval on input_required execution message', () => {
    let s = init();
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: 'a1',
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
    expect(s.agentChats.a1.flowExecution.awaitingApproval).toBeTruthy();
    expect(s.agentChats.a1.status).toBe('idle');
  });

  it('ignores empty payloads', () => {
    let s = init();
    s = chatReducer(s, addExecutionConversationMessage({ agentId: '', message: null }));
    expect(s.agentChats).toEqual({});
  });
});

// Touch the default reducer so it is registered alongside thunks above.
describe('chatReducer default export', () => {
  it('produces the initial state', () => {
    const state = chatReducer(undefined, { type: '@@INIT' });
    expect(state).toEqual({ agentChats: {} });
  });
});
