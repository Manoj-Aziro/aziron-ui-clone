// @ts-check
// Notebooks — /notebooks list, upload/delete dialogs, and in-browser editor (NotebookList,
// UploadDialog, DeleteNotebookDialog, NotebookEditor / JupyterPanel and related panels).
//
// API-mocked via page.route (no live ds-service notebook backend required). Auth comes from the
// default Playwright `chromium` project (global setup + e2e/.auth/user.json), same as dashboard.spec.js.
import { test, expect } from './fixtures/index.js';
import {
  mockNotebookApis,
  SAMPLE_NOTEBOOKS,
  SAMPLE_PY_CONTENT,
  SAMPLE_RUNS,
} from './utils/notebook-helpers.js';

test.describe('Notebooks — page shell', () => {
  test.beforeEach(async ({ page }) => {
    await mockNotebookApis(page, { notebooks: [] });
  });

  test('page loads with heading and refresh control', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.expectLoaded();
    await expect(notebooksPage.refreshButton).toBeVisible();
  });

  test('sidebar shows empty state when there are no notebooks', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.expectLoaded();
    await expect(notebooksPage.emptySidebarMessage).toBeVisible();
    await expect(notebooksPage.page.getByText(/Upload a .*\.py.* or .*\.ipynb/i)).toBeVisible();
  });

  test('header refresh triggers another notebooks list fetch', async ({ notebooksPage }) => {
    const listCalls = [];
    await mockNotebookApis(notebooksPage.page, { notebooks: [], listCalls });
    await notebooksPage.goto();
    await notebooksPage.expectLoaded();
    await expect.poll(() => listCalls.length).toBeGreaterThanOrEqual(1);

    await notebooksPage.refreshButton.click();
    await expect.poll(() => listCalls.length).toBeGreaterThanOrEqual(2);
  });
});

test.describe('Notebooks — sidebar list', () => {
  test.beforeEach(async ({ page }) => {
    await mockNotebookApis(page);
  });

  test('lists notebooks returned by the API', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.expectLoaded();

    await expect(notebooksPage.sidebarItem('analysis')).toBeVisible();
    await expect(notebooksPage.sidebarItem('training')).toBeVisible();
    await expect(notebooksPage.page.getByText('2.0 KB').first()).toBeVisible();
  });

  test('clicking a notebook navigates to its UUID route', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.expectLoaded();

    await notebooksPage.selectNotebook('analysis');
    await expect(notebooksPage.page).toHaveURL(/\/notebooks\/11111111-1111-1111-1111-111111111111/);
  });

  test('Edit in JupyterLab button opens the same notebook', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.expectLoaded();

    await notebooksPage.editInJupyterButtonFor('training').click();
    await expect(notebooksPage.page).toHaveURL(/\/notebooks\/22222222-2222-2222-2222-222222222222/);
  });
});

test.describe('Notebooks — Upload dialog', () => {
  test.beforeEach(async ({ page }) => {
    await mockNotebookApis(page, { notebooks: [] });
  });

  test('+ Upload opens the upload dialog', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.expectLoaded();
    await notebooksPage.openUploadDialog();
    await expect(
      notebooksPage.page.getByText(/Drag & drop a .*\.py.* or .*\.ipynb/i)
    ).toBeVisible();
  });

  test('dialog can be dismissed with Cancel', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.openUploadDialog();
    await notebooksPage.closeUploadDialog();
  });

  test('selecting a .py file shows the filename and enables Upload', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.openUploadDialog();
    await notebooksPage.attachUploadFile({ name: 'demo.py' });

    await expect(notebooksPage.page.getByText('demo.py')).toBeVisible();
    await expect(notebooksPage.uploadDialogSubmit).toBeEnabled();
  });

  test('invalid file type shows an error toast', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.openUploadDialog();
    await notebooksPage.attachUploadFile({ name: 'notes.txt', mimeType: 'text/plain' });

    await expect(
      notebooksPage.page.getByText('Only .py and .ipynb files are supported')
    ).toBeVisible({ timeout: 10000 });
    await expect(notebooksPage.uploadDialogSubmit).toBeDisabled();
  });

  test('uploading a valid notebook fires POST and closes the dialog', async ({ notebooksPage }) => {
    const uploaded = [];
    await mockNotebookApis(notebooksPage.page, { notebooks: [], uploaded, uploadStatus: 200 });
    await notebooksPage.goto();
    await notebooksPage.openUploadDialog();
    await notebooksPage.attachUploadFile({ name: 'fresh.py', buffer: SAMPLE_PY_CONTENT });

    const uploadRequest = notebooksPage.page.waitForResponse(
      (res) => res.url().includes('/api/v1/notebooks/upload') && res.request().method() === 'POST',
      { timeout: 15000 }
    );

    await notebooksPage.uploadDialogSubmit.click();
    const res = await uploadRequest;
    expect(res.status()).toBeLessThan(400);
    await expect(notebooksPage.uploadDialog).not.toBeVisible({ timeout: 10000 });
    await expect.poll(() => uploaded.length).toBeGreaterThan(0);
  });
});

