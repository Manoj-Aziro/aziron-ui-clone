import { beforeEach, describe, expect, it, vi } from 'vitest';

import chatReducer, {
  addAgentStreamEvent,
  addFlowNotification,
  completeExecutionConversationStream,
  recordFlowExecutionEvent,
  resumeFlowExecution,
  sendAgentMessage,
  setAgentConversationId,
  setFlowExecutionSnapshot,
  setUploadingFiles,
  updateAgentStreamingMessage,
  updateFileUploadProgress,
  uploadAgentFiles,
  checkFilesStatus,
} from '../chatSlice';
import { fileRegistry } from '../chat/fileRegistry';

describe('chatSlice extra reducers and branch behavior', () => {
  beforeEach(() => {
    fileRegistry.clear();
  });

  it('handles sendAgentMessage pending and fulfilled lifecycle', () => {
    let state = chatReducer(undefined, { type: '@@INIT' });

    state = chatReducer(
      state,
      sendAgentMessage.pending('req-1', {
        agentId: 'agent-1',
        message: 'hello',
        agent: { isFlow: true, flowChatMode: 'create' },
      })
    );

    expect(state.agentChats['agent-1'].status).toBe('loading');
    expect(state.agentChats['agent-1'].activeRequestId).toBe('req-1');
    expect(state.agentChats['agent-1'].messages.at(-1)?.sender).toBe('user');

    state = chatReducer(
      state,
      sendAgentMessage.fulfilled(
        {
          agentId: 'agent-1',
          response: { id: 'resp-1', content: 'done', model: 'gpt' },
          conversationId: 'conv-1',
        },
        'req-1',
        { agentId: 'agent-1' }
      )
    );

    expect(state.agentChats['agent-1'].activeRequestId).toBeNull();
    expect(state.agentChats['agent-1'].status).toBe('succeeded');
    expect(state.agentChats['agent-1'].conversationId).toBe('conv-1');
    expect(state.agentChats['agent-1'].messages.at(-1)).toEqual(
      expect.objectContaining({ sender: 'agent', data: 'done' })
    );
  });

  it('ignores fulfilled response when request id or conversation id mismatches', () => {
    let state = chatReducer(undefined, { type: '@@INIT' });

    state = chatReducer(
      state,
      sendAgentMessage.pending('req-active', {
        agentId: 'agent-2',
        message: 'q',
        agent: { isFlow: false },
      })
    );
    state = chatReducer(
      state,
      setAgentConversationId({ agentId: 'agent-2', conversationId: 'conv-a' })
    );

    const beforeCount = state.agentChats['agent-2'].messages.length;

    state = chatReducer(
      state,
      sendAgentMessage.fulfilled(
        {
          agentId: 'agent-2',
          response: { content: 'stale' },
          conversationId: 'conv-a',
        },
        'req-stale',
        { agentId: 'agent-2' }
      )
    );

    expect(state.agentChats['agent-2'].messages).toHaveLength(beforeCount);

    state = chatReducer(
      state,
      sendAgentMessage.fulfilled(
        {
          agentId: 'agent-2',
          response: { content: 'different conversation' },
          conversationId: 'conv-b',
        },
        'req-active',
        { agentId: 'agent-2' }
      )
    );

    expect(state.agentChats['agent-2'].messages).toHaveLength(beforeCount);
  });

  it('handles aborted sendAgentMessage rejection by restoring query and stopping execution nodes', () => {
    const file = new File(['x'], 'x.txt', { type: 'text/plain' });
    const fileRefId = fileRegistry.register(file, 'ref-1');

    let state = chatReducer(undefined, { type: '@@INIT' });
    state = chatReducer(
      state,
      setUploadingFiles({
        agentId: 'agent-3',
        files: [{ id: 'u1', name: 'x.txt', fileRefId, status: 'completed', progress: 100 }],
      })
    );

    state = chatReducer(
      state,
      sendAgentMessage.pending('req-3', {
        agentId: 'agent-3',
        message: 'please run',
        agent: { isFlow: true },
      })
    );

    state = chatReducer(
      state,
      setFlowExecutionSnapshot({
        agentId: 'agent-3',
        executionId: 'exec-1',
        flowStatus: 'running',
        nodeStatuses: { n1: 'Executing', n2: 'Completed' },
      })
    );

    state = chatReducer(state, {
      type: sendAgentMessage.rejected.type,
      payload: null,
      error: { message: 'aborted' },
      meta: {
        requestId: 'req-3',
        aborted: true,
        arg: { agentId: 'agent-3', message: 'please run' },
      },
    });

    expect(state.agentChats['agent-3'].status).toBe('idle');
    expect(state.agentChats['agent-3'].currentQuery).toBe('please run');
    expect(state.agentChats['agent-3'].flowExecution.flowStatus).toBe('cancelled');
    expect(state.agentChats['agent-3'].flowExecution.nodeStatuses.n1).toBe('Stopped');
    expect(state.agentChats['agent-3'].uploadedFiles).toHaveLength(1);
    expect(state.agentChats['agent-3'].messages.at(-1)?.aborted).toBe(true);
  });

  it('updates flow execution event timeline, resets for new execution id and limits to 150 events', () => {
    let state = chatReducer(undefined, { type: '@@INIT' });

    state = chatReducer(
      state,
      recordFlowExecutionEvent({
        agentId: 'flow-1',
        event: {
          execution_id: 'exec-a',
          timestamp: '2026-01-01T00:00:00Z',
          status: { flow_status: 'running' },
          event: { type: 'node_started', node_id: 'n1', node_name: 'Node 1', priority: 'medium' },
          message: { content: 'started' },
        },
      })
    );

    state = chatReducer(
      state,
      recordFlowExecutionEvent({
        agentId: 'flow-1',
        event: {
          execution_id: 'exec-b',
          timestamp: '2026-01-01T00:00:01Z',
          status: { flow_status: 'running' },
          event: { type: 'node_completed', node_id: 'n2' },
          message: 'done',
        },
      })
    );

    for (let i = 0; i < 170; i += 1) {
      state = chatReducer(
        state,
        recordFlowExecutionEvent({
          agentId: 'flow-1',
          event: {
            execution_id: 'exec-b',
            timestamp: `2026-01-01T00:00:${String(i).padStart(2, '0')}Z`,
            status: { flow_status: 'running' },
            event: { type: 'node_progress', node_id: `n${i}` },
          },
        })
      );
    }

    const flowExecution = state.agentChats['flow-1'].flowExecution;
    expect(flowExecution.executionId).toBe('exec-b');
    expect(flowExecution.events.length).toBe(150);
    expect(flowExecution.flowStatus).toBe('running');
  });

  it('handles completeExecutionConversationStream status transitions', () => {
    let state = chatReducer(undefined, { type: '@@INIT' });

    state = chatReducer(
      state,
      setFlowExecutionSnapshot({
        agentId: 'flow-2',
        executionId: 'exec-2',
        flowStatus: 'running',
      })
    );

    state = chatReducer(
      state,
      completeExecutionConversationStream({
        agentId: 'flow-2',
        executionId: 'exec-2',
        status: 'failed',
      })
    );
    expect(state.agentChats['flow-2'].status).toBe('failed');

    state = chatReducer(
      state,
      completeExecutionConversationStream({
        agentId: 'flow-2',
        executionId: 'exec-2',
        status: 'completed',
      })
    );
    expect(state.agentChats['flow-2'].status).toBe('succeeded');
  });

  it('adds notifications except resume preview and parses stream event content', () => {
    let state = chatReducer(undefined, { type: '@@INIT' });

    state = chatReducer(
      state,
      addFlowNotification({
        agentId: 'agent-n',
        notification: {
          type: 'notification',
          event: { type: 'resume_json_preview', node_id: 'n1' },
          message: { content: 'skip me' },
        },
      })
    );
    expect(state.agentChats['agent-n'].messages).toHaveLength(0);

    state = chatReducer(
      state,
      addFlowNotification({
        agentId: 'agent-n',
        notification: {
          id: 'notif-1',
          type: 'notification',
          event: { type: 'node_completed', node_id: 'n1', node_name: 'Node 1' },
          message: { content: 'completed' },
        },
      })
    );
    expect(state.agentChats['agent-n'].messages[0]).toEqual(
      expect.objectContaining({ model: 'flow-notification', data: 'completed' })
    );

    state = chatReducer(
      state,
      sendAgentMessage.pending('req-stream', {
        agentId: 'agent-n',
        message: 'start stream',
        agent: { isFlow: false },
      })
    );

    state = chatReducer(
      state,
      addAgentStreamEvent({
        agentId: 'agent-n',
        requestId: 'req-stream',
        event: {
          event_type: 'thinking',
          content:
            '```json\n{"tool_calls":[{"name":"search"}],"reasoning":"Use the search tool"}\n```',
          visual_status: 'running',
        },
      })
    );

    state = chatReducer(
      state,
      addAgentStreamEvent({
        agentId: 'agent-n',
        requestId: 'req-stream',
        event: {
          event_type: 'tool_execution_start',
          content: '{"tool_name":"web_search"}',
        },
      })
    );

    const streamMessages = state.agentChats['agent-n'].messages.filter(
      (m) => m.model === 'stream-event'
    );
    expect(streamMessages[0].data).toBe('Use the search tool');
    expect(streamMessages[1].metadata.tool_name).toBe('web_search');
  });

  it('creates and updates streaming messages and file attachment progress', () => {
    let state = chatReducer(undefined, { type: '@@INIT' });

    state = chatReducer(
      state,
      sendAgentMessage.pending('req-s', {
        agentId: 'agent-s',
        message: 'upload',
        fileAttachments: [{ id: 'f1', progress: 0 }],
        agent: { isFlow: false },
      })
    );

    state = chatReducer(
      state,
      updateAgentStreamingMessage({
        agentId: 'agent-s',
        requestId: 'req-s',
        id: 'stream-1',
        content: 'partial',
        model: 'streaming',
      })
    );

    state = chatReducer(
      state,
      updateAgentStreamingMessage({
        agentId: 'agent-s',
        requestId: 'req-s',
        id: 'stream-1',
        content: 'final',
        model: 'gpt',
      })
    );

    const streamMessage = state.agentChats['agent-s'].messages.find((m) => m.id === 'stream-1');
    expect(streamMessage.data).toBe('final');
    expect(streamMessage.model).toBe('gpt');

    state = chatReducer(
      state,
      updateFileUploadProgress({
        agentId: 'agent-s',
        fileAttachments: [{ id: 'f1', progress: 100 }],
      })
    );
    expect(state.agentChats['agent-s'].messages[0].fileAttachments[0].progress).toBe(100);
  });

  it('handles upload file reducers and status checks', () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1700000000000);

    let state = chatReducer(undefined, { type: '@@INIT' });
    const files = [new File(['a'], 'a.txt', { type: 'text/plain' })];

    state = chatReducer(state, uploadAgentFiles.pending('up-1', { agentId: 'agent-u', files }));
    expect(state.agentChats['agent-u'].uploadedFiles).toHaveLength(1);

    state = chatReducer(
      state,
      uploadAgentFiles.fulfilled(
        {
          agentId: 'agent-u',
          files: [
            {
              name: 'a.txt',
              size: files[0].size,
              status: 'completed',
              fileMetadataId: 'meta-1',
              preview: { text: 'preview' },
            },
          ],
        },
        'up-1',
        { agentId: 'agent-u', files }
      )
    );

    expect(state.agentChats['agent-u'].uploadedFiles[0]).toEqual(
      expect.objectContaining({ status: 'completed', fileMetadataId: 'meta-1', progress: 100 })
    );

    state = chatReducer(
      state,
      checkFilesStatus.fulfilled(
        {
          agentId: 'agent-u',
          statusResults: [{ file_metadata_id: 'meta-1', status: 'completed', error_message: null }],
        },
        'chk-1',
        { agentId: 'agent-u', fileMetadataIds: ['meta-1'] }
      )
    );

    expect(state.agentChats['agent-u'].uploadedFiles[0].status).toBe('completed');

    state = chatReducer(
      state,
      uploadAgentFiles.rejected(
        null,
        'up-2',
        { agentId: 'agent-u', files },
        { agentId: 'agent-u', error: 'network down' }
      )
    );

    expect(state.agentChats['agent-u'].fileUploadError).toBe('network down');

    nowSpy.mockRestore();
  });

  it('covers resumeFlowExecution lifecycle branches', () => {
    let state = chatReducer(undefined, { type: '@@INIT' });

    state = chatReducer(
      state,
      setFlowExecutionSnapshot({
        agentId: 'agent-r',
        executionId: 'exec-r',
        nodeStatuses: { 'node-1': 'Executing' },
      })
    );

    state = chatReducer(
      state,
      resumeFlowExecution.pending('res-1', {
        agentId: 'agent-r',
        executionId: 'exec-r',
        nodeId: 'node-1',
        inputValue: 'approve',
      })
    );
    expect(state.agentChats['agent-r'].status).toBe('loading');

    state = chatReducer(
      state,
      resumeFlowExecution.fulfilled({ agentId: 'agent-r', awaitingApproval: null }, 'res-1', {
        agentId: 'agent-r',
        executionId: 'exec-r',
        nodeId: 'node-1',
        inputValue: 'approve',
      })
    );

    expect(state.agentChats['agent-r'].flowExecution.nodeStatuses['node-1']).toBe('Completed');
    expect(state.agentChats['agent-r'].status).toBe('succeeded');

    state = chatReducer(
      state,
      resumeFlowExecution.rejected(
        null,
        'res-2',
        { agentId: 'agent-r', executionId: 'exec-r', nodeId: 'node-1', inputValue: 'reject' },
        null
      )
    );

    expect(state.agentChats['agent-r'].status).toBe('failed');
    expect(state.agentChats['agent-r'].messages.at(-1).error).toBe(true);
  });
});
