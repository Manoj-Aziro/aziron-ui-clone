import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TextEncoder } from 'util';

import flowChatReducer, {
  addAgentStreamEvent,
  addExecutionConversationMessage,
  addFlowNotification,
  completeExecutionConversationStream,
  recordFlowExecutionEvent,
  resetChat,
  resumeFlowExecution,
  setFlowApprovalActionPending,
  setFlowExecutionSnapshot,
  setUploadingFiles,
  syncFlowApprovalFromNotification,
  upsertFlowProgressEvent,
  updateAgentStreamingMessage,
  updateFileUploadProgress,
  findMatchingFlowApprovalAgentId,
} from '../flowChatSlice';
import { fileRegistry } from '../chat/fileRegistry';
import { checkFilesStatus, uploadAgentFiles } from '../../thunks/fileThunk';

const SEND_FLOW_PENDING = 'flowChat/sendFlowMessage/pending';
const SEND_FLOW_FULFILLED = 'flowChat/sendFlowMessage/fulfilled';
const SEND_FLOW_REJECTED = 'flowChat/sendFlowMessage/rejected';

describe('flowChatSlice reducers', () => {
  beforeEach(() => {
    fileRegistry.clear();
  });

  it('handles sendFlowMessage pending and fulfilled lifecycle', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });

    state = flowChatReducer(state, {
      type: SEND_FLOW_PENDING,
      meta: {
        requestId: 'req-1',
        arg: { agentId: 'flow-1', message: 'hello flow', agent: { flowChatMode: 'create' } },
      },
    });

    expect(state.chats['flow-1'].status).toBe('loading');
    expect(state.chats['flow-1'].activeRequestId).toBe('req-1');
    expect(state.chats['flow-1'].messages.at(-1)?.sender).toBe('user');

    state = flowChatReducer(state, {
      type: SEND_FLOW_FULFILLED,
      payload: {
        agentId: 'flow-1',
        response: { id: 'r1', content: 'done', model: 'flow' },
        conversationId: 'conv-1',
      },
      meta: {
        requestId: 'req-1',
        arg: { agentId: 'flow-1' },
      },
    });

    expect(state.chats['flow-1'].activeRequestId).toBeNull();
    expect(state.chats['flow-1'].status).toBe('succeeded');
    expect(state.chats['flow-1'].conversationId).toBe('conv-1');
    expect(state.chats['flow-1'].messages.at(-1)).toEqual(
      expect.objectContaining({ sender: 'agent', data: 'done' })
    );
  });

  it('handles aborted sendFlowMessage rejection and restores query/snapshot files', () => {
    const file = new File(['x'], 'x.txt', { type: 'text/plain' });
    const fileRefId = fileRegistry.register(file, 'f-ref-1');

    let state = flowChatReducer(undefined, { type: '@@INIT' });
    state = flowChatReducer(
      state,
      setUploadingFiles({
        agentId: 'flow-2',
        files: [{ id: 'f1', name: 'x.txt', fileRefId, status: 'completed', progress: 100 }],
      })
    );

    state = flowChatReducer(state, {
      type: SEND_FLOW_PENDING,
      meta: {
        requestId: 'req-2',
        arg: { agentId: 'flow-2', message: 'run', agent: {} },
      },
    });

    state = flowChatReducer(
      state,
      setFlowExecutionSnapshot({
        agentId: 'flow-2',
        executionId: 'exec-2',
        flowStatus: 'running',
        nodeStatuses: { n1: 'Executing' },
      })
    );

    state = flowChatReducer(state, {
      type: SEND_FLOW_REJECTED,
      payload: null,
      error: { message: 'aborted' },
      meta: {
        requestId: 'req-2',
        aborted: true,
        arg: { agentId: 'flow-2', message: 'run', agent: {} },
      },
    });

    expect(state.chats['flow-2'].status).toBe('idle');
    expect(state.chats['flow-2'].currentQuery).toBe('run');
    expect(state.chats['flow-2'].flowExecution.flowStatus).toBe('cancelled');
    expect(state.chats['flow-2'].flowExecution.nodeStatuses.n1).toBe('Stopped');
    expect(state.chats['flow-2'].uploadedFiles).toHaveLength(1);
    expect(state.chats['flow-2'].messages.at(-1)?.aborted).toBe(true);
  });

  it('tracks execution events, rotates stream history, and updates completion status', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });

    state = flowChatReducer(
      state,
      recordFlowExecutionEvent({
        agentId: 'flow-3',
        event: {
          execution_id: 'exec-a',
          timestamp: '2026-01-01T00:00:00Z',
          status: { flow_status: 'running' },
          event: { type: 'node_started', node_id: 'n1', node_name: 'Node 1' },
          message: { content: 'started' },
        },
      })
    );

    state = flowChatReducer(
      state,
      recordFlowExecutionEvent({
        agentId: 'flow-3',
        event: {
          execution_id: 'exec-b',
          timestamp: '2026-01-01T00:00:01Z',
          status: { flow_status: 'running' },
          event: { type: 'node_completed', node_id: 'n2' },
          message: 'done',
        },
      })
    );

    for (let i = 0; i < 165; i += 1) {
      state = flowChatReducer(
        state,
        recordFlowExecutionEvent({
          agentId: 'flow-3',
          event: {
            execution_id: 'exec-b',
            timestamp: `2026-01-01T00:00:${String(i).padStart(2, '0')}Z`,
            status: { flow_status: 'running' },
            event: { type: 'node_progress', node_id: `n${i}` },
          },
        })
      );
    }

    const flowExecution = state.chats['flow-3'].flowExecution;
    expect(flowExecution.executionId).toBe('exec-b');
    expect(flowExecution.events.length).toBe(150);

    state = flowChatReducer(
      state,
      completeExecutionConversationStream({
        agentId: 'flow-3',
        executionId: 'exec-b',
        status: 'failed',
      })
    );
    expect(state.chats['flow-3'].status).toBe('failed');

    state = flowChatReducer(
      state,
      completeExecutionConversationStream({
        agentId: 'flow-3',
        executionId: 'exec-b',
        status: 'completed',
      })
    );
    expect(state.chats['flow-3'].status).toBe('succeeded');
  });

  it('syncs approval flow and deduplicates execution conversation messages', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });

    state = flowChatReducer(
      state,
      addExecutionConversationMessage({
        agentId: 'flow-4',
        message: {
          id: 'm-1',
          message: 'Approve this',
          event_type: 'input_required',
          execution_id: 'exec-4',
          node_id: 'node-4',
          metadata: { node_type: 'human_approval' },
          created_at: '2026-04-20T10:00:00Z',
        },
      })
    );

    state = flowChatReducer(
      state,
      setFlowApprovalActionPending({
        agentId: 'flow-4',
        executionId: 'exec-4',
        nodeId: 'node-4',
        actionType: 'approve_flow',
      })
    );

    state = flowChatReducer(
      state,
      syncFlowApprovalFromNotification({
        agentId: 'flow-4',
        executionId: 'exec-4',
        nodeId: 'node-4',
        actionType: 'approve_flow',
      })
    );

    const flowState = state.chats['flow-4'];
    expect(flowState.flowExecution.awaitingApproval).toBeNull();
    expect(flowState.flowExecution.nodeStatuses['node-4']).toBe('Completed');

    const messageCount = flowState.messages.length;
    state = flowChatReducer(
      state,
      addExecutionConversationMessage({
        agentId: 'flow-4',
        message: {
          id: 'm-1',
          message: 'Approve this',
          event_type: 'input_required',
          execution_id: 'exec-4',
          node_id: 'node-4',
          created_at: '2026-04-20T09:59:00Z',
        },
      })
    );
    expect(state.chats['flow-4'].messages.length).toBe(messageCount);
  });

  it('renders execution conversation user prompts as user messages', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });

    state = flowChatReducer(
      state,
      addExecutionConversationMessage({
        agentId: 'flow-4b',
        message: {
          id: 'user-prompt-1',
          message: 'Please continue with the deployment',
          event_type: 'user_prompt',
          execution_id: 'exec-4b',
          node_id: 'node-input',
          metadata: {
            role: 'user',
            message_type: 'user_prompt',
            is_user_prompt: true,
          },
          created_at: '2026-04-24T10:00:00Z',
        },
      })
    );

    const storedMessage = state.chats['flow-4b'].messages[0];
    expect(storedMessage).toMatchObject({
      id: 'user-prompt-1',
      sender: 'user',
      role: 'user',
      data: 'Please continue with the deployment',
      model: 'flow',
    });

    state = flowChatReducer(
      state,
      addExecutionConversationMessage({
        agentId: 'flow-4b',
        message: {
          id: 'user-prompt-1',
          message: 'Please continue with the deployment',
          event_type: 'user_prompt',
          execution_id: 'exec-4b',
          node_id: 'node-input',
          metadata: {
            role: 'user',
            message_type: 'user_prompt',
            is_user_prompt: true,
          },
          created_at: '2026-04-24T10:00:00Z',
        },
      })
    );

    expect(state.chats['flow-4b'].messages).toHaveLength(1);
  });

  it('uses content fallback for execution conversation assistant messages', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });

    state = flowChatReducer(
      state,
      addExecutionConversationMessage({
        agentId: 'flow-4c',
        message: {
          id: 'assistant-content-1',
          content: 'Odoo authentication failed.',
          event_type: 'agent_response_complete',
          execution_id: 'exec-4c',
          created_at: '2026-06-03T07:33:23Z',
          metadata: { final: true },
        },
      })
    );

    expect(state.chats['flow-4c'].messages[0]).toMatchObject({
      id: 'assistant-content-1',
      sender: 'agent',
      role: 'assistant',
      data: 'Odoo authentication failed.',
      model: 'flow',
    });
  });

  it('captures stream and notification message branches', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });

    state = flowChatReducer(state, {
      type: SEND_FLOW_PENDING,
      meta: {
        requestId: 'req-stream',
        arg: { agentId: 'flow-5', message: 'go', agent: {} },
      },
    });

    state = flowChatReducer(
      state,
      addFlowNotification({
        agentId: 'flow-5',
        notification: {
          event: { type: 'resume_json_preview', node_id: 'n1' },
          message: { content: 'skip' },
        },
      })
    );

    state = flowChatReducer(
      state,
      addFlowNotification({
        agentId: 'flow-5',
        notification: {
          id: 'notif-1',
          event: { type: 'node_completed', node_id: 'n1' },
          message: { content: 'done' },
        },
      })
    );

    state = flowChatReducer(
      state,
      addAgentStreamEvent({
        agentId: 'flow-5',
        requestId: 'req-stream',
        event: {
          event_type: 'thinking',
          content: '```json\n{"tool_calls":[{"name":"search"}],"reasoning":"Use tool"}\n```',
        },
      })
    );

    state = flowChatReducer(
      state,
      addAgentStreamEvent({
        agentId: 'flow-5',
        requestId: 'req-stream',
        event: { event_type: 'tool_execution_start', content: '{"tool_name":"web_search"}' },
      })
    );

    const streamMessages = state.chats['flow-5'].messages.filter((m) => m.model === 'stream-event');
    expect(state.chats['flow-5'].messages.some((m) => m.model === 'flow-notification')).toBe(true);
    expect(streamMessages[0].data).toBe('Use tool');
    expect(streamMessages[1].metadata.tool_name).toBe('web_search');
  });

  it('upserts flow progress events into one message per execution', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });

    state = flowChatReducer(
      state,
      upsertFlowProgressEvent({
        agentId: 'flow-progress-1',
        executionId: 'exec-progress',
        flowStatus: 'running',
        progress: { completed_nodes: 0, total_nodes: 2, percentage: 0 },
        displayEvent: {
          id: 'evt-start',
          eventType: 'node_started',
          title: 'Started: Parse Input (Agent Call)',
          content: '',
          status: 'running',
          nodeId: 'parse_input',
          nodeName: 'Parse Input',
          nodeType: 'agent_call',
          timestamp: '2026-06-03T09:53:38Z',
          raw: { executionId: 'exec-progress' },
        },
      })
    );

    state = flowChatReducer(
      state,
      upsertFlowProgressEvent({
        agentId: 'flow-progress-1',
        executionId: 'exec-progress',
        flowStatus: 'running',
        progress: { completed_nodes: 1, total_nodes: 2, percentage: 50 },
        displayEvent: {
          id: 'evt-complete',
          eventType: 'node_completed',
          title: 'Completed: Parse Input (Agent Call)',
          content: '{"ok":true}',
          status: 'completed',
          nodeId: 'parse_input',
          nodeName: 'Parse Input',
          nodeType: 'agent_call',
          timestamp: '2026-06-03T09:53:39Z',
          raw: { executionId: 'exec-progress' },
        },
      })
    );

    state = flowChatReducer(
      state,
      upsertFlowProgressEvent({
        agentId: 'flow-progress-1',
        executionId: 'exec-progress',
        flowStatus: 'completed',
        progress: { completed_nodes: 2, total_nodes: 2, percentage: 100 },
        displayEvent: {
          id: 'evt-complete',
          eventType: 'node_completed',
          title: 'Completed: Parse Input (Agent Call)',
          content: '{"ok":true,"updated":true}',
          status: 'completed',
          nodeType: 'agent_call',
          timestamp: '2026-06-03T09:53:40Z',
          raw: { executionId: 'exec-progress' },
        },
      })
    );

    const progressMessages = state.chats['flow-progress-1'].messages.filter(
      (message) => message.model === 'flow-progress'
    );
    expect(progressMessages).toHaveLength(1);
    expect(progressMessages[0].metadata).toMatchObject({
      executionId: 'exec-progress',
      flowStatus: 'completed',
      progress: { percentage: 100 },
    });
    expect(progressMessages[0].metadata.steps).toHaveLength(2);
    expect(progressMessages[0].metadata.steps[1]).toMatchObject({
      id: 'evt-complete',
      content: '{"ok":true,"updated":true}',
      nodeType: 'agent_call',
    });
  });

  it('keeps execution-scoped visible notifications inside the flow progress timeline', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });

    state = flowChatReducer(
      state,
      upsertFlowProgressEvent({
        agentId: 'flow-progress-notification',
        executionId: 'exec-progress-notification',
        flowStatus: 'running',
        progress: { percentage: 50 },
        displayEvent: {
          id: 'evt-status-1',
          group: 'notification',
          eventType: 'rca_status_update',
          title: 'Rca Status Update',
          content: 'Stage(2/8): Getting Issue Summary...',
          status: 'running',
          isNotification: true,
          timestamp: '2026-06-03T09:53:40Z',
          raw: { executionId: 'exec-progress-notification' },
        },
      })
    );

    state = flowChatReducer(
      state,
      addFlowNotification({
        agentId: 'flow-progress-notification',
        notification: {
          event_id: 'evt-status-1',
          execution_id: 'exec-progress-notification',
          flow_id: 'flow-1',
          type: 'notification',
          timestamp: '2026-06-03T09:53:40Z',
          event: {
            event_type: 'rca_status_update',
            priority: 'medium',
          },
          message: {
            show_in_conversation: true,
            content: 'Stage(2/8): Getting Issue Summary...',
          },
        },
      })
    );

    const messages = state.chats['flow-progress-notification'].messages;
    expect(messages.filter((message) => message.model === 'flow-progress')).toHaveLength(1);
    expect(messages.some((message) => message.model === 'flow-notification')).toBe(false);
    expect(messages[0].metadata.steps[0]).toMatchObject({
      id: 'evt-status-1',
      isNotification: true,
      content: 'Stage(2/8): Getting Issue Summary...',
    });
  });

  it('renders resume approval stream notifications in the existing flow progress timeline', async () => {
    const encoded = new TextEncoder().encode(
      [
        'data: {"event":{"event_type":"execution_resumed","node_id":"restart_pod","node_name":"Restart Pod / Deployment","node_type":"agent_call","priority":"low"},"event_id":"msg-resumed","execution_id":"exec-resume","flow_id":"flow-resume","message":{"content":"↩ Resuming: Restart Pod / Deployment","metadata":{"notification_type":"execution_resumed"},"role":"assistant","show_in_conversation":true},"status":{"current_node":"restart_pod","flow_status":"running","progress":{"completed_nodes":8,"total_nodes":13,"percentage":61.538464}},"timestamp":"2026-06-05T18:03:57+05:30","type":"notification"}',
        'data: {"event":{"event_type":"tool_call_start","node_id":"restart_pod","node_name":"Restart Pod / Deployment","node_type":"","priority":"medium"},"event_id":"msg-tool-start","execution_id":"exec-resume","flow_id":"flow-resume","message":{"content":"🔍 **Calling tool:** `execute_remote_command`","metadata":{"notification_type":"tool_call_start"},"role":"assistant","show_in_conversation":true},"status":{"current_node":"restart_pod","flow_status":"running"},"timestamp":"2026-06-05T18:04:05+05:30","type":"notification"}',
        'data: [DONE]',
        '',
      ].join('\n')
    );
    const read = vi
      .fn()
      .mockResolvedValueOnce({ done: false, value: encoded })
      .mockResolvedValueOnce({ done: true });
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: {
        getReader: () => ({ read }),
      },
    });

    const store = configureStore({
      reducer: {
        auth: () => ({ token: 'tok' }),
        flowChat: flowChatReducer,
      },
    });

    await store.dispatch(
      resumeFlowExecution({
        agentId: 'flow-resume',
        executionId: 'exec-resume',
        nodeId: 'request_approval',
        inputValue: 'approve',
      })
    );

    const messages = store.getState().flowChat.chats['flow-resume'].messages;
    const progressMessage = messages.find((message) => message.model === 'flow-progress');

    expect(progressMessage).toBeTruthy();
    expect(progressMessage.metadata.executionId).toBe('exec-resume');
    expect(progressMessage.metadata.steps).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'msg-resumed',
          eventType: 'execution_resumed',
          isNotification: true,
          content: '↩ Resuming: Restart Pod / Deployment',
        }),
        expect.objectContaining({
          id: 'msg-tool-start',
          eventType: 'tool_call_start',
          isNotification: true,
          content: '🔍 **Calling tool:** `execute_remote_command`',
        }),
      ])
    );
    expect(messages.some((message) => message.model === 'flow-notification')).toBe(false);
  });

  it('deduplicates progress notification steps by id', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });
    const payload = {
      agentId: 'flow-progress-dedupe',
      executionId: 'exec-progress-dedupe',
      flowStatus: 'running',
      progress: { percentage: 25 },
      displayEvent: {
        id: 'evt-status-repeat',
        group: 'notification',
        eventType: 'rca_status_update',
        title: 'Rca Status Update',
        content: 'Stage(1/8): Processing Ticket Description...',
        status: 'running',
        isNotification: true,
        timestamp: '2026-06-03T09:53:40Z',
        raw: { executionId: 'exec-progress-dedupe' },
      },
    };

    state = flowChatReducer(state, upsertFlowProgressEvent(payload));
    state = flowChatReducer(
      state,
      upsertFlowProgressEvent({
        ...payload,
        progress: { percentage: 50 },
        displayEvent: {
          ...payload.displayEvent,
          content: 'Stage(1/8): Processing Ticket Description... updated',
          timestamp: '2026-06-03T09:53:41Z',
        },
      })
    );

    const progressMessage = state.chats['flow-progress-dedupe'].messages.find(
      (message) => message.model === 'flow-progress'
    );
    expect(progressMessage.metadata.steps).toHaveLength(1);
    expect(progressMessage.metadata.steps[0].content).toBe(
      'Stage(1/8): Processing Ticket Description... updated'
    );
  });

  it('keeps orphan visible notifications as standalone notification cards', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });

    state = flowChatReducer(
      state,
      addFlowNotification({
        agentId: 'flow-orphan-notification',
        notification: {
          event_id: 'evt-orphan',
          type: 'notification',
          event: { event_type: 'rca_status_update', priority: 'medium' },
          message: {
            show_in_conversation: true,
            content: 'Standalone notification',
          },
        },
      })
    );

    expect(state.chats['flow-orphan-notification'].messages).toEqual([
      expect.objectContaining({
        id: 'evt-orphan',
        model: 'flow-notification',
        data: 'Standalone notification',
      }),
    ]);
  });

  it('updates streaming message and upload progress attachment targets', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });

    state = flowChatReducer(state, {
      type: SEND_FLOW_PENDING,
      meta: {
        requestId: 'req-u',
        arg: {
          agentId: 'flow-6',
          message: 'upload this',
          fileAttachments: [{ id: 'f1', progress: 0 }],
          agent: {},
        },
      },
    });

    state = flowChatReducer(
      state,
      updateAgentStreamingMessage({
        agentId: 'flow-6',
        requestId: 'req-u',
        id: 'stream-1',
        content: 'partial',
        model: 'streaming',
      })
    );

    state = flowChatReducer(
      state,
      updateAgentStreamingMessage({
        agentId: 'flow-6',
        requestId: 'req-u',
        id: 'stream-1',
        content: 'final',
        model: 'flow',
      })
    );

    state = flowChatReducer(
      state,
      updateFileUploadProgress({
        agentId: 'flow-6',
        fileAttachments: [{ id: 'f1', progress: 100 }],
      })
    );

    expect(state.chats['flow-6'].messages.find((m) => m.id === 'stream-1').data).toBe('final');
    expect(state.chats['flow-6'].messages[0].fileAttachments[0].progress).toBe(100);
  });

  it('handles file upload/check status reducers only for flow agents', () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1700000000000);

    let state = flowChatReducer(undefined, { type: '@@INIT' });
    const files = [new File(['a'], 'a.txt', { type: 'text/plain' })];

    state = flowChatReducer(
      state,
      uploadAgentFiles.pending('u1', { agentId: 'flow-7', files, agent: { isFlow: false } })
    );
    expect(state.chats['flow-7']).toBeUndefined();

    state = flowChatReducer(
      state,
      uploadAgentFiles.pending('u2', { agentId: 'flow-7', files, agent: { isFlow: true } })
    );
    expect(state.chats['flow-7'].uploadedFiles).toHaveLength(1);

    state = flowChatReducer(
      state,
      uploadAgentFiles.fulfilled(
        {
          agentId: 'flow-7',
          files: [
            {
              name: 'a.txt',
              size: files[0].size,
              status: 'uploaded',
              fileMetadataId: 'meta-1',
              preview: { text: 'x' },
            },
          ],
        },
        'u2',
        { agentId: 'flow-7', files, agent: { isFlow: true } }
      )
    );
    expect(state.chats['flow-7'].uploadedFiles[0]).toEqual(
      expect.objectContaining({ fileMetadataId: 'meta-1', progress: 100 })
    );

    state = flowChatReducer(
      state,
      checkFilesStatus.fulfilled(
        {
          agentId: 'flow-7',
          statusResults: [{ file_metadata_id: 'meta-1', status: 'queued', error_message: null }],
        },
        'c1',
        { agentId: 'flow-7', fileMetadataIds: ['meta-1'], agent: { isFlow: true } }
      )
    );
    expect(state.chats['flow-7'].uploadedFiles[0].status).toBe('processing');

    state = flowChatReducer(
      state,
      checkFilesStatus.rejected(
        null,
        'c2',
        { agentId: 'flow-7', fileMetadataIds: ['meta-1'], agent: { isFlow: true } },
        { agentId: 'flow-7', error: 'status failed' }
      )
    );
    expect(state.chats['flow-7'].uploadedFiles[0].status).toBe('error');

    nowSpy.mockRestore();
  });

  it('handles resumeFlowExecution lifecycle and reset cleanup', () => {
    const file = new File(['z'], 'z.txt', { type: 'text/plain' });
    const ref = fileRegistry.register(file, 'ref-z');

    let state = flowChatReducer(undefined, { type: '@@INIT' });
    state = flowChatReducer(
      state,
      setUploadingFiles({
        agentId: 'flow-8',
        files: [{ id: 'f-z', name: 'z.txt', fileRefId: ref, status: 'completed', progress: 100 }],
      })
    );

    state = flowChatReducer(
      state,
      setFlowExecutionSnapshot({
        agentId: 'flow-8',
        executionId: 'exec-8',
        nodeStatuses: { node1: 'Executing' },
      })
    );

    state = flowChatReducer(
      state,
      resumeFlowExecution.pending('r1', {
        agentId: 'flow-8',
        executionId: 'exec-8',
        nodeId: 'node1',
        inputValue: 'approve',
      })
    );
    expect(state.chats['flow-8'].status).toBe('loading');

    state = flowChatReducer(
      state,
      resumeFlowExecution.fulfilled({ agentId: 'flow-8', awaitingApproval: null }, 'r1', {
        agentId: 'flow-8',
        executionId: 'exec-8',
        nodeId: 'node1',
        inputValue: 'approve',
      })
    );
    expect(state.chats['flow-8'].flowExecution.nodeStatuses.node1).toBe('Completed');

    state = flowChatReducer(
      state,
      resumeFlowExecution.rejected(
        null,
        'r2',
        { agentId: 'flow-8', executionId: 'exec-8', nodeId: 'node1', inputValue: 'reject' },
        null
      )
    );
    expect(state.chats['flow-8'].status).toBe('failed');

    state = flowChatReducer(state, resetChat({ agentId: 'flow-8' }));
    expect(state.chats['flow-8'].messages).toEqual([]);
    expect(fileRegistry.get('ref-z')).toBeNull();
  });

  it('finds matching approval owner by execution and node ids', () => {
    const chats = {
      a1: { flowExecution: { awaitingApproval: { executionId: 'e1', nodeId: 'n1' } } },
      a2: { flowExecution: { awaitingApproval: { executionId: 'e2', nodeId: 'n2' } } },
    };

    expect(findMatchingFlowApprovalAgentId(chats, 'e2', 'n2')).toBe('a2');
    expect(findMatchingFlowApprovalAgentId(chats, 'e2', 'n3')).toBeNull();
    expect(findMatchingFlowApprovalAgentId(chats, '', 'n2')).toBeNull();
  });
});
