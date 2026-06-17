import { test as base } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { LoginPage } from '../pages/LoginPage.js';
import { DashboardPage } from '../pages/DashboardPage.js';
import { AgentsPage } from '../pages/AgentsPage.js';
import { AgentChatPage } from '../pages/AgentChatPage.js';
import { FlowChatPage } from '../pages/FlowChatPage.js';
import { FlowsPage } from '../pages/FlowsPage.js';
import { KnowledgeHubPage } from '../pages/KnowledgeHubPage.js';
import { SettingsPage } from '../pages/SettingsPage.js';
import { VaultsPage } from '../pages/VaultsPage.js';
import { InvoicePage } from '../pages/InvoicePage.js';
import { NotebooksPage } from '../pages/NotebooksPage.js';
import { MarketplacePage } from '../pages/MarketplacePage.js';

/**
 * @typedef {{
 *   loginPage: LoginPage,
 *   dashboardPage: DashboardPage,
 *   agentsPage: AgentsPage,
 *   agentChatPage: AgentChatPage,
 *   flowChatPage: FlowChatPage,
 *   flowsPage: FlowsPage,
 *   knowledgeHubPage: KnowledgeHubPage,
 *   settingsPage: SettingsPage,
 *   vaultsPage: VaultsPage,
 *   invoicePage: InvoicePage,
 *   notebooksPage: NotebooksPage,
 *   marketplacePage: MarketplacePage,
 * }} AppFixtures
 */

export const test = /** @type {import('@playwright/test').TestType<AppFixtures & import('@playwright/test').PlaywrightTestArgs & import('@playwright/test').PlaywrightTestOptions, import('@playwright/test').PlaywrightWorkerArgs & import('@playwright/test').PlaywrightWorkerOptions>} */ (
  base.extend({
    // Collect Istanbul coverage from the browser after every test and write it
    // to .nyc_output/ so `npm run coverage:report` can merge and generate reports.
    page: async ({ page }, use, testInfo) => {
      await use(page);
      const coverage = await page.evaluate(() => window.__coverage__).catch(() => null);
      if (coverage) {
        fs.mkdirSync('.nyc_output', { recursive: true });
        fs.writeFileSync(
          path.join('.nyc_output', `${testInfo.testId}.json`),
          JSON.stringify(coverage)
        );
      }
    },

    loginPage: async ({ page }, use) => use(new LoginPage(page)),
    dashboardPage: async ({ page }, use) => use(new DashboardPage(page)),
    agentsPage: async ({ page }, use) => use(new AgentsPage(page)),
    agentChatPage: async ({ page }, use) => use(new AgentChatPage(page)),
    flowChatPage: async ({ page }, use) => use(new FlowChatPage(page)),
    flowsPage: async ({ page }, use) => use(new FlowsPage(page)),
    knowledgeHubPage: async ({ page }, use) => use(new KnowledgeHubPage(page)),
    settingsPage: async ({ page }, use) => use(new SettingsPage(page)),
    vaultsPage: async ({ page }, use) => use(new VaultsPage(page)),
    invoicePage: async ({ page }, use) => use(new InvoicePage(page)),
    notebooksPage: async ({ page }, use) => use(new NotebooksPage(page)),
    marketplacePage: async ({ page }, use) => use(new MarketplacePage(page)),
  })
);

export { expect } from '@playwright/test';
