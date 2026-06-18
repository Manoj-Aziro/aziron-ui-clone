/**
 * Exercises the *payload-creator bodies* of chatSlice async thunks (the large
 * uncovered SSE/fetch/XHR orchestration code in chatSlice.js). Existing tests
 * only cover the reducer side via thunk.pending/.fulfilled/.rejected action
 * creators; here we actually invoke the thunks with mocked network primitives.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

const authFetch = vi.fn();
const getValidAccessToken = vi.fn();

vi.mock('@/lib/apiClient', () => ({
  authFetch: (...args) => authFetch(...args),
  getValidAccessToken: (...args) => getValidAccessToken(...args),
}));

// joinBackendUrl is exercised for real (pure string helper) but we keep the
// origin deterministic so URLs are predictable in assertions.
vi.mock('@/lib/backendUrl', () => ({
  joinBackendUrl: (p) => `https://api.test${p}`,
}));

import {
  sendAgentMessage,
  resumeFlowExecution,
  watchExecutionConversationStream,
  convertFilesToBase64,
  uploadAgentFiles,
  checkFilesStatus,
  buildFlowExecuteStreamUrl,
  buildGenerateFlowDynamicUrl,
  findMatchingFlowApprovalAgentId,
} from '../chatSlice';
import { fileRegistry } from '../chat/fileRegistry';

/** Build a fetch-like Response whose body streams the given SSE text chunks. */
function sseResponse(chunks, { ok = true, statusText = 'OK' } = {}) {
  const encoder = new TextEncoder();
  const queue = chunks.map((c) => encoder.encode(c));
  let i = 0;
  return {
    ok,
    statusText,
    body: {
      getReader: () => ({
        read: () =>
          i < queue.length
            ? Promise.resolve({ done: false, value: queue[i++] })
            : Promise.resolve({ done: true, value: undefined }),
      }),
    },
  };
}

/** Serialize one SSE `data:` line for a JSON payload. */
const dataLine = (obj) => `data: ${JSON.stringify(obj)}\n`;

/** Minimal thunkAPI harness that records dispatched actions. */
function makeThunkApi(stateOverride = {}) {
  const dispatched = [];
  const getState = vi.fn(() => ({ chat: { agentChats: {} }, ...stateOverride }));
  const controller = new AbortController();
  return {
    dispatched,
    getState,
    signal: controller.signal,
    controller,
    dispatch: vi.fn((action) => {
      // Record plain action objects (the slice's own reducer actions). Pass
      // through anything thunk-like so nested dispatches still resolve.
      if (action && typeof action === 'object') dispatched.push(action);
      return action;
    }),
  };
}

/**
 * Run a thunk through the real createAsyncThunk machinery and normalize the
 * resulting redux action: fulfilled → the payload, rejected-with-value →
 * { __rejected:true, payload }. A thrown (non-rejectWithValue) error is
 * re-thrown so `.rejects.toThrow` assertions still work.
 */
async function runThunk(thunk, arg, api) {
  const action = await thunk(arg)(api.dispatch, api.getState, undefined);
  if (action?.meta?.rejectedWithValue) {
    return { __rejected: true, payload: action.payload };
  }
  if (action?.error) {
    const err = new Error(action.error.message);
    err.name = action.error.name;
    throw err;
  }
  return action.payload;
}

