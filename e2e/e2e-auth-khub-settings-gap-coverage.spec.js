// @ts-check
/* global Buffer */
import { test, expect } from './fixtures/index.js';

const json = (value) => JSON.stringify(value, null, 2);

const tinyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p94AAAAASUVORK5CYII=',
  'base64'
);

const now = '2026-06-19T09:00:00.000Z';

function fulfillJson(route, body, status = 200) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

function fulfillText(route, body, contentType = 'text/plain', status = 200) {
  return route.fulfill({ status, contentType, body });
}

function khubChatStream() {
  return [
    'data: {"id":"khub-thinking","type":"thinking","content":"Checking selected document text"}',
    '',
    'data: {"id":"khub-answer","content":"Selection explained for coverage.","conversation_id":"conv-khub"}',
    '',
    'data: {"type":"stream_complete","metadata":{"conversation_id":"conv-khub"}}',
    '',
    '',
  ].join('\n');
}

function requestBody(request) {
  try {
    return request.postDataJSON();
  } catch {
    return {};
  }
}

function providerKeys() {
  return [
    {
      id: 'key-coverage',
      key_name: 'Coverage Provider',
      display_name: 'Coverage Provider',
      description: 'Provider key for gap coverage',
      provider: 'openai',
      status: 'active',
      allowed_models: ['gpt-4.1-mini'],
      created_at: now,
    },
    {
      id: 'key-disabled',
      key_name: 'Disabled Provider',
      display_name: 'Disabled Provider',
      description: '',
      provider: 'anthropic',
      status: 'disabled',
      allowed_models: [],
      created_at: '2026-06-18T08:00:00.000Z',
    },
  ];
}

function vectorDatabases() {
  return [
    {
      id: 'kb-owned',
      name: 'Owned Coverage Hub',
      provider: 'openai',
      created_at: now,
      is_owned: true,
      collections: [{ id: 'collection-owned', name: 'Policies' }],
    },
    {
      id: 'kb-shared',
      name: 'Shared Coverage Hub',
      provider: 'anthropic',
      created_at: 'bad-date',
      is_owned: false,
      collections: [],
    },
  ];
}

function fileStatuses(vectorDbId) {
  if (vectorDbId === 'kb-shared') {
    return [{ id: 'shared-file', file_name: 'Shared.pdf', status: 'failed', file_size: null }];
  }

  return [
    {
      id: 'file-md',
      file_name: 'Coverage.md',
      status: 'completed',
      file_size: 2048,
      processed_chunks: 3,
      total_chunks: 3,
      collection_id: 'collection-owned',
    },
    {
      id: 'file-processing',
      file_name: 'Processing.csv',
      status: 'processing',
      file_size: 1024,
      processed_chunks: 1,
      total_chunks: 5,
      collection_id: 'collection-owned',
    },
  ];
}

