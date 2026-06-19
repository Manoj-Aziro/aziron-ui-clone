// @ts-check
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, content-type, cache-control, last-event-id, x-requested-with',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

const json = (value) => JSON.stringify(value, null, 2);

const sseBody = (events, { includeDone = true } = {}) =>
  `${events
    .map((event) => {
      if (typeof event === 'string') return event;
      const prefix = event.event ? `event: ${event.event}\n` : '';
      return `${prefix}data: ${JSON.stringify(event.data)}\n\n`;
    })
    .join('')}${includeDone ? 'data: [DONE]\n\n' : ''}`;

const flowNodeInput = {
  node_config: {
    body: {
      prompt: 'Approve the coverage run?',
      attachments: [
        {
          contentType: 'application/vnd.microsoft.card.adaptive',
          content: {
            type: 'AdaptiveCard',
            body: [{ type: 'TextBlock', text: 'Coverage approval' }],
          },
        },
      ],
    },
  },
};

const flowEvents = ({ completed = false, failed = false, approval = false } = {}) => {
  const baseEvents = [
    {
      type: 'notification',
      execution_id: 'exec-flow',
      event: {
        type: 'node_started',
        node_id: 'node-input',
        node_name: 'Input Node',
        node_type: 'input',
        node_input: flowNodeInput,
        priority: 'medium',
      },
      status: { flow_status: 'running', progress: { completed: 1, total: 3 } },
      message: { content: 'Input node started', show_in_conversation: true },
    },
    {
      type: 'event',
      execution_id: 'exec-flow',
      event: {
        type: 'node_progress',
        node_id: 'node-ml',
        node_name: 'Notebook Node',
        node_type: 'ml_notebook',
        panel: { kind: 'metric', title: 'Accuracy', value: 0.91 },
      },
      status: { flow_status: 'running', progress: { completed: 2, total: 3 } },
    },
    {
      type: 'event',
      execution_id: 'exec-flow',
      event: {
        type: 'node_completed',
        node_id: 'node-ml',
        node_name: 'Notebook Node',
        node_type: 'ml_notebook',
        node_input: flowNodeInput,
        node_output: JSON.stringify({
          output: {
            metrics: { accuracy: 0.91 },
            artifact_path: '/tmp/coverage-artifact.json',
            panels: [{ kind: 'table', title: 'Rows', rows: [{ id: 1 }] }],
          },
        }),
      },
      status: { flow_status: 'running', progress: { completed: 3, total: 3 } },
    },
  ];

  if (approval) {
    baseEvents.push({
      type: 'notification',
      execution_id: 'exec-flow',
      event: {
        type: 'input_required',
        node_id: 'node-approval',
        node_name: 'Approval Node',
        node_type: 'input',
        input_request: {
          prompt: 'Approve?',
          input_type: 'text',
          default_value: 'approve',
          options: ['approve', 'reject'],
        },
        priority: 'high',
      },
      message: { content: 'Approval required', show_in_conversation: true },
      status: { flow_status: 'running' },
    });
    return baseEvents.map((data) => ({ data }));
  }

  if (failed) {
    baseEvents.push({
      type: 'event',
      execution_id: 'exec-flow',
      event: {
        type: 'flow_failed',
        error: { message: 'Coverage flow failed', code: 'COVERAGE_FAILURE' },
      },
      status: { flow_status: 'failed', error_message: 'Coverage flow failed' },
    });
    return baseEvents.map((data) => ({ data }));
  }

  if (completed) {
    baseEvents.push({
      type: 'event',
      execution_id: 'exec-flow',
      event: { type: 'flow_completed' },
      status: { flow_status: 'completed' },
    });
    return baseEvents.map((data) => ({ data }));
  }

  baseEvents.push({
    event_type: 'agent_response_complete',
    id: 'flow-agent-response',
    model: 'flow-model',
    content: 'Flow agent final response',
    conversation_id: 'flow-conversation-1',
  });

  return baseEvents.map((data) => ({ data }));
};

