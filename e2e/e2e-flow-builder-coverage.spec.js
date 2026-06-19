// @ts-check
/* global URL, process, window */
import { test, expect } from './fixtures/index.js';

const json = (value) => JSON.stringify(value, null, 2);

const coverageUsers = Array.from({ length: 34 }, (_, index) => {
  const id = index + 1;
  return {
    id: `user-${id}`,
    name: id % 2 === 0 ? `Flow Reviewer ${id}` : `Alice Coverage ${id}`,
    first_name: id % 2 === 0 ? 'Flow' : 'Alice',
    last_name: `Coverage ${id}`,
    email: `coverage${id}@aziron.local`,
    color: id % 3 === 0 ? '#0ea5e9' : '#6366f1',
  };
});

const coverageFlow = {
  id: 'flow-builder-coverage-flow',
  name: 'Coverage Approval Flow',
  description: 'Deterministic flow-builder coverage fixture',
  status: 'idle',
  version: '3',
  visibility: 'private',
  user_id: 'coverage-user',
  variables: [
    { name: 'hr_cron_expression', type: 'cron', default_value: '0 10 * * 1-5' },
    { name: 'hr_cron_timezone', type: 'string', default_value: 'UTC' },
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
      name: 'Manager approval',
      position: { x: 300, y: 0 },
    },
    {
      id: 'notify',
      type: 'notification',
      name: 'Notify team',
      position: { x: 600, y: 160 },
      ui: { isTerminal: true },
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
    {
      id: 'edge-approval-notify',
      source_node: 'approval',
      target_node: 'notify',
      source_port: 'approved',
      target_port: 'target',
    },
  ],
};

const responseBodyFor = (url) => {
  const lower = String(url || '').toLowerCase();

  if (lower.includes('users')) {
    return {
      users: coverageUsers,
      items: coverageUsers,
      data: coverageUsers,
      total: coverageUsers.length,
    };
  }

  if (lower.includes('flows')) {
    return {
      ok: true,
      id: coverageFlow.id,
      data: [coverageFlow],
      items: [coverageFlow],
      flows: [coverageFlow],
      flow: coverageFlow,
      total: 1,
      totalPages: 1,
    };
  }

  if (lower.includes('agents')) {
    return {
      data: [{ id: 'agent-coverage', name: 'Coverage Agent', provider: 'openai' }],
      agents: [{ id: 'agent-coverage', name: 'Coverage Agent', provider: 'openai' }],
      total: 1,
    };
  }

  return {
    ok: true,
    id: 'flow-builder-coverage-id',
    data: [{ id: 'flow-builder-coverage-id', name: 'Coverage Row' }],
    items: [{ id: 'flow-builder-coverage-id', name: 'Coverage Row' }],
    results: [{ id: 'flow-builder-coverage-id', name: 'Coverage Row' }],
    total: 1,
    totalPages: 1,
  };
};

test.describe('E2E flow-builder focused coverage exerciser', () => {
  test('exercises flow-builder utilities, normalizers, header, variables, and people input', async ({
    page,
  }) => {
    test.setTimeout(180000);

    await page.route('**/api/**', (route) => {
      const request = route.request();
      const accept = request.headers().accept || '';
      const url = request.url();

      if (url.includes('/stream') || url.includes('/events') || accept.includes('text/event-stream')) {
        return route.fulfill({
          status: 200,
          contentType: 'text/event-stream',
          body:
            'data: {"type":"event","event":{"type":"node_started","node_id":"approval"}}\n\n' +
            'data: {"type":"event","event":{"type":"flow_completed","node_id":"notify"}}\n\n' +
            'data: [DONE]\n\n',
        });
      }

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(responseBodyFor(url)),
      });
    });

    await page.addInitScript(() => {
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      window.localStorage.setItem(
        'aziron-auth',
        JSON.stringify({
          token: 'e2e-flow-builder-coverage-token',
          refreshToken: 'e2e-flow-builder-refresh-token',
          expiresAt,
          user: {
            id: 'coverage-user',
            email: 'coverage.user@aziron.local',
            role: 'admin',
            super_user: true,
            groups: ['admin', 'aziron_engineering', 'ar_admin'],
          },
        })
      );
      window.sessionStorage.setItem('flow-builder-coverage', 'true');
    });

    const harnessUrl = process.env.E2E_FLOW_BUILDER_BASE_URL
      ? new URL('/', process.env.E2E_FLOW_BUILDER_BASE_URL).toString()
      : '/';
    await page.goto(harnessUrl, { waitUntil: 'domcontentloaded' });
    await page.setContent(
      '<!doctype html><html><head><title>E2E flow-builder coverage harness</title></head><body><div id="root"></div></body></html>',
      { waitUntil: 'domcontentloaded' }
    );

    const summary = await page.evaluate(async () => {
      window.__vite_plugin_react_preamble_installed__ = true;
      window.$RefreshReg$ = window.$RefreshReg$ || (() => {});
      window.$RefreshSig$ = window.$RefreshSig$ || (() => (type) => type);
      const { exerciseFlowBuilderCoverage } = await import(
        '/e2e/fixtures/flow-builder-coverage-exerciser.jsx'
      );
      return exerciseFlowBuilderCoverage();
    });

    expect(summary.utilityPasses, json(summary)).toBeGreaterThan(65);
    expect(summary.componentPasses, json(summary)).toBeGreaterThanOrEqual(3);
    expect(summary.interactions, json(summary)).toBeGreaterThan(18);
    expect(summary.sourceAreas, json(summary)).toEqual(
      expect.arrayContaining([
        'flow-builder/utils.js',
        'flow-builder/normalizers.js',
        'flow-builder/comp/Header.jsx',
        'flow-builder/comp/FlowVariablesPanel.jsx',
        'flow-builder/people/PeopleVariableInput.jsx',
      ])
    );
    expect(summary.errors.length, json(summary)).toBeLessThanOrEqual(4);
  });
});