beforeEach(() => {
  authFetch.mockReset();
  getValidAccessToken.mockReset();
  getValidAccessToken.mockResolvedValue('test-token');
  fileRegistry.clear?.();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('URL builders', () => {
  it('buildFlowExecuteStreamUrl appends version query when present', () => {
    expect(buildFlowExecuteStreamUrl('flow-1', 3)).toBe(
      'https://api.test/api/v1/flows/flow-1/execute/stream?version=3'
    );
  });
  it('buildFlowExecuteStreamUrl omits version when null/undefined', () => {
    expect(buildFlowExecuteStreamUrl('flow-1', null)).toBe(
      'https://api.test/api/v1/flows/flow-1/execute/stream'
    );
    expect(buildFlowExecuteStreamUrl('flow-1')).toBe(
      'https://api.test/api/v1/flows/flow-1/execute/stream'
    );
  });
  it('buildGenerateFlowDynamicUrl returns the generation endpoint', () => {
    expect(buildGenerateFlowDynamicUrl()).toBe(
      'https://api.test/api/v1/flows/generate-flow-dynamic'
    );
  });
});

describe('findMatchingFlowApprovalAgentId', () => {
  it('returns null when executionId or nodeId missing', () => {
    expect(findMatchingFlowApprovalAgentId({}, '', 'n')).toBeNull();
    expect(findMatchingFlowApprovalAgentId({}, 'e', '')).toBeNull();
  });
  it('finds the agent whose awaitingApproval matches execution+node', () => {
    const agentChats = {
      a1: { flowExecution: { awaitingApproval: { executionId: 'e1', nodeId: 'n1' } } },
      a2: { flowExecution: { awaitingApproval: { executionId: 'e2', nodeId: 'n2' } } },
    };
    expect(findMatchingFlowApprovalAgentId(agentChats, 'e2', 'n2')).toBe('a2');
    expect(findMatchingFlowApprovalAgentId(agentChats, 'eX', 'nX')).toBeNull();
  });
});

describe('sendAgentMessage — regular agent stream', () => {
  it('accumulates streamed content and returns the final response', async () => {
    authFetch.mockResolvedValue(
      sseResponse([
        dataLine({ event_type: 'create_conversation', conversation_id: 'conv-9' }),
        dataLine({ content: 'Hello ' }),
        dataLine({ content: 'world', id: 'm-1', model: 'gpt-x' }),
        dataLine({ event_type: 'agent_response_complete', content: '', done: true }),
      ])
    );
    const api = makeThunkApi();
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'agent-1', message: 'hi', agent: { isFlow: false } },
      api
    );
    expect(authFetch).toHaveBeenCalledWith(
      'https://api.test/api/v1/agents/agent-1/stream',
      expect.objectContaining({ method: 'POST' })
    );
    expect(res.agentId).toBe('agent-1');
    expect(res.conversationId).toBe('conv-9');
    expect(res.response.content).toContain('Hello');
    expect(res.response.content).toContain('world');
    expect(res.response.model).toBe('gpt-x');
  });

  it('dispatches thinking/tool events instead of appending them to text', async () => {
    authFetch.mockResolvedValue(
      sseResponse([
        dataLine({ event_type: 'thinking', content: 'thinking...' }),
        dataLine({ event_type: 'tool_start', content: 'tool' }),
        dataLine({ content: 'answer', done: true }),
      ])
    );
    const api = makeThunkApi();
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'a', message: 'q', agent: { isFlow: false } },
      api
    );
    const types = api.dispatched.map((a) => a.type);
    expect(types.some((t) => t.includes('addAgentStreamEvent'))).toBe(true);
    expect(res.response.content).toContain('answer');
    expect(res.response.content).not.toContain('thinking');
  });

  it('captures voice summary events via setVoiceSummary', async () => {
    authFetch.mockResolvedValue(
      sseResponse([
        dataLine({ event_type: 'voice_summary', content: 'spoken summary' }),
        dataLine({ content: 'full text', done: true }),
      ])
    );
    const api = makeThunkApi();
    await runThunk(
      sendAgentMessage,
      { agentId: 'a', message: 'q', agent: { isFlow: false }, voiceMode: true },
      api
    );
    expect(api.dispatched.some((a) => a.type.includes('setVoiceSummary'))).toBe(true);
  });

  it('returns the empty-response fallback when no content was streamed', async () => {
    authFetch.mockResolvedValue(sseResponse([dataLine({ event_type: 'noop' })]));
    const api = makeThunkApi();
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'a', message: 'q', agent: { isFlow: false } },
      api
    );
    expect(res.response.content).toContain('did not return any content');
  });

  it('rejects with a friendly error when authFetch returns non-ok', async () => {
    authFetch.mockResolvedValue(sseResponse([], { ok: false, statusText: 'Boom' }));
    const api = makeThunkApi();
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'a', message: 'q', agent: { isFlow: false } },
      api
    );
    expect(res.__rejected).toBe(true);
    expect(res.payload.agentId).toBe('a');
    expect(String(res.payload.error)).toContain('Boom');
  });

  it('uses the conversation-scoped endpoint when a conversationId already exists', async () => {
    authFetch.mockResolvedValue(sseResponse([dataLine({ content: 'x', done: true })]));
    const api = makeThunkApi({
      chat: { agentChats: { a: { conversationId: 'prev-conv' } } },
    });
    await runThunk(sendAgentMessage, { agentId: 'a', message: 'q', agent: {} }, api);
    expect(authFetch).toHaveBeenCalledWith(
      'https://api.test/api/v1/agents/a/stream/prev-conv',
      expect.any(Object)
    );
  });
});

