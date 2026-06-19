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

const agentStreamBody = [
  {
    event_type: 'thinking',
    id: 'sidebar-thinking',
    content:
      '```json\n{"reasoning":"Reading sidebar coverage state","tool_calls":[{"name":"coverage_lookup"}]}\n```',
    timestamp: '2026-06-19T09:00:00.000Z',
  },
  {
    event_type: 'tool_execution_complete',
    id: 'sidebar-tool-complete',
    content: '{"result":{"tool_name":"coverage_lookup","rows":3}}',
    metadata: { tool_name: 'coverage_lookup' },
  },
  {
    id: 'sidebar-answer',
    content: 'Sidebar coverage streamed answer',
    model: 'coverage-model',
    conversation_id: 'conversation-ready',
    usage: { total_tokens: 17 },
  },
  {
    event_type: 'stream_complete',
    id: 'sidebar-complete',
    metadata: { conversation_id: 'conversation-ready' },
  },
]
  .map((event) => `data: ${JSON.stringify(event)}\n\n`)
  .join('')
  .concat('data: [DONE]\n\n');

const resumeStreamBody = [
  {
    type: 'event',
    execution_id: 'exec-approval',
    event: {
      type: 'node_completed',
      node_id: 'node-approval',
      node_name: 'Approval Node',
      node_type: 'human_approval',
    },
    status: { flow_status: 'completed', progress: { completed: 1, total: 1, percentage: 100 } },
    message: { content: 'Approval resolved', show_in_conversation: true },
  },
]
  .map((event) => `data: ${JSON.stringify(event)}\n\n`)
  .join('')
  .concat('data: [DONE]\n\n');

const users = [
  { id: 'user-1', name: 'Ada Coverage', email: 'ada.coverage@example.com' },
  { id: 'user-2', first_name: 'Grace', last_name: 'Hopper', email: 'grace@example.com' },
  { id: 'user-3', username: 'Linus', email: 'linus@example.com' },
];

