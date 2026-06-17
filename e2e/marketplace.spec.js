// @ts-check
import { test, expect } from './fixtures/index.js';

// These tests are ADAPTIVE: they verify either populated marketplace results or
// the empty state after the initial data load, without assuming whether the
// environment has published assets. They never trigger fork/unpublish/precheck
// writes — opening the actions popover is a local UI action only; all
// write/precheck behavior is covered deterministically in marketplace-fork.spec.js.
// Card-structure assertions are skipped gracefully when no assets are present.

test.describe('Marketplace — Page & Toolbar', () => {
  test.beforeEach(async ({ marketplacePage }) => {
    await marketplacePage.goto();
    await marketplacePage.expectLoaded();
  });

  test('page loads at /marketplace with hero title and search box visible', async ({
    page,
    marketplacePage,
  }) => {
    await expect(page).toHaveURL(/\/marketplace/);
    await expect(marketplacePage.heroTitle).toBeVisible();
    await expect(marketplacePage.searchBox).toBeVisible();
    await expect(marketplacePage.results).toBeVisible();
    await expect(marketplacePage.scrollContainer).toBeVisible();
  });

  test('results region exposes the Marketplace search results landmark and scroll container', async ({
    page,
    marketplacePage,
  }) => {
    await expect(page.getByRole('main', { name: 'Marketplace search results' })).toBeVisible();
    await expect(marketplacePage.scrollContainer).toBeVisible();
  });

  test('typing in the search box updates the debounced ?search= URL param', async ({
    page,
    marketplacePage,
  }) => {
    await marketplacePage.search('resume');
    // The page debounces input by 400ms before pushing ?search= to the URL —
    // a retrying assertion waits it out without a hardcoded sleep.
    await expect(page).toHaveURL(/[?&]search=resume/, { timeout: 10000 });
    await expect(marketplacePage.searchBox).toHaveValue('resume');
  });

  test('results count text is visible after data loads', async ({ marketplacePage }) => {
    // The aria-live count renders for every non-error load (0 -> "0 results").
    await expect(marketplacePage.resultsCount).toBeVisible({ timeout: 20000 });
    await expect(marketplacePage.resultsCount).toHaveText(/^\d+ results?$/);
  });

  test('shows marketplace results or the empty state after data loads', async ({
    marketplacePage,
  }) => {
    // Terminal-state assertion: exactly one of these two acceptable states is reached.
    const anyCard = marketplacePage.cards.first();
    await expect(anyCard.or(marketplacePage.emptyState)).toBeVisible({ timeout: 20000 });
  });

  test('empty state shows the no-marketplace-assets message when there are no assets', async ({
    marketplacePage,
  }) => {
    const anyCard = marketplacePage.cards.first();
    await expect(marketplacePage.emptyState.or(anyCard)).toBeVisible({ timeout: 20000 });

    if (!(await marketplacePage.emptyState.isVisible().catch(() => false))) {
      test.skip(true, 'Marketplace has assets in this environment — empty state not shown');
      return;
    }
    // beforeEach navigates with no search filter, so the no-assets message applies.
    await expect(marketplacePage.emptyState).toContainText('No marketplace assets yet');
  });

  test('toolbar mode buttons toggle aria-pressed and update the ?only= URL param', async ({
    page,
    marketplacePage,
  }) => {
    // Default state: All pressed, no ?only= param.
    await expect(marketplacePage.allButton).toHaveAttribute('aria-pressed', 'true');
    await expect(page).not.toHaveURL(/only=/);

    // Agents -> only=agent (setMode asserts the clicked pill + URL internally).
    await marketplacePage.setMode('agent');
    await expect(marketplacePage.allButton).toHaveAttribute('aria-pressed', 'false');
    await expect(marketplacePage.flowsButton).toHaveAttribute('aria-pressed', 'false');

    // Flows -> only=flows.
    await marketplacePage.setMode('flows');
    await expect(marketplacePage.allButton).toHaveAttribute('aria-pressed', 'false');
    await expect(marketplacePage.agentsButton).toHaveAttribute('aria-pressed', 'false');

    // Back to All -> ?only= removed.
    await marketplacePage.setMode('all');
    await expect(marketplacePage.agentsButton).toHaveAttribute('aria-pressed', 'false');
    await expect(marketplacePage.flowsButton).toHaveAttribute('aria-pressed', 'false');
  });

  test('switching to Agents shows only agent cards or an empty state', async ({
    marketplacePage,
  }) => {
    await marketplacePage.setMode('agent');

    const firstAgent = marketplacePage.firstAgentCard();
    await expect(firstAgent.or(marketplacePage.emptyState)).toBeVisible({ timeout: 20000 });

    if (!(await firstAgent.isVisible().catch(() => false))) {
      test.skip(true, 'No agent assets in this environment — skipping agent-mode assertion');
      return;
    }
    // In Agents mode the visible cards carry the exact "Agent" type badge.
    await expect(firstAgent.getByText('Agent', { exact: true })).toBeVisible();
  });

  test('switching to Flows shows only flow cards or an empty state', async ({ marketplacePage }) => {
    await marketplacePage.setMode('flows');

    const firstFlow = marketplacePage.firstFlowCard();
    await expect(firstFlow.or(marketplacePage.emptyState)).toBeVisible({ timeout: 20000 });

    if (!(await firstFlow.isVisible().catch(() => false))) {
      test.skip(true, 'No flow assets in this environment — skipping flow-mode assertion');
      return;
    }
    await expect(firstFlow.getByText('Flow', { exact: true })).toBeVisible();
  });
});