describe('sendAgentMessage — flow agent (no files)', () => {
  it('processes node events and returns completion content', async () => {
    authFetch.mockResolvedValue(
      sseResponse([
        dataLine({ type: 'event', event: { type: 'node_started', node_id: 'n1' } }),
        dataLine({
          type: 'event',
          event: {
            type: 'node_completed',
            node_id: 'n1',
            node_output: { output: { result: 'ok' } },
          },
        }),
        dataLine({ type: 'complete', status: 'completed' }),
      ])
    );
    const api = makeThunkApi();
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'flow-1', message: 'go', agent: { isFlow: true } },
      api
    );
    expect(res.response.model).toBe('flow');
    expect(res.response.content).toContain('completed');
    expect(api.dispatched.some((a) => a.type.includes('addFlowNodeResult'))).toBe(true);
  });

  it('returns an awaitingApproval response when the flow pauses for input', async () => {
    authFetch.mockResolvedValue(
      sseResponse([
        dataLine({
          type: 'event',
          execution_id: 'exec-1',
          event: {
            type: 'input_required',
            node_id: 'n2',
            input_request: { prompt: 'Approve?', input_type: 'text' },
          },
        }),
      ])
    );
    const api = makeThunkApi();
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'flow-1', message: 'go', agent: { isFlow: true } },
      api
    );
    expect(res.response.model).toBe('flow-pending');
    expect(res.response.awaitingApproval).toMatchObject({ nodeId: 'n2' });
    expect(api.dispatched.some((a) => a.type.includes('addAgentMessage'))).toBe(true);
  });

  it('throws (rejects) when the flow endpoint is not ok', async () => {
    authFetch.mockResolvedValue(sseResponse([], { ok: false, statusText: 'Nope' }));
    const api = makeThunkApi();
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'flow-1', message: 'go', agent: { isFlow: true } },
      api
    );
    expect(res.__rejected).toBe(true);
    expect(String(res.payload.error)).toContain('Nope');
  });
});

describe('sendAgentMessage — create-flow agent', () => {
  it('streams generation events and returns the created flow id/name', async () => {
    authFetch.mockResolvedValue(
      sseResponse([dataLine({ event: { type: 'progress' }, flow_id: 'new-flow', name: 'My Flow' })])
    );
    const api = makeThunkApi();
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'a', message: 'build', agent: { isFlow: true, flowChatMode: 'create' } },
      api
    );
    expect(res.response.model).toBe('flow-generation-done');
    expect(res.response.flowId).toBe('new-flow');
    expect(res.response.flowName).toBe('My Flow');
  });

  it('rejects with a flow-generation error when one is emitted', async () => {
    authFetch.mockResolvedValue(
      sseResponse([
        dataLine({ event: { type: 'error', error: { code: 'PROMPT_INJECTION_DETECTED' } } }),
      ])
    );
    const api = makeThunkApi();
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'a', message: 'x', agent: { isFlow: true, flowChatMode: 'create' } },
      api
    );
    expect(res.__rejected).toBe(true);
    expect(res.payload.isFlowGenerationError).toBe(true);
    expect(res.payload.code).toBe('PROMPT_INJECTION_DETECTED');
  });

  it('rejects when the generation response cannot be read', async () => {
    authFetch.mockResolvedValue({ ok: false, statusText: 'No reader', body: {} });
    const api = makeThunkApi();
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'a', message: 'x', agent: { isFlow: true, flowChatMode: 'create' } },
      api
    );
    expect(res.__rejected).toBe(true);
    expect(String(res.payload.error)).toContain('Flow generation failed');
  });
});

describe('resumeFlowExecution', () => {
  it('POSTs the input and resolves awaitingApproval on the next input gate', async () => {
    authFetch.mockResolvedValue(
      sseResponse([
        dataLine({
          type: 'event',
          execution_id: 'exec-1',
          event: {
            type: 'input_required',
            node_id: 'n3',
            input_request: { prompt: 'Next?', input_type: 'text' },
          },
        }),
        'data: [DONE]\n',
      ])
    );
    const api = makeThunkApi();
    const res = await runThunk(
      resumeFlowExecution,
      { agentId: 'a', executionId: 'exec-1', nodeId: 'n2', inputValue: 'yes' },
      api
    );
    expect(authFetch).toHaveBeenCalledWith(
      'https://api.test/api/v1/executions/exec-1/resume/n2/stream',
      expect.objectContaining({ method: 'POST' })
    );
    expect(res.awaitingApproval).toMatchObject({ nodeId: 'n3' });
    expect(api.dispatched.some((a) => a.type.includes('addAgentMessage'))).toBe(true);
  });

  it('records notifications with high priority during resume', async () => {
    authFetch.mockResolvedValue(
      sseResponse([
        dataLine({
          type: 'notification',
          event: { priority: 'high', node_id: 'n1' },
          message: { content: 'hi' },
        }),
        'data: [DONE]\n',
      ])
    );
    const api = makeThunkApi();
    const res = await runThunk(
      resumeFlowExecution,
      { agentId: 'a', executionId: 'e', nodeId: 'n', inputValue: 'v' },
      api
    );
    expect(api.dispatched.some((a) => a.type.includes('addFlowNotification'))).toBe(true);
    expect(res.awaitingApproval).toBeNull();
  });

  it('throws when the resume endpoint is not ok', async () => {
    authFetch.mockResolvedValue(sseResponse([], { ok: false, statusText: 'fail' }));
    const api = makeThunkApi();
    await expect(
      runThunk(resumeFlowExecution, { agentId: 'a', executionId: 'e', nodeId: 'n' }, api)
    ).rejects.toThrow(/Failed to resume execution/);
  });
});