const responseBodyFor = (url, method = 'GET') => {
  const parsed = new URL(url);
  const lowerPath = parsed.pathname.toLowerCase();

  if (lowerPath.includes('/stream')) {
    return {
      stream: true,
      body: lowerPath.includes('/resume/') ? resumeStreamBody : agentStreamBody,
    };
  }

  if (lowerPath.includes('/contexts')) {
    return {
      data: {
        uploaded_files: [
          {
            id: 'ctx-upload-pdf',
            name: 'Sidebar Context.pdf',
            file_type: 'application/pdf',
            size: 2048,
          },
        ],
        vector_dbs: [
          {
            id: 'db-coverage',
            name: 'Coverage Knowledge',
            files: [
              { id: 'ctx-vdb-csv', name: 'metrics.csv', file_type: 'text/csv', size: 1024 },
            ],
          },
        ],
      },
    };
  }

  if (lowerPath.includes('/env-variables') && lowerPath.endsWith('/value')) {
    return { data: { value: 'vault-secret-value' } };
  }

  if (lowerPath.includes('/env-variables')) {
    return {
      data: {
        env_variables: [
          { id: 'vault-1', key: 'ACCOUNT_ID', value: 'acct-sidebar' },
          { id: 'vault-2', key: 'CUSTOMER_ID', value: 'cust-sidebar' },
        ],
      },
    };
  }

  if (lowerPath.includes('/users')) {
    return { users, items: users, data: users };
  }

  if (lowerPath.includes('/files/') && lowerPath.includes('/status')) {
    const fileId = lowerPath.split('/files/')[1]?.split('/status')[0] || 'file-meta-ready';
    return { file_metadata_id: fileId, status: 'completed' };
  }

  if (lowerPath.includes('/files/') && lowerPath.includes('/content')) {
    const fileId = lowerPath.split('/files/')[1]?.split('/content')[0] || 'file-meta-history';
    return {
      file_id: fileId,
      filename: 'history.txt',
      content_type: 'text/plain',
      size: 12,
      base64_content: 'aGlzdG9yeQ==',
    };
  }

  if (lowerPath.includes('/files/upload')) {
    return {
      files: [
        {
          file_metadata_id: 'file-meta-uploaded',
          file_name: 'sidebar-upload.txt',
          status: 'uploaded',
        },
      ],
    };
  }

  if (lowerPath.includes('/vectordb/') && lowerPath.includes('/collections')) {
    return {
      data: {
        collections: [
          { id: 'col-coverage', name: 'coverage_collection' },
          { id: 'col-secondary', name: 'secondary_collection' },
        ],
      },
    };
  }

  if (lowerPath.includes('/vectordb/') && lowerPath.includes('/upload/multiple')) {
    return { ok: true, data: { uploaded: 1 } };
  }

  if (lowerPath.endsWith('/vectordb') && method === 'POST') {
    return {
      data: {
        id: 'hub-created',
        name: 'Created Sidebar Hub',
        collection: 'created_sidebar_hub',
        collections: [{ id: 'col-created', name: 'created_sidebar_hub' }],
      },
    };
  }

  if (lowerPath.endsWith('/vectordb')) {
    return {
      data: [
        {
          id: 'db-coverage',
          name: 'Coverage Knowledge',
          collection: 'coverage_collection',
          collections: [{ id: 'col-coverage', name: 'coverage_collection' }],
        },
        {
          id: 'db-secondary',
          name: 'Secondary Knowledge',
          collection: 'secondary_collection',
          collections: [{ id: 'col-secondary', name: 'secondary_collection' }],
        },
      ],
    };
  }

  if (lowerPath.endsWith('/conversations')) {
    return {
      conversations: [
        {
          id: 'conversation-ready',
          agent_id: 'sidebar-history-agent',
          user_id: 'coverage-user',
          title: 'Ready conversation',
          updated_at: '2026-06-19T09:00:00.000Z',
        },
        {
          id: 'conversation-alt',
          agent_id: 'sidebar-history-agent',
          user_id: 'coverage-user',
          title: 'Alternate conversation',
          updated_at: '2026-06-18T09:00:00.000Z',
        },
      ],
      page: Number(parsed.searchParams.get('page') || 1),
      total_pages: 2,
      page_size: 10,
    };
  }

  if (lowerPath.includes('/conversations/')) {
    return {
      id: 'conversation-ready',
      agent_id: 'sidebar-history-agent',
      user_id: 'coverage-user',
      title: 'Ready conversation',
      messages: [
        {
          id: 'hist-user',
          role: 'user',
          message: 'Use {{ACCOUNT_ID}} with the uploaded file',
          metadata: { uploaded_file_ids: ['file-meta-history'] },
          sequence: 1,
          created_at: '2026-06-19T09:00:00.000Z',
        },
        {
          id: 'hist-thinking',
          role: 'assistant',
          content: '```json\n{"reasoning":"History reasoning"}\n```',
          metadata: { event_type: 'thinking', model: 'stream-event' },
          sequence: 2,
          created_at: '2026-06-19T09:00:01.000Z',
        },
        {
          id: 'hist-tool',
          role: 'tool',
          content: '{"result":{"ok":true}}',
          metadata: { tool_name: 'history_lookup', model: 'stream-event' },
          sequence: 3,
          created_at: '2026-06-19T09:00:02.000Z',
        },
        {
          id: 'hist-agent',
          role: 'assistant',
          content: 'Historical sidebar answer',
          metadata: { model: 'coverage-model' },
          sequence: 4,
          created_at: '2026-06-19T09:00:03.000Z',
        },
      ],
    };
  }

  if (lowerPath.includes('/agents')) {
    return {
      ok: true,
      data: [{ id: 'sidebar-history-agent', name: 'Sidebar History Agent', status: 'active' }],
      agents: [{ id: 'sidebar-history-agent', name: 'Sidebar History Agent', status: 'active' }],
    };
  }

  return {
    ok: true,
    id: 'sidebar-coverage-id',
    data: [{ id: 'sidebar-coverage-id', name: 'Sidebar Coverage Row' }],
    items: [{ id: 'sidebar-coverage-id', name: 'Sidebar Coverage Row' }],
    results: [{ id: 'sidebar-coverage-id', name: 'Sidebar Coverage Row' }],
    total: 1,
  };
};

async function installRoutes(page) {
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const method = request.method();

    if (method === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: corsHeaders, body: '' });
    }

    const body = responseBodyFor(request.url(), method);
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

test.describe('Agent sidebar focused E2E coverage exerciser', () => {
  test('drives deterministic sidebar, mentions, status, and knowledge hub branches', async ({
    page,
  }) => {
    test.setTimeout(180000);
    await installRoutes(page);
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseAgentSidebarCoverage } = await import(
        '/e2e/fixtures/agent-sidebar-coverage-exerciser.jsx'
      );
      return exerciseAgentSidebarCoverage();
    });

    expect(summary.modules, json(summary)).toBe(4);
    expect(summary.helpers, json(summary)).toBeGreaterThanOrEqual(9);
    expect(summary.mounted, json(summary)).toBeGreaterThanOrEqual(4);
    expect(summary.interactions, json(summary)).toBeGreaterThanOrEqual(24);
    expect(summary.failed, json(summary)).toHaveLength(0);
  });
});