const agentEvents = [
  { data: { event_type: 'create_conversation', conversation_id: 'agent-conversation-1' } },
  {
    data: {
      event_type: 'thinking',
      id: 'thinking-card',
      content: '```json\n{"tool_calls":[{"name":"search"}],"reasoning":"Checking coverage"}\n```',
      visual_status: 'thinking',
    },
  },
  {
    data: {
      event_type: 'tool_execution_complete',
      id: 'tool-card',
      content: '{"tool_name":"coverage_lookup","result":{"ok":true}}',
      progress_pct: 100,
    },
  },
  { data: { type: 'voice_summary', content: 'Voice mode summary' } },
  {
    data: {
      event_type: 'agent_response_complete',
      id: 'agent-message-1',
      model: 'coverage-agent-model',
      content: 'Coverage agent final response',
      usage: { total_tokens: 9 },
    },
  },
];

const flowGenerationEvents = [
  {
    data: {
      type: 'event',
      event: {
        type: 'flow_created',
        details: { flow_id: 'created-flow-1', name: 'Generated Coverage Flow' },
      },
      data: { id: 'created-flow-1', name: 'Generated Coverage Flow' },
      status: { flow_status: 'completed' },
    },
  },
];

const resumeEvents = [
  {
    data: {
      type: 'event',
      execution_id: 'exec-flow',
      event: {
        type: 'input_required',
        node_id: 'node-next',
        node_name: 'Next Approval',
        node_type: 'input',
        input_request: {
          prompt: 'Second approval?',
          input_type: 'text',
          options: ['yes', 'no'],
        },
      },
      status: { flow_status: 'running' },
    },
  },
  {
    data: {
      type: 'notification',
      execution_id: 'exec-flow',
      event: {
        type: 'node_completed',
        node_id: 'node-next',
        node_name: 'Next Approval',
        priority: 'medium',
      },
      message: { content: 'Approval accepted', show_in_conversation: true },
      status: { flow_status: 'running' },
    },
  },
];

const executionConversationBody = [
  {
    event: 'message',
    data: {
      id: 'watch-notification',
      event_type: 'notification',
      execution_id: 'exec-watch',
      flow_id: 'flow-watch',
      node_id: 'node-watch',
      node_name: 'Watch Node',
      message: 'Watch notification',
      created_at: '2026-06-18T00:00:00.000Z',
    },
  },
  {
    event: 'message',
    data: {
      id: 'watch-input',
      event_type: 'input_required',
      execution_id: 'exec-watch',
      node_id: 'node-watch',
      node_name: 'Watch Node',
      message: 'Need input',
      metadata: { node_type: 'input', options: ['approve'] },
      created_at: '2026-06-18T00:00:01.000Z',
    },
  },
  {
    event: 'message',
    data: {
      id: 'watch-agent-input',
      event_type: 'agent_input',
      execution_id: 'exec-watch',
      message: 'Hidden prompt',
    },
  },
  { event: 'done', data: { status: 'completed' } },
];

const uploadPreviewEvent = {
  type: 'notification',
  execution_id: 'exec-upload',
  event: {
    type: 'resume_json_preview',
    node_id: 'node-upload',
    priority: 'high',
  },
  message: {
    show_in_conversation: true,
    content: JSON.stringify({
      name: 'Coverage Resume',
      type: 'application/pdf',
      size: 128,
      data: { sections: [{ title: 'Experience' }] },
      metadata: { viewType: 'preview', title: 'Coverage Resume', type: 'resume', size: 128 },
    }),
  },
  status: { flow_status: 'running' },
};

