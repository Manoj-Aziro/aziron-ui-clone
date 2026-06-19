// @ts-check
/* global URL, process, window */
import { test, expect } from './fixtures/index.js';

const json = (value) => JSON.stringify(value, null, 2);

const deepUsers = Array.from({ length: 36 }, (_, index) => {
  const id = index + 1;
  return {
    id: `deep-user-${id}`,
    name: id === 1 ? 'Lead Coverage' : id % 2 === 0 ? `Flow Reviewer ${id}` : `Alice Coverage ${id}`,
    first_name: id === 1 ? 'Lead' : id % 2 === 0 ? 'Flow' : 'Alice',
    last_name: `Coverage ${id}`,
    firstName: id === 1 ? 'Lead' : id % 2 === 0 ? 'Flow' : 'Alice',
    lastName: `Coverage ${id}`,
    email: id === 1 ? 'lead@aziron.local' : `coverage${id}@aziron.local`,
    color: id % 3 === 0 ? '#0ea5e9' : '#6366f1',
  };
});

const deepFlow = {
  id: 'deep-flow',
  name: 'Deep Gap Flow',
  description: 'Deterministic flow builder deep coverage fixture',
  status: 'idle',
  version: '4',
  latest_version: '4',
  latestVersion: '4',
  visibility: 'private',
  user_id: 'deep-user',
  variables: [
    { name: 'required_value', type: 'string', required: true, default_value: 'ready' },
    { name: 'reviewers', type: 'people', default_value: ['lead@aziron.local'] },
  ],
  nodes: [
    {
      id: 'trigger',
      type: 'chat_trigger',
      name: 'Start',
      position: { x: 0, y: 0 },
      ui: { isStarter: true },
    },
    {
      id: 'approval',
      type: 'human_approval',
      name: 'Approval',
      position: { x: 320, y: 0 },
    },
  ],
  connections: [
    {
      id: 'edge-trigger-approval',
      source_node: 'trigger',
      target_node: 'approval',
      source_port: 'source',
      target_port: 'target',
    },
  ],
};

function usersResponseFor(url) {
  const parsed = new URL(url);
  const search = (parsed.searchParams.get('search') || '').toLowerCase();
  const limit = Number(parsed.searchParams.get('limit') || 30);
  const offset = Number(parsed.searchParams.get('offset') || 0);

  if (search.includes('none')) {
    return { users: [], data: [], items: [], total: 0 };
  }

  const matching = search
    ? deepUsers.filter(
        (user) =>
          user.name.toLowerCase().includes(search) || user.email.toLowerCase().includes(search)
      )
    : deepUsers;

  const page = matching.slice(offset, offset + limit);
  return { users: page, data: page, items: page, total: matching.length };
}

function flowsListResponse() {
  return {
    data: [
      {
        ...deepFlow,
        id: 'flow-private',
        name: 'Private Deep Flow',
        description: 'Searchable private flow',
        visibility: 'private',
      },
      {
        ...deepFlow,
        id: 'flow-public',
        name: 'Public Deep Flow',
        description: 'Published searchable flow',
        visibility: 'public',
      },
      {
        ...deepFlow,
        id: 'flow-error',
        name: 'Broken Deep Flow',
        description: 'Failure state',
        status: 'error',
        visibility: 'private',
      },
      {
        ...deepFlow,
        id: 'flow-delete-fail',
        name: 'Delete Failure Flow',
        visibility: 'private',
      },
      {
        ...deepFlow,
        id: 'flow-publish-fail',
        name: 'Publish Failure Flow',
        visibility: 'private',
      },
      {
        ...deepFlow,
        id: 'flow-unpublish-fail',
        name: 'Unpublish Failure Flow',
        visibility: 'public',
      },
    ],
    metadata: {
      total_items: 6,
      total_public_flows: 2,
      total_private_flows: 4,
    },
    total: 6,
    totalPages: 1,
  };
}

function flowResponseFor(url) {
  const lower = String(url || '').toLowerCase();
  if (lower.includes('versions')) {
    return {
      versions: [
        { version_number: 4, created_at: '2026-06-19T08:00:00.000Z' },
        { version_number: 3, created_at: '2026-06-18T08:00:00.000Z' },
      ],
    };
  }

  if (lower.includes('executions')) {
    return {
      executions: [
        {
          id: 'exec-1',
          execution_id: 'exec-1',
          flow_status: 'completed',
          status: 'completed',
          started_at: '2026-06-19T07:00:00.000Z',
          completed_at: '2026-06-19T07:00:04.000Z',
          duration_ms: 4000,
        },
      ],
      total: 1,
    };
  }

  return {
    ok: true,
    data: deepFlow,
    flow: deepFlow,
    item: deepFlow,
  };
}

