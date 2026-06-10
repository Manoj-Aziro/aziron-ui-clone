// @ts-check
// Runs in the authenticated project (chromium). The Pulse tickets board is data-driven,
// so we stub /api/v1/pulse/* with page.route to keep the test deterministic and decoupled
// from a live pulse backend. We navigate directly to /pulse/tickets — the route renders
// regardless of the sidebar feature-gate.
import { test, expect } from './fixtures/index.js';

const TICKETS = {
  tickets: [
    {
      id: 't1',
      source: 'github',
      workflow_status: 'todo',
      title: 'Refund endpoint missing idempotency keys',
      repo_full_name: 'aziro/payments-svc',
      git_connection_id: 'c1',
      github_issue_number: 311,
      priority: 'high',
      created_at: '2026-06-06T09:00:00Z',
    },
    {
      id: 't3',
      source: 'manual',
      workflow_status: 'in_progress',
      title: 'Rotate keys without downtime',
      repo_full_name: 'aziro/platform-ops',
      git_connection_id: 'c2',
      created_at: '2026-06-06T08:00:00Z',
    },
  ],
  count: 2,
};

const CONNECTIONS = {
  connections: [
    {
      id: 'c1',
      repo_full_name: 'aziro/payments-svc',
      repo_url: 'https://github.com/aziro/payments-svc',
    },
    {
      id: 'c2',
      repo_full_name: 'aziro/platform-ops',
      repo_url: 'https://github.com/aziro/platform-ops',
    },
  ],
};

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/pulse/git-connections', (route) => json(route, CONNECTIONS));
  await page.route('**/api/v1/pulse/tickets**', (route) => {
    const method = route.request().method();
    if (method === 'POST') {
      return json(
        route,
        { id: 'new1', source: 'manual', workflow_status: 'todo', title: 'Created' },
        201
      );
    }
    return json(route, TICKETS); // GET list
  });
});

test.describe('Pulse Tickets board', () => {
  test('renders the board with status columns and tickets', async ({ page }) => {
    await page.goto('/pulse/tickets');
    await expect(page).toHaveURL(/\/pulse\/tickets/, { timeout: 10000 });
    await expect(page.getByRole('heading', { name: 'Tickets' })).toBeVisible({ timeout: 10000 });

    // Jira-like columns
    for (const col of ['To Do', 'In Progress', 'In Review', 'Done', 'Blocked']) {
      await expect(page.getByText(col, { exact: true }).first()).toBeVisible();
    }

    // Seeded ticket cards
    await expect(page.getByText('Refund endpoint missing idempotency keys')).toBeVisible();
    await expect(page.getByText('Rotate keys without downtime')).toBeVisible();
    await expect(page.getByText('aziro/payments-svc').first()).toBeVisible();
  });

  test('repo-bound cards expose a Launch fix action', async ({ page }) => {
    await page.goto('/pulse/tickets');
    await expect(page.getByRole('button', { name: /launch fix/i }).first()).toBeVisible({
      timeout: 10000,
    });
  });

  test('New ticket opens the create dialog with a model picker', async ({ page }) => {
    await page.goto('/pulse/tickets');
    await page.getByRole('button', { name: /new ticket/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('heading', { name: 'New ticket' })).toBeVisible();
    await expect(page.getByText(/bind a repo/i)).toBeVisible();
  });

  test('Sync GitHub control is present', async ({ page }) => {
    await page.goto('/pulse/tickets');
    await expect(page.getByRole('button', { name: /sync github/i })).toBeVisible({
      timeout: 10000,
    });
  });
});
