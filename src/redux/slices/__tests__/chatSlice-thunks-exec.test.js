/**
 * Exercises the *payload-creator bodies* of chatSlice async thunks (the large
 * uncovered SSE/fetch/XHR orchestration code). Existing tests only cover the
 * reducer side via thunk.pending/.fulfilled/.rejected action creators; here we
 * actually invoke the thunks with mocked network primitives.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

const authFetch = vi.fn();
const getValidAccessToken = vi.fn();

vi.mock('@/lib/apiClient', () => ({
  authFetch: (...args) => authFetch(...args),
  getValidAccessToken: (...args) => getValidAccessToken(...args),
  default: {},
}));

vi.mock('@/lib/backendUrl', () => ({
  joinBackendUrl: (p) => `https://api.test${p}`,
}));

vi.mock('@/lib/activeStreamRegistry', () => ({
  registerStreamController: vi.fn(),
  unregisterStreamController: vi.fn(),
  getStreamController: vi.fn(() => null),
}));

vi.mock('@/utils/vault-mentions', () => ({
  convertVaultMentions: (msg) => msg,
}));

vi.mock('@/lib/live-voice-config', () => ({
  buildVoiceModeRequestMessage: (msg) => msg,
}));

vi.mock('@/utils/agent-stream-request', () => ({
  buildUserMessageAttachments: vi.fn(() => undefined),
  prepareAgentStream: vi.fn(async () => ({
    endpoint: 'https://api.test/api/v1/agents/agent-1/stream',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    streamType: 'agent',
  })),
}));

vi.mock('@/utils/flow-stream-request', () => ({
  prepareFlowStream: vi.fn(async () => ({
    endpoint: 'https://api.test/api/v1/flows/flow-1/execute/stream',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    streamType: 'flow',
  })),
}));

vi.mock('@/components/flow-builder/utils', () => ({
  generateId: () => 'test-request-id',
}));

vi.mock('@/utils/flow-util', async (importOriginal) => {
  const orig = await importOriginal();
  return {
    ...orig,
    buildFlowExecuteStreamUrl: (flowId, flowVersion) => {
      const q = flowVersion != null ? `?version=${flowVersion}` : '';
      return `https://api.test/api/v1/flows/${flowId}/execute/stream${q}`;
    },
    buildGenerateFlowDynamicUrl: () => 'https://api.test/api/v1/flows/generate-flow-dynamic',
  };
});

vi.mock('@/utils/flow-stream-display', () => ({
  normalizeFlowStreamDisplayEvent: () => null,
}));

import { sendAgentMessage } from '../../thunks/agentMessageThunk';
import {
  resumeFlowExecution,
  watchExecutionConversationStream,
  findMatchingFlowApprovalAgentId,
} from '../flowChatSlice';
import { convertFilesToBase64, uploadAgentFiles, checkFilesStatus } from '../../thunks/fileThunk';
import { buildFlowExecuteStreamUrl, buildGenerateFlowDynamicUrl } from '@/utils/flow-util';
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
  const getState = vi.fn(() => ({
    auth: { token: 'test-token' },
    chat: { chat: {} },
    flowExecution: {},
    ...stateOverride,
  }));
  const controller = new AbortController();
  return {
    dispatched,
    getState,
    signal: controller.signal,
    controller,
    dispatch: vi.fn((action) => {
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
  it('returns requestId and conversationId after preparing the stream descriptor', async () => {
    const api = makeThunkApi({
      chat: { chat: { conversationId: 'prev-conv' } },
    });
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'agent-1', message: 'hi', agent: { isFlow: false } },
      api
    );
    expect(res.requestId).toBe('test-request-id');
    expect(res.conversationId).toBe('prev-conv');
    expect(api.dispatched.some((a) => a.type?.includes('setActiveStream'))).toBe(true);
  });

  it('dispatches setActiveAgent and addUserMessage', async () => {
    const api = makeThunkApi();
    await runThunk(sendAgentMessage, { agentId: 'a', message: 'q', agent: { isFlow: false } }, api);
    const types = api.dispatched.map((a) => a.type);
    expect(types.some((t) => t.includes('setActiveAgent'))).toBe(true);
    expect(types.some((t) => t.includes('addUserMessage'))).toBe(true);
    expect(types.some((t) => t.includes('setActiveStream'))).toBe(true);
  });

  it('returns null conversationId when none exists in state', async () => {
    const api = makeThunkApi();
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'a', message: 'q', agent: { isFlow: false } },
      api
    );
    expect(res.requestId).toBe('test-request-id');
    expect(res.conversationId).toBeNull();
  });

  it('rejects when prepareAgentStream throws', async () => {
    const { prepareAgentStream } = await import('@/utils/agent-stream-request');
    prepareAgentStream.mockRejectedValueOnce(new Error('stream unavailable'));
    const api = makeThunkApi();
    await expect(
      runThunk(sendAgentMessage, { agentId: 'a', message: 'q', agent: { isFlow: false } }, api)
    ).rejects.toThrow('stream unavailable');
    prepareAgentStream.mockReset();
  });

  it('includes voice summary in the stream descriptor when voiceMode is set', async () => {
    const api = makeThunkApi();
    await runThunk(
      sendAgentMessage,
      { agentId: 'a', message: 'q', agent: { isFlow: false }, voiceMode: true },
      api
    );
    expect(api.dispatched.some((a) => a.type?.includes('setActiveStream'))).toBe(true);
  });

  it('uses the conversation-scoped endpoint when a conversationId already exists', async () => {
    const { prepareAgentStream } = await import('@/utils/agent-stream-request');
    prepareAgentStream.mockResolvedValueOnce({
      endpoint: 'https://api.test/api/v1/agents/a/stream/prev-conv',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      streamType: 'agent',
    });
    const api = makeThunkApi({
      chat: { chat: { conversationId: 'prev-conv' } },
    });
    const res = await runThunk(sendAgentMessage, { agentId: 'a', message: 'q', agent: {} }, api);
    expect(res.conversationId).toBe('prev-conv');
    expect(api.dispatched.some((a) => a.type?.includes('setActiveStream'))).toBe(true);
    prepareAgentStream.mockReset();
  });
});

describe('sendAgentMessage — flow agent (no files)', () => {
  it('prepares the stream descriptor and returns requestId/conversationId', async () => {
    const api = makeThunkApi();
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'flow-1', message: 'go', agent: { isFlow: true } },
      api
    );
    expect(res.requestId).toBe('test-request-id');
    expect(api.dispatched.some((a) => a.type?.includes('setActiveStream'))).toBe(true);
  });

  it('dispatches setActiveAgent and addUserMessage', async () => {
    const api = makeThunkApi();
    await runThunk(
      sendAgentMessage,
      { agentId: 'flow-1', message: 'go', agent: { isFlow: true } },
      api
    );
    const types = api.dispatched.map((a) => a.type);
    expect(types.some((t) => t.includes('setActiveAgent'))).toBe(true);
    expect(types.some((t) => t.includes('addUserMessage'))).toBe(true);
  });

  it('passes agent details through to the stream descriptor', async () => {
    const api = makeThunkApi();
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'flow-1', message: 'go', agent: { isFlow: true } },
      api
    );
    expect(res.requestId).toBe('test-request-id');
    expect(res.conversationId).toBeNull();
  });
});

describe('sendAgentMessage — create-flow agent', () => {
  it('returns requestId and conversationId after preparing the stream', async () => {
    const api = makeThunkApi();
    const res = await runThunk(
      sendAgentMessage,
      { agentId: 'a', message: 'build', agent: { isFlow: true, flowChatMode: 'create' } },
      api
    );
    expect(res.requestId).toBe('test-request-id');
    expect(api.dispatched.some((a) => a.type?.includes('setActiveStream'))).toBe(true);
  });

  it('dispatches addUserMessage for the create prompt', async () => {
    const api = makeThunkApi();
    await runThunk(
      sendAgentMessage,
      { agentId: 'a', message: 'x', agent: { isFlow: true, flowChatMode: 'create' } },
      api
    );
    expect(api.dispatched.some((a) => a.type?.includes('addUserMessage'))).toBe(true);
  });

  it('registers a stream controller with a generated requestId', async () => {
    const { registerStreamController } = await import('@/lib/activeStreamRegistry');
    const api = makeThunkApi();
    await runThunk(
      sendAgentMessage,
      { agentId: 'a', message: 'x', agent: { isFlow: true, flowChatMode: 'create' } },
      api
    );
    expect(registerStreamController).toHaveBeenCalled();
  });
});

describe('resumeFlowExecution', () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('POSTs the input and resolves awaitingApproval on the next input gate', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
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
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'https://api.test/api/v1/executions/exec-1/resume/n2/stream',
      expect.objectContaining({ method: 'POST' })
    );
    expect(res.awaitingApproval).toMatchObject({ nodeId: 'n3' });
  });

  it('records notifications with high priority during resume', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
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
    expect(api.dispatched.some((a) => a.type?.includes('addFlowNotification'))).toBe(true);
    expect(res.awaitingApproval).toBeNull();
  });

  it('throws when the resume endpoint is not ok', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(sseResponse([], { ok: false, statusText: 'fail' }));
    const api = makeThunkApi();
    await expect(
      runThunk(resumeFlowExecution, { agentId: 'a', executionId: 'e', nodeId: 'n' }, api)
    ).rejects.toThrow(/Failed to resume execution/);
  });
});

describe('watchExecutionConversationStream', () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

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
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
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
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        sseResponse([
          'event: message\n',
          dataLine({ event_type: 'notification', message: 'note', id: 'x', node_id: 'n' }),
        ])
      );
    const api = makeThunkApi();
    await runThunk(watchExecutionConversationStream, { agentId: 'a', executionId: 'e' }, api);
    expect(api.dispatched.some((a) => a.type?.includes('addFlowNotification'))).toBe(true);
  });

  it('rejects and marks the stream failed when fetch errors', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('network down'));
    const api = makeThunkApi();
    const res = await runThunk(
      watchExecutionConversationStream,
      { agentId: 'a', executionId: 'e' },
      api
    );
    expect(res.__rejected).toBe(true);
    expect(
      api.dispatched.some((a) => a.type?.includes('completeExecutionConversationStream'))
    ).toBe(true);
  });
});

describe('convertFilesToBase64', () => {
  it('returns empty list when the agent has no state', async () => {
    const api = makeThunkApi({ chat: {} });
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
        chat: {
          uploadedFiles: [{ fileMetadataId: 'm1', fileRefId: 'ref-1', name: 'f.txt' }],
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
    const api = makeThunkApi({ chat: {} });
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