describe('watchExecutionConversationStream', () => {
  it('rejects when agentId or executionId is missing', async () => {
    const api = makeThunkApi();
    const res = await runThunk(
      watchExecutionConversationStream,
      { agentId: '', executionId: '' },
      api
    );
    expect(res.__rejected).toBe(true);
    expect(String(res.payload.error)).toContain('requires agentId and executionId');
  });

  it('dispatches message + done events from the SSE stream', async () => {
    authFetch.mockResolvedValue(
      sseResponse([
        'event: message\n',
        dataLine({ event_type: 'agent_output', message: 'hi', node_id: 'n1' }),
        '\n',
        'event: done\n',
        dataLine({ status: 'completed' }),
      ])
    );
    const api = makeThunkApi();
    const res = await runThunk(
      watchExecutionConversationStream,
      { agentId: 'a', executionId: 'exec-1' },
      api
    );
    expect(res).toMatchObject({ agentId: 'a', executionId: 'exec-1', reused: false });
    const types = api.dispatched.map((a) => a.type);
    expect(types.some((t) => t.includes('addExecutionConversationMessage'))).toBe(true);
    expect(types.some((t) => t.includes('completeExecutionConversationStream'))).toBe(true);
  });

  it('routes notification message events to addFlowNotification', async () => {
    authFetch.mockResolvedValue(
      sseResponse([
        'event: message\n',
        dataLine({ event_type: 'notification', message: 'note', id: 'x', node_id: 'n' }),
      ])
    );
    const api = makeThunkApi();
    await runThunk(watchExecutionConversationStream, { agentId: 'a', executionId: 'e' }, api);
    expect(api.dispatched.some((a) => a.type.includes('addFlowNotification'))).toBe(true);
  });

  it('rejects and marks the stream failed when authFetch errors', async () => {
    authFetch.mockRejectedValue(new Error('network down'));
    const api = makeThunkApi();
    const res = await runThunk(
      watchExecutionConversationStream,
      { agentId: 'a', executionId: 'e' },
      api
    );
    expect(res.__rejected).toBe(true);
    expect(api.dispatched.some((a) => a.type.includes('completeExecutionConversationStream'))).toBe(
      true
    );
  });
});

describe('convertFilesToBase64', () => {
  it('returns empty list when the agent has no state', async () => {
    const api = makeThunkApi();
    const res = await runThunk(
      convertFilesToBase64,
      { agentId: 'missing', fileMetadataIds: ['m1'] },
      api
    );
    expect(res).toEqual({ agentId: 'missing', convertedFiles: [] });
  });

  it('flags files that are not in the registry', async () => {
    const api = makeThunkApi({
      chat: {
        agentChats: {
          a: { uploadedFiles: [{ fileMetadataId: 'm1', fileRefId: 'ref-1', name: 'f.txt' }] },
        },
      },
    });
    const res = await runThunk(
      convertFilesToBase64,
      { agentId: 'a', fileMetadataIds: ['m1'] },
      api
    );
    expect(res.convertedFiles[0].error).toBe('File not found in registry');
  });
});

describe('uploadAgentFiles / checkFilesStatus', () => {
  it('uploadAgentFiles rejects when the agent has no state', async () => {
    const api = makeThunkApi();
    const res = await runThunk(uploadAgentFiles, { agentId: 'nope', files: [] }, api);
    expect(res.__rejected).toBe(true);
    expect(res.payload.error).toBe('Agent not found');
  });

  it('checkFilesStatus rejects with a friendly error when the service throws', async () => {
    vi.doMock('@/services/fileUploadService', () => ({
      checkMultipleFileStatus: vi.fn().mockRejectedValue(new Error('status boom')),
    }));
    const api = makeThunkApi();
    const res = await runThunk(checkFilesStatus, { agentId: 'a', fileMetadataIds: ['m1'] }, api);
    expect(res.__rejected).toBe(true);
    expect(String(res.payload.error)).toContain('boom');
  });
});
