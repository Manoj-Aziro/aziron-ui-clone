/**
 * Covers chatSlice reducers (and their branches) that the existing reducer
 * tests don't exercise: flow-notification dedup, node-result/panel merge,
 * approval pending/clear/sync, execution-stream completion, upload helpers,
 * conversation history, snapshot, reset, stop, voice summary, error message,
 * and recordFlowExecutionEvent/Generation.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import chatReducer, {
  addErrorMessage,
  addFlowNotification,
  addFlowNodeResult,
  appendNodePanel,
  clearFlowApprovalActionPending,
  clearUploadedFiles,
  completeExecutionConversationStream,
  recordFlowExecutionEvent,
  recordFlowGenerationEvent,
  removeUploadedFile,
  resetChat,
  setAgentConversationHistory,
  setAgentConversationId,
  setCurrentQuery,
  setFileUploadError,
  setFlowApprovalActionPending,
  setFlowExecutionSnapshot,
  setUploadingFiles,
  setVoiceSummary,
  stopMessage,
  syncFlowApprovalFromNotification,
  updateFilesUploadProgress,
} from '../chatSlice';
import { fileRegistry } from '../chat/fileRegistry';

const A = 'agent-1';
const init = () => chatReducer(undefined, { type: '@@INIT' });

beforeEach(() => {
  fileRegistry.clear();
});

describe('addFlowNotification', () => {
  it('appends a notification message and dedupes by id', () => {
    let s = init();
    const note = {
      id: 'note-1',
      event: { type: 'notification', node_id: 'n1', node_name: 'Node 1' },
      message: { content: 'Working' },
      flow_id: 'f1',
      execution_id: 'e1',
    };
    s = chatReducer(s, addFlowNotification({ agentId: A, notification: note }));
    expect(s.agentChats[A].messages).toHaveLength(1);
    expect(s.agentChats[A].messages[0]).toMatchObject({
      data: 'Working',
      model: 'flow-notification',
    });
    // duplicate id is ignored
    s = chatReducer(s, addFlowNotification({ agentId: A, notification: note }));
    expect(s.agentChats[A].messages).toHaveLength(1);
  });

  it('ignores resume_json_preview / agent_input notifications', () => {
    let s = init();
    s = chatReducer(
      s,
      addFlowNotification({ agentId: A, notification: { event: { type: 'resume_json_preview' } } })
    );
    s = chatReducer(
      s,
      addFlowNotification({ agentId: A, notification: { event: { type: 'agent_input' } } })
    );
    expect(s.agentChats[A]?.messages ?? []).toHaveLength(0);
  });
});

describe('addFlowNodeResult / appendNodePanel', () => {
  it('creates a node-result message then merges a later completion', () => {
    let s = init();
    s = chatReducer(
      s,
      addFlowNodeResult({
        agentId: A,
        nodeId: 'n1',
        nodeName: 'First',
        nodeType: 'task',
        nodeOutput: { result: 'a' },
        executionId: 'e1',
      })
    );
    expect(s.agentChats[A].messages).toHaveLength(1);
    // second call with same nodeId+executionId updates in place
    s = chatReducer(
      s,
      addFlowNodeResult({
        agentId: A,
        nodeId: 'n1',
        nodeName: 'First',
        nodeOutput: { result: 'b', panels: [{ x: 1 }] },
        executionId: 'e1',
      })
    );
    expect(s.agentChats[A].messages).toHaveLength(1);
    expect(s.agentChats[A].messages[0].metadata.nodeOutput.result).toBe('b');
  });

  it('appendNodePanel creates a running message then appends panels', () => {
    let s = init();
    s = chatReducer(
      s,
      appendNodePanel({
        agentId: A,
        nodeId: 'n2',
        nodeName: 'Run',
        panel: { p: 1 },
        executionId: 'e1',
      })
    );
    expect(s.agentChats[A].messages[0].metadata.nodeOutput.panels).toEqual([{ p: 1 }]);
    s = chatReducer(
      s,
      appendNodePanel({ agentId: A, nodeId: 'n2', panel: { p: 2 }, executionId: 'e1' })
    );
    expect(s.agentChats[A].messages[0].metadata.nodeOutput.panels).toEqual([{ p: 1 }, { p: 2 }]);
  });

  it('appendNodePanel ignores invalid payloads', () => {
    let s = init();
    s = chatReducer(s, appendNodePanel({ agentId: A, nodeId: 'n', panel: null }));
    expect(s.agentChats[A]?.messages ?? []).toHaveLength(0);
  });
});

describe('flow approval reducers', () => {
  it('sets and clears approval pending state', () => {
    let s = init();
    s = chatReducer(
      s,
      setFlowApprovalActionPending({
        agentId: A,
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'approve_flow',
      })
    );
    expect(s.agentChats[A].flowExecution.approvalActionPending).toMatchObject({
      executionId: 'e1',
      nodeId: 'n1',
      actionType: 'approve_flow',
    });
    s = chatReducer(
      s,
      clearFlowApprovalActionPending({ agentId: A, executionId: 'e1', nodeId: 'n1' })
    );
    expect(s.agentChats[A].flowExecution.approvalActionPending).toBeNull();
  });

  it('ignores setFlowApprovalActionPending for invalid action types', () => {
    let s = init();
    s = chatReducer(
      s,
      setFlowApprovalActionPending({ agentId: A, executionId: 'e', nodeId: 'n', actionType: 'foo' })
    );
    expect(s.agentChats[A]?.flowExecution?.approvalActionPending ?? null).toBeNull();
  });

  it('syncFlowApprovalFromNotification records a user message and resolves approval', () => {
    // Seed a plain (non-frozen) state with an awaiting approval to be cleared.
    let s = {
      agentChats: {
        [A]: {
          messages: [],
          currentQuery: '',
          status: 'idle',
          error: null,
          conversationId: null,
          uploadedFiles: [],
          lastUploadedFilesSnapshot: [],
          flowExecution: {
            executionId: 'e1',
            nodeStatuses: {},
            awaitingApproval: { executionId: 'e1', nodeId: 'n1' },
          },
        },
      },
    };
    s = chatReducer(
      s,
      syncFlowApprovalFromNotification({
        agentId: A,
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'reject_flow',
        notificationId: 99,
      })
    );
    const st = s.agentChats[A];
    expect(st.messages.some((m) => m.data === 'reject')).toBe(true);
    expect(st.flowExecution.awaitingApproval).toBeNull();
    expect(st.flowExecution.resolvedApproval).toMatchObject({ nodeId: 'n1' });
    expect(st.status).toBe('loading');
  });
});

describe('completeExecutionConversationStream', () => {
  it('marks failed status on failed/cancelled', () => {
    let s = init();
    s = chatReducer(s, setFlowExecutionSnapshot({ agentId: A, executionId: 'e1' }));
    s = chatReducer(
      s,
      completeExecutionConversationStream({ agentId: A, executionId: 'e1', status: 'failed' })
    );
    expect(s.agentChats[A].status).toBe('failed');
  });

  it('marks succeeded when not awaiting approval', () => {
    let s = init();
    s = chatReducer(s, setFlowExecutionSnapshot({ agentId: A, executionId: 'e1' }));
    s = chatReducer(
      s,
      completeExecutionConversationStream({ agentId: A, executionId: 'e1', status: 'completed' })
    );
    expect(s.agentChats[A].status).toBe('succeeded');
  });

  it('ignores when executionId does not match', () => {
    let s = init();
    s = chatReducer(s, setFlowExecutionSnapshot({ agentId: A, executionId: 'e1' }));
    s = chatReducer(
      s,
      completeExecutionConversationStream({ agentId: A, executionId: 'other', status: 'failed' })
    );
    expect(s.agentChats[A].status).not.toBe('failed');
  });
});

describe('upload + misc reducers', () => {
  it('setUploadingFiles appends and updateFilesUploadProgress sets progress', () => {
    let s = init();
    s = chatReducer(s, setUploadingFiles({ agentId: A, files: [{ id: 'f1', progress: 0 }] }));
    s = chatReducer(s, updateFilesUploadProgress({ agentId: A, fileIds: ['f1'], progress: 55 }));
    expect(s.agentChats[A].uploadedFiles[0].progress).toBe(55);
  });

  it('removeUploadedFile removes the entry and cleans the registry', () => {
    fileRegistry.set?.('ref-1', { name: 'x' });
    let s = init();
    s = chatReducer(
      s,
      setUploadingFiles({ agentId: A, files: [{ id: 'f1', fileRefId: 'ref-1' }] })
    );
    s = chatReducer(s, removeUploadedFile({ agentId: A, fileId: 'f1' }));
    expect(s.agentChats[A].uploadedFiles).toHaveLength(0);
  });

  it('clearUploadedFiles empties the list and resets error', () => {
    let s = init();
    s = chatReducer(s, setUploadingFiles({ agentId: A, files: [{ id: 'f1' }] }));
    s = chatReducer(s, setFileUploadError({ agentId: A, error: 'boom' }));
    s = chatReducer(s, clearUploadedFiles({ agentId: A, preserveRegistry: true }));
    expect(s.agentChats[A].uploadedFiles).toHaveLength(0);
    expect(s.agentChats[A].fileUploadError).toBeNull();
  });

  it('addErrorMessage pushes an error message and fails the agent', () => {
    let s = init();
    s = chatReducer(s, addErrorMessage({ agentId: A, error: 'nope' }));
    expect(s.agentChats[A].status).toBe('failed');
    expect(s.agentChats[A].messages.at(-1)).toMatchObject({ error: true, data: 'nope' });
  });

  it('setCurrentQuery / setVoiceSummary / setAgentConversationId update state', () => {
    let s = init();
    s = chatReducer(s, setCurrentQuery({ agentId: A, query: 'hi' }));
    s = chatReducer(s, setVoiceSummary({ agentId: A, summary: 'spoken' }));
    s = chatReducer(s, setAgentConversationId({ agentId: A, conversationId: 'c9' }));
    expect(s.agentChats[A].currentQuery).toBe('hi');
    expect(s.agentChats[A].voiceSummary).toBe('spoken');
    expect(s.agentChats[A].conversationId).toBe('c9');
  });

  it('stopMessage idles the agent and clears voice summary', () => {
    let s = init();
    s = chatReducer(s, setVoiceSummary({ agentId: A, summary: 'x' }));
    s = chatReducer(s, stopMessage({ agentId: A }));
    expect(s.agentChats[A].status).toBe('idle');
    expect(s.agentChats[A].voiceSummary).toBeNull();
  });

  it('setAgentConversationHistory replaces messages and resets status', () => {
    let s = init();
    s = chatReducer(
      s,
      setAgentConversationHistory({
        agentId: A,
        messages: [{ id: 'm1', sender: 'user', data: 'hello' }],
        conversationId: 'cid',
      })
    );
    expect(s.agentChats[A].messages).toHaveLength(1);
    expect(s.agentChats[A].conversationId).toBe('cid');
    expect(s.agentChats[A].status).toBe('idle');
  });

  it('resetChat wipes the agent conversation', () => {
    let s = init();
    s = chatReducer(s, setCurrentQuery({ agentId: A, query: 'keep?' }));
    s = chatReducer(s, resetChat({ agentId: A }));
    expect(s.agentChats[A].messages).toHaveLength(0);
    expect(s.agentChats[A].currentQuery).toBe('');
    expect(s.agentChats[A].status).toBe('idle');
  });
});

describe('recordFlowExecutionEvent / recordFlowGenerationEvent', () => {
  it('records a flow execution event and updates node status', () => {
    let s = init();
    s = chatReducer(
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
    const fe = s.agentChats[A].flowExecution;
    expect(fe.executionId).toBe('e1');
    expect(fe.events.length).toBeGreaterThan(0);
  });

  it('ignores invalid execution-event payloads', () => {
    let s = init();
    s = chatReducer(s, recordFlowExecutionEvent({ agentId: A, event: null }));
    expect(s.agentChats[A]?.flowExecution?.events ?? []).toHaveLength(0);
  });

  it('records a flow generation event', () => {
    let s = init();
    s = chatReducer(
      s,
      recordFlowGenerationEvent({ agentId: A, event: { type: 'progress', step: 1 } })
    );
    expect(s.agentChats[A].flowExecution.flowGenerationEvents).toHaveLength(1);
  });

  it('ignores invalid generation-event payloads', () => {
    let s = init();
    s = chatReducer(s, recordFlowGenerationEvent({ agentId: A, event: 'not-an-object' }));
    expect(s.agentChats[A]?.flowExecution?.flowGenerationEvents ?? []).toHaveLength(0);
  });
});