test.describe('Notebooks — Delete dialog', () => {
  test.beforeEach(async ({ page }) => {
    await mockNotebookApis(page);
  });

  test('delete button opens confirmation dialog with notebook name', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.expectLoaded();

    await notebooksPage.deleteButtonFor('analysis').click();
    await expect(notebooksPage.page.getByRole('heading', { name: 'Delete Notebook' })).toBeVisible();
    await expect(notebooksPage.page.getByRole('dialog').getByText('analysis')).toBeVisible();
  });

  test('Delete stays disabled until "delete" is typed', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.deleteButtonFor('analysis').click();

    await expect(notebooksPage.deleteDialogSubmit).toBeDisabled();
    await notebooksPage.deleteConfirmInput.fill('delet');
    await expect(notebooksPage.deleteDialogSubmit).toBeDisabled();
    await notebooksPage.deleteConfirmInput.fill('delete');
    await expect(notebooksPage.deleteDialogSubmit).toBeEnabled();
  });

  test('cancel closes the dialog without firing DELETE', async ({ notebooksPage }) => {
    const deleted = [];
    await mockNotebookApis(notebooksPage.page, { deleted });
    await notebooksPage.goto();
    await notebooksPage.deleteButtonFor('analysis').click();

    await notebooksPage.deleteDialogCancel.click();
    await expect(notebooksPage.deleteDialog).not.toBeVisible();
    await expect.poll(() => deleted.length, { timeout: 2000 }).toBe(0);
  });

  test('confirmed delete fires DELETE and closes the dialog', async ({ notebooksPage }) => {
    const deleted = [];
    await mockNotebookApis(notebooksPage.page, { deleted });
    await notebooksPage.goto();
    await notebooksPage.deleteButtonFor('analysis').click();

    await notebooksPage.deleteConfirmInput.fill('delete');
    const deleteRequest = notebooksPage.page.waitForResponse(
      (res) =>
        res.url().includes('/api/v1/notebooks/analysis') && res.request().method() === 'DELETE',
      { timeout: 15000 }
    );
    await notebooksPage.deleteDialogSubmit.click();

    const res = await deleteRequest;
    expect(res.status()).toBeLessThan(400);
    await expect(notebooksPage.deleteDialog).not.toBeVisible({ timeout: 10000 });
    await expect.poll(() => deleted).toContain('analysis');
  });
});

test.describe('Notebooks — editor (NotebookEditor / JupyterPanel)', () => {
  test.beforeEach(async ({ page }) => {
    await mockNotebookApis(page);
  });

  test('opening a notebook shows the editor toolbar actions', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.selectNotebook('analysis');

    await expect(notebooksPage.saveButton).toBeVisible();
    await expect(notebooksPage.runAllButton).toBeVisible();
    await expect(notebooksPage.addCodeButton).toBeVisible();
    await expect(notebooksPage.addMarkdownButton).toBeVisible();
    await expect(notebooksPage.historyButton).toBeVisible();
    await expect(notebooksPage.resetButton).toBeVisible();
  });

  test('loaded .py notebook content appears in a code cell', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.selectNotebook('analysis');

    await expect(notebooksPage.page.getByText('Hello from Aziron Notebooks!')).toBeVisible({
      timeout: 15000,
    });
  });

  test('History toggle opens the execution history panel', async ({ notebooksPage }) => {
    await mockNotebookApis(notebooksPage.page, { runs: SAMPLE_RUNS });
    await notebooksPage.goto();
    await notebooksPage.selectNotebook('analysis');

    await notebooksPage.historyButton.click();
    await expect(notebooksPage.executionHistoryHeading).toBeVisible();
    await expect(notebooksPage.runHistoryEmpty.or(notebooksPage.page.getByText('success'))).toBeVisible();
  });

  test('Add Code toolbar button adds another code cell', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.selectNotebook('analysis');

    const before = await notebooksPage.page.locator('.cm-editor').count();
    await notebooksPage.addCodeButton.click();
    await expect.poll(async () => notebooksPage.page.locator('.cm-editor').count()).toBeGreaterThan(
      before
    );
  });

  test('Save sends PUT to persist notebook content', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.selectNotebook('analysis');

    const saveRequest = notebooksPage.page.waitForResponse(
      (res) =>
        res.url().includes('/api/v1/notebooks/11111111-1111-1111-1111-111111111111/content') &&
        res.request().method() === 'PUT',
      { timeout: 15000 }
    );
    await notebooksPage.saveButton.click();
    const res = await saveRequest;
    expect(res.status()).toBeLessThan(400);
  });

  test('Reset restores default notebook cells', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.selectNotebook('analysis');

    await expect(notebooksPage.page.getByText('Hello from Aziron Notebooks!')).toBeVisible();
    await notebooksPage.resetButton.click();
    await expect(notebooksPage.page.getByText('My Notebook')).toBeVisible({ timeout: 10000 });
  });
});

test.describe('Notebooks — run review (RunList / ExecutionLogPanel)', () => {
  test.beforeEach(async ({ page }) => {
    await mockNotebookApis(page, { runs: SAMPLE_RUNS });
  });

  test('selecting a run opens review mode with execution log', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.selectNotebook('analysis');
    await notebooksPage.historyButton.click();

    await notebooksPage.page.getByText('success').first().click();
    await expect(notebooksPage.page.getByRole('button', { name: 'Back' })).toBeVisible();
    await expect(notebooksPage.page.getByText('Execution log')).toBeVisible();
    await expect(
      notebooksPage.page.locator('pre').filter({ hasText: 'Hello from Aziron Notebooks!' })
    ).toBeVisible();
  });

  test('Back exits run review and returns to the editable notebook', async ({ notebooksPage }) => {
    await notebooksPage.goto();
    await notebooksPage.selectNotebook('analysis');
    await notebooksPage.historyButton.click();
    await notebooksPage.page.getByText('success').first().click();

    await notebooksPage.page.getByRole('button', { name: 'Back' }).click();
    await expect(notebooksPage.saveButton).toBeVisible();
    await expect(notebooksPage.page.getByText('Execution log')).toHaveCount(0);
  });
});
