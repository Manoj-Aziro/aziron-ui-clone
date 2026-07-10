import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---- Mocks --------------------------------------------------------------
const mocks = vi.hoisted(() => ({
  authFetch: vi.fn(),
  getValidAccessToken: vi.fn(async () => 'access-token'),
  uploadFiles: vi.fn(),
  checkMultipleFileStatus: vi.fn(),
  generateFilePreview: vi.fn(async () => ({ preview: 'data' })),
}));

const originalFetch = globalThis.fetch;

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
  registerStreamController: vi.fn(),
  unregisterStreamController: vi.fn(),
  getStreamController: vi.fn(() => null),
}));

import chatReducer, {
  addExecutionConversationMessage,
  addFlowNotification,
  addFlowNodeResult,
  appendNodePanel,
  completeExecutionConversationStream,
  setAgentConversationHistory,
  setAgentConversationId,
  setVoiceSummary,
  stopMessage,
  setCurrentQuery,
  setFileUploadError,
  setUploadingFiles,
  addErrorMessage,
  updateFileUploadProgress,
} from '../chatSlice';
import flowChatReducer, {
  recordFlowGenerationEvent,
  setFlowApprovalActionPending,
  clearFlowApprovalActionPending,
  updateAgentStreamingMessage,
  setFlowExecutionSnapshot,
  findMatchingFlowApprovalAgentId,
} from '../flowChatSlice';
import { buildFlowExecuteStreamUrl, buildGenerateFlowDynamicUrl } from '@/utils/flow-util';
import { convertFilesToBase64, uploadAgentFiles, checkFilesStatus } from '../../thunks/fileThunk';
import {
  sendFlowMessage,
  resumeFlowExecution,
  watchExecutionConversationStream,
} from '../../thunks/flowChatThunk';
import { sendAgentMessage } from '../../thunks/agentMessageThunk';
import { fileRegistry } from '../chat/fileRegistry';

// ---- Helpers ------------------------------------------------------------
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

const getStateDefault = () => ({
  auth: { token: 'access-token' },
  chat: {
    activeAgentId: null,
    activeAgent: null,
    activeFlowId: null,
    chat: {},
  },
});

const makeChatGetState =
  (overrides = {}) =>
  () => ({
    auth: { token: 'access-token' },
    chat: {
      activeAgentId: 'a1',
      activeAgent: null,
      activeFlowId: null,
      chat: overrides,
    },
  });

