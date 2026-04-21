// @ts-check
import { test, expect } from './fixtures/index.js';

test.describe('Invoice List', () => {
  test('page loads with heading and create button', async ({ invoicePage }) => {
    await invoicePage.gotoList();
    await invoicePage.expectListLoaded();
    await expect(invoicePage.createInvoiceButton).toBeVisible();
  });

  test('heading text is Invoices', async ({ invoicePage }) => {
    await invoicePage.gotoList();
    await invoicePage.expectListLoaded();
    await expect(invoicePage.heading).toHaveText('Invoices');
  });

  test('Create Invoice button navigates to /invoices/create', async ({ invoicePage }) => {
    await invoicePage.gotoList();
    await invoicePage.expectListLoaded();
    await invoicePage.createInvoiceButton.click();
    await expect(invoicePage.page).toHaveURL(/\/invoices\/create/);
  });

  test('Show Filters button is visible', async ({ invoicePage, page }) => {
    await invoicePage.gotoList();
    await invoicePage.expectListLoaded();
    await expect(
      page.getByRole('button', { name: /Show Filters|Hide Filters/i }).first()
    ).toBeVisible();
  });
});

test.describe('Create Invoice', () => {
  test('page loads with heading', async ({ invoicePage }) => {
    await invoicePage.gotoCreate();
    await expect(invoicePage.createInvoiceHeading).toBeVisible();
  });

  test('heading text is Create Invoice', async ({ invoicePage }) => {
    await invoicePage.gotoCreate();
    await expect(invoicePage.createInvoiceHeading).toHaveText('Create Invoice');
  });

  test('wizard shows Basic Information step', async ({ invoicePage, page }) => {
    await invoicePage.gotoCreate();
    await expect(invoicePage.createInvoiceHeading).toBeVisible();
    await expect(page.getByText('Basic Information').first()).toBeVisible();
  });

  test('Back to List button is visible', async ({ invoicePage, page }) => {
    await invoicePage.gotoCreate();
    await expect(page.getByRole('button', { name: /Back to List/i })).toBeVisible();
  });

  test('Back to List navigates to invoice list', async ({ invoicePage }) => {
    await invoicePage.gotoCreate();
    await invoicePage.page.getByRole('button', { name: /Back to List/i }).click();
    await expect(invoicePage.page).toHaveURL(/\/invoices\/list/);
  });
});

test.describe('Invoice Customers', () => {
  test('page loads with heading', async ({ invoicePage }) => {
    await invoicePage.gotoCustomers();
    await expect(invoicePage.page).toHaveURL(/\/invoice-customers/);
    await expect(invoicePage.heading).toBeVisible();
  });

  test('heading text is Customers', async ({ invoicePage }) => {
    await invoicePage.gotoCustomers();
    await expect(invoicePage.heading).toHaveText('Customers');
  });
});

test.describe('Invoice Projects', () => {
  test('page loads with heading', async ({ invoicePage }) => {
    await invoicePage.gotoProjects();
    await expect(invoicePage.page).toHaveURL(/\/invoice-projects/);
    await expect(invoicePage.heading).toBeVisible();
  });

  test('heading text is Projects', async ({ invoicePage }) => {
    await invoicePage.gotoProjects();
    await expect(invoicePage.heading).toHaveText('Projects');
  });
});

test.describe('Payments', () => {
  test('page loads with heading', async ({ invoicePage }) => {
    await invoicePage.gotoPayments();
    await expect(invoicePage.page).toHaveURL(/\/payments/);
    await expect(invoicePage.heading).toBeVisible();
  });

  test('heading text is Payments', async ({ invoicePage }) => {
    await invoicePage.gotoPayments();
    await expect(invoicePage.heading).toHaveText('Payments');
  });
});

test.describe('Currency Rates', () => {
  test('page loads with heading', async ({ invoicePage }) => {
    await invoicePage.gotoCurrencyRates();
    await expect(invoicePage.page).toHaveURL(/\/currency-rates/);
    await expect(invoicePage.currencyRatesHeading).toBeVisible();
  });

  test('heading text is Currency Rates', async ({ invoicePage }) => {
    await invoicePage.gotoCurrencyRates();
    await expect(invoicePage.currencyRatesHeading).toHaveText('Currency Rates');
  });
});

test.describe('Invoice Reports', () => {
  test('page loads with heading', async ({ invoicePage }) => {
    await invoicePage.gotoReports();
    await expect(invoicePage.page).toHaveURL(/\/invoice-reports/);
    await expect(invoicePage.invoiceReportsHeading).toBeVisible();
  });

  test('heading text is Reports', async ({ invoicePage }) => {
    await invoicePage.gotoReports();
    await expect(invoicePage.invoiceReportsHeading).toHaveText('Reports');
  });
});
