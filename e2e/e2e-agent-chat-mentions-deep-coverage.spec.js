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

const usersPage = (offset = 0) => {
  const base = Array.from({ length: offset === 0 ? 30 : 2 }, (_, index) => {
    const n = offset + index + 1;
    return {
      id: `user-${n}`,
      name: n === 1 ? 'Ada Coverage' : `Coverage User ${n}`,
      first_name: n === 1 ? 'Ada' : 'Coverage',
      last_name: n === 1 ? 'Coverage' : `User ${n}`,
      email: n === 1 ? 'ada.coverage@example.com' : `coverage.user.${n}@example.com`,
      color: n % 2 === 0 ? '#2563eb' : '#7c3aed',
    };
  });

  return { users: base, items: base, data: base };
};

const streamBody = [
  {
    event_type: 'thinking',
    id: 'mentions-thinking',
    content: '```json\n{"reasoning":"Checking mentions coverage paths"}\n```',
  },
  {
    event_type: 'tool_execution_start',
    id: 'mentions-tool-start',
    content: '{"tool_name":"mentions_lookup"}',
    metadata: { tool_name: 'mentions_lookup' },
  },
  {
    event_type: 'tool_execution_complete',
    id: 'mentions-tool-complete',
    content: '{"result":{"ok":true},"metadata":{"tool_name":"mentions_lookup"}}',
  },
  {
    id: 'mentions-answer',
    content: 'Mentions coverage answer',
    model: 'coverage-model',
    conversation_id: 'conversation-active',
  },
  {
    event_type: 'stream_complete',
    id: 'mentions-complete',
    metadata: { conversation_id: 'conversation-active' },
  },
]
  .map((event) => `data: ${JSON.stringify(event)}\n\n`)
  .join('')
  .concat('data: [DONE]\n\n');

const responseBodyFor = (url, method = 'GET', postData = '') => {
  const lower = url.toLowerCase();
  const offsetMatch = lower.match(/[?&]offset=(\d+)/);
  const offset = offsetMatch ? Number(offsetMatch[1]) : 0;

  if (lower.includes('/api/v1/search')) {
    return { stream: true, body: streamBody };
  }

  if (lower.includes('/users')) {
    return usersPage(offset);
  }

  if (lower.includes('/env-variables') && lower.includes('/value')) {
    return { data: { value: 'vault-secret-value' } };
  }

  if (lower.includes('/env-variables') && method === 'POST') {
    let parsed = {};
    try {
      parsed = postData ? JSON.parse(postData) : {};
    } catch {
      parsed = {};
    }
    return {
      data: {
        key: parsed.key || 'CREATED_SECRET',
        value: parsed.value || 'created value',
        category: parsed.category || 'workspace',
      },
    };
  }

  if (lower.includes('/env-variables')) {
    return {
      data: {
        env_variables: [
          { id: 'vault-1', key: 'ACCOUNT_ID', value: 'acct-coverage', category: 'workspace' },
          { id: 'vault-2', key: 'CUSTOMER_ID', value: 'cust-coverage', category: 'project' },
        ],
      },
    };
  }

  if (lower.includes('/contexts')) {
    return {
      data: {
        uploaded_files: [
          {
            id: 'ctx-upload-pdf',
            name: 'Coverage Context.pdf',
            file_type: 'application/pdf',
            size: 2048,
          },
          {
            id: 'ctx-upload-txt',
            name: 'notes.txt',
            file_type: 'text/plain',
            size: 512,
          },
        ],
        vector_dbs: [
          {
            id: 'db-coverage',
            name: 'Coverage Knowledge',
            files: [
              {
                id: 'ctx-vdb-csv',
                name: 'metrics.csv',
                file_type: 'text/csv',
                size: 1024,
              },
            ],
          },
        ],
      },
    };
  }

  if (lower.includes('/vectordb') && lower.includes('/collections')) {
    return { data: { collections: [{ id: 'col-coverage', name: 'coverage_collection' }] } };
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
    };
  }

  if (lower.includes('/conversations/conversation-history')) {
    return {
      id: 'conversation-history',
      agent_id: 'agent-mentions',
      user_id: 'coverage-user',
      title: 'Mentions history',
      messages: [
        {
          id: 'hist-user',
          sender: 'user',
          data: 'Historical prompt with {{ACCOUNT_ID}}',
          content: 'Historical prompt with {{ACCOUNT_ID}}',
        },
        {
          id: 'hist-agent',
          sender: 'agent',
          data: 'Historical answer',
          content: 'Historical answer',
          metadata: {
            native_file_inputs: [
              {
                file_id: 'hist-file',
                file_name: 'history.txt',
                mime_type: 'text/plain',
                base64_data: 'aGlzdG9yeQ==',
              },
            ],
          },
        },
      ],
    };
  }

  if (lower.includes('/conversations')) {
    return {
      conversations: [
        {
          id: 'conversation-history',
          agent_id: 'agent-mentions',
          title: 'Mentions history',
          updated_at: '2026-06-18T09:00:00.000Z',
        },
      ],
      page: 1,
      total_pages: 2,
      page_size: 10,
    };
  }

  if (lower.includes('/files') && lower.includes('/status')) {
    return {
      statusResults: [{ fileMetadataId: 'file-meta-mentions', status: 'completed' }],
      data: [{ fileMetadataId: 'file-meta-mentions', status: 'completed' }],
    };
  }

  if (lower.includes('/files') && lower.includes('/content')) {
    return {
      base64_content: 'ZmlsZSBjb250ZW50',
      content_type: 'text/plain',
      filename: 'history.txt',
      size: 12,
    };
  }

  if (lower.includes('/upload')) {
    return {
      ok: true,
      files: [
        {
          id: 'file-uploaded',
          name: 'upload.txt',
          status: 'completed',
          fileMetadataId: 'file-meta-mentions',
        },
      ],
    };
  }

  if (lower.includes('/agents')) {
    return {
      ok: true,
      data: [{ id: 'agent-mentions', name: 'Mentions Coverage Agent', provider: 'openai' }],
      agents: [{ id: 'agent-mentions', name: 'Mentions Coverage Agent', provider: 'openai' }],
    };
  }

  return {
    ok: true,
    id: 'coverage-id',
    data: [{ id: 'coverage-id', name: 'Coverage Row', status: 'active' }],
    items: [{ id: 'coverage-id', name: 'Coverage Row', status: 'active' }],
    results: [{ id: 'coverage-id', name: 'Coverage Row', status: 'active' }],
  };
};

async function installRoutes(page) {
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const method = request.method();
    const url = request.url();

    if (method === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: corsHeaders, body: '' });
    }

    const body = responseBodyFor(url, method, request.postData() || '');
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

test.describe('Agent chat mentions deep E2E coverage exerciser', () => {
  test('drives real mentions editor and agent sidebar paths', async ({ page }) => {
    test.setTimeout(180000);
    await installRoutes(page);
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseAgentChatMentionsDeepCoverage } = await import(
        '/e2e/fixtures/agent-chat-mentions-deep-coverage-exerciser.jsx'
      );
      return exerciseAgentChatMentionsDeepCoverage();
    });

    expect(summary.modules, json(summary)).toBeGreaterThanOrEqual(2);
    expect(summary.editor.interactions, json(summary)).toBeGreaterThanOrEqual(6);
    expect(summary.sidebar.interactions, json(summary)).toBeGreaterThanOrEqual(6);
    expect(summary.failed, json(summary)).toHaveLength(0);
  });
});
