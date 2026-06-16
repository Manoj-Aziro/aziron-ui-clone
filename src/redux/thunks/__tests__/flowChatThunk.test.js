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
  resolveFlowEventType: vi.fn((event = {}) => {
    const payload = event?.event && typeof event.event === 'object' ? event.event : {};
    return String(
      payload.event_type || payload.type || event.event_type || event.type || ''
    ).trim();
  }),
  buildAwaitingApprovalState: vi.fn(() => ({ awaiting: true })),
  recordFlowExecutionEvent: vi.fn((payload) => ({ type: 'recordFlowExecutionEvent', payload })),
  upsertFlowProgressEvent: vi.fn((payload) => ({
    type: 'flowChat/upsertFlowProgressEvent',
    payload,
  })),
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
vi.mock('../slices/flowChatSlice', () => ({
  addAgentMessage: vi.fn((payload) => ({ type: 'addAgentMessage', payload })),
  addFlowNotification: vi.fn((payload) => ({ type: 'addFlowNotification', payload })),
  addFlowNodeResult: vi.fn((payload) => ({ type: 'addFlowNodeResult', payload })),
  appendNodePanel: vi.fn((payload) => ({ type: 'appendNodePanel', payload })),
  recordFlowExecutionEvent: (...args) => mocks.recordFlowExecutionEvent(...args),
  recordFlowGenerationEvent: vi.fn((payload) => ({ type: 'recordFlowGenerationEvent', payload })),
  setVoiceSummary: vi.fn((payload) => ({ type: 'setVoiceSummary', payload })),
  upsertFlowProgressEvent: (...args) => mocks.upsertFlowProgressEvent(...args),
}));
vi.mock('@/utils', () => ({ sanitizeFileName: (x) => x }));
vi.mock('../slices/chat/preview-utils', () => ({
  buildDocumentPreviewPayload: vi.fn((x) => x),
  normalizePreviewContent: vi.fn((content) => ({ documentData: null, cleanedContent: content })),
}));
vi.mock('@/components/flow-builder/utils', () => ({ generateId: () => 'gid-flow' }));

import { sendFlowMessage } from '../flowChatThunk';