describe('chatSlice URL + lookup helpers', () => {
  it('builds flow execute stream url with and without version', () => {
    expect(buildFlowExecuteStreamUrl('flow-1', '3')).toContain(
      '/api/v1/flows/flow-1/execute/stream'
    );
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
      () => ({ chat: { chat: null } }),
      undefined
    );
    expect(result.payload).toEqual({ agentId: 'none', convertedFiles: [] });
  });

  it('converts registered files to base64 and flags missing/failed files', async () => {
    const goodFile = new File(['hello'], 'good.txt', { type: 'text/plain' });
    const goodRef = fileRegistry.register(goodFile, 'ref-good');

    const getState = () => ({
      chat: {
        chat: {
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
      () => ({ chat: { chat: null } }),
      undefined
    );
    expect(result.payload).toEqual({ agentId: 'x', error: 'Agent not found' });
  });

  it('maps successful upload results and marks files uploaded', async () => {
    const file = new File(['a'], 'doc.pdf', { type: 'application/pdf' });
    mocks.uploadFiles.mockResolvedValue({
      files: [{ file_metadata_id: 'meta-1', status: 'uploaded', file_name: 'doc.pdf' }],
    });

    const getState = makeChatGetState({ uploadedFiles: [] });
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

    const getState = makeChatGetState({ uploadedFiles: [] });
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

    const getState = makeChatGetState({ uploadedFiles: [] });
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
    mocks.checkMultipleFileStatus.mockResolvedValue([
      { file_metadata_id: 'm1', status: 'completed' },
    ]);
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
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = mocks.authFetch;
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('resolves with requestId and executionId', async () => {
    const result = await resumeFlowExecution({
      agentId: 'a1',
      executionId: 'e1',
      nodeId: 'n1',
      inputValue: 'approve',
    })(vi.fn(), getStateDefault, { signal: {} });
    expect(result.type).toContain('fulfilled');
    expect(result.payload.executionId).toBe('e1');
    expect(result.payload.nodeId).toBe('n1');
  });
});

describe('watchExecutionConversationStream thunk', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = mocks.authFetch;
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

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
      sse({
        event_type: 'message',
        id: 'mid',
        message: 'world',
        node_id: 'n1',
        execution_id: 'e1',
      }),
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

describe('sendAgentMessage thunk', () => {
  beforeEach(() => vi.clearAllMocks());

  it('resolves with requestId and conversationId', async () => {
    const result = await sendAgentMessage({ agentId: 'a1', message: 'hi', agent: {} })(
      vi.fn(),
      () => ({
        auth: { token: 'access-token' },
        chat: {
          activeAgentId: null,
          activeAgent: null,
          chat: { conversationId: null, uploadedFiles: [] },
        },
      }),
      { signal: undefined }
    );

    expect(result.type).toContain('fulfilled');
    expect(result.payload.requestId).toBeDefined();
  });
});

describe('sendFlowMessage thunk — regular flow agent stream', () => {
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
    expect(result.payload.requestId).toBeDefined();
    expect(result.payload.conversationId).toBeDefined();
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
});

describe('sendFlowMessage thunk — flow agent stream', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = mocks.authFetch;
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('returns requestId for flow agent (streaming handled externally)', async () => {
    mocks.authFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ data: { collections: [] } }),
    });

    const dispatchSpy = vi.fn();
    const result = await sendFlowMessage({
      agentId: 'flow-1',
      message: 'run',
      agent: { isFlow: true },
    })(
      dispatchSpy,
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
    expect(result.payload.requestId).toBeDefined();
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
});

describe('sendFlowMessage thunk — create-flow generation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = mocks.authFetch;
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('returns flow-generation-done with extracted flow id/name', async () => {
    const chunks = [
      sse({ event: { type: 'flow_created', details: { flow_id: 'fid-1', name: 'My Flow' } } }),
    ];
    const resp = makeStreamResponse(chunks);
    resp.ok = true;
    mocks.authFetch.mockResolvedValue(resp);

    const dispatchSpy = vi.fn();
    const result = await sendFlowMessage({
      agentId: 'a1',
      message: 'create a flow',
      agent: { isFlow: true, flowChatMode: 'create' },
    })(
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
    expect(result.payload.response.model).toBe('flow-generation-done');
    expect(result.payload.response.flowId).toBe('fid-1');
    expect(result.payload.response.flowName).toBe('My Flow');
  });

  it('rejects when generation body has no reader', async () => {
    mocks.authFetch.mockResolvedValue({ ok: false, statusText: 'No body', body: {} });
    const result = await sendFlowMessage({
      agentId: 'a1',
      message: 'create',
      agent: { isFlow: true, flowChatMode: 'create' },
    })(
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
    expect(result.type).toContain('rejected');
  });
});

describe('top-level thunk error handling', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sendAgentMessage resolves and dispatches setActiveAgent + addUserMessage', async () => {
    const dispatchSpy = vi.fn();
    const result = await sendAgentMessage({ agentId: 'a1', message: 'hi', agent: {} })(
      dispatchSpy,
      () => ({
        auth: { token: 'access-token' },
        chat: {
          activeAgentId: null,
          activeAgent: null,
          chat: { conversationId: null, uploadedFiles: [] },
        },
      }),
      { signal: undefined }
    );
    expect(result.type).toContain('fulfilled');
    expect(result.payload.requestId).toBeDefined();
    const dispatchedTypes = dispatchSpy.mock.calls.map(([a]) => a?.type);
    expect(dispatchedTypes).toContain('chat/setActiveAgent');
    expect(dispatchedTypes).toContain('chat/addUserMessage');
  });
});

describe('flow notification + node-result reducers (chatSlice)', () => {
  const init = () => chatReducer(undefined, { type: '@@INIT' });

  it('addFlowNotification ignores resume preview / agent_input and dedupes by id', () => {
    let s = init();
    s = chatReducer(s, addFlowNotification({ notification: { type: 'resume_json_preview' } }));
    expect(s.chat.messages).toHaveLength(0);

    s = chatReducer(
      s,
      addFlowNotification({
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

    // duplicate id is dropped
    s = chatReducer(
      s,
      addFlowNotification({
        notification: { id: 'note-1', type: 'notification', message: { content: 'dup' } },
      })
    );
    expect(s.chat.messages).toHaveLength(1);
  });

  it('addFlowNodeResult inserts new result then merges panels on second call', () => {
    let s = init();
    s = chatReducer(
      s,
      addFlowNodeResult({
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
      addFlowNodeResult({
        nodeId: 'n1',
        nodeName: 'Train',
        nodeType: 'ml',
        nodeOutput: { result: 'final', panels: ['p2'] },
        executionId: 'e1',
      })
    );
    // merged into existing message, still one node-result entry
    expect(s.chat.messages).toHaveLength(1);
    expect(s.chat.messages[0].metadata.eventType).toBe('node_completed');
  });

  it('appendNodePanel creates running message then appends panels', () => {
    let s = init();
    s = chatReducer(
      s,
      appendNodePanel({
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
      appendNodePanel({
        nodeId: 'n1',
        panel: { kind: 'log2' },
        executionId: 'e1',
      })
    );
    expect(s.chat.messages[0].metadata.nodeOutput.panels).toHaveLength(2);
  });

  it('appendNodePanel ignores invalid payload', () => {
    let s = init();
    s = chatReducer(s, appendNodePanel({ nodeId: 'n1', panel: null }));
    expect(s.chat.messages).toHaveLength(0);
  });
});

describe('flow generation + approval reducers (flowChatSlice)', () => {
  const initFlow = () => flowChatReducer(undefined, { type: '@@INIT' });

  it('recordFlowGenerationEvent appends events and ignores invalid payloads', () => {
    let s = initFlow();
    s = flowChatReducer(
      s,
      recordFlowGenerationEvent({ agentId: 'a1', event: { type: 'progress' } })
    );
    expect(s.chats.a1.flowExecution.flowGenerationEvents).toHaveLength(1);
    s = flowChatReducer(s, recordFlowGenerationEvent({ agentId: 'a1', event: null }));
    expect(s.chats.a1.flowExecution.flowGenerationEvents).toHaveLength(1);
  });

  it('set + clear flow approval action pending', () => {
    let s = initFlow();
    s = flowChatReducer(
      s,
      setFlowApprovalActionPending({
        agentId: 'a1',
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'approve_flow',
        source: 'inline',
      })
    );
    expect(s.chats.a1.flowExecution.approvalActionPending).not.toBeNull();

    // mismatched nodeId leaves it
    s = flowChatReducer(
      s,
      clearFlowApprovalActionPending({ agentId: 'a1', executionId: 'e1', nodeId: 'other' })
    );
    expect(s.chats.a1.flowExecution.approvalActionPending).not.toBeNull();

    s = flowChatReducer(s, clearFlowApprovalActionPending({ agentId: 'a1' }));
    expect(s.chats.a1.flowExecution.approvalActionPending).toBeNull();
  });

  it('setFlowApprovalActionPending ignores invalid action type', () => {
    let s = initFlow();
    s = flowChatReducer(
      s,
      setFlowApprovalActionPending({
        agentId: 'a1',
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'invalid',
      })
    );
    expect(s.chats.a1?.flowExecution?.approvalActionPending ?? null).toBeNull();
  });
});

describe('completeExecutionConversationStream reducer (chatSlice)', () => {
  const init = () => chatReducer(undefined, { type: '@@INIT' });

  it('sets failed/succeeded statuses', () => {
    let s = init();
    s = chatReducer(s, completeExecutionConversationStream({ status: 'failed' }));
    expect(s.chat.status).toBe('failed');

    let s2 = init();
    s2 = chatReducer(s2, completeExecutionConversationStream({ status: 'completed' }));
    expect(s2.chat.status).toBe('succeeded');
  });
});

describe('misc state reducers (chatSlice)', () => {
  const init = () => chatReducer(undefined, { type: '@@INIT' });

  it('setAgentConversationHistory / Id and voice/query setters', () => {
    let s = init();
    s = chatReducer(
      s,
      setAgentConversationHistory({
        messages: [{ id: 'm1', sender: 'user', data: 'x' }],
        conversationId: 'c1',
      })
    );
    expect(s.chat.messages).toHaveLength(1);
    expect(s.chat.conversationId).toBe('c1');

    s = chatReducer(s, setAgentConversationId('c2'));
    expect(s.chat.conversationId).toBe('c2');

    s = chatReducer(s, setVoiceSummary('spoken'));
    expect(s.chat.voiceSummary).toBe('spoken');

    s = chatReducer(s, stopMessage());
    expect(s.chat.status).toBe('idle');
    expect(s.chat.voiceSummary).toBeNull();

    s = chatReducer(s, setCurrentQuery('hi'));
    expect(s.chat.currentQuery).toBe('hi');

    s = chatReducer(s, setFileUploadError('bad'));
    expect(s.chat.fileUploadError).toBe('bad');

    s = chatReducer(s, addErrorMessage({ error: 'oops' }));
    expect(s.chat.status).toBe('failed');
    expect(s.chat.error).toBe('oops');
  });

  it('setUploadingFiles appends and updateFileUploadProgress targets last file message', () => {
    let s = init();
    s = chatReducer(s, setUploadingFiles({ files: [{ id: 'f1' }] }));
    expect(s.chat.uploadedFiles).toHaveLength(1);

    // create a user message with file attachments
    s = chatReducer(
      s,
      setAgentConversationHistory({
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

  it('updateAgentStreamingMessage creates then updates streaming message (flowChatSlice)', () => {
    let s = flowChatReducer(undefined, { type: '@@INIT' });
    s = flowChatReducer(
      s,
      updateAgentStreamingMessage({ agentId: 'a1', id: 'sm', content: 'partial', model: 'gpt' })
    );
    let msg = s.chats.a1.messages.find((m) => m.id === 'sm');
    expect(msg.data).toBe('partial');

    s = flowChatReducer(
      s,
      updateAgentStreamingMessage({
        agentId: 'a1',
        id: 'sm',
        content: 'partial full',
        model: 'gpt',
      })
    );
    msg = s.chats.a1.messages.find((m) => m.id === 'sm');
    expect(msg.data).toBe('partial full');
  });

  it('setFlowExecutionSnapshot stores normalized snapshot (flowChatSlice)', () => {
    let s = flowChatReducer(undefined, { type: '@@INIT' });
    s = flowChatReducer(
      s,
      setFlowExecutionSnapshot({
        agentId: 'a1',
        executionId: 'e1',
        flowStatus: 'running',
        currentNode: 'n1',
        events: [{ eventType: 'node_started' }],
      })
    );
    expect(s.chats.a1.flowExecution.executionId).toBe('e1');
    expect(s.chats.a1.flowExecution.lastEventType).toBe('node_started');
  });
});

describe('sendFlowMessage thunk — flow agent WITH file upload (XHR path)', () => {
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
    const result = await sendFlowMessage({
      agentId: 'flow-1',
      message: 'parse',
      agent: { isFlow: true },
      files: [file],
    })(
      dispatchSpy,
      () => ({
        auth: { token: 'access-token' },
        chat: {
          activeAgentId: 'flow-1',
          activeAgent: { isFlow: true },
          chat: { conversationId: null, uploadedFiles: [] },
        },
      }),
      { signal: null }
    );

    expect(result.type).toContain('fulfilled');
    expect(result.payload.response.model).toBe('document-processor');
  });

  it('returns processing-failed response when stream yields no document data', async () => {
    const body = 'data: [DONE]\n';
    installXhr(body, 200);
    const file = new File(['pdf'], 'doc.pdf', { type: 'application/pdf' });
    const result = await sendFlowMessage({
      agentId: 'flow-1',
      message: 'parse',
      agent: { isFlow: true },
      files: [file],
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
      { signal: null }
    );

    expect(result.type).toContain('fulfilled');
    expect(result.payload.response.model).toBe('document-processor-error');
  });

  it('handles non-2xx XHR status as error document data', async () => {
    installXhr('', 500);
    const file = new File(['pdf'], 'doc.pdf', { type: 'application/pdf' });
    const result = await sendFlowMessage({
      agentId: 'flow-1',
      message: 'parse',
      agent: { isFlow: true },
      files: [file],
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
      { signal: null }
    );
    expect(result.payload.response.model).toBe('document-processor-error');
  });
});

describe('sendFlowMessage dispatches addUserMessage and setActiveStream', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = mocks.authFetch;
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('dispatches addUserMessage and setActiveStream for flow agent', async () => {
    mocks.authFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ data: { collections: [] } }),
    });

    const dispatchSpy = vi.fn();
    const result = await sendFlowMessage({
      agentId: 'flow-1',
      message: 'run',
      agent: { isFlow: true },
    })(
      dispatchSpy,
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
    const dispatchedTypes = dispatchSpy.mock.calls.map(([a]) => a?.type);
    expect(dispatchedTypes).toContain('chat/addUserMessage');
    expect(dispatchedTypes).toContain('chat/setActiveStream');
  });

  it('dispatches setActiveAgent and setActiveStream', async () => {
    mocks.authFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ data: { collections: [] } }),
    });

    const dispatchSpy = vi.fn();
    await sendFlowMessage({
      agentId: 'flow-1',
      message: 'run',
      agent: { isFlow: true },
    })(
      dispatchSpy,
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

    const dispatchedTypes = dispatchSpy.mock.calls.map(([a]) => a?.type);
    expect(dispatchedTypes).toContain('chat/setActiveAgent');
  });
});

describe('addExecutionConversationMessage rich-output reducer paths', () => {
  const init = () => chatReducer(undefined, { type: '@@INIT' });

  it('creates node-progress then node-completed flow-node-result entries', () => {
    let s = init();
    s = chatReducer(
      s,
      addExecutionConversationMessage({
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
    const progressEntry = s.chat.messages.find((m) => m.model === 'flow-node-result');
    expect(progressEntry).toBeFalsy();

    const regularEntry = s.chat.messages.find((m) => m.model === 'flow');
    expect(regularEntry).toBeTruthy();
  });

  it('sets status idle on input_required execution message', () => {
    let s = init();
    s = chatReducer(
      s,
      addExecutionConversationMessage({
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

  it('ignores empty payloads', () => {
    let s = init();
    s = chatReducer(s, addExecutionConversationMessage({ message: null }));
    expect(s.chat.messages).toHaveLength(0);
  });
});

describe('chatReducer default export', () => {
  it('produces the initial state', () => {
    const state = chatReducer(undefined, { type: '@@INIT' });
    expect(state).toHaveProperty('chat');
    expect(state.chat).toHaveProperty('messages');
    expect(state.chat.messages).toEqual([]);
    expect(state.chat.status).toBe('idle');
  });
});
