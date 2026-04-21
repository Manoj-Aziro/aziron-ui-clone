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

  test('Show Filters button is visible', async ({ invoicePage }) => {
    await invoicePage.gotoList();
    await invoicePage.expectListLoaded();
    await expect(
      invoicePage.page.getByRole('button', { name: /Show Filters|Hide Filters/i }).first()
    ).toBeVisible();
  });
});

test.describe('Create Invoice', () => {
  test('page loads with heading', async ({ invoicePage }) => {
    await invoicePage.gotoCreate();
    await invoicePage.expectCreateLoaded();
  });

  test('heading text is Create Invoice', async ({ invoicePage }) => {
    await invoicePage.gotoCreate();
    await invoicePage.expectCreateLoaded();
    await expect(invoicePage.createInvoiceHeading).toHaveText('Create Invoice');
  });

  test('wizard shows Basic Information step', async ({ invoicePage }) => {
    await invoicePage.gotoCreate();
    await invoicePage.expectCreateLoaded();
    await expect(invoicePage.page.getByTestId('invoice-step-title')).toBeVisible();
  });

  test('Back to List button is visible', async ({ invoicePage }) => {
    await invoicePage.gotoCreate();
    await invoicePage.expectCreateLoaded();
    await expect(invoicePage.page.getByRole('button', { name: /Back to List/i })).toBeVisible();
  });

  test('Back to List navigates to invoice list', async ({ invoicePage }) => {
    await invoicePage.gotoCreate();
    await invoicePage.expectCreateLoaded();
    await invoicePage.page.getByRole('button', { name: /Back to List/i }).click();
    await expect(invoicePage.page).toHaveURL(/\/invoices\/list/);
  });
});

test.describe('Invoice Customers', () => {
  test('page loads with heading', async ({ invoicePage }) => {
    await invoicePage.gotoCustomers();
    await invoicePage.expectCustomersLoaded();
  });

  test('heading text is Customers', async ({ invoicePage }) => {
    await invoicePage.gotoCustomers();
    await invoicePage.expectCustomersLoaded();
    await expect(invoicePage.heading).toHaveText('Customers');
  });
});

test.describe('Invoice Projects', () => {
  test('page loads with heading', async ({ invoicePage }) => {
    await invoicePage.gotoProjects();
    await invoicePage.expectProjectsLoaded();
  });

  test('heading text is Projects', async ({ invoicePage }) => {
    await invoicePage.gotoProjects();
    await invoicePage.expectProjectsLoaded();
    await expect(invoicePage.heading).toHaveText('Projects');
  });
});

test.describe('Payments', () => {
  test('page loads with heading', async ({ invoicePage }) => {
    await invoicePage.gotoPayments();
    await invoicePage.expectPaymentsLoaded();
  });

  test('heading text is Payments', async ({ invoicePage }) => {
    await invoicePage.gotoPayments();
    await invoicePage.expectPaymentsLoaded();
    await expect(invoicePage.heading).toHaveText('Payments');
  });
});

test.describe('Currency Rates', () => {
  test('page loads with heading', async ({ invoicePage }) => {
    await invoicePage.gotoCurrencyRates();
    await invoicePage.expectCurrencyRatesLoaded();
  });

  test('heading text is Currency Rates', async ({ invoicePage }) => {
    await invoicePage.gotoCurrencyRates();
    await invoicePage.expectCurrencyRatesLoaded();
    await expect(invoicePage.currencyRatesHeading).toHaveText('Currency Rates');
  });
});

test.describe('Invoice Reports', () => {
  test('page loads with heading', async ({ invoicePage }) => {
    await invoicePage.gotoReports();
    await invoicePage.expectReportsLoaded();
  });

  test('heading text is Reports', async ({ invoicePage }) => {
    await invoicePage.gotoReports();
    await invoicePage.expectReportsLoaded();
    await expect(invoicePage.invoiceReportsHeading).toHaveText('Reports');
  });
});
