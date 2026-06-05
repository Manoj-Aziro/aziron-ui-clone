import { describe, expect, it } from 'vitest';

import dashboardChatReducer, {
  addMessage,
  hydrateFromStorage,
  upsertDashboardFlowProgressEvent,
  upsertStreamingAssistantMessage,
} from '../dashboardChatSlice';

describe('dashboardChatSlice flow progress handling', () => {
  it('upserts flow progress events into one dashboard message per execution', () => {
    let state = dashboardChatReducer(undefined, { type: '@@INIT' });

    state = dashboardChatReducer(
      state,
      upsertDashboardFlowProgressEvent({
        conversationId: 'conv-flow',
        executionId: 'exec-flow',
        flowStatus: 'running',
        progress: { completed_nodes: 0, total_nodes: 2, percentage: 0 },
        displayEvent: {
          id: 'evt-start',
          eventType: 'node_started',
          title: 'Started: Analyze (Agent Call)',
          content: '',
          status: 'running',
          nodeId: 'analyze',
          nodeName: 'Analyze',
          nodeType: 'agent_call',
          timestamp: '2026-06-05T12:00:00Z',
          raw: { executionId: 'exec-flow' },
        },
      })
    );

    state = dashboardChatReducer(
      state,
      upsertDashboardFlowProgressEvent({
        conversationId: 'conv-flow',
        executionId: 'exec-flow',
        flowStatus: 'running',
        progress: { completed_nodes: 1, total_nodes: 2, percentage: 50 },
        displayEvent: {
          id: 'evt-complete',
          eventType: 'node_completed',
          title: 'Completed: Analyze (Agent Call)',
          content: '```json\n{"ok":true}\n```',
          status: 'completed',
          nodeId: 'analyze',
          nodeName: 'Analyze',
          nodeType: 'agent_call',
          timestamp: '2026-06-05T12:00:01Z',
          raw: { executionId: 'exec-flow' },
        },
      })
    );

    state = dashboardChatReducer(
      state,
      upsertDashboardFlowProgressEvent({
        conversationId: 'conv-flow',
        executionId: 'exec-flow',
        flowStatus: 'failed',
        progress: { completed_nodes: 1, failed_nodes: 1, total_nodes: 2, percentage: 50 },
        displayEvent: {
          id: 'evt-complete',
          eventType: 'node_completed',
          title: 'Completed: Analyze (Agent Call)',
          content: '```json\n{"ok":true,"updated":true}\n```',
          status: 'completed',
          nodeId: 'analyze',
          nodeName: 'Analyze',
          nodeType: 'agent_call',
          timestamp: '2026-06-05T12:00:02Z',
          raw: { executionId: 'exec-flow' },
        },
      })
    );

    const conversation = state.conversations['conv-flow'];
    const progressMessages = conversation.messages.filter(
      (message) => message.model === 'flow-progress'
    );

    expect(progressMessages).toHaveLength(1);
    expect(progressMessages[0]).toMatchObject({
      role: 'assistant',
      content: '',
      model: 'flow-progress',
      error: false,
      metadata: {
        executionId: 'exec-flow',
        flowStatus: 'failed',
        progress: { failed_nodes: 1, percentage: 50 },
      },
    });
    expect(progressMessages[0].metadata.steps).toHaveLength(2);
    expect(progressMessages[0].metadata.steps[1]).toMatchObject({
      id: 'evt-complete',
      content: '```json\n{"ok":true,"updated":true}\n```',
    });
  });

  it('does not break normal dashboard message and streaming assistant updates', () => {
    let state = dashboardChatReducer(undefined, { type: '@@INIT' });

    state = dashboardChatReducer(
      state,
      addMessage({
        conversationId: 'conv-normal',
        message: {
          id: 'user-1',
          role: 'user',
          content: 'hello',
        },
      })
    );
    state = dashboardChatReducer(
      state,
      upsertStreamingAssistantMessage({
        conversationId: 'conv-normal',
        messageId: 'assistant-1',
        content: 'hi there',
        metadata: { streaming: true, model: 'test-model' },
      })
    );

    expect(state.conversations['conv-normal'].messages).toEqual([
      expect.objectContaining({ id: 'user-1', role: 'user', content: 'hello' }),
      expect.objectContaining({
        id: 'assistant-1',
        role: 'assistant',
        content: 'hi there',
        metadata: { streaming: true, model: 'test-model' },
      }),
    ]);
  });

  it('preserves flow-progress model during dashboard hydration', () => {
    const state = dashboardChatReducer(
      undefined,
      hydrateFromStorage({
        conversations: {
          'conv-stored': {
            id: 'conv-stored',
            messages: [
              {
                id: 'flow-progress-exec-stored',
                role: 'assistant',
                content: '',
                model: 'flow-progress',
                metadata: {
                  executionId: 'exec-stored',
                  steps: [{ id: 'evt-stored', title: 'Flow started' }],
                },
              },
            ],
          },
        },
        conversationOrder: ['conv-stored'],
        activeConversationId: 'conv-stored',
      })
    );

    expect(state.conversations['conv-stored'].messages[0]).toMatchObject({
      id: 'flow-progress-exec-stored',
      model: 'flow-progress',
      metadata: {
        executionId: 'exec-stored',
        steps: [{ id: 'evt-stored', title: 'Flow started' }],
      },
    });
  });
});