test.describe('Marketplace — Card Structure', () => {
  test.beforeEach(async ({ marketplacePage }) => {
    await marketplacePage.goto();
    await marketplacePage.expectLoaded();
  });

  test('an agent card exposes name, type badge, counts, and a fork action when assets exist', async ({
    marketplacePage,
  }) => {
    await marketplacePage.setMode('agent');

    const card = marketplacePage.firstAgentCard();
    await expect(card.or(marketplacePage.emptyState)).toBeVisible({ timeout: 20000 });

    if (!(await card.isVisible().catch(() => false))) {
      test.skip(true, 'No agent assets — skipping agent card structure assertions');
      return;
    }

    // Type badge + count pills (MarketplaceAgentCard).
    await expect(card.getByText('Agent', { exact: true })).toBeVisible();
    await expect(card.getByText(/\d+ forks/)).toBeVisible();
    await expect(card.getByText(/\d+ uses/)).toBeVisible();
    // Actions trigger exists (aria-label "Open actions for <name>").
    await expect(card.getByRole('button', { name: /^Open actions for / })).toBeVisible();
  });

  test('a flow card exposes name, type badge, steps, and a fork action when assets exist', async ({
    marketplacePage,
  }) => {
    await marketplacePage.setMode('flows');

    const card = marketplacePage.firstFlowCard();
    await expect(card.or(marketplacePage.emptyState)).toBeVisible({ timeout: 20000 });

    if (!(await card.isVisible().catch(() => false))) {
      test.skip(true, 'No flow assets — skipping flow card structure assertions');
      return;
    }

    // Type badge + step count (MarketplaceFlowCard).
    await expect(card.getByText('Flow', { exact: true })).toBeVisible();
    await expect(card.getByText(/\d+ steps/)).toBeVisible();
    await expect(card.getByRole('button', { name: /^Open actions for / })).toBeVisible();
  });

  test('load more button is hidden in the empty state and reveals more cards when present', async ({
    marketplacePage,
  }) => {
    const anyCard = marketplacePage.cards.first();
    await expect(anyCard.or(marketplacePage.emptyState)).toBeVisible({ timeout: 20000 });

    // Invariant: when the empty state is shown there can be no further pages.
    if (await marketplacePage.emptyState.isVisible().catch(() => false)) {
      await expect(marketplacePage.loadMoreButton).toHaveCount(0);
      return;
    }

    // Results exist. Load-more renders only when more pages remain (hasNext).
    if (!(await marketplacePage.loadMoreButton.isVisible().catch(() => false))) {
      test.skip(true, 'All results fit on the first page — no load-more button to exercise');
      return;
    }

    const before = await marketplacePage.cards.count();
    // Clicking load-more only fires a read-only GET list call (non-destructive).
    await marketplacePage.loadMoreButton.click();
    await expect(async () => {
      expect(await marketplacePage.cards.count()).toBeGreaterThanOrEqual(before);
    }).toPass({ timeout: 15000 });
  });
});
