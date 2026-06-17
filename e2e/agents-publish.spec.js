// @ts-check
//
// Agent publish / unpublish flow — REAL end-to-end (AgentActions + AgentPublishDialog
// + AgentUnpublishDialog). Agents are seeded via the real API and the publish /
// unpublish actions go through the real backend; the badge change is verified after
// React Query refetches the live list. Every seeded agent is deleted in afterAll.
//
// Four dedicated agents are seeded so the mutating confirm tests each own one agent
// (serial order guarantees a single state transition per agent):
//   menuPrivate     — private  → "Publish" menu + publish dialog open/cancel
//   menuPublic      — public   → "Unpublish" menu + unpublish dialog open/cancel
//   confirmPublish  — private  → mutated to public by the confirm-publish test
//   confirmUnpublish— public   → mutated to private by the confirm-unpublish test

import { test, expect } from './fixtures/index.js';
import {
  readAuthToken,
  discoverFirstProviderAndModel,
  createTestAgent,
  getAgentById,
  publishAgentApi,
  deleteAgentApi,
  buildAgentPayload,
} from './utils/api-helpers.js';

test.describe('Agents — Publish / Unpublish', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {string | null} */ let token = null;
  let runToken = '';
  /** @type {Record<string, any> | null} */ let menuPrivate = null;
  /** @type {Record<string, any> | null} */ let menuPublic = null;
  /** @type {Record<string, any> | null} */ let confirmPublish = null;
  /** @type {Record<string, any> | null} */ let confirmUnpublish = null;
  /** @type {string[]} */ const createdIds = [];

  /**
   * Creates an agent and (optionally) publishes it, returning the read-back record.
   * @param {import('@playwright/test').BrowserContext} context
   * @param {string} name
   * @param {{ provider: string, model: string }} pm
   * @param {boolean} publish
   */
  async function seed(context, name, pm, publish) {
    const agent = await createTestAgent(context, token, buildAgentPayload({ name, ...pm }));
    if (!agent?.id) return null;
    createdIds.push(agent.id);
    if (publish) {
      const res = await publishAgentApi(context, token, agent.id);
      if (!res.ok()) return null; // can't test the unpublish/public path without a public agent
    }
    return (await getAgentById(context, token, agent.id)) ?? agent;
  }

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120000);
    token = readAuthToken();
    if (!token) throw new Error('No auth token in e2e/.auth/user.json — run setup first');

    runToken = `e2epub${Date.now().toString(36)}`;
    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      const pm = await discoverFirstProviderAndModel(context, token);
      menuPrivate = await seed(context, `${runToken} Menu Private`, pm, false);
      menuPublic = await seed(context, `${runToken} Menu Public`, pm, true);
      confirmPublish = await seed(context, `${runToken} Confirm Publish`, pm, false);
      confirmUnpublish = await seed(context, `${runToken} Confirm Unpublish`, pm, true);
    } finally {
      await context.close();
    }
  });

  test.afterAll(async ({ browser }) => {
    if (!token || createdIds.length === 0) return;
    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      for (const id of createdIds) await deleteAgentApi(context, token, id);
    } finally {
      await context.close();
    }
  });

  // ─── Menu labelling ───────────────────────────────────────────────────────────

  test('private agent options menu shows a "Publish" action', async ({ agentsPage, page }) => {
    test.skip(!menuPrivate, 'Seeding failed — backend unavailable');
    await agentsPage.goto();
    await agentsPage.expectLoaded();
    await agentsPage.waitForList();

    await agentsPage.openOptionsMenu(menuPrivate.id);
    await expect(page.getByTestId(`agent-publish-${menuPrivate.id}`)).toHaveText(/publish/i);
    await expect(page.getByTestId(`agent-publish-${menuPrivate.id}`)).not.toHaveText(/unpublish/i);
  });

  test('public agent options menu shows an "Unpublish" action', async ({ agentsPage, page }) => {
    test.skip(!menuPublic, 'Public-agent seeding failed (publish endpoint unavailable)');
    await agentsPage.goto();
    await agentsPage.expectLoaded();
    await agentsPage.waitForList();

    await agentsPage.openOptionsMenu(menuPublic.id);
    await expect(page.getByTestId(`agent-publish-${menuPublic.id}`)).toHaveText(/unpublish/i);
  });

  // ─── Publish dialog ─────────────────────────────────────────────────────────────

  test('clicking Publish opens the publish dialog with the agent name', async ({
    agentsPage,
    page,
  }) => {
    test.skip(!menuPrivate, 'Seeding failed — backend unavailable');
    await agentsPage.goto();
    await agentsPage.expectLoaded();
    await agentsPage.waitForList();

    await agentsPage.clickPublishForAgent(menuPrivate.id);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Publish this agent?')).toBeVisible();
    await expect(dialog.getByText(menuPrivate.name)).toBeVisible();
  });

  test('Cancel closes the publish dialog and the agent stays private', async ({
    agentsPage,
    page,
  }) => {
    test.skip(!menuPrivate, 'Seeding failed — backend unavailable');
    await agentsPage.goto();
    await agentsPage.expectLoaded();
    await agentsPage.waitForList();

    await agentsPage.clickPublishForAgent(menuPrivate.id);
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(agentsPage.visibilityBadge(menuPrivate.id)).toHaveText('Private');
  });

  test('confirming publish makes the agent public (success toast + badge change)', async ({
    agentsPage,
    page,
  }) => {
    test.skip(!confirmPublish, 'Seeding failed — backend unavailable');
    await agentsPage.goto();
    await agentsPage.expectLoaded();
    await agentsPage.waitForList();

    await expect(agentsPage.visibilityBadge(confirmPublish.id)).toHaveText('Private');

    await agentsPage.clickPublishForAgent(confirmPublish.id);
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Publish' }).click();

    await expect(page.getByText('Agent published')).toBeVisible({ timeout: 15000 });
    await expect(dialog).not.toBeVisible();
    // React Query invalidates [agents] → refetches the live list → badge flips to Public.
    await expect(agentsPage.visibilityBadge(confirmPublish.id)).toHaveText('Public', {
      timeout: 15000,
    });
  });

  // ─── Unpublish dialog ────────────────────────────────────────────────────────────

  test('clicking Unpublish opens the unpublish dialog', async ({ agentsPage, page }) => {
    test.skip(!menuPublic, 'Public-agent seeding failed (publish endpoint unavailable)');
    await agentsPage.goto();
    await agentsPage.expectLoaded();
    await agentsPage.waitForList();

    await agentsPage.clickPublishForAgent(menuPublic.id);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/unpublish/i).first()).toBeVisible();
  });

  test('Keep published closes the unpublish dialog and the agent stays public', async ({
    agentsPage,
    page,
  }) => {
    test.skip(!menuPublic, 'Public-agent seeding failed (publish endpoint unavailable)');
    await agentsPage.goto();
    await agentsPage.expectLoaded();
    await agentsPage.waitForList();

    await agentsPage.clickPublishForAgent(menuPublic.id);
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Keep published' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(agentsPage.visibilityBadge(menuPublic.id)).toHaveText('Public');
  });

  test('confirming unpublish makes the agent private (success toast + badge change)', async ({
    agentsPage,
    page,
  }) => {
    test.skip(!confirmUnpublish, 'Public-agent seeding failed (publish endpoint unavailable)');
    await agentsPage.goto();
    await agentsPage.expectLoaded();
    await agentsPage.waitForList();

    await expect(agentsPage.visibilityBadge(confirmUnpublish.id)).toHaveText('Public');

    await agentsPage.clickPublishForAgent(confirmUnpublish.id);
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Unpublish' }).click();

    await expect(page.getByText('Agent unpublished')).toBeVisible({ timeout: 15000 });
    await expect(dialog).not.toBeVisible();
    await expect(agentsPage.visibilityBadge(confirmUnpublish.id)).toHaveText('Private', {
      timeout: 15000,
    });
  });
});
