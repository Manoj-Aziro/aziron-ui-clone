// @ts-check
import { test, expect } from './fixtures/index.js';

// ─── Advance Payments ─────────────────────────────────────────────────────

test.describe('Payments — Advance Payments page', () => {
  test('page loads with "Advance Payments" heading', async ({ page }) => {
    await page.goto('/payments/advance');
    // AdvancePayments.jsx renders a hardcoded <h1>Advance Payments</h1>
    await expect(page.getByRole('heading', { name: 'Advance Payments' })).toBeVisible({
      timeout: 20000,
    });
  });

  test('"Advance Payments" heading is distinct from the main Payments page', async ({
    invoicePage,
    page,
  }) => {
    await invoicePage.gotoPayments();
    await invoicePage.expectPaymentsLoaded();
    const mainHeadingText = await invoicePage.heading.textContent();

    await page.goto('/payments/advance');
    const advanceHeading = page.getByRole('heading', { name: 'Advance Payments' });
    await expect(advanceHeading).toBeVisible({ timeout: 20000 });
    const advanceHeadingText = await advanceHeading.textContent();

    expect(advanceHeadingText?.trim()).not.toBe(mainHeadingText?.trim());
  });
});

// ─── Currency Rates ───────────────────────────────────────────────────────

test.describe('Currency Rates — page structure', () => {
  test.beforeEach(async ({ invoicePage }) => {
    await invoicePage.gotoCurrencyRates();
    await invoicePage.expectCurrencyRatesLoaded();
  });

  test('page heading is visible', async ({ invoicePage }) => {
    await expect(invoicePage.currencyRatesHeading).toBeVisible({ timeout: 10000 });
  });

  test('month selector buttons are visible', async ({ page }) => {
    // CurrencyRates.jsx renders calendar month buttons with aria-pressed
    const firstMonthButton = page.locator('button[aria-pressed]').first();
    await expect(firstMonthButton).toBeVisible({ timeout: 10000 });
  });

  test('"Add Rate" button is visible', async ({ page }) => {
    await expect(page.getByRole('button', { name: /add rate/i })).toBeVisible({ timeout: 10000 });
  });
});

// ─── Invoice Report Sub-pages ──────────────────────────────────────────────
//
// All sub-pages use InvoicePageHeader which renders:
//   <h1 data-testid="invoice-page-heading">{title}</h1>
//
// Headings are verified against the English i18n values (en locale default).

const REPORT_PAGES = /** @type {const} */ ([
  { path: '/invoice-reports/receivables', heading: 'Outstanding Receivables' },
  { path: '/invoice-reports/customer-revenue', heading: 'Customer Revenue Report' },
  { path: '/invoice-reports/project-revenue', heading: 'Project Revenue Report' },
  { path: '/invoice-reports/pending-invoices', heading: 'Pending Invoice Report' },
  { path: '/invoice-reports/customer-msa', heading: 'Customer MSA Report' },
  { path: '/invoice-reports/project-sow', heading: 'Project SOW Report' },
]);

test.describe('Invoice Reports — sub-pages render expected headings', () => {
  for (const { path, heading } of REPORT_PAGES) {
    test(`${path} renders "${heading}"`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByTestId('invoice-page-heading')).toHaveText(heading, {
        timeout: 20000,
      });
    });
  }
});
