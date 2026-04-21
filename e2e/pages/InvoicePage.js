// @ts-check
import { expect } from '@playwright/test';
/** @typedef {import('@playwright/test').Page} Page */

export class InvoicePage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;
    this.heading = page.getByTestId('invoice-page-heading');
    this.createInvoiceButton = page.getByTestId('create-invoice-button');
    this.createInvoiceHeading = page.getByTestId('create-invoice-heading');
    this.currencyRatesHeading = page.getByTestId('currency-rates-heading');
    this.invoiceReportsHeading = page.getByTestId('invoice-reports-heading');
  }

  async gotoList() {
    await this.page.goto('/invoices/list');
  }

  async gotoCreate() {
    await this.page.goto('/invoices/create');
  }

  async gotoCustomers() {
    await this.page.goto('/invoice-customers');
  }

  async gotoProjects() {
    await this.page.goto('/invoice-projects');
  }

  async gotoPayments() {
    await this.page.goto('/payments');
  }

  async gotoCurrencyRates() {
    await this.page.goto('/currency-rates');
  }

  async gotoReports() {
    await this.page.goto('/invoice-reports');
  }

  async expectListLoaded() {
    await expect(this.page).toHaveURL(/\/invoices\/list/);
    await expect(this.heading).toBeVisible({ timeout: 30000 });
  }
}