const responseFor = (request) => {
  const url = request.url();
  const lower = url.toLowerCase();
  const method = request.method();
  const contentType = request.headers()['content-type'] || '';
  const postData = request.postData() || '';

  if (method === 'OPTIONS') {
    return { status: 204, contentType: 'text/plain', body: '' };
  }

  if (lower.includes('/vectordb/') && lower.includes('/collections')) {
    return {
      contentType: 'application/json',
      body: JSON.stringify({ data: { collections: [{ id: 'collection-1' }] } }),
    };
  }

  if (lower.includes('/files/upload')) {
    return {
      contentType: 'application/json',
      body: JSON.stringify({
        files: [
          {
            file_metadata_id: 'file-meta-state',
            file_name: 'state-coverage.txt',
            status: 'uploaded',
          },
        ],
      }),
    };
  }

  if (lower.includes('/files/') && lower.includes('/status')) {
    return {
      contentType: 'application/json',
      body: JSON.stringify({
        file_metadata_id: 'file-meta-state',
        status: 'completed',
        error_message: null,
      }),
    };
  }

  if (lower.includes('/generate-flow-dynamic')) {
    return {
      contentType: 'text/event-stream',
      body: sseBody(flowGenerationEvents),
    };
  }

  if (lower.includes('/resume/') && lower.includes('/stream')) {
    return {
      contentType: 'text/event-stream',
      body: sseBody(resumeEvents),
    };
  }

  if (lower.includes('/executions/') && lower.includes('/stream')) {
    return {
      contentType: 'text/event-stream',
      body: sseBody(executionConversationBody, { includeDone: false }),
    };
  }

  if (lower.includes('/flows/') && lower.includes('/execute/stream')) {
    if (contentType.includes('multipart/form-data')) {
      return {
        contentType: 'text/event-stream',
        body: sseBody([{ data: uploadPreviewEvent }]),
      };
    }

    return {
      contentType: 'text/event-stream',
      body: sseBody(
        flowEvents({
          completed: postData.includes('complete-flow'),
          failed: postData.includes('fail-flow'),
          approval: postData.includes('approval-flow'),
        })
      ),
    };
  }

  if (lower.includes('/agents/') && lower.includes('/stream')) {
    if (contentType.includes('multipart/form-data')) {
      return {
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'agent-upload-message',
          content: JSON.stringify({
            metadata: { viewType: 'preview', title: 'Uploaded Coverage File', type: 'resume' },
            data: { sections: [{ title: 'Summary' }] },
          }),
          conversation_id: 'agent-upload-conversation',
          model: 'document-processor',
          usage: { total_tokens: 4 },
        }),
      };
    }

    return {
      contentType: 'text/event-stream',
      body: sseBody(agentEvents),
    };
  }

  if (lower.includes('/vectordb/') && lower.includes('/chat')) {
    return {
      contentType: 'text/event-stream',
      body: sseBody(agentEvents),
    };
  }

  return {
    contentType: 'application/json',
    body: JSON.stringify({
      ok: true,
      data: [{ id: 'coverage-row', name: 'Coverage Row' }],
      files: [{ file_metadata_id: 'file-meta-state', file_name: 'state-coverage.txt' }],
    }),
  };
};

test.describe('E2E Redux state and thunk coverage exerciser', () => {
  test('drives chat, flow, file and SSE state modules in the browser', async ({ page }) => {
    test.setTimeout(240000);

    await page.route('**/api/**', (route) => {
      const response = responseFor(route.request());
      return route.fulfill({
        status: response.status || 200,
        contentType: response.contentType,
        headers: corsHeaders,
        body: response.body,
      });
    });

    await gotoCoverageHarness(page);

    const result = await page.evaluate(async () => {
      const { exerciseReduxStateAndThunkCoverage } = await import(
        '/e2e/fixtures/state-coverage-exerciser.jsx'
      );
      return exerciseReduxStateAndThunkCoverage();
    });

    const summary = json(result);
    expect(result.modulesLoaded, summary).toBeGreaterThan(8);
    expect(result.plainActions, summary).toBeGreaterThan(55);
    expect(result.thunksSettled, summary).toBeGreaterThan(12);
    expect(result.executorResults, summary).toBeGreaterThan(3);
    expect(result.sseEvents, summary).toBeGreaterThan(2);
    expect(result.unexpectedErrors, summary).toEqual([]);
  });
});
