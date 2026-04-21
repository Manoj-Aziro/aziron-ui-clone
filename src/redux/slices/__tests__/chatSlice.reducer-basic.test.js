import { beforeEach, describe, expect, it } from 'vitest';

import chatReducer, {
  addAgentMessage,
  addAgentStreamEvent,
  addExecutionConversationMessage,
  addUserMessage,
  clearFlowApprovalActionPending,
  clearUploadedFiles,
  findMatchingFlowApprovalAgentId,
  removeUploadedFile,
  resetChat,
  setFlowApprovalActionPending,
  setUploadingFiles,
  syncFlowApprovalFromNotification,
  updateFilesUploadProgress,
} from '../chatSlice';
import { fileRegistry } from '../chat/fileRegistry';

describe('chatSlice reducer basics', () => {
  beforeEach(() => {
    fileRegistry.clear();
  });

  it('adds user and agent messages and updates conversation id', () => {
    let state = chatReducer(undefined, { type: '@@INIT' });

    state = chatReducer(
      state,
      addUserMessage({ agentId: 'agent-1', message: 'hello', fileAttachments: [{ name: 'x' }] })
    );
    state = chatReducer(
      state,
      addAgentMessage({
        agentId: 'agent-1',
        response: { content: 'world', model: 'gpt', conversation_id: 'conv-1' },
      })
    );

    const agentState = state.agentChats['agent-1'];
    expect(agentState.messages).toHaveLength(2);
    expect(agentState.messages[0].sender).toBe('user');
    expect(agentState.messages[1].sender).toBe('agent');
    expect(agentState.conversationId).toBe('conv-1');
    expect(agentState.status).toBe('succeeded');
  });

  it('records input_required execution messages and resolves approval via notification', () => {
    let state = chatReducer(undefined, { type: '@@INIT' });

    state = chatReducer(
      state,
      addExecutionConversationMessage({
        agentId: 'flow-agent',
        message: {
          id: 'exec-msg-1',
          message: 'Approve this step',
          event_type: 'input_required',
          execution_id: 'exec-1',
          node_id: 'node-7',
          node_name: 'Approval Node',
          metadata: { node_type: 'human_approval', input_type: 'text' },
          created_at: '2026-04-20T08:00:00Z',
        },
      })
    );

    const pendingState = state.agentChats['flow-agent'];
    expect(pendingState.flowExecution.awaitingApproval).toEqual(
      expect.objectContaining({ executionId: 'exec-1', nodeId: 'node-7' })
    );
    expect(pendingState.status).toBe('idle');

    state = chatReducer(
      state,
      setFlowApprovalActionPending({
        agentId: 'flow-agent',
        executionId: 'exec-1',
        nodeId: 'node-7',
        actionType: 'approve_flow',
        source: 'notification',
        notificationId: 'notif-1',
      })
    );

    state = chatReducer(
      state,
      syncFlowApprovalFromNotification({
        agentId: 'flow-agent',
        executionId: 'exec-1',
        nodeId: 'node-7',
        actionType: 'approve_flow',
        notificationId: 'notif-1',
      })
    );

    const resolvedState = state.agentChats['flow-agent'];
    expect(resolvedState.flowExecution.awaitingApproval).toBeNull();
    expect(resolvedState.flowExecution.nodeStatuses['node-7']).toBe('Completed');
    expect(resolvedState.flowExecution.resolvedApproval).toEqual(
      expect.objectContaining({ executionId: 'exec-1', nodeId: 'node-7' })
    );

    state = chatReducer(
      state,
      clearFlowApprovalActionPending({
        agentId: 'flow-agent',
        executionId: 'exec-1',
        nodeId: 'node-7',
      })
    );

    expect(state.agentChats['flow-agent'].flowExecution.approvalActionPending).toBeNull();
  });

  it('adds important stream events and extracts tool_name from JSON payload', () => {
    let state = chatReducer(undefined, { type: '@@INIT' });

    state = chatReducer(
      state,
      addAgentStreamEvent({
        agentId: 'agent-2',
        event: {
          event_type: 'tool_execution_start',
          content: '{"tool_name":"web_search","message":"running"}',
          visual_status: 'running',
          timestamp: '2026-04-20T08:00:01Z',
        },
      })
    );

    const msg = state.agentChats['agent-2'].messages[0];
    expect(msg.model).toBe('stream-event');
    expect(msg.metadata.tool_name).toBe('web_search');
  });

  it('tracks uploaded files and removes registry entries on removal/clear/reset', () => {
    const fileA = new File(['a'], 'a.txt', { type: 'text/plain' });
    const fileB = new File(['b'], 'b.txt', { type: 'text/plain' });
    const refA = fileRegistry.register(fileA, 'ref-a');
    const refB = fileRegistry.register(fileB, 'ref-b');

    let state = chatReducer(undefined, { type: '@@INIT' });

    state = chatReducer(
      state,
      setUploadingFiles({
        agentId: 'agent-up',
        files: [
          { id: 'f1', name: 'a.txt', progress: 0, fileRefId: refA },
          { id: 'f2', name: 'b.txt', progress: 0, fileRefId: refB },
        ],
      })
    );

    state = chatReducer(
      state,
      updateFilesUploadProgress({
        agentId: 'agent-up',
        fileIds: ['f1'],
        progress: 60,
      })
    );

    expect(state.agentChats['agent-up'].uploadedFiles.find((f) => f.id === 'f1').progress).toBe(60);

    state = chatReducer(state, removeUploadedFile({ agentId: 'agent-up', fileId: 'f1' }));
    expect(fileRegistry.get('ref-a')).toBeNull();
    expect(fileRegistry.get('ref-b')).toBeTruthy();

    state = chatReducer(state, clearUploadedFiles({ agentId: 'agent-up' }));
    expect(state.agentChats['agent-up'].uploadedFiles).toEqual([]);
    expect(fileRegistry.get('ref-b')).toBeNull();

    const refC = fileRegistry.register(new File(['c'], 'c.txt', { type: 'text/plain' }), 'ref-c');
    state = chatReducer(
      state,
      setUploadingFiles({
        agentId: 'agent-up',
        files: [{ id: 'f3', name: 'c.txt', progress: 0, fileRefId: refC }],
      })
    );

    state = chatReducer(state, resetChat({ agentId: 'agent-up' }));
    expect(state.agentChats['agent-up'].messages).toEqual([]);
    expect(fileRegistry.get('ref-c')).toBeNull();
  });

  it('finds matching flow approval owner by execution and node ids', () => {
    const agentChats = {
      a1: { flowExecution: { awaitingApproval: { executionId: 'e-1', nodeId: 'n-1' } } },
      a2: { flowExecution: { awaitingApproval: { executionId: 'e-2', nodeId: 'n-2' } } },
    };

    expect(findMatchingFlowApprovalAgentId(agentChats, 'e-2', 'n-2')).toBe('a2');
    expect(findMatchingFlowApprovalAgentId(agentChats, 'e-2', 'n-x')).toBeNull();
    expect(findMatchingFlowApprovalAgentId(agentChats, '', 'n-2')).toBeNull();
  });
});
