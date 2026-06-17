// @ts-check
//
// Agents *list view* coverage — REAL end-to-end (no mocked endpoints).
//
// Strategy for determinism against a live backend that may already contain other
// agents: every seeded agent name carries a unique run token, and filter assertions
// are scoped by searching for that token, which isolates this run's agents from
// anything else on the server. Public agents are produced via the real publish
// endpoint; the disabled agent is created with status:'inactive' and the test adapts
// to whatever status the backend actually persists (read back via GET).
//
// `privateAgent` is the always-present primary used by the generic tests.
// `publicAgent` is only set when the publish endpoint genuinely made it public;
// public-specific assertions are skipped otherwise (never faked).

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

test.describe('Agents — List View', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {string | null} */ let token = null;
  let runToken = '';
  /** @type {Record<string, any> | null} */ let publicAgent = null; // active + public (or null)
  /** @type {Record<string, any> | null} */ let privateAgent = null; // active + private
  /** @type {Record<string, any> | null} */ let disabledAgent = null; // non-active (if honoured)
  /** @type {string[]} */ const createdIds = [];

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120000);
    token = readAuthToken();
    if (!token) throw new Error('No auth token in e2e/.auth/user.json — run setup first');

    runToken = `e2elist${Date.now().toString(36)}`;
    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      const { provider, model } = await discoverFirstProviderAndModel(context, token);

      // 1) public agent — created private+active, then published via the real API.
      const pub = await createTestAgent(
        context,
        token,
        buildAgentPayload({ name: `${runToken} Public Recruiter`, provider, model })
      );
      if (pub?.id) {
        createdIds.push(pub.id);
        const res = await publishAgentApi(context, token, pub.id);
        const readback = res.ok() ? await getAgentById(context, token, pub.id) : null;
        // Only treat it as public if the backend actually reports it public.
        publicAgent = readback && readback.visibility === 'public' ? readback : null;
      }

      // 2) private + active agent (the always-present primary).
      const priv = await createTestAgent(
        context,
        token,
        buildAgentPayload({ name: `${runToken} Private Analyst`, provider, model })
      );
      if (priv?.id) {
        createdIds.push(priv.id);
        privateAgent = (await getAgentById(context, token, priv.id)) ?? priv;
      }

      // 3) disabled agent — request status:'inactive'; keep only if persisted non-active.
      const dis = await createTestAgent(
        context,
        token,
        buildAgentPayload({ name: `${runToken} Disabled Helper`, provider, model, status: 'inactive' })
      );
      if (dis?.id) {
        createdIds.push(dis.id);
        const readback = (await getAgentById(context, token, dis.id)) ?? dis;
        const isActive = String(readback.status || '').toLowerCase() === 'active';
        disabledAgent = isActive ? null : readback;
      }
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

  test.beforeEach(async ({ agentsPage }) => {
    test.skip(!privateAgent, 'Agent seeding failed — backend unavailable');
    await agentsPage.goto();
    await agentsPage.expectLoaded();
    await agentsPage.waitForList();
  });

  // ─── Rendering ──────────────────────────────────────────────────────────────

  test.describe('Rendering', () => {
    test('seeded agent card is present in the list', async ({ agentsPage }) => {
      await expect(agentsPage.card(privateAgent.id)).toBeVisible();
    });

    test('card shows the agent name and model', async ({ agentsPage }) => {
      const card = agentsPage.card(privateAgent.id);
      await expect(card).toContainText('Private Analyst');
      if (privateAgent.model) {
        await expect(card).toContainText(privateAgent.model.replace(/-\d{8}$/, ''));
      }
    });

    test('search input and view toggle are rendered when agents exist', async ({ agentsPage }) => {
      await expect(agentsPage.searchInput).toBeVisible();
      await expect(agentsPage.gridViewButton).toBeVisible();
      await expect(agentsPage.listViewButton).toBeVisible();
    });
  });

  // ─── Stat chips ───────────────────────────────────────────────────────────────

  test.describe('Stat chips', () => {
    test('filter toolbar renders with all five chips', async ({ agentsPage }) => {
      await expect(agentsPage.filterToolbar).toBeVisible();
      await expect(agentsPage.filterAll).toBeVisible();
      await expect(agentsPage.filterActive).toBeVisible();
      await expect(agentsPage.filterDisabled).toBeVisible();
      await expect(agentsPage.filterPublic).toBeVisible();
      await expect(agentsPage.filterPrivate).toBeVisible();
    });

    test('"all" chip starts pressed by default', async ({ agentsPage }) => {
      await expect(agentsPage.filterAll).toHaveAttribute('aria-pressed', 'true');
      await expect(agentsPage.filterActive).toHaveAttribute('aria-pressed', 'false');
    });
  });

  // ─── Search (deterministic via unique run token) ───────────────────────────────

  test.describe('Search', () => {
    test('searching the run token isolates exactly this run\'s seeded agents', async ({
      agentsPage,
    }) => {
      await agentsPage.searchInput.fill(runToken);
      // Every created agent (whatever its status/visibility) carries the run token.
      await expect(agentsPage.cards).toHaveCount(createdIds.length);
      await expect(agentsPage.card(privateAgent.id)).toBeVisible();
    });

    test('searching a full unique name narrows to that one agent', async ({ agentsPage }) => {
      await agentsPage.searchInput.fill(`${runToken} Private Analyst`);
      await expect(agentsPage.cards).toHaveCount(1);
      await expect(agentsPage.card(privateAgent.id)).toBeVisible();
    });

    test('search matches the description field', async ({ agentsPage }) => {
      await agentsPage.searchInput.fill('seeded by automated e2e list-view');
      await expect(agentsPage.card(privateAgent.id)).toBeVisible();
    });

    test('search matches the provider field', async ({ agentsPage }) => {
      await agentsPage.searchInput.fill(String(privateAgent.provider));
      // Other agents may share the provider, but mine must be among the results.
      await expect(agentsPage.card(privateAgent.id)).toBeVisible();
    });

    test('search is case-insensitive', async ({ agentsPage }) => {
      await agentsPage.searchInput.fill(runToken.toUpperCase());
      await expect(agentsPage.cards).toHaveCount(createdIds.length);
    });

    test('a non-matching search shows the no-matches empty state', async ({ agentsPage, page }) => {
      await agentsPage.searchInput.fill(`${runToken}-zzz-no-such-agent`);
      await expect(agentsPage.cards).toHaveCount(0);
      await expect(page.getByText('Try changing your search or filters.')).toBeVisible();
    });

    test('clear-search resets the query and restores the list', async ({ agentsPage }) => {
      await agentsPage.searchInput.fill(`${runToken} Private Analyst`);
      await expect(agentsPage.cards).toHaveCount(1);
      await agentsPage.clearSearchButton.click();
      await expect(agentsPage.searchInput).toHaveValue('');
      await expect(agentsPage.card(privateAgent.id)).toBeVisible();
    });

    test('clear-search button is hidden when the query is empty', async ({ agentsPage }) => {
      await expect(agentsPage.clearSearchButton).toHaveCount(0);
      await agentsPage.searchInput.fill('x');
      await expect(agentsPage.clearSearchButton).toBeVisible();
    });
  });

  // ─── Filtering (scoped by run-token search so results are exact) ────────────────

  test.describe('Filtering by status / visibility', () => {
    test('public filter keeps public agents and drops private ones', async ({ agentsPage }) => {
      test.skip(!publicAgent, 'No genuinely public agent (publish endpoint unavailable)');
      await agentsPage.filterPublic.click();
      await expect(agentsPage.filterPublic).toHaveAttribute('aria-pressed', 'true');
      await agentsPage.searchInput.fill(runToken);
      await expect(agentsPage.card(publicAgent.id)).toBeVisible();
      await expect(agentsPage.card(privateAgent.id)).toHaveCount(0);
    });

    test('private filter keeps private agents (and drops public ones)', async ({ agentsPage }) => {
      await agentsPage.filterPrivate.click();
      await expect(agentsPage.filterPrivate).toHaveAttribute('aria-pressed', 'true');
      await agentsPage.searchInput.fill(runToken);
      await expect(agentsPage.card(privateAgent.id)).toBeVisible();
      if (publicAgent) await expect(agentsPage.card(publicAgent.id)).toHaveCount(0);
    });

    test('active filter keeps active agents and drops non-active ones', async ({ agentsPage }) => {
      await agentsPage.filterActive.click();
      await agentsPage.searchInput.fill(runToken);
      await expect(agentsPage.card(privateAgent.id)).toBeVisible();
      if (publicAgent) await expect(agentsPage.card(publicAgent.id)).toBeVisible();
      if (disabledAgent) await expect(agentsPage.card(disabledAgent.id)).toHaveCount(0);
    });

    test('disabled filter excludes active agents', async ({ agentsPage }) => {
      await agentsPage.filterDisabled.click();
      await agentsPage.searchInput.fill(runToken);
      await expect(agentsPage.card(privateAgent.id)).toHaveCount(0);
      if (publicAgent) await expect(agentsPage.card(publicAgent.id)).toHaveCount(0);
      if (disabledAgent) await expect(agentsPage.card(disabledAgent.id)).toBeVisible();
    });

    test('clicking an active filter twice toggles it off', async ({ agentsPage }) => {
      await agentsPage.filterActive.click();
      await expect(agentsPage.filterActive).toHaveAttribute('aria-pressed', 'true');
      await agentsPage.filterActive.click();
      await expect(agentsPage.filterActive).toHaveAttribute('aria-pressed', 'false');
      await agentsPage.searchInput.fill(runToken);
      await expect(agentsPage.card(privateAgent.id)).toBeVisible();
    });

    test('selecting another filter replaces the previous one', async ({ agentsPage }) => {
      await agentsPage.filterActive.click();
      await expect(agentsPage.filterActive).toHaveAttribute('aria-pressed', 'true');
      await agentsPage.filterPrivate.click();
      await expect(agentsPage.filterActive).toHaveAttribute('aria-pressed', 'false');
      await expect(agentsPage.filterPrivate).toHaveAttribute('aria-pressed', 'true');
    });
  });

  // ─── View toggle (grid ↔ list) ──────────────────────────────────────────────────

  test.describe('View toggle', () => {
    test('grid is the default view', async ({ agentsPage }) => {
      await expect(agentsPage.gridViewButton).toHaveAttribute('aria-pressed', 'true');
      await expect(agentsPage.card(privateAgent.id)).toBeVisible();
      await expect(agentsPage.rows).toHaveCount(0);
    });

    test('switching to list view renders rows instead of cards', async ({ agentsPage }) => {
      await agentsPage.listViewButton.click();
      await expect(agentsPage.listViewButton).toHaveAttribute('aria-pressed', 'true');
      await expect(agentsPage.row(privateAgent.id)).toBeVisible();
      await expect(agentsPage.cards).toHaveCount(0);
    });

    test('switching back to grid restores the cards', async ({ agentsPage }) => {
      await agentsPage.listViewButton.click();
      await expect(agentsPage.row(privateAgent.id)).toBeVisible();
      await agentsPage.gridViewButton.click();
      await expect(agentsPage.gridViewButton).toHaveAttribute('aria-pressed', 'true');
      await expect(agentsPage.card(privateAgent.id)).toBeVisible();
      await expect(agentsPage.rows).toHaveCount(0);
    });

    test('selected view persists across a reload (localStorage)', async ({ agentsPage, page }) => {
      await agentsPage.listViewButton.click();
      await expect(agentsPage.row(privateAgent.id)).toBeVisible();

      await page.reload();
      await agentsPage.expectLoaded();
      await agentsPage.waitForList();

      await expect(agentsPage.listViewButton).toHaveAttribute('aria-pressed', 'true');
      await expect(agentsPage.row(privateAgent.id)).toBeVisible();
    });

    test('list rows show the agent name', async ({ agentsPage }) => {
      await agentsPage.listViewButton.click();
      const row = agentsPage.row(privateAgent.id);
      await expect(row).toBeVisible();
      await expect(row).toContainText('Private Analyst');
    });
  });

  // ─── Visibility badges ────────────────────────────────────────────────────────

  test.describe('Visibility badges', () => {
    test('public agent card shows a Public badge', async ({ agentsPage }) => {
      test.skip(!publicAgent, 'No genuinely public agent (publish endpoint unavailable)');
      await expect(agentsPage.visibilityBadge(publicAgent.id)).toHaveText('Public');
    });

    test('private agent card shows a Private badge', async ({ agentsPage }) => {
      await expect(agentsPage.visibilityBadge(privateAgent.id)).toHaveText('Private');
    });
  });

  // ─── Selection ──────────────────────────────────────────────────────────────────

  test.describe('Selection', () => {
    test('clicking a card marks it selected and opens the chat sidebar', async ({
      agentsPage,
      page,
    }) => {
      await agentsPage.card(privateAgent.id).click();
      await expect(agentsPage.card(privateAgent.id)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('agent-chat-header-name')).toHaveText(privateAgent.name, {
        timeout: 15000,
      });
    });

    test('selecting from a list row opens the chat sidebar', async ({ agentsPage, page }) => {
      await agentsPage.listViewButton.click();
      await agentsPage.row(privateAgent.id).click();
      await expect(agentsPage.row(privateAgent.id)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('agent-chat-header-name')).toHaveText(privateAgent.name, {
        timeout: 15000,
      });
    });
  });
});
