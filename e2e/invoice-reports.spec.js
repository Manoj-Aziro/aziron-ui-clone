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

// ─── Monthly Revenue Matrix — Filter Interactions ────────────────────────────
//
// MonthlyRevenueMatrixReport.jsx is rendered at:
//   /invoice-reports/customer-revenue  (mode="customer")
//   /invoice-reports/project-revenue   (mode="project", includeProjectFilter=true)
//   /invoice-reports/pending-invoices  (reportVariant="pending-invoices", isPendingVariant=true)
//
// Tests cover: MultiSelectFilter render, Apply/Clear handlers, popover open/close,
// variant-specific filter counts, and the post-loading table/empty-state branch.
// No data creation needed — all tests run against whatever state the environment has.

test.describe('Invoice Reports — Monthly Revenue Matrix — Filter Card (customer-revenue)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/invoice-reports/customer-revenue');
    // Apply button only exists in the main render, not in the loading skeleton —
    // waiting for it guarantees the component has finished its initial data fetch.
    await expect(page.getByRole('button', { name: /apply/i }).first()).toBeVisible({
      timeout: 20000,
    });
  });

  test('Billing Book and Customer multi-select comboboxes are visible', async ({ page }) => {
    // MultiSelectFilter renders a <button role="combobox"> for each filter
    const comboboxes = page.locator('button[role="combobox"]');
    await expect(comboboxes.first()).toBeVisible();
    await expect(comboboxes.nth(1)).toBeVisible();
  });

  test('Apply and Clear buttons are present in the filter card', async ({ page }) => {
    await expect(page.getByRole('button', { name: /apply/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /clear/i }).first()).toBeVisible();
  });

  test('clicking Apply keeps the user on the same page', async ({ page }) => {
    await page.getByRole('button', { name: /apply/i }).first().click();
    await expect(page).toHaveURL(/invoice-reports\/customer-revenue/);
    await expect(page.getByRole('button', { name: /apply/i }).first()).toBeVisible();
  });

  test('clicking Clear resets filters and stays on the page', async ({ page }) => {
    await page.getByRole('button', { name: /clear/i }).first().click();
    await expect(page).toHaveURL(/invoice-reports\/customer-revenue/);
    await expect(page.getByRole('button', { name: /apply/i }).first()).toBeVisible();
  });

  test('Billing Book filter popover opens and shows a search input', async ({ page }) => {
    const firstCombobox = page.locator('button[role="combobox"]').first();
    await firstCombobox.click();
    // MultiSelectFilter PopoverContent renders a search Input with a localized placeholder
    await expect(page.locator('[placeholder*="earch"]').first()).toBeVisible({ timeout: 5000 });
  });

  test('report renders a data table or empty state after loading completes', async ({ page }) => {
    // Loading skeleton is gone at this point (Apply button is visible).
    // The component renders either a <table> (rows exist) or an Empty component
    // (rows.length === 0) — one of them must be present.
    const hasTable = await page.locator('table').first().isVisible().catch(() => false);
    if (hasTable) {
      await expect(page.locator('table thead tr').first()).toBeVisible({ timeout: 10000 });
    } else {
      // Empty state: border-dashed class applied to the Empty wrapper
      await expect(page.locator('[class*="border-dashed"]').first()).toBeVisible({
        timeout: 10000,
      });
    }
  });
});

test.describe('Invoice Reports — Monthly Revenue Matrix — project-revenue variant', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/invoice-reports/project-revenue');
    await expect(page.getByRole('button', { name: /apply/i }).first()).toBeVisible({
      timeout: 20000,
    });
  });

  test('Project multi-select combobox is visible (3 filters: Billing Book, Customer, Project)', async ({
    page,
  }) => {
    // mode="project" → includeProjectFilter=true → 3rd MultiSelectFilter rendered
    const comboboxes = page.locator('button[role="combobox"]');
    await expect(comboboxes.nth(2)).toBeVisible({ timeout: 10000 });
  });

  test('Apply and Clear buttons are present for the project variant', async ({ page }) => {
    await expect(page.getByRole('button', { name: /apply/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /clear/i }).first()).toBeVisible();
  });
});

test.describe('Invoice Reports — Monthly Revenue Matrix — pending-invoices variant', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/invoice-reports/pending-invoices');
    await expect(page.getByRole('button', { name: /apply/i }).first()).toBeVisible({
      timeout: 20000,
    });
  });

  test('pending variant renders 3 comboboxes (Billing Book, Customer, Project)', async ({
    page,
  }) => {
    // isPendingVariant=true sets includeProjectFilter=true → Project MultiSelectFilter shown
    const comboboxes = page.locator('button[role="combobox"]');
    await expect(comboboxes.nth(2)).toBeVisible({ timeout: 10000 });
  });

  test('Clear button resets filters on the pending-invoices page', async ({ page }) => {
    await page.getByRole('button', { name: /clear/i }).first().click();
    await expect(page).toHaveURL(/invoice-reports\/pending-invoices/);
    await expect(page.getByRole('button', { name: /apply/i }).first()).toBeVisible();
  });
});