test.describe('E2E FlowBuilder deep gap coverage exerciser', () => {
  test('directly exercises branch-heavy FlowBuilder components and hooks', async ({ page }) => {
    test.setTimeout(180000);

    let agentRequestCount = 0;

    await page.route('**/api/**', async (route) => {
      const request = route.request();
      const url = request.url();
      const lower = url.toLowerCase();
      const method = request.method().toUpperCase();
      const accept = request.headers().accept || '';

      if (url.includes('/stream') || url.includes('/events') || accept.includes('text/event-stream')) {
        return route.fulfill({
          status: 200,
          contentType: 'text/event-stream',
          body:
            'data: {"type":"event","event":{"type":"node_started","node_id":"approval"}}\n\n' +
            'data: {"type":"event","event":{"type":"flow_completed","node_id":"approval"}}\n\n' +
            'data: [DONE]\n\n',
        });
      }

      if (lower.includes('users')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(usersResponseFor(url)),
        });
      }

      if (lower.includes('agents')) {
        agentRequestCount += 1;
        if (agentRequestCount === 2) {
          return route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ message: 'agent load failed for coverage' }),
          });
        }

        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: [
              {
                id: 'flow-creator-keyword',
                name: 'Coverage Flow Creator',
                description: 'Create and build flows',
                provider: 'assistant',
                isFlow: true,
                config: { quick_prompts: ['Draft a deep coverage flow'] },
              },
              {
                id: 'flow-provider-only',
                name: 'Execution Companion',
                description: 'Runs flows',
                provider: 'flow',
                isFlow: true,
              },
            ],
          }),
        });
      }

      if (lower.includes('flows')) {
        const body = request.postDataJSON?.() || {};
        if (
          lower.includes('flow-delete-fail') ||
          lower.includes('flow-publish-fail') ||
          lower.includes('flow-unpublish-fail') ||
          String(body?.name || '').toLowerCase().includes('fail')
        ) {
          return route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ message: 'flow operation failed for coverage' }),
          });
        }

        if (method === 'DELETE') {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ ok: true }),
          });
        }

        if (method === 'POST' || method === 'PUT') {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                ...deepFlow,
                id: body?.id || 'created-deep-flow',
                name: body?.name || deepFlow.name,
                latest_version: '5',
                latestVersion: '5',
              },
            }),
          });
        }

        if (lower.match(/\/flows\/?($|\?)/)) {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(flowsListResponse()),
          });
        }

        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(flowResponseFor(url)),
        });
      }

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, data: [], items: [] }),
      });
    });

    await page.addInitScript(() => {
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      window.localStorage.setItem(
        'aziron-auth',
        JSON.stringify({
          token: 'e2e-flowbuilder-deep-gap-token',
          refreshToken: 'e2e-flowbuilder-deep-gap-refresh',
          expiresAt,
          user: {
            id: 'deep-user',
            email: 'deep.user@aziron.local',
            role: 'admin',
            super_user: true,
            groups: ['admin', 'aziron_engineering', 'ar_admin'],
          },
        })
      );
    });

    const harnessUrl = process.env.E2E_FLOW_BUILDER_BASE_URL
      ? new URL('/', process.env.E2E_FLOW_BUILDER_BASE_URL).toString()
      : '/';
    await page.goto(harnessUrl, { waitUntil: 'domcontentloaded' });
    await page.setContent(
      '<!doctype html><html><head><title>E2E FlowBuilder deep gap coverage</title></head><body><div id="root"></div></body></html>',
      { waitUntil: 'domcontentloaded' }
    );

    const summary = await page.evaluate(async () => {
      window.__vite_plugin_react_preamble_installed__ = true;
      window.$RefreshReg$ = window.$RefreshReg$ || (() => {});
      window.$RefreshSig$ = window.$RefreshSig$ || (() => (type) => type);
      const { exerciseFlowBuilderDeepGapCoverage } = await import(
        '/e2e/fixtures/flowbuilder-deep-gap-coverage-exerciser.jsx'
      );
      return exerciseFlowBuilderDeepGapCoverage();
    });

    expect(summary.hookPasses, json(summary)).toBeGreaterThanOrEqual(6);
    expect(summary.componentPasses, json(summary)).toBeGreaterThanOrEqual(6);
    expect(summary.interactions, json(summary)).toBeGreaterThanOrEqual(18);
    expect(summary.sourceAreas, json(summary)).toEqual(
      expect.arrayContaining([
        'flow-builder/comp/FlowBuilder.jsx',
        'flow-builder/comp/ExecutionLogsPanel.jsx',
        'flow-builder/comp/FlowOverview.jsx',
        'flow-builder/FlowModeProvider.jsx',
        'flow-builder/hooks/useExecutionAutoCenter.js',
        'flow-builder/hooks/useFlowExecutionStrip.js',
        'flow-builder/hooks/useFlowNodeInsertion.js',
        'flow-builder/hooks/useFlowViewportLayout.js',
        'flow-builder/hooks/useFlowNodeSync.js',
        'flow-builder/hooks/useFlowsPage.js',
        'flow-builder/people/PeopleVariableInput.jsx',
      ])
    );
    expect(summary.coverageKeys, json(summary)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('FlowBuilder.jsx'),
        expect.stringContaining('ExecutionLogsPanel.jsx'),
        expect.stringContaining('FlowOverview.jsx'),
        expect.stringContaining('PeopleVariableInput.jsx'),
      ])
    );
    expect(summary.errors.length, json(summary)).toBeLessThanOrEqual(3);
  });
});
