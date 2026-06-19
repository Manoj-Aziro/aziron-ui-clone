// @ts-check
/* global URL */
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const json = (value) => JSON.stringify(value, null, 2);

const blockedPrecheck = {
  overall_status: 'blocked',
  can_fork: false,
  can_execute: false,
  checks: [
    {
      code: 'missing_variable',
      status: 'blocked',
      message: 'OPENAI_API_KEY is required.',
      metadata: {
        variable_key: 'OPENAI_API_KEY',
        description: 'OpenAI key used by the marketplace asset.',
      },
    },
    {
      code: 'optional_variable',
      status: 'blocked',
      message: 'Optional telemetry token is not set.',
      metadata: {
        variable_key: 'OPTIONAL_SECRET',
        description: 'Optional telemetry key.',
      },
    },
    {
      code: 'inaccessible_variable',
      status: 'failed',
      message: 'Existing secret cannot be read.',
      metadata: {
        variable_key: 'FAILING_SECRET',
        description: 'Secret that will fail during save.',
      },
    },
    {
      code: 'tool_capability_missing',
      status: 'failed',
      message: 'Tool capability missing.',
      metadata: { tool_name: 'browser_search' },
    },
  ],
};

const passedPrecheck = {
  overall_status: 'passed',
  can_fork: true,
  can_execute: true,
  checks: [
    {
      code: 'ready',
      status: 'passed',
      message: 'Asset can run.',
      metadata: {},
    },
  ],
};

const conversationDetail = {
  id: 'conversation-1',
  agent_id: 'agent-1',
  title: 'History Coverage Conversation',
  messages: [
    {
      id: 'history-user',
      role: 'user',
      message: 'Download this {{account_id}} conversation.',
      sequence: 1,
      created_at: '2026-06-18T01:00:00.000Z',
    },
    {
      id: 'history-thinking',
      role: 'assistant',
      content: '```json\n{"reasoning":"Gather the latest answer."}\n```',
      sequence: 2,
      created_at: '2026-06-18T01:00:01.000Z',
      metadata: {
        eventType: 'thinking',
        timestamp: '2026-06-18T01:00:01.000Z',
      },
    },
    {
      id: 'history-tool',
      role: 'tool',
      content: '{"result":{"status":"ok","rows":2}}',
      sequence: 3,
      created_at: '2026-06-18T01:00:02.000Z',
      metadata: {
        tool_name: 'history_lookup',
        timestamp: '2026-06-18T01:00:02.000Z',
      },
    },
    {
      id: 'history-final',
      role: 'assistant',
      content: '# History result\n\n| Field | Value |\n|---|---|\n| status | ok |',
      sequence: 4,
      created_at: '2026-06-18T01:00:03.000Z',
      metadata: { event_type: 'final_response' },
    },
  ],
};

function routeJson(route, body, status = 200) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

function requestBody(request) {
  try {
    return request.postDataJSON();
  } catch {
    return {};
  }
}

async function installRoutes(page) {
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const lowerPath = path.toLowerCase();
    const method = request.method();

    if (lowerPath.includes('/marketplace/') && lowerPath.includes('/precheck')) {
      return routeJson(route, url.searchParams.get('type') === 'flow' ? passedPrecheck : blockedPrecheck);
    }

    if (lowerPath === '/api/v1/env-variables' && method === 'POST') {
      const body = requestBody(request);
      if (body?.key === 'OPENAI_API_KEY') {
        return routeJson(route, { message: 'Variable already exists.' }, 409);
      }
      if (body?.key === 'FAILING_SECRET') {
        return routeJson(route, { message: 'Vault write rejected.' }, 500);
      }
      return routeJson(route, { key: body?.key || 'SAVED_SECRET', status: 'created' });
    }

    if (lowerPath.startsWith('/api/v1/env-variables/') && method === 'PUT') {
      return routeJson(route, { status: 'updated' });
    }

    if (lowerPath === '/api/v1/conversations/conversation-1') {
      return routeJson(route, conversationDetail);
    }

    if (lowerPath === '/api/v1/agents') {
      return routeJson(route, [
        {
          id: 'agent-1',
          name: 'Coverage Agent',
          provider: 'openai',
          model: 'gpt-coverage',
        },
      ]);
    }

    if (lowerPath === '/api/v1/vectordb/database-1/upload' && method === 'POST') {
      return routeJson(route, {
        data: {
          id: 'upload-1',
          file_metadata_id: 'file-meta-1',
          status: 'uploaded',
        },
      });
    }

    if (lowerPath === '/api/v1/vectordb' && method === 'POST') {
      return routeJson(route, {
        data: {
          id: 'database-1',
          name: 'Support Knowledge Base',
          collection_name: 'support_knowledge_base_1234567890',
        },
      });
    }

    return routeJson(route, {
      ok: true,
      data: [{ id: 'coverage-row', name: 'Coverage Row' }],
      items: [{ id: 'coverage-row', name: 'Coverage Row' }],
      results: [{ id: 'coverage-row', name: 'Coverage Row' }],
      total: 1,
      totalPages: 1,
    });
  });
}

test.describe('E2E helper and template coverage exerciser', () => {
  test('executes high-yield helper, template, service, hook and dialog modules', async ({ page }) => {
    test.setTimeout(180000);
    await installRoutes(page);
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseHelperTemplateCoverage } = await import(
        '/e2e/fixtures/helper-template-coverage-exerciser.jsx'
      );
      return exerciseHelperTemplateCoverage();
    });

    expect(summary.conversation.normalizedMessages, json(summary)).toBeGreaterThan(5);
    expect(summary.downloads.count, json(summary)).toBeGreaterThan(1);
    expect(summary.pdf.blobs, json(summary)).toBeGreaterThan(0);
    expect(summary.docx.paragraphs, json(summary)).toBeGreaterThan(15);
    expect(summary.pulse.events, json(summary)).toBeGreaterThan(0);
    expect(summary.marketplace.agentState, json(summary)).toBe('precheck_blocked');
    expect(summary.marketplace.flowCanContinue, json(summary)).toBe(true);
    expect(summary.vector.created, json(summary)).toBe(true);
  });
});
