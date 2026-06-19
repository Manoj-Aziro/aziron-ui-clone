// @ts-check
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const json = (value) => JSON.stringify(value, null, 2);

async function installRoutes(page) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url().toLowerCase();
    const method = route.request().method().toUpperCase();

    if (url.includes('/vectordb')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          method === 'POST'
            ? { data: { id: 'db-created' } }
            : {
                data: [
              {
                id: 'db-1',
                name: 'Coverage Knowledge',
                description: 'Knowledge base for E2E common coverage',
                collections: [{ id: 'col-1', name: 'Policies' }],
              },
            ],
              }
        ),
      });
    }

    if (url.includes('/tools')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tools: [
            {
              name: 'jira_create',
              display_name: 'Create Jira ticket',
              category: 'ticketing',
              defaultValue: true,
              schema: {
                properties: {
                  projectKey: { type: 'string', default: 'AZ' },
                  urgent: { type: 'boolean', default: true },
                },
                required: ['projectKey'],
              },
            },
            {
              name: 'slack_post',
              display_name: 'Post Slack message',
              category: 'messaging',
              schema: { properties: {} },
            },
          ],
        }),
      });
    }

    if (url.includes('/agents')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [{ id: 'agent-1', name: 'Coverage Agent', description: 'Agent coverage' }],
        }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [{ id: 'coverage-row', name: 'Coverage Row', status: 'active' }],
        total: 1,
        totalPages: 1,
      }),
    });
  });
}

test.describe('E2E common source deep coverage', () => {
  test('exercises shared components, notifications, form wizard, previews, and hooks', async ({
    page,
  }) => {
    test.setTimeout(240000);
    await installRoutes(page);
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseCommonDeepCoverage } = await import(
        '/e2e/fixtures/common-deep-coverage-exerciser.jsx'
      );
      return exerciseCommonDeepCoverage();
    });

    expect(summary.notifications.actions, json(summary)).toBeGreaterThan(8);
    expect(summary.formWizard.actions, json(summary)).toBeGreaterThan(8);
    expect(summary.previews.actions, json(summary)).toBeGreaterThan(4);
    expect(summary.hooks.actions, json(summary)).toBeGreaterThan(2);
    expect(summary.errors, json(summary)).toHaveLength(0);
  });
});
