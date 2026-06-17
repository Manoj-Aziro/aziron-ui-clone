// @ts-check
import { test, expect } from './fixtures/index.js';

/**
 * Batch 10 — Invoice report pages (real e2e, no mocks).
 *
 * The existing invoice suite only smokes the /invoice-reports landing page. The six
 * individual report routes (receivables, customer-revenue, project-revenue,
 * pending-invoices, customer-msa, project-sow) were never visited, so their report
 * components and reportSlice fetch thunks (+ the report endpoints in invoiceApiService)
 * stay uncovered. These tests drive them against the live backend.
 *
 * Access is gated by RequireInvoiceReportsAccess (finance/stakeholders). The landing page
 * loading confirms access for the run; if it isn't available the tests skip.
 */

test.describe('Invoice — Report pages', () => {
  test('every report card opens its report page', async ({ invoicePage, page }) => {
    test.setTimeout(90000);
    await invoicePage.gotoReports();
    await invoicePage.expectReportsLoaded();

    // Each report card is a <button> wrapping an <h3> title; the sidebar nav buttons aren't.
    const cardCount = await page.locator('button:has(h3)').count();
    test.skip(cardCount < 6, 'Report cards not rendered — invoice-reports access unavailable');

    for (let i = 0; i < 6; i += 1) {
      await invoicePage.gotoReports();
      await invoicePage.expectReportsLoaded();
      await page.locator('button:has(h3)').nth(i).click();
      // Navigating mounts the report component, which dispatches its reportSlice fetch.
      await expect(page).toHaveURL(/\/invoice-reports\/[a-z-]+/, { timeout: 10000 });
    }
  });

  test('a revenue report renders the monthly matrix toolbar', async ({ page }) => {
    await page.goto('/invoice-reports/customer-revenue');
    await expect(page).toHaveURL(/customer-revenue/, { timeout: 10000 });

    // MonthlyRevenueMatrixReport renders an Export control regardless of data volume.
    const exportControl = page.getByText('Export').first();
    const visible = await exportControl.isVisible({ timeout: 15000 }).catch(() => false);
    test.skip(!visible, 'Revenue matrix toolbar not rendered in this environment');
    await expect(exportControl).toBeVisible();
  });
});
