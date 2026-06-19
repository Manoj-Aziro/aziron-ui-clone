// @ts-check
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const json = (value) => JSON.stringify(value, null, 2);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, content-type, cache-control, last-event-id, x-requested-with',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

const streamBody = [
  {
    event_type: 'thinking',
    id: 'dash-thinking',
    content:
      '```json\n{"tool_calls":[{"name":"coverage_search"}],"reasoning":"Checking deterministic coverage paths"}\n```',
    timestamp: '2026-06-18T09:00:00.000Z',
  },
  {
    event_type: 'tool_execution_start',
    id: 'dash-tool-start',
    content: '{"tool_name":"coverage_search"}',
    metadata: { tool_name: 'coverage_search' },
  },
  {
    event_type: 'tool_execution_complete',
    id: 'dash-tool-complete',
    content: '{"result":{"rows":2},"metadata":{"tool_name":"coverage_search"}}',
  },
  {
    event_type: 'voice_summary',
    id: 'dash-voice',
    content: 'Voice mode deterministic summary',
    model: 'coverage-model',
  },
  {
    type: 'node_started',
    execution_id: 'exec-dashboard',
    event: {
      type: 'node_started',
      node_id: 'node-dashboard',
      node_name: 'Dashboard Node',
      node_type: 'agent',
    },
    status: { flow_status: 'running', progress: { completed: 1, total: 3, percentage: 33 } },
    message: { content: 'Dashboard flow node started', show_in_conversation: true },
  },
  {
    id: 'dash-answer',
    content: 'Dashboard streamed answer',
    model: 'coverage-model',
    conversation_id: 'dash-conversation',
    usage: { total_tokens: 11 },
  },
  {
    event_type: 'stream_complete',
    id: 'dash-complete',
    metadata: { conversation_id: 'dash-conversation' },
  },
]
  .map((event) => `data: ${JSON.stringify(event)}\n\n`)
  .join('')
  .concat('data: [DONE]\n\n');

const responseBodyFor = (url, method = 'GET') => {
  const lower = url.toLowerCase();

  if (lower.includes('/api/v1/search')) {
    return { stream: true, body: streamBody };
  }

  if (lower.includes('/contexts')) {
    return {
      data: {
        uploaded_files: [
          { id: 'ctx-upload-pdf', name: 'Coverage Context.pdf', file_type: 'application/pdf', size: 2048 },
          { id: 'ctx-upload-txt', name: 'notes.txt', file_type: 'text/plain', size: 512 },
        ],
        vector_dbs: [
          {
            id: 'db-coverage',
            name: 'Coverage Knowledge',
            files: [{ id: 'ctx-vdb-csv', name: 'metrics.csv', file_type: 'text/csv', size: 1024 }],
          },
        ],
      },
    };
  }

  if (lower.includes('/env-variables') && lower.includes('/value')) {
    return { data: { value: 'vault-secret-value' } };
  }

  if (lower.includes('/env-variables')) {
    return {
      data: {
        env_variables: [
          { id: 'vault-1', key: 'ACCOUNT_ID', value: 'acct-coverage' },
          { id: 'vault-2', key: 'CUSTOMER_ID', value: 'cust-coverage' },
        ],
      },
    };
  }

  if (lower.includes('/users')) {
    return {
      users: [
        { id: 'user-1', name: 'Ada Coverage', email: 'ada.coverage@example.com' },
        { id: 'user-2', first_name: 'Grace', last_name: 'Hopper', email: 'grace@example.com' },
      ],
      items: [{ id: 'user-1', name: 'Ada Coverage', email: 'ada.coverage@example.com' }],
      data: [{ id: 'user-1', name: 'Ada Coverage', email: 'ada.coverage@example.com' }],
    };
  }

  if (lower.includes('/vectordb') && method === 'POST' && !lower.includes('/upload')) {
    return {
      data: {
        id: 'hub-created',
        name: 'Created Coverage Hub',
        collection: 'created_coverage_hub',
        collections: [{ name: 'created_coverage_hub' }],
      },
    };
  }

  if (lower.includes('/vectordb')) {
    return {
      data: [
        {
          id: 'db-coverage',
          name: 'Coverage Knowledge',
          collection: 'coverage_collection',
          collections: [{ id: 'col-coverage', name: 'coverage_collection' }],
        },
      ],
      items: [
        {
          id: 'db-coverage',
          name: 'Coverage Knowledge',
          collections: [{ id: 'col-coverage', name: 'coverage_collection' }],
        },
      ],
      ok: true,
    };
  }

  if (lower.includes('/conversations')) {
    return {
      conversations: [
        { id: 'conversation-1', agent_id: 'agent-deep', title: 'Coverage history', updated_at: '2026-06-18T09:00:00.000Z' },
      ],
      messages: [
        { id: 'hist-user', sender: 'user', data: 'Historical prompt', content: 'Historical prompt' },
        { id: 'hist-agent', sender: 'agent', data: 'Historical answer', content: 'Historical answer' },
      ],
      page: 1,
      total_pages: 1,
      page_size: 10,
    };
  }

  if (lower.includes('/files') && lower.includes('/status')) {
    return {
      statusResults: [{ fileMetadataId: 'file-meta-1', status: 'completed' }],
      data: [{ fileMetadataId: 'file-meta-1', status: 'completed' }],
    };
  }

  if (lower.includes('/artifacts') || lower.includes('/notebooks/data/')) {
    return { ok: true, data: 'artifact' };
  }

  if (lower.includes('/publish') || lower.includes('/upload')) {
    return { ok: true, data: { id: 'coverage-result' }, files: [{ id: 'file-meta-1', status: 'completed' }] };
  }

  if (lower.includes('/agents')) {
    return {
      ok: true,
      data: [{ id: 'agent-deep', name: 'Coverage Agent', provider: 'openai', status: 'active' }],
      agents: [{ id: 'agent-deep', name: 'Coverage Agent', provider: 'openai', status: 'active' }],
    };
  }

  return {
    ok: true,
    id: 'coverage-id',
    data: [{ id: 'coverage-id', name: 'Coverage Row', status: 'active' }],
    items: [{ id: 'coverage-id', name: 'Coverage Row', status: 'active' }],
    results: [{ id: 'coverage-id', name: 'Coverage Row', status: 'active' }],
    total: 1,
  };
};

async function installRoutes(page) {
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = request.url();
    const method = request.method();

    if (method === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: corsHeaders, body: '' });
    }

    const body = responseBodyFor(url, method);
    if (body.stream) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        contentType: 'text/event-stream',
        body: body.body,
      });
    }

    return route.fulfill({
      status: 200,
      headers: corsHeaders,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
  });
}

test.describe('Agent and chat deep E2E coverage exerciser', () => {
  test('renders, interacts with, and reduces high-value agent/chat modules', async ({ page }) => {
    test.setTimeout(180000);
    await installRoutes(page);
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseAgentChatDeepCoverage } = await import(
        '/e2e/fixtures/agent-chat-deep-coverage-exerciser.jsx'
      );
      return exerciseAgentChatDeepCoverage();
    });

    expect(summary.modules, json(summary)).toBeGreaterThanOrEqual(14);
    expect(summary.mounted, json(summary)).toBeGreaterThanOrEqual(7);
    expect(summary.utilities, json(summary)).toBeGreaterThanOrEqual(20);
    expect(summary.redux, json(summary)).toBeGreaterThanOrEqual(12);
  });
});
