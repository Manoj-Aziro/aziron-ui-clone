// @ts-check

/** @typedef {import('@playwright/test').Page} Page */

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

export const SAMPLE_NOTIFICATIONS = [
  {
    id: 'n-approval-1',
    title: 'Flow approval required',
    message: 'Review the pending flow before publish.',
    category: 'approvals',
    type: 'approval',
    is_read: false,
    created_at: '2026-03-10T10:00:00Z',
    tags: ['flow'],
  },
  {
    id: 'n-security-1',
    title: 'Security alert',
    message: 'New login from an unrecognized device.',
    category: 'security',
    type: 'security',
    is_read: false,
    created_at: '2026-03-09T08:30:00Z',
    tags: ['security'],
  },
  {
    id: 'n-read-1',
    title: 'Weekly summary',
    message: 'Your workspace activity summary is ready.',
    category: 'all',
    type: 'info',
    is_read: true,
    read_at: '2026-03-08T12:00:00Z',
    created_at: '2026-03-08T11:00:00Z',
    tags: ['summary'],
  },
];

export const SAMPLE_APP_CONNECTIONS = [
  {
    id: 'conn-ms-1',
    provider: 'microsoft',
    account_email: 'admin@aziro.com',
    status: 'active',
    created_at: '2026-01-10T09:00:00Z',
    updated_at: '2026-02-15T14:00:00Z',
    token_expiry: '2026-12-31T23:59:59Z',
  },
];

export const SAMPLE_APP_PROVIDERS = [
  {
    id: 'outlook',
    provider: 'microsoft',
    connection_provider: 'microsoft',
    label: 'Outlook',
    auth_type: 'oauth_auth_code',
    description: 'Microsoft Outlook mailbox access for email workflows.',
    scopes: ['User.Read', 'Mail.Send'],
    configured: true,
    configured_state: 'configured',
    setup_fields: [{ key: 'tenant_id', label: 'Tenant ID', type: 'text', required: false }],
    credential_fields: [],
  },
  {
    id: 'github',
    provider: 'github',
    connection_provider: 'github',
    label: 'GitHub',
    auth_type: 'oauth_auth_code',
    description: 'GitHub accounts for repository workflows.',
    scopes: ['repo', 'read:user'],
    configured: true,
    configured_state: 'configured',
    setup_fields: [],
    credential_fields: [],
  },
  {
    id: 'servicenow',
    provider: 'servicenow',
    connection_provider: 'servicenow',
    label: 'ServiceNow',
    auth_type: 'oauth_client_credentials',
    description: 'ServiceNow instance access using OAuth client credentials.',
    scopes: [],
    configured: true,
    configured_state: 'needs_account_setup',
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
      { key: 'client_secret', label: 'Client secret', type: 'password', required: true, secret: true },
    ],
  },
  {
    id: 'slack',
    provider: 'slack',
    connection_provider: 'slack',
    label: 'Slack',
    auth_type: 'oauth_auth_code',
    description: 'Slack workspace identity.',
    scopes: ['users:read'],
    configured: false,
    configured_state: 'needs_backend_env',
    setup_fields: [],
    credential_fields: [],
  },
];

export const SAMPLE_PROVIDER_KEYS = [
  {
    id: 1,
    key_name: 'e2e-integration-key',
    name: 'e2e-integration-key',
    description: 'E2E settings coverage key',
    provider: 'openai',
    masked_api_key: 'sk-••••••••',
    allow_all_models: true,
    allowed_models: [],
    updated_at: '2026-03-01T12:00:00Z',
    status: 'active',
  },
];

/**
 * Stub notification list/count/mark-all endpoints for NotificationSection e2e.
 * @param {Page} page
 * @param {{ notifications?: any[], unreadCount?: number }} [opts]
 */
export async function mockNotificationApis(page, opts = {}) {
  const { notifications = SAMPLE_NOTIFICATIONS, unreadCount = 2 } = opts;

  await page.route('**/api/v1/notifications/unread-count**', (route) =>
    json(route, { unread_count: unreadCount })
  );

  await page.route('**/api/v1/notifications/read-all**', (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    return json(route, { status: 'ok', marked_all: true });
  });

  await page.route('**/api/v1/notifications**', (route) => {
    const url = route.request().url();
    if (url.includes('/unread-count') || url.includes('/read-all') || url.includes('/stream')) {
      return route.continue();
    }
    if (route.request().method() !== 'GET') return route.continue();
    return json(route, { notifications, total: notifications.length });
  });
}

