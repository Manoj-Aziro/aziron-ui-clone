import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  convertVaultMentions: vi.fn((x) => x),
  extractErrorMessage: vi.fn(() => 'flow-error'),
  isAbortError: vi.fn(() => false),
  buildVoiceModeRequestMessage: vi.fn((x) => `voice:${x}`),
  buildFlowExecuteStreamUrl: vi.fn(() => '/flow/execute'),
  buildGenerateFlowDynamicUrl: vi.fn(() => '/flow/generate'),
  getFlowGenerationErrorDetails: vi.fn(() => null),
  buildAwaitingApprovalState: vi.fn(() => ({ awaiting: true })),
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
}));
vi.mock('../slices/flowChatSlice', () => ({
  addAgentMessage: vi.fn((payload) => ({ type: 'addAgentMessage', payload })),
  addFlowNotification: vi.fn((payload) => ({ type: 'addFlowNotification', payload })),
  addFlowNodeResult: vi.fn((payload) => ({ type: 'addFlowNodeResult', payload })),
  appendNodePanel: vi.fn((payload) => ({ type: 'appendNodePanel', payload })),
  recordFlowExecutionEvent: vi.fn((payload) => ({ type: 'recordFlowExecutionEvent', payload })),
  recordFlowGenerationEvent: vi.fn((payload) => ({ type: 'recordFlowGenerationEvent', payload })),
  setVoiceSummary: vi.fn((payload) => ({ type: 'setVoiceSummary', payload })),
}));
vi.mock('@/utils', () => ({ sanitizeFileName: (x) => x }));
vi.mock('../slices/chat/preview-utils', () => ({
  buildDocumentPreviewPayload: vi.fn((x) => x),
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
});
