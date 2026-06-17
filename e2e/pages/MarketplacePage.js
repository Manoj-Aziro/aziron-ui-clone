// @ts-check
import { expect } from '@playwright/test';
/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('@playwright/test').Locator} Locator */

export class MarketplacePage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;
    // Stable landmark + scroll container (Marketplace.jsx <main aria-label> / data-testid).
    this.results = page.getByRole('main', { name: 'Marketplace search results' });
    this.scrollContainer = page.getByTestId('marketplace-scroll-container');
    // Search box: input type="search" + aria-label "Search marketplace" => role searchbox.
    this.searchBox = page.getByRole('searchbox', { name: 'Search marketplace' });
    // Hero title (always rendered regardless of data) — the "page mounted" anchor.
    this.heroTitle = page.getByText('Build faster with pre-made agents & flows.');
    // Toolbar mode pills (marketplace-toolbar.jsx). Scope by [aria-pressed] so these
    // never collide with the left sidebar nav items, which share the accessible names
    // "Agents"/"Flows" (sidebar items expose data-active, not aria-pressed).
    this.allButton = page
      .getByRole('button', { name: 'All', exact: true })
      .and(page.locator('[aria-pressed]'));
    this.agentsButton = page
      .getByRole('button', { name: 'Agents', exact: true })
      .and(page.locator('[aria-pressed]'));
    this.flowsButton = page
      .getByRole('button', { name: 'Flows', exact: true })
      .and(page.locator('[aria-pressed]'));
    // aria-live results count: "{{count}} result(s)" (t('results.count', { count })).
    this.resultsCount = this.results.getByText(/^\d+ results?$/);
    // Load-more button text "Load more" (t('results.loadMore')).
    this.loadMoreButton = page.getByRole('button', { name: 'Load more' });
    // Empty-state container role="status" (holds noResults / noAssets text).
    this.emptyState = this.results.getByRole('status');
    // All cards (agent + flow) render as <article role="button">.
    this.cards = this.results.locator('article[role="button"]');
    // Dialogs scoped by their unique title heading. NOTE: filter({ hasText: <regex> })
    // tests the regex against the dialog's raw (un-normalized) subtree text, so anchored
    // ^…$ patterns never match. getByRole('heading', { name }) matching IS normalized and
    // anchorable, so scope each dialog by its title heading instead.
    this.forkDialog = page
      .getByRole('dialog')
      .filter({ has: page.getByRole('heading', { name: /^Fork (Agent|Flow)$/ }) });
    this.precheckDialog = page
      .getByRole('dialog')
      .filter({ has: page.getByRole('heading', { name: /^Precheck before (fork|execute)$/ }) });
    this.unpublishDialog = page
      .getByRole('dialog')
      .filter({ has: page.getByRole('heading', { name: /^Unpublish "/ }) });
  }

  async goto() {
    await this.page.goto('/marketplace');
  }

  async expectLoaded() {
    await expect(this.page).toHaveURL(/\/marketplace/);
    await expect(this.heroTitle).toBeVisible({ timeout: 30000 });
    await expect(this.results).toBeVisible();
  }

  /**
   * Fills the search box. The page debounces, so callers that need the resulting
   * fetch/URL must wait on it explicitly; this helper does not assert.
   *
   * @param {string} text
   */
  async search(text) {
    await this.searchBox.fill(text);
  }

  /**
   * Clicks a toolbar mode pill and asserts the resulting aria-pressed state and
   * ?only= URL param (param removed for 'all', set for 'agent'/'flows').
   *
   * @param {'all'|'agent'|'flows'} mode
   */
  async setMode(mode) {
    const button =
      mode === 'agent' ? this.agentsButton : mode === 'flows' ? this.flowsButton : this.allButton;
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    if (mode === 'all') {
      await expect(this.page).not.toHaveURL(/only=/);
    } else {
      await expect(this.page).toHaveURL(new RegExp(`only=${mode}`));
    }
  }

  /** @param {string} name */
  card(name) {
    return this.cards.filter({ hasText: name }).first();
  }

  /** Locator factory: first agent card (has the exact "Agent" type badge). */
  firstAgentCard() {
    return this.cards.filter({ has: this.page.getByText('Agent', { exact: true }) }).first();
  }

  /** Locator factory: first flow card (has the exact "Flow" type badge). */
  firstFlowCard() {
    return this.cards.filter({ has: this.page.getByText('Flow', { exact: true }) }).first();
  }

  /** @param {Locator} card */
  async openActionsFor(card) {
    await card.getByRole('button', { name: /^Open actions for / }).click();
  }

  /**
   * Opens the card's actions popover and clicks "Fork" (scoped to the open Radix
   * popper to avoid the footer quick-action Fork button).
   *
   * @param {Locator} card
   */
  async openForkFor(card) {
    await this.openActionsFor(card);
    await this.page
      .locator('[data-radix-popper-content-wrapper]')
      .getByRole('button', { name: 'Fork', exact: true })
      .click();
  }

  /**
   * Opens the card's actions popover and clicks "Unpublish" (only present when
   * the asset is owned). Scoped to the open popper to avoid the dialog confirm button.
   *
   * @param {Locator} card
   */
  async openUnpublishFor(card) {
    await this.openActionsFor(card);
    await this.page
      .locator('[data-radix-popper-content-wrapper]')
      .getByRole('button', { name: 'Unpublish', exact: true })
      .click();
  }

  forkNameInput() {
    return this.page.locator('#fork-asset-name');
  }

  forkDescriptionInput() {
    return this.page.locator('#fork-asset-description');
  }

  forkSubmitButton() {
    return this.forkDialog.getByRole('button', { name: /^(Fork Now|Forking\.\.\.)$/ });
  }

  forkCancelButton() {
    return this.forkDialog.getByRole('button', { name: 'Cancel' });
  }

  precheckContinueButton() {
    return this.precheckDialog.getByRole('button', { name: 'Continue' });
  }

  precheckCloseButton() {
    // The precheck dialog has two "Close" affordances: the footer action button and
    // shadcn's auto-rendered corner ✕ (sr-only "Close"). Exclude the absolute-positioned
    // corner ✕ so this resolves to the single footer Close button.
    return this.precheckDialog
      .getByRole('button', { name: 'Close', exact: true })
      .and(this.page.locator('button:not(.absolute)'));
  }

  unpublishConfirmButton() {
    return this.unpublishDialog.getByRole('button', { name: 'Unpublish' });
  }

  unpublishCancelButton() {
    return this.unpublishDialog.getByRole('button', { name: 'Keep published' });
  }
}