/**
 * Stub App Connect providers + connections for AppConnectSection e2e.
 * @param {Page} page
 * @param {{
 *   connections?: any[],
 *   providers?: any[],
 *   providersFail?: boolean,
 *   connectionsFail?: boolean,
 * }} [opts]
 */
export async function mockAppConnectApis(page, opts = {}) {
  const {
    connections = SAMPLE_APP_CONNECTIONS,
    providers = SAMPLE_APP_PROVIDERS,
    providersFail = false,
    connectionsFail = false,
  } = opts;

  await page.route('**/api/v1/app-connections/providers**', (route) => {
    if (providersFail) {
      return json(route, { detail: 'catalog unavailable' }, 503);
    }
    return json(route, { providers });
  });

  await page.route('**/api/v1/app-connections**', (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (url.includes('/providers')) {
      return route.continue();
    }

    if (method === 'POST' && /\/start$/.test(url)) {
      return json(route, {
        auth_url: '/settings/integration?app_connect_auth=mock&app=e2e',
      });
    }

    if (method === 'POST' && /\/connect$/.test(url)) {
      return json(route, {
        connection: {
          id: 'conn-sn-new',
          provider: 'servicenow',
          account_email: 'sn-user@example.com',
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      });
    }

    if (method === 'GET') {
      if (connectionsFail) {
        return json(route, { detail: 'connections unavailable' }, 503);
      }
      return json(route, { connections });
    }

    if (method === 'POST' && /\/refresh$/.test(url)) {
      return json(route, { connection: connections[0] ?? {} });
    }

    if (method === 'DELETE') {
      return json(route, { ok: true });
    }

    return route.continue();
  });
}

/**
 * Stub allowed-providers, validate, and create endpoints for API key creation e2e.
 * @param {Page} page
 * @param {{
 *   providers?: Array<string | { provider: string, name?: string }>,
 *   validateSuccess?: boolean,
 *   createdKey?: string,
 * }} [opts]
 */
export async function mockApiKeyFlowApis(page, opts = {}) {
  const {
    providers = [{ provider: 'openai', name: 'OpenAI' }],
    validateSuccess = true,
    createdKey = 'sk-e2e-created-secret-key',
  } = opts;

  await page.route('**/api/v1/users/allowed-providers**', (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return json(route, { data: providers });
  });

  await page.route('**/api/v1/admin/settings/providers/key/validate**', (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    if (!validateSuccess) {
      return json(route, { success: false, message: 'Invalid API key' }, 400);
    }
    return json(route, { success: true, models: ['gpt-4o', 'gpt-4.1'] });
  });

  await page.route('**/api/v1/admin/settings/providers/key**', (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (url.includes('/validate')) return route.continue();
    if (method === 'POST') {
      return json(route, {
        data: {
          api_key: createdKey,
          key_name: 'e2e-success-key',
          name: 'e2e-success-key',
        },
      });
    }
    return route.continue();
  });
}

/**
 * Stub provider keys list/detail/delete for API key dialog e2e.
 * @param {Page} page
 * @param {{ keys?: any[] }} [opts]
 */
export async function mockProviderKeysApis(page, opts = {}) {
  const keys = opts.keys ?? SAMPLE_PROVIDER_KEYS;

  await page.route('**/api/v1/admin/settings/providers/keys**', (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (method === 'GET' && /\/keys\/[^/?]+$/.test(url) && !url.endsWith('/keys')) {
      const name = decodeURIComponent(url.split('/keys/')[1]?.split('?')[0] || '');
      const hit = keys.find((k) => k.key_name === name || k.name === name);
      return json(route, { data: hit ?? keys[0] ?? {} });
    }

    if (method === 'GET') {
      return json(route, { data: keys });
    }

    if (method === 'DELETE') {
      return json(route, { data: { ok: true } });
    }

    return route.continue();
  });
}

/** @param {Page} page */
export async function mockUserProfileApi(page) {
  await page.route('**/api/v1/users/**', (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return json(route, {
      id: 'u-1',
      first_name: 'Aziron',
      last_name: 'Admin',
      email: 'admin@aziro.com',
      member_since: '2024-01-15T00:00:00Z',
      time_zone: 'UTC-5 (EST)',
      last_login: 'Today at 9:45 AM',
      active_sessions: '2',
      login_method: 'SSO (Azure AD)',
      data_region: 'US East',
      language_preference: 'English (US)',
    });
  });
}
