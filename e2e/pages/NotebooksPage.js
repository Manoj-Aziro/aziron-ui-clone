// @ts-check
import { expect } from '@playwright/test';
/** @typedef {import('@playwright/test').Page} Page */

export class NotebooksPage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: 'Notebooks' });
    this.refreshButton = page.getByRole('button', { name: 'Refresh' });
    this.sidebarHeading = page.getByText('Notebooks', { exact: true }).first();
    this.uploadButton = page.getByRole('button', { name: '+ Upload' });
    this.emptySidebarMessage = page.getByText(/No notebooks yet/i);
    this.uploadDialog = page.getByRole('dialog');
    this.uploadDialogHeading = page.getByRole('heading', { name: 'Upload Notebook' });
    this.uploadDialogCancel = page.getByRole('dialog').getByRole('button', { name: 'Cancel' });
    this.uploadDialogSubmit = page.getByRole('dialog').getByRole('button', { name: /^Upload$/ });
    this.deleteDialog = page.getByRole('dialog');
    this.deleteConfirmInput = page.getByRole('dialog').getByPlaceholder('delete');
    this.deleteDialogCancel = page.getByRole('dialog').getByRole('button', { name: 'Cancel' });
    this.deleteDialogSubmit = page.getByRole('dialog').getByRole('button', { name: /^Delete$/ });
    this.saveButton = page.getByRole('button', { name: 'Save' });
    this.runAllButton = page.getByRole('button', { name: 'Run All' });
    this.addCodeButton = page.getByRole('button', { name: /Code$/ }).first();
    this.addMarkdownButton = page.getByRole('button', { name: /Markdown$/ }).first();
    this.historyButton = page.getByRole('button', { name: 'History' });
    this.executionHistoryHeading = page.getByText('Execution History');
    this.runHistoryEmpty = page.getByText('No runs yet.');
    this.resetButton = page.getByRole('button', { name: 'Reset' });
  }

  async goto() {
    await this.page.goto('/notebooks', { waitUntil: 'domcontentloaded' });
    await this.page.waitForResponse(
      (res) => res.url().includes('/api/v1/notebooks/list') && res.request().method() === 'GET',
      { timeout: 30000 }
    ).catch(() => {});
  }

  async expectLoaded() {
    await expect(this.page).toHaveURL(/\/notebooks/);
    await expect(this.heading).toBeVisible({ timeout: 30000 });
  }

  async openUploadDialog() {
    await this.uploadButton.click();
    await expect(this.uploadDialogHeading).toBeVisible();
  }

  async closeUploadDialog() {
    await this.uploadDialogCancel.click();
    await expect(this.uploadDialog).not.toBeVisible();
  }

  /** @param {string} name */
  sidebarItem(name) {
    return this.page.getByRole('main').locator('ul.divide-y > li').filter({ hasText: name }).first();
  }

  /** @param {string} name */
  async selectNotebook(name) {
    await this.sidebarItem(name).click();
  }

  /** @param {string} name */
  deleteButtonFor(name) {
    return this.sidebarItem(name).getByTitle('Delete notebook');
  }

  /** @param {string} name */
  editInJupyterButtonFor(name) {
    return this.sidebarItem(name).getByTitle('Edit in JupyterLab');
  }

  /**
   * Sets a file on the hidden upload input inside the Upload dialog.
   * @param {{ name: string, mimeType?: string, buffer?: Buffer | string }} file
   */
  async attachUploadFile({ name, mimeType = 'text/x-python', buffer = 'print("e2e")\n' }) {
    const input = this.uploadDialog.locator('input[type="file"]');
    await input.setInputFiles({
      name,
      mimeType,
      buffer: typeof buffer === 'string' ? Buffer.from(buffer) : buffer,
    });
  }
}
