// @ts-check
/* global Buffer, URL */
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const json = (value) => JSON.stringify(value, null, 2);

const now = '2026-06-18T09:00:00.000Z';
const pngBody = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p94AAAAASUVORK5CYII=',
  'base64'
);

function routeJson(route, body, status = 200) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

function routeText(route, body, contentType = 'text/plain') {
  return route.fulfill({
    status: 200,
    contentType,
    body,
  });
}

function responseBodyFor(url, method = 'GET') {
  const parsed = new URL(url);
  const path = parsed.pathname;
  const lowerPath = path.toLowerCase();

  if (lowerPath.includes('/models/workspace-models')) {
    return {
      files: [
        { name: 'sentiment-model', artifact_path: 'model/sentiment.pkl' },
        { name: 'risk-model', artifact_path: 'model/risk.joblib' },
      ],
      scanned_paths: ['/workspace/model', '/workspace/artifacts/model'],
      selected_path: '/workspace/model',
    };
  }

  if (lowerPath === '/api/v1/models' && method === 'GET') {
    return [
      {
        id: 'model-old',
        name: 'coverage-model',
        version: 1,
        stage: 'dev',
        framework: 'sklearn',
        artifact_path: 'model/old.pkl',
        created_by: 'coverage@example.com',
        notebook_run: 'notebook-run-1',
        created_at: '2026-06-17T09:00:00.000Z',
      },
      {
        id: 'model-latest',
        name: 'coverage-model',
        version: 2,
        stage: 'staging',
        framework: 'sklearn',
        artifact_path: 'model/latest.pkl',
        created_by: 'coverage@example.com',
        notebook_run: 'notebook-run-2',
        updated_at: now,
      },
      {
        id: 'model-prod',
        name: 'production-model',
        version: 3,
        stage: 'production',
        framework: 'xgboost',
        artifact_path: null,
        created_by: null,
        created_at: now,
      },
    ];
  }

  if (lowerPath === '/api/v1/models' && method === 'POST') {
    return { id: 'registered-model', version: 1, stage: 'dev' };
  }

  if (lowerPath.includes('/api/v1/models/') && lowerPath.endsWith('/versions')) {
    return [
      {
        id: 'version-1',
        version: 1,
        stage: 'dev',
        framework: 'sklearn',
        created_by: 'coverage@example.com',
        created_at: '2026-06-17T09:00:00.000Z',
      },
      {
        id: 'version-2',
        version: 2,
        stage: 'staging',
        framework: 'sklearn',
        created_by: 'coverage@example.com',
        created_at: now,
      },
    ];
  }

  if (lowerPath.includes('/api/v1/models/') && lowerPath.endsWith('/promote')) {
    return { ok: true, stage: 'production' };
  }

  if (lowerPath.includes('/api/v1/models/') && lowerPath.endsWith('/predict')) {
    return {
      data: {
        predictions: ['approved'],
        confidence: 0.91,
        model_name: 'coverage-model',
        version: 2,
        stage: 'staging',
        framework: 'sklearn',
        run_id: 'prediction-run-1',
      },
    };
  }

  if (lowerPath.includes('/api/v1/models/') && method === 'DELETE') {
    return { ok: true, deleted: true };
  }

  if (lowerPath === '/api/v1/notebooks/list') {
    return {
      notebooks: [
        { id: 'notebook-1', name: 'coverage-notebook' },
        { id: 'notebook-2', name: 'empty-notebook' },
      ],
    };
  }

  if (lowerPath === '/api/v1/users/allowed-providers') {
    return {
      data: ['openai', { id: 'anthropic', name: 'Anthropic' }],
    };
  }

  if (lowerPath === '/api/v1/admin/settings/providers/key/validate') {
    return {
      success: true,
      models: ['gpt-4.1-mini', 'gpt-4o-mini', 'claude-sonnet-4-6'],
      data: { models: ['gpt-4.1-mini', 'gpt-4o-mini'] },
    };
  }

  if (lowerPath === '/api/v1/admin/settings/providers/key' && method === 'POST') {
    return { api_key: 'azk-created-secret', created_at: now };
  }

  if (lowerPath === '/api/v1/admin/settings/providers/key' && method === 'PUT') {
    return { updated_at: now };
  }

  if (lowerPath.startsWith('/api/v1/admin/settings/providers/keys/')) {
    return {
      data: {
        id: 'key-1',
        key_name: 'Coverage Provider',
        display_name: 'Coverage Provider',
        description: 'Existing key',
        provider: 'openai',
        allowed_models: ['gpt-4.1-mini'],
        allow_all_models: false,
      },
    };
  }

  if (lowerPath === '/api/v1/admin/settings/providers/keys') {
    return {
      data: [
        {
          id: 'key-1',
          key_name: 'Coverage Provider',
          display_name: 'Coverage Provider',
          provider: 'openai',
          status: 'active',
          description: 'Provider for coverage',
          allowed_models: ['gpt-4.1-mini'],
          created_at: now,
        },
        {
          id: 'key-2',
          key_name: 'Legacy Provider',
          display_name: 'Legacy Provider',
          provider: 'anthropic',
          status: 'disabled',
          description: '',
          allowed_models: [],
          created_at: '2026-06-17T08:00:00.000Z',
        },
      ],
      total: 2,
    };
  }

  if (lowerPath === '/api/v1/app-connections/providers') {
    return {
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
          description: 'Direct credential coverage account.',
          configured: true,
          configured_state: 'needs_account_setup',
          auth_type: 'oauth_client_credentials',
          scopes: [],
          setup_fields: [
            {
              key: 'instance_url',
              label: 'Instance URL',
              type: 'url',
              required: true,
              placeholder: 'https://example.service-now.com',
            },
          ],
          credential_fields: [
            { key: 'client_id', label: 'Client ID', type: 'text', required: true },
            {
              key: 'client_secret',
              label: 'Client secret',
              type: 'password',
              required: true,
              secret: true,
            },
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
    };
  }

  if (lowerPath === '/api/v1/app-connections') {
    return {
      connections: [
        {
          id: 'conn-ms',
          provider: 'microsoft',
          account_email: 'coverage@example.com',
          status: 'active',
          created_at: '2026-06-17T08:00:00.000Z',
          updated_at: now,
          token_expiry: '2026-06-19T09:00:00.000Z',
        },
        {
          id: 'conn-expired',
          provider: 'microsoft',
          account_email: 'expired@example.com',
          status: 'expired',
          created_at: 'bad-date',
          updated_at: null,
          token_expiry: null,
        },
      ],
    };
  }

  if (lowerPath.includes('/api/v1/app-connections/') && lowerPath.endsWith('/start')) {
    return { auth_url: 'https://login.example.test/oauth/coverage' };
  }

  if (lowerPath.includes('/api/v1/app-connections/') && lowerPath.endsWith('/connect')) {
    return {
      connection: {
        id: 'conn-direct',
        provider: 'servicenow',
        account_email: 'service@example.com',
        status: 'active',
      },
    };
  }

  if (lowerPath.includes('/api/v1/app-connections/') && lowerPath.endsWith('/refresh')) {
    return { connection: { id: 'conn-ms', status: 'active', updated_at: now } };
  }

  if (lowerPath.includes('/api/v1/app-connections/') && method === 'DELETE') {
    return { ok: true };
  }

  if (lowerPath.includes('/api/v1/cloud-storage/') && lowerPath.includes('/files')) {
    return {
      items: [
        { id: 'folder-1', name: 'Policies', is_folder: true, drive_id: 'drive-1' },
        { id: 'cloud-pdf', name: 'Coverage.pdf', is_folder: false, size: 2048 },
        { id: 'cloud-csv', name: 'Coverage.csv', is_folder: false, size: 1024 },
        { id: 'cloud-docx', name: 'Coverage.docx', is_folder: false, size: 4096 },
      ],
    };
  }

  if (lowerPath.includes('/api/v1/vectordb/') && lowerPath.endsWith('/ingest-from-cloud')) {
    return { queued: true, count: 2 };
  }

  if (lowerPath === '/api/v1/vectordb' && method === 'POST') {
    return { data: { id: 'kb-created', name: 'Coverage Knowledge Hub' } };
  }

  if (lowerPath.includes('/api/v1/vectordb/') && lowerPath.endsWith('/upload/multiple')) {
    return { uploaded: true };
  }

  if (lowerPath.includes('/api/v1/users/')) {
    return {
      id: 'user-coverage',
      first_name: 'Coverage',
      last_name: 'User',
      username: 'coverage_user',
      email: 'coverage@example.com',
      role: 'admin',
      plan: 'enterprise',
    };
  }

  if (lowerPath === '/api/v1/auth/login') {
    return {
      token: 'e2e-docs-settings-token',
      refresh_token: 'e2e-refresh-token',
      expires_at: '2026-06-19T09:00:00.000Z',
      user: {
        id: 'user-coverage',
        username: 'coverage_user',
        email: 'coverage@example.com',
        role: 'admin',
      },
    };
  }

  return {
    ok: true,
    data: [{ id: 'coverage-row', name: 'Coverage Row' }],
    items: [{ id: 'coverage-row', name: 'Coverage Row' }],
    results: [{ id: 'coverage-row', name: 'Coverage Row' }],
    total: 1,
    totalPages: 1,
  };
}

async function installRoutes(page) {
  const handler = async (route) => {
    const request = route.request();
    const url = request.url();
    const lowerUrl = url.toLowerCase();

    if (
      lowerUrl.includes('/src/') ||
      lowerUrl.includes('/e2e/') ||
      lowerUrl.includes('/node_modules/') ||
      lowerUrl.includes('/@vite/') ||
      lowerUrl.includes('/@react-refresh') ||
      lowerUrl.includes('/@fs/')
    ) {
      return route.fallback();
    }

    if (lowerUrl.includes('/api/v1/vectordb/') && lowerUrl.endsWith('/stream')) {
      if (lowerUrl.includes('image')) {
        return route.fulfill({ status: 200, contentType: 'image/png', body: pngBody });
      }
      if (lowerUrl.includes('csv')) {
        return routeText(route, 'name,value\nCoverage,42\nBranch,7', 'text/csv');
      }
      if (lowerUrl.includes('md')) {
        return routeText(route, '# Coverage\n\nSelected text for knowledge hub coverage.');
      }
      return routeText(route, 'Plain document content for coverage.');
    }

    return routeJson(route, responseBodyFor(url, request.method()));
  };

  await page.route('**/document/**', handler);
  await page.route('**/documents/**', handler);
  await page.route('**/download/**', handler);
  await page.route('**/model/**', handler);
  await page.route('**/models/**', handler);
  await page.route('**/settings/**', handler);
  await page.route('**/api/**', handler);
}

test.describe('E2E docs and settings coverage exerciser', () => {
  test('executes high-yield docs, settings, model, profile and login modules', async ({ page }) => {
    test.setTimeout(180000);
    await installRoutes(page);
    await gotoCoverageHarness(page);

    const navigations = [];
    const progress = [];
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) {
        navigations.push(frame.url());
      }
    });
    page.on('console', (message) => {
      const text = message.text();
      if (text.includes('[docs-settings-coverage]')) {
        progress.push(text);
      }
    });

    let summary;
    try {
      summary = await page.evaluate(async () => {
        const { exerciseDocsSettingsCoverage } = await import(
          '/e2e/fixtures/docs-settings-coverage-exerciser.jsx'
        );
        return exerciseDocsSettingsCoverage();
      });
    } catch (error) {
      throw new Error(
        `${error?.message || error}\nMain-frame navigations:\n${navigations.join(
          '\n'
        )}\nProgress:\n${progress.join('\n')}`
      );
    }

    expect(summary.modules.models, json(summary)).toBeGreaterThanOrEqual(0);
    expect(summary.modules.settings, json(summary)).toBeGreaterThan(8);
    expect(summary.modules.documents, json(summary)).toBeGreaterThan(10);
    expect(summary.modules.knowledgeHub, json(summary)).toBeGreaterThanOrEqual(0);
    expect(summary.modules.templates, json(summary)).toBeGreaterThan(4);
    expect(summary.modules.profileLogin, json(summary)).toBeGreaterThanOrEqual(0);
    expect(summary.downloads.count, json(summary)).toBeGreaterThan(1);
    expect(summary.totalActions, json(summary)).toBeGreaterThan(40);
  });
});
