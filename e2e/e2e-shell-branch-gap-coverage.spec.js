// @ts-check
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const json = (value) => JSON.stringify(value, null, 2);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, content-type, cache-control, last-event-id, x-requested-with, traceparent',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

function responseFor(url, method) {
  const lower = url.toLowerCase();

  if (lower.includes('/api/v1/env-variables') && lower.endsWith('/value')) {
    return { data: { value: 'shell-secret-value' } };
  }

  if (lower.includes('/api/v1/env-variables')) {
    if (method === 'POST' || method === 'PUT') {
      return {
        data: {
          key: method === 'PUT' ? 'EDITED_SECRET' : 'SHELL_SECRET',
          value: 'created-value',
          category: 'workspace',
        },
      };
    }

    return {
      data: [
        {
          id: 'vault-row-1',
          key: 'SHELL_SECRET',
          type: 'workspace',
          created_at: '2026-06-19T08:00:00.000Z',
        },
      ],
    };
  }

  if (lower.includes('/api/v1/vectordb')) {
    if (method === 'POST') {
      return {
        data: {
          id: 'hub-created',
          name: 'Created Shell Hub',
          collection: 'created_shell_hub',
          collections: [{ name: 'created_shell_hub' }],
        },
      };
    }

    return {
      data: [
        {
          id: 'hub-shell',
          name: 'Shell Coverage Hub',
          collection: 'shell_collection',
          collections: [{ id: 'col-shell', name: 'shell_collection' }],
        },
      ],
    };
  }

  if (lower.includes('/api/v1/apps')) {
    return { data: [] };
  }

  return {
    data: [{ id: 'shell-row', name: 'Shell Coverage Row', status: 'active' }],
    items: [{ id: 'shell-row', name: 'Shell Coverage Row', status: 'active' }],
    results: [{ id: 'shell-row', name: 'Shell Coverage Row', status: 'active' }],
    total: 1,
    totalPages: 1,
  };
}

async function installRoutes(page) {
  await page.route('**/api/**', async (route) => {
    const request = route.request();

    if (request.method().toUpperCase() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: corsHeaders, body: '' });
    }

    return route.fulfill({
      status: 200,
      headers: corsHeaders,
      contentType: 'application/json',
      body: JSON.stringify(responseFor(request.url(), request.method().toUpperCase())),
    });
  });
}

test.describe('E2E shell branch gap coverage', () => {
  test('exercises standalone voice, vault, shell, JSON, and preview branch gaps', async ({
    page,
  }) => {
    test.setTimeout(240000);
    await installRoutes(page);
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseShellBranchGapCoverage } = await import(
        '/e2e/fixtures/shell-branch-gap-coverage-exerciser.jsx'
      );
      return exerciseShellBranchGapCoverage();
    });

    expect(summary.errors, json(summary)).toHaveLength(0);
    expect(summary.voice.rendered, json(summary)).toBeGreaterThanOrEqual(18);
    expect(summary.voice.interactions, json(summary)).toBeGreaterThanOrEqual(7);
    expect(summary.vault.rendered, json(summary)).toBeGreaterThanOrEqual(3);
    expect(summary.vault.interactions, json(summary)).toBeGreaterThanOrEqual(8);
    expect(summary.shell.rendered, json(summary)).toBeGreaterThanOrEqual(8);
    expect(summary.shell.interactions, json(summary)).toBeGreaterThanOrEqual(8);
    expect(summary.json.rendered, json(summary)).toBeGreaterThanOrEqual(10);
    expect(summary.json.interactions, json(summary)).toBeGreaterThanOrEqual(2);
    expect(summary.previews.rendered, json(summary)).toBeGreaterThanOrEqual(14);
    expect(summary.previews.interactions, json(summary)).toBeGreaterThanOrEqual(6);
    expect(summary.coveredModules, json(summary)).toEqual(
      expect.arrayContaining([
        'src/components/voice/VoiceOrb.jsx',
        'src/components/voice/VoiceSidePanel.jsx',
        'src/components/vault/VaultTable.jsx',
        'src/components/vault/CreateVaultDialog.jsx',
        'src/components/app-layout/Breadcrumbs.jsx',
        'src/components/nav-main.jsx',
        'src/components/chat/json-renderer/JsonRenderer.jsx',
        'src/components/chat/json-renderer/components/supported/data-display.jsx',
        'src/components/agent/FilePreviewThumbnail.jsx',
        'src/components/chat/DocumentPreview.jsx',
      ])
    );
  });
});
