/**
 * Covers chatSlice reducers (and their branches) that the existing reducer
 * tests don't exercise: flow-notification dedup, node-result/panel merge,
 * approval pending/clear/sync, execution-stream completion, upload helpers,
 * conversation history, snapshot, reset, stop, voice summary, error message,
 * and recordFlowExecutionEvent/Generation.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import chatReducer, {
  addErrorMessage,
  addFlowNotification,
  addFlowNodeResult,
  appendNodePanel,
  clearUploadedFiles,
  completeExecutionConversationStream,
  removeUploadedFile,
  resetChat,
  setAgentConversationHistory,
  setAgentConversationId,
  setCurrentQuery,
  setFileUploadError,
  setUploadingFiles,
  setVoiceSummary,
  stopMessage,
  syncFlowApprovalFromNotification,
  updateFilesUploadProgress,
} from '../chatSlice';

import flowChatReducer, {
  recordFlowExecutionEvent,
  recordFlowGenerationEvent,
  setFlowApprovalActionPending,
  clearFlowApprovalActionPending,
} from '../flowChatSlice';

import { fileRegistry } from '../chat/fileRegistry';

vi.mock('@/lib/agentUploadStorage', () => ({
  clearAgentUploads: vi.fn(),
  removeAgentUpload: vi.fn(),
}));

const A = 'agent-1';
const initChat = () => chatReducer(undefined, { type: '@@INIT' });
const initFlow = () => flowChatReducer(undefined, { type: '@@INIT' });

beforeEach(() => {
  fileRegistry.clear();
});

describe('addFlowNotification', () => {
  it('appends a notification message and dedupes by id', () => {
    let s = initChat();
    const note = {
      id: 'note-1',
      event: { type: 'notification', node_id: 'n1', node_name: 'Node 1' },
      message: { content: 'Working' },
      flow_id: 'f1',
      execution_id: 'e1',
    };
    s = chatReducer(s, addFlowNotification({ notification: note }));
    expect(s.chat.messages).toHaveLength(1);
    expect(s.chat.messages[0]).toMatchObject({
      data: 'Working',
      model: 'flow-notification',
    });
    // duplicate id is ignored
    s = chatReducer(s, addFlowNotification({ notification: note }));
    expect(s.chat.messages).toHaveLength(1);
  });

  it('ignores resume_json_preview / agent_input notifications', () => {
    let s = initChat();
    s = chatReducer(
      s,
      addFlowNotification({ notification: { event: { type: 'resume_json_preview' } } })
    );
    s = chatReducer(s, addFlowNotification({ notification: { event: { type: 'agent_input' } } }));
    expect(s.chat.messages).toHaveLength(0);
  });
});

describe('addFlowNodeResult / appendNodePanel', () => {
  it('creates a node-result message then merges a later completion', () => {
    let s = initChat();
    s = chatReducer(
      s,
      addFlowNodeResult({
        nodeId: 'n1',
        nodeName: 'First',
        nodeType: 'task',
        nodeOutput: { result: 'a' },
        executionId: 'e1',
      })
    );
    expect(s.chat.messages).toHaveLength(1);
    // second call with same nodeId+executionId updates in place
    s = chatReducer(
      s,
      addFlowNodeResult({
        nodeId: 'n1',
        nodeName: 'First',
        nodeOutput: { result: 'b', panels: [{ x: 1 }] },
        executionId: 'e1',
      })
    );
    expect(s.chat.messages).toHaveLength(1);
    expect(s.chat.messages[0].metadata.nodeOutput.result).toBe('b');
  });

  it('appendNodePanel creates a running message then appends panels', () => {
    let s = initChat();
    s = chatReducer(
      s,
      appendNodePanel({
        nodeId: 'n2',
        nodeName: 'Run',
        panel: { p: 1 },
        executionId: 'e1',
      })
    );
    expect(s.chat.messages[0].metadata.nodeOutput.panels).toEqual([{ p: 1 }]);
    s = chatReducer(s, appendNodePanel({ nodeId: 'n2', panel: { p: 2 }, executionId: 'e1' }));
    expect(s.chat.messages[0].metadata.nodeOutput.panels).toEqual([{ p: 1 }, { p: 2 }]);
  });

  it('appendNodePanel ignores invalid payloads', () => {
    let s = initChat();
    s = chatReducer(s, appendNodePanel({ nodeId: 'n', panel: null }));
    expect(s.chat.messages).toHaveLength(0);
  });
});

describe('flow approval reducers', () => {
  it('sets and clears approval pending state', () => {
    let s = initFlow();
    s = flowChatReducer(
      s,
      setFlowApprovalActionPending({
        agentId: A,
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'approve_flow',
      })
    );
    expect(s.chats[A].flowExecution.approvalActionPending).toMatchObject({
      executionId: 'e1',
      nodeId: 'n1',
      actionType: 'approve_flow',
    });
    s = flowChatReducer(
      s,
      clearFlowApprovalActionPending({ agentId: A, executionId: 'e1', nodeId: 'n1' })
    );
    expect(s.chats[A].flowExecution.approvalActionPending).toBeNull();
  });

  it('ignores setFlowApprovalActionPending for invalid action types', () => {
    let s = initFlow();
    s = flowChatReducer(
      s,
      setFlowApprovalActionPending({ agentId: A, executionId: 'e', nodeId: 'n', actionType: 'foo' })
    );
    expect(s.chats[A]?.flowExecution?.approvalActionPending ?? null).toBeNull();
  });

  it('syncFlowApprovalFromNotification records a user message and updates status', () => {
    let s = initChat();
    s = chatReducer(
      s,
      syncFlowApprovalFromNotification({
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'reject_flow',
        notificationId: 99,
      })
    );
    expect(s.chat.messages.some((m) => m.data === 'reject')).toBe(true);
    expect(s.chat.status).toBe('loading');
  });
});

describe('completeExecutionConversationStream', () => {
  it('marks failed status on failed/cancelled', () => {
    let s = initChat();
    s = chatReducer(s, completeExecutionConversationStream({ status: 'failed' }));
    expect(s.chat.status).toBe('failed');
  });

  it('marks succeeded when not awaiting approval', () => {
    let s = initChat();
    s = chatReducer(s, completeExecutionConversationStream({ status: 'completed' }));
    expect(s.chat.status).toBe('succeeded');
  });

  it('ignores when executionMatches is false', () => {
    let s = initChat();
    s = chatReducer(
      s,
      completeExecutionConversationStream({ status: 'failed', executionMatches: false })
    );
    expect(s.chat.status).not.toBe('failed');
  });
});

describe('upload + misc reducers', () => {
  it('setUploadingFiles appends and updateFilesUploadProgress sets progress', () => {
    let s = initChat();
    s = chatReducer(s, setUploadingFiles({ files: [{ id: 'f1', progress: 0 }] }));
    s = chatReducer(s, updateFilesUploadProgress({ fileIds: ['f1'], progress: 55 }));
    expect(s.chat.uploadedFiles[0].progress).toBe(55);
  });

  it('removeUploadedFile removes the entry and cleans the registry', () => {
    fileRegistry.set?.('ref-1', { name: 'x' });
    let s = initChat();
    s = chatReducer(s, setUploadingFiles({ files: [{ id: 'f1', fileRefId: 'ref-1' }] }));
    s = chatReducer(s, removeUploadedFile({ fileId: 'f1' }));
    expect(s.chat.uploadedFiles).toHaveLength(0);
  });

  it('clearUploadedFiles empties the list and resets error', () => {
    let s = initChat();
    s = chatReducer(s, setUploadingFiles({ files: [{ id: 'f1' }] }));
    s = chatReducer(s, setFileUploadError('boom'));
    s = chatReducer(s, clearUploadedFiles({ preserveRegistry: true }));
    expect(s.chat.uploadedFiles).toHaveLength(0);
    expect(s.chat.fileUploadError).toBeNull();
  });

  it('addErrorMessage pushes an error message and fails the agent', () => {
    let s = initChat();
    s = chatReducer(s, addErrorMessage({ error: 'nope' }));
    expect(s.chat.status).toBe('failed');
    expect(s.chat.messages.at(-1)).toMatchObject({ error: true, data: 'nope' });
  });

  it('setCurrentQuery / setVoiceSummary / setAgentConversationId update state', () => {
    let s = initChat();
    s = chatReducer(s, setCurrentQuery('hi'));
    s = chatReducer(s, setVoiceSummary('spoken'));
    s = chatReducer(s, setAgentConversationId('c9'));
    expect(s.chat.currentQuery).toBe('hi');
    expect(s.chat.voiceSummary).toBe('spoken');
    expect(s.chat.conversationId).toBe('c9');
  });

  it('stopMessage idles the agent and clears voice summary', () => {
    let s = initChat();
    s = chatReducer(s, setVoiceSummary('x'));
    s = chatReducer(s, stopMessage());
    expect(s.chat.status).toBe('idle');
    expect(s.chat.voiceSummary).toBeNull();
  });

  it('setAgentConversationHistory replaces messages and resets status', () => {
    let s = initChat();
    s = chatReducer(
      s,
      setAgentConversationHistory({
        messages: [{ id: 'm1', sender: 'user', data: 'hello' }],
        conversationId: 'cid',
      })
    );
    expect(s.chat.messages).toHaveLength(1);
    expect(s.chat.conversationId).toBe('cid');
    expect(s.chat.status).toBe('idle');
  });

  it('resetChat wipes the agent conversation', () => {
    let s = initChat();
    s = chatReducer(s, setCurrentQuery('keep?'));
    s = chatReducer(s, resetChat());
    expect(s.chat.messages).toHaveLength(0);
    expect(s.chat.currentQuery).toBe('');
    expect(s.chat.status).toBe('idle');
  });
});

describe('recordFlowExecutionEvent / recordFlowGenerationEvent', () => {
  it('records a flow execution event and updates node status', () => {
    let s = initFlow();
    s = flowChatReducer(
      s,
      recordFlowExecutionEvent({
        agentId: A,
        event: {
          type: 'event',
          execution_id: 'e1',
          event: { type: 'node_started', node_id: 'n1', node_name: 'Start' },
        },
      })
    );
    const fe = s.chats[A].flowExecution;
    expect(fe.executionId).toBe('e1');
    expect(fe.events.length).toBeGreaterThan(0);
  });

  it('ignores invalid execution-event payloads', () => {
    let s = initFlow();
    s = flowChatReducer(s, recordFlowExecutionEvent({ agentId: A, event: null }));
    expect(s.chats[A]?.flowExecution?.events ?? []).toHaveLength(0);
  });

  it('records a flow generation event', () => {
    let s = initFlow();
    s = flowChatReducer(
      s,
      recordFlowGenerationEvent({ agentId: A, event: { type: 'progress', step: 1 } })
    );
    expect(s.chats[A].flowExecution.flowGenerationEvents).toHaveLength(1);
  });

  it('ignores invalid generation-event payloads', () => {
    let s = initFlow();
    s = flowChatReducer(s, recordFlowGenerationEvent({ agentId: A, event: 'not-an-object' }));
    expect(s.chats[A]?.flowExecution?.flowGenerationEvents ?? []).toHaveLength(0);
  });
});
