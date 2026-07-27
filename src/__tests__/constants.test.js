import { describe, expect, it } from 'vitest';

import * as constants from '@/constants';

function callEndpointFunctions(obj, trail = []) {
  const results = [];
  for (const [key, value] of Object.entries(obj)) {
    const nextTrail = [...trail, key];
    if (typeof value === 'function') {
      const args = Array.from({ length: value.length }, (_, i) => `arg${i + 1}`);
      const output = value(...args);
      results.push({ path: nextTrail.join('.'), output });
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      results.push(...callEndpointFunctions(value, nextTrail));
    }
  }
  return results;
}

describe('constants module', () => {
  it('exposes app metadata and static ui constants', () => {
    expect(constants.APP_NAME).toBe('Aziron');
    expect(constants.APP_TITLE.length).toBeGreaterThan(0);
    expect(constants.PAGE_HEIGHT).toBeGreaterThan(0);
    expect(constants.PAGE_WIDTH).toBeGreaterThan(0);
    expect(constants.MAX_FILE_SIZE_MB).toBe(5);
    expect(constants.MB).toBe(1024 * 1024);
    expect(constants.KHUB_RESOURCES).toBe('kHubResources');
    expect(constants.ENV_VALUE).toBe('prod');
    expect(constants.DISABLE_FEATURES).toContain('logs');
    expect(constants.LABEL_TRANSITION).toContain('max-width');
  });

  it('builds endpoint paths for all dynamic API endpoint functions', () => {
    const called = callEndpointFunctions(constants.API_ENDPOINTS);
    expect(called.length).toBeGreaterThan(20);
    called.forEach(({ path, output }) => {
      expect(typeof output).toBe('string');
      expect(output.startsWith('/api/v1')).toBe(true);
      expect(path.length).toBeGreaterThan(0);
    });
  });

  it('defines invoice currency and billing options with expected labels', () => {
    expect(constants.INVOICE_CURRENCY_OPTIONS.map((opt) => opt.value)).toEqual([
      'INR',
      'USD',
      'AUD',
    ]);
    expect(constants.CURRENCY_RATE_OPTIONS.map((opt) => opt.value)).toEqual([
      'INR',
      'AUD',
      'EURO',
      'GBP',
    ]);
    expect(constants.BILLING_BOOK_OPTIONS.length).toBeGreaterThan(0);
    expect(constants.TEAM_CATEGORY_OPTIONS.length).toBeGreaterThan(0);
  });

  it('defines invoice admin user and group endpoints', () => {
    expect(constants.API_ENDPOINTS.INVOICE.ADMIN_GROUPS).toBe('/api/v1/ar/admin/groups');
    expect(constants.API_ENDPOINTS.INVOICE.ADMIN_GROUP_MEMBERS('ar_admin')).toBe(
      '/api/v1/ar/admin/groups/ar_admin/members'
    );
    expect(constants.API_ENDPOINTS.INVOICE.ADMIN_USERS).toBe('/api/v1/ar/admin/users');
    expect(constants.API_ENDPOINTS.INVOICE.ADMIN_USER_GROUPS('user/1')).toBe(
      '/api/v1/ar/admin/users/user%2F1/groups'
    );
    expect(constants.API_ENDPOINTS.INVOICE.ADMIN_USER_GROUP('user/1', 'ar_admin')).toBe(
      '/api/v1/ar/admin/users/user%2F1/groups/ar_admin'
    );
    expect(constants.API_ENDPOINTS.INVOICE.ADMIN_ROLES).toBe('/api/v1/ar/admin/roles');
    expect(constants.API_ENDPOINTS.INVOICE.ADMIN_ROLE('role/1')).toBe(
      '/api/v1/ar/admin/roles/role%2F1'
    );
    expect(constants.API_ENDPOINTS.INVOICE.NOTIFICATION_RECIPIENTS).toBe(
      '/api/v1/ar/admin/notification-recipients'
    );
    expect(constants.API_ENDPOINTS.INVOICE.NOTIFICATION_RECIPIENT('recipient/1')).toBe(
      '/api/v1/ar/admin/notification-recipients/recipient%2F1'
    );
  });

  it('defines sidebar/event/profile configs with expected keys', () => {
    expect(constants.SIDEBAR_ITEMS.BUILD.ITEMS.length).toBeGreaterThan(0);
    expect(constants.SIDEBAR_ITEMS.PLATFORM.ITEMS.length).toBeGreaterThan(0);
    expect(constants.SIDEBAR_ITEMS.MANAGE.ITEMS.length).toBeGreaterThan(0);

    expect(constants.VITAL_EVENTS_GROUPS.REASONING).toBe('REASONING');
    expect(constants.EVENT_CONFIG.REASONING.label).toBe('Thinking');
    expect(constants.EVENT_CONFIG.TOOL_CALL.label).toContain('Tool');
    expect(constants.EVENT_CONFIG.FLOW_GENERATION.labelDone).toBe('Flow generated');

    expect(constants.PROFILE_TABS.some((tab) => tab.value === 'appearance')).toBe(true);
    expect(constants.PROFILE_TABS.some((tab) => tab.value === 'api-keys')).toBe(true);
  });

  it('defines upload/document/template constants and registry', () => {
    expect(constants.ALLOWED_FILE_TYPES).toContain('application/pdf');
    expect(constants.ALLOWED_FILE_EXTENSIONS).toContain('.pdf');

    expect(constants.DOCUMENT_FILE_TYPES.PDF).toBe('pdf');
    expect(constants.MIME_TYPES_MAP['application/pdf']).toBe(constants.DOCUMENT_FILE_TYPES.PDF);

    expect(constants.TEMPLATE_REGISTRY.resume.professional.metadata.name).toContain('Professional');
    expect(constants.TEMPLATE_REGISTRY.resume.professional.metadata.supportedFormats).toContain(
      'pdf'
    );

    expect(constants.CURRENCY_CONFIG.EURO.currency).toBe('EUR');
    expect(constants.CURRENCY_CONFIG.EUR.symbol).toBe('€');
  });

  it('exposes knowledge-hub/vector defaults and misc IDs', () => {
    expect(constants.DEFAULT_VECTOR_DB_PROVIDER).toBe('qdrant');
    expect(constants.DEFAULT_EMBEDDING_PROVIDER).toBe('openai');
    expect(constants.DEFAULT_EMBEDDING_MODEL).toContain('embedding');
    expect(constants.DEFAULT_CHUNK_SIZE).toBeGreaterThan(constants.DEFAULT_CHUNK_OVERLAP);
    expect(constants.COLLECTION_SUFFIX_RANGE).toBeGreaterThan(constants.COLLECTION_SUFFIX_MIN);

    expect(constants.STORE_NAME).toBe('FilesStore');
    expect(constants.DB_NAME).toBe('kHubFilesDB');
    expect(constants.K_H_UPLOAD).toBe('k-h-upload');
    expect(constants.CONV_HISTORY).toBe('conv-history');
    expect(constants.VS_CODE_REDIRECT_DELAY_MS).toBe(800);
    expect(constants.MS_OAUTH_STATE_STORAGE_KEY).toBe('ms_oauth_state');
  });
});