describe('flowChatThunk', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns rejected payload when non-abort error is thrown', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('broken'));

    const action = await sendFlowMessage({ agentId: 'f1', message: 'go', agent: {} })(
      vi.fn(),
      () => ({ auth: { token: 'tok' }, flowChat: { chats: { f1: {} } } }),
      undefined
    );

    expect(action.type).toBe('flowChat/sendFlowMessage/rejected');
    expect(action.payload).toEqual({ agentId: 'f1', error: 'flow-error' });
  });

  it('returns aborted reject payload with null error', async () => {
    mocks.isAbortError.mockReturnValue(true);
    global.fetch = vi.fn().mockRejectedValue(new Error('aborted'));

    const action = await sendFlowMessage({ agentId: 'f2', message: 'go', agent: {} })(
      vi.fn(),
      () => ({ auth: { token: 'tok' }, flowChat: { chats: { f2: {} } } }),
      undefined
    );

    expect(action.type).toBe('flowChat/sendFlowMessage/rejected');
    expect(action.payload).toEqual({ agentId: 'f2', error: null });
  });

  it('create mode rejects when response body is unreadable', async () => {
    global.fetch = vi.fn().mockResolvedValue({ statusText: 'Bad request', body: null });

    const action = await sendFlowMessage({
      agentId: 'f3',
      message: 'build flow',
      agent: { flowChatMode: 'create' },
    })(vi.fn(), () => ({ auth: { token: 'tok' }, flowChat: { chats: { f3: {} } } }), undefined);

    expect(action.type).toBe('flowChat/sendFlowMessage/rejected');
    expect(action.payload).toEqual({
      agentId: 'f3',
      error: 'Flow generation failed: Bad request',
    });
  });

  it('sends submitted flow variable values while preserving user prompt and node', async () => {
    const read = vi.fn().mockResolvedValueOnce({ done: true });
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: {
        getReader: () => ({ read }),
      },
    });

    const action = await sendFlowMessage({
      agentId: 'f4',
      message: 'run now',
      agent: { isFlow: true },
      selectedNode: { data: { label: 'Fetch Employees' } },
      flowVariables: [
        { name: 'mail_subject', default_value: 'Old subject', value: 'Happy birthday' },
        { name: 'celebration_card_enabled', value: true },
        { name: 'user_prompt', default_value: 'reserved value' },
      ],
    })(vi.fn(), () => ({ auth: { token: 'tok' }, flowChat: { chats: { f4: {} } } }), undefined);

    expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.variables).toEqual({
      mail_subject: 'Happy birthday',
      celebration_card_enabled: true,
      user_prompt: 'run now',
      node: { label: 'Fetch Employees' },
    });
  });

  it('passes web search and vector overrides into flow execution variables', async () => {
    const read = vi.fn().mockResolvedValueOnce({ done: true });
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: {
        getReader: () => ({ read }),
      },
    });

    const action = await sendFlowMessage({
      agentId: 'f4b',
      message: 'run with knowledge',
      agent: { isFlow: true },
      webSearchEnabled: true,
      databaseIds: ['db-1', 'db-2'],
      vectordbCollections: ['col-1'],
    })(vi.fn(), () => ({ auth: { token: 'tok' }, flowChat: { chats: { f4b: {} } } }), undefined);

    expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.variables).toMatchObject({
      user_prompt: 'run with knowledge',
      web_search_enabled: true,
      database_ids: ['db-1', 'db-2'],
      vectordb_collections: ['col-1'],
    });
  });

  it('hydrates flow vectordb_collections from selected database ids when UI sends none', async () => {
    const read = vi.fn().mockResolvedValueOnce({ done: true });
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            collections: [{ id: 'col-a' }, { id: 'col-b' }],
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        body: {
          getReader: () => ({ read }),
        },
      });

    const action = await sendFlowMessage({
      agentId: 'f4c',
      message: 'run with db only',
      agent: { isFlow: true },
      databaseIds: ['db-1'],
      vectordbCollections: [],
    })(vi.fn(), () => ({ auth: { token: 'tok' }, flowChat: { chats: { f4c: {} } } }), undefined);

    expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
    expect(global.fetch.mock.calls[0][0]).toContain('/api/v1/vectordb/db-1/collections');

    const body = JSON.parse(global.fetch.mock.calls[1][1].body);
    expect(body.variables).toMatchObject({
      user_prompt: 'run with db only',
      database_ids: ['db-1'],
      vectordb_collections: ['col-a', 'col-b'],
    });
  });

  it('renders top-level agent_response_complete content from flow streams', async () => {
    const encoded = new TextEncoder().encode(
      [
        'data: {"id":"resp-1","content":"Odoo authentication failed.\\n\\n<FINAL_RESPONSE>STOP_TOOL_CALLS</FINAL_RESPONSE>","model":"claude-sonnet","usage":{"total_tokens":10},"conversation_id":"conv-flow","event_type":"agent_response_complete","done":true}',
        'data: {"content":"Stream completed successfully","conversation_id":"conv-flow","event_type":"stream_complete","done":true}',
        '',
      ].join('\n')
    );
    const read = vi.fn().mockResolvedValueOnce({ done: false, value: encoded });
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: {
        getReader: () => ({ read }),
      },
    });

    const action = await sendFlowMessage({
      agentId: 'f5',
      message: 'Show AP aging',
      agent: { isFlow: true },
    })(vi.fn(), () => ({ auth: { token: 'tok' }, flowChat: { chats: { f5: {} } } }), undefined);

    expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
    expect(action.payload).toEqual({
      agentId: 'f5',
      response: {
        id: 'resp-1',
        content: 'Odoo authentication failed.',
        model: 'claude-sonnet',
        usage: { total_tokens: 10 },
      },
      conversationId: 'conv-flow',
    });
  });

  it('dispatches normalized flow progress events from execute streams', async () => {
    const encoded = new TextEncoder().encode(
      [
        'data: {"event":{"event_type":"node_started","node_id":"parse_user_input","node_name":"Parse User Input","node_type":"agent_call","node_input":{"node_config":{"message":"Parse alert"}}},"event_id":"evt-node-start","execution_id":"exec-1","flow_id":"flow-1","status":{"flow_status":"running","progress":{"completed_nodes":0,"total_nodes":2,"percentage":0}},"timestamp":"2026-06-03T09:53:38Z","type":"event"}',
        'data: {"event":{"event_type":"flow_completed","priority":"info"},"event_id":"evt-flow-done","execution_id":"exec-1","flow_id":"flow-1","status":{"flow_status":"completed","progress":{"completed_nodes":2,"total_nodes":2,"percentage":100}},"timestamp":"2026-06-03T09:53:40Z","type":"event"}',
        '',
      ].join('\n')
    );
    const read = vi.fn().mockResolvedValueOnce({ done: false, value: encoded });
    const dispatch = vi.fn();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: {
        getReader: () => ({ read, cancel: vi.fn() }),
      },
    });

    const action = await sendFlowMessage({
      agentId: 'f6',
      message: 'run flow',
      agent: { isFlow: true },
    })(dispatch, () => ({ auth: { token: 'tok' }, flowChat: { chats: { f6: {} } } }), undefined);

    expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
    expect(action.payload.response.content).toBe('Flow execution completed');
    expect(action.payload.response.metadata).toMatchObject({ flowStatus: 'completed' });
    const progressActions = dispatch.mock.calls
      .map(([dispatched]) => dispatched)
      .filter((dispatched) => dispatched.type === 'flowChat/upsertFlowProgressEvent');
    expect(progressActions).toHaveLength(2);
    expect(progressActions[0].payload).toMatchObject({
      agentId: 'f6',
      executionId: 'exec-1',
      displayEvent: {
        id: 'evt-node-start',
        eventType: 'node_started',
        title: 'Started: Parse User Input (Agent Call)',
        nodeType: 'agent_call',
      },
    });
    expect(progressActions[1].payload).toMatchObject({
      flowStatus: 'completed',
      displayEvent: { eventType: 'flow_completed', status: 'completed' },
    });
  });

  it('captures human approval from event_type based input_required streams', async () => {
    const awaitingApproval = {
      executionId: 'exec-approval',
      nodeId: 'approve_scaling',
      nodeType: 'human_approval',
      nodeName: 'Approve Scaling',
      inputRequest: {
        prompt: 'Approve scaling?',
        input_type: 'choice',
        options: ['approve', 'reject'],
      },
    };
    mocks.buildAwaitingApprovalState.mockReturnValueOnce(awaitingApproval);
    const encoded = new TextEncoder().encode(
      [
        'data: {"event":{"event_type":"input_required","node_id":"approve_scaling","node_name":"Approve Scaling","node_type":"human_approval","input_request":{"prompt":"Approve scaling?","input_type":"choice","options":["approve","reject"]}},"event_id":"evt-approval","execution_id":"exec-approval","flow_id":"flow-approval","status":{"flow_status":"pending"},"timestamp":"2026-06-03T09:53:39Z","type":"event"}',
        '',
      ].join('\n')
    );
    const read = vi
      .fn()
      .mockResolvedValueOnce({ done: false, value: encoded })
      .mockResolvedValueOnce({ done: true });
    const dispatch = vi.fn();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: {
        getReader: () => ({ read, cancel: vi.fn() }),
      },
    });

    const action = await sendFlowMessage({
      agentId: 'f7',
      message: 'run flow',
      agent: { isFlow: true },
    })(dispatch, () => ({ auth: { token: 'tok' }, flowChat: { chats: { f7: {} } } }), undefined);

    expect(action.type).toBe('flowChat/sendFlowMessage/fulfilled');
    expect(action.payload.response).toMatchObject({
      content: null,
      awaitingApproval,
      model: 'flow-pending',
    });
    expect(mocks.buildAwaitingApprovalState).toHaveBeenCalledWith(
      expect.objectContaining({
        parsedEvent: expect.objectContaining({
          event_type: 'input_required',
          node_type: 'human_approval',
        }),
        executionId: 'exec-approval',
        fallbackNodeId: 'approve_scaling',
        inputRequest: expect.objectContaining({ prompt: 'Approve scaling?' }),
      })
    );
  });
});