async function installRoutes(page) {
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method().toUpperCase();
    const lowerPath = path.toLowerCase();

    if (lowerPath.endsWith('/files/file-md/stream')) {
      return fulfillText(route, '# Coverage\n\nSelected text for knowledge hub coverage.', 'text/markdown');
    }

    if (lowerPath.endsWith('/files/file-csv/stream')) {
      return fulfillText(route, 'name,value\nCoverage,42\nBranch,7', 'text/csv');
    }

    if (lowerPath.endsWith('/files/file-image/stream')) {
      return route.fulfill({ status: 200, contentType: 'image/png', body: tinyPng });
    }

    if (lowerPath.endsWith('/files/file-docx/stream')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        body: Buffer.from('not-a-real-docx'),
      });
    }

    if (lowerPath.endsWith('/files/file-error/stream')) {
      return fulfillText(route, 'nope', 'text/plain', 500);
    }

    if (lowerPath.endsWith('/files/file-unsupported/stream')) {
      return fulfillText(route, 'zip bytes', 'application/zip');
    }

    if (lowerPath === '/api/v1/vectordb/kb-1/chat') {
      return fulfillText(route, khubChatStream(), 'text/event-stream');
    }

    if (lowerPath === '/api/v1/auth/login' && method === 'POST') {
      const body = requestBody(request);
      if (body.username === 'fail_user') {
        return fulfillJson(route, { error: 'bad credentials' }, 401);
      }
      return fulfillJson(route, {
        token: 'e2e-auth-khub-settings-token',
        refresh_token: 'e2e-refresh-token',
        expires_at: '2026-07-19T09:00:00.000Z',
        user: {
          id: 'gap-user',
          user_id: 'gap-user',
          username: body.username || 'coverage_user',
          email: 'coverage@example.com',
          role: 'admin',
          super_user: true,
          groups: ['admin', 'az_pulse_admin'],
        },
      });
    }

    if (lowerPath === '/api/v1/users/gap-user') {
      return fulfillJson(route, {
        id: 'gap-user',
        first_name: 'Coverage',
        last_name: 'User',
        username: 'coverage_user',
        email: 'coverage@example.com',
        role: 'admin',
        plan: 'enterprise',
      });
    }

    if (lowerPath === '/api/v1/users/gap-user/overview') {
      return fulfillJson(route, {
        full_name: 'Coverage User',
        mobile: '9999999999',
        email: 'coverage@example.com',
        department: 'Platform',
        role: 'Engineer',
      });
    }

    if (lowerPath === '/api/v1/users/gap-user/activity') {
      return fulfillJson(route, [
        {
          id: 'activity-1',
          actor_name: 'Coverage User',
          timestamp: 'Today',
          description: 'Updated profile coverage',
          detail: 'Rendered deterministic profile activity.',
        },
      ]);
    }

    if (lowerPath === '/api/v1/gmi/user/details') {
      return fulfillJson(route, {
        first_name: 'Coverage',
        last_name: 'User',
        phone_number: '9999999999',
        email: 'coverage@example.com',
        location: 'Bengaluru',
        joining_date: '2022-06-01',
        user_id: 'EMP-COV',
        department: 'Platform',
        designation: 'Senior Engineer',
      });
    }

    if (lowerPath === '/api/v1/gmi/user/pending_enrollment') {
      return fulfillJson(route, { pending_enrollment: true, enrollment_id: 'enroll-gap' });
    }

    if (lowerPath === '/api/v1/keka/employees') {
      return fulfillJson(route, {
        data: [
          {
            displayName: 'Coverage User',
            email: 'coverage@example.com',
            mobilePhone: '9999999999',
            location: 'Bengaluru',
            joiningDate: '2022-06-01',
            businessUnit: 'Aziron',
            department: 'Platform',
            designation: 'Senior Engineer',
            workMode: 'Hybrid',
            employeeType: 'Full time',
            costCentre: 'ENG',
            reportingManager: {
              displayName: 'Coverage Manager',
              email: 'manager@example.com',
            },
          },
        ],
      });
    }

    if (lowerPath === '/api/v1/admin/settings/providers/keys') {
      if (method === 'DELETE') return fulfillJson(route, { ok: true });
      return fulfillJson(route, { data: providerKeys(), total: 2 });
    }

    if (lowerPath.startsWith('/api/v1/admin/settings/providers/keys/')) {
      if (method === 'DELETE') return fulfillJson(route, { ok: true });
      return fulfillJson(route, { data: providerKeys()[0] });
    }

    if (lowerPath === '/api/v1/users/allowed-providers') {
      return fulfillJson(route, { data: ['openai', { id: 'anthropic', name: 'Anthropic' }] });
    }

    if (lowerPath === '/api/v1/admin/settings/providers/key/validate') {
      return fulfillJson(route, {
        success: true,
        models: ['gpt-4.1-mini', 'gpt-4o-mini'],
        data: { models: ['gpt-4.1-mini'] },
      });
    }

    if (lowerPath === '/api/v1/admin/settings/providers/key') {
      return fulfillJson(route, method === 'PUT' ? { updated_at: now } : { api_key: 'sk-created' });
    }

    if (lowerPath === '/api/v1/app-connections/providers') {
      return fulfillJson(route, {
        providers: [
          {
            id: 'outlook',
            provider: 'microsoft',
            connection_provider: 'microsoft',
            label: 'Outlook',
            description: 'Mail coverage account.',
            configured: true,
            configured_state: 'configured',
            auth_type: 'oauth_auth_code',
            scopes: ['Mail.Send'],
            setup_fields: [{ key: 'tenant_id', label: 'Tenant ID', type: 'text', required: false }],
            credential_fields: [],
          },
          {
            id: 'servicenow',
            provider: 'servicenow',
            connection_provider: 'servicenow',
            label: 'ServiceNow',
            description: 'Credential coverage account.',
            configured: true,
            configured_state: 'needs_account_setup',
            auth_type: 'oauth_client_credentials',
            scopes: [],
            setup_fields: [
              { key: 'instance_url', label: 'Instance URL', type: 'url', required: true },
            ],
            credential_fields: [
              { key: 'client_id', label: 'Client ID', type: 'text', required: true },
              { key: 'client_secret', label: 'Client secret', type: 'password', required: true },
            ],
          },
          {
            id: 'slack',
            provider: 'slack',
            connection_provider: 'slack',
            label: 'Slack',
            description: 'Unavailable provider branch.',
            configured: false,
            configured_state: 'needs_backend_env',
            auth_type: 'oauth_auth_code',
            scopes: [],
            setup_fields: [],
            credential_fields: [],
          },
        ],
      });
    }

    if (lowerPath === '/api/v1/app-connections') {
      return fulfillJson(route, {
        connections: [
          {
            id: 'conn-ms',
            provider: 'microsoft',
            account_email: 'coverage@example.com',
            status: 'active',
            created_at: '2026-06-18T08:00:00.000Z',
            updated_at: now,
            token_expiry: '2026-06-30T09:00:00.000Z',
          },
        ],
      });
    }

    if (lowerPath.includes('/api/v1/app-connections/') && lowerPath.endsWith('/refresh')) {
      return fulfillJson(route, { connection: { id: 'conn-ms', status: 'active', updated_at: now } });
    }

    if (lowerPath.includes('/api/v1/app-connections/') && method === 'DELETE') {
      return fulfillJson(route, { ok: true });
    }

    if (lowerPath === '/api/v1/vectordb') {
      if (method === 'DELETE') return fulfillJson(route, { ok: true });
      return fulfillJson(route, { data: vectorDatabases() });
    }

    const statusMatch = lowerPath.match(/\/api\/v1\/vectordb\/([^/]+)\/files$/);
    if (statusMatch) {
      return fulfillJson(route, { files: fileStatuses(statusMatch[1]) });
    }

    if (lowerPath.includes('/api/v1/vectordb/') && lowerPath.endsWith('/collections')) {
      return fulfillJson(route, {
        data: {
          collections: [
            { id: 'collection-owned', name: 'Policies', metadata: { file_size: 2048 }, files: [] },
          ],
        },
      });
    }

    if (lowerPath.includes('/api/v1/vectordb/') && method === 'DELETE') {
      return fulfillJson(route, { ok: true });
    }

    if (lowerPath === '/api/v1/search/discovery/models') {
      return fulfillJson(route, {
        data: { openai: [{ provider: 'openai', models: ['gpt-4.1-mini'] }] },
      });
    }

    if (lowerPath === '/api/v1/search/discovery/tools') {
      return fulfillJson(route, { data: { research: [{ name: 'coverage_lookup' }] } });
    }

    return fulfillJson(route, {
      ok: true,
      data: [{ id: 'coverage-row', name: 'Coverage Row' }],
      items: [{ id: 'coverage-row', name: 'Coverage Row' }],
      results: [{ id: 'coverage-row', name: 'Coverage Row' }],
      total: 1,
      totalPages: 1,
    });
  });
}

async function runCoverageFixture(page) {
  await page.addInitScript(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  await page.goto('/?e2e-auth-khub-settings-gap-coverage=1', { waitUntil: 'domcontentloaded' });
  await page.setContent(
    '<!doctype html><html><head><title>E2E auth khub settings coverage harness</title></head><body><div id="root"></div></body></html>',
    { waitUntil: 'domcontentloaded' }
  );

  return page.evaluate(async () => {
    const { exerciseAuthKhubSettingsGapCoverage } = await import(
      '/e2e/fixtures/auth-khub-settings-gap-coverage-exerciser.jsx'
    );
    return exerciseAuthKhubSettingsGapCoverage();
  });
}

test.describe('E2E auth, KHub, settings and profile gap coverage', () => {
  test('exercises uncovered page and viewer branches with Istanbul target checks', async ({ page }) => {
    test.setTimeout(240000);
    await installRoutes(page);

    const result = await runCoverageFixture(page);
    const summary = json(result);

    expect(result.errors, summary).toEqual([]);
    expect(result.login.actions, summary).toBeGreaterThanOrEqual(10);
    expect(result.settings.actions, summary).toBeGreaterThanOrEqual(7);
    expect(result.knowledgeHub.actions, summary).toBeGreaterThanOrEqual(16);
    expect(result.profile.actions, summary).toBeGreaterThanOrEqual(4);
    expect(result.downloads.count, summary).toBeGreaterThanOrEqual(2);
    expect(result.coverage.totalKeys, summary).toBeGreaterThan(8);
    expect(result.coverage.missing, summary).toEqual([]);
  });
});
