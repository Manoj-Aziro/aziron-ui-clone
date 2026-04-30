// @ts-check
import { test, expect } from './fixtures/index.js';
import { SAMPLE_HUB } from './pages/KnowledgeHubPage.js';

test.describe('Knowledge Hub', () => {
  test('page loads with heading and add button', async ({ knowledgeHubPage }) => {
    await knowledgeHubPage.goto();
    await knowledgeHubPage.expectLoaded();
    await expect(knowledgeHubPage.addButton).toBeVisible();
  });

  test('Add Knowledge Hub button opens create dialog', async ({ knowledgeHubPage }) => {
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
    await expect(knowledgeHubPage.uploadFileButton).toBeVisible();
  });

  test('dialog shows upload area with correct text', async ({ knowledgeHubPage, page }) => {
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
    await expect(
      page.getByText(/Select one or multiple files or drag and drop here/i)
    ).toBeVisible();
  });

  test('dialog can be dismissed with Escape', async ({ knowledgeHubPage }) => {
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
    await knowledgeHubPage.closeDialog();
  });

  test('dialog shows cloud provider integrations', async ({ knowledgeHubPage, page }) => {
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
    await expect(page.getByRole('dialog').getByText('OR', { exact: true })).toBeVisible();
  });
});

test.describe('Knowledge Hub Upload Dialog', () => {
  test('dialog heading is Create Knowledge Hub', async ({ knowledgeHubPage }) => {
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
    await expect(knowledgeHubPage.createDialogHeading).toBeVisible();
  });

  test('Upload file button is accessible via role', async ({ knowledgeHubPage }) => {
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
    await expect(knowledgeHubPage.uploadFileButton).toBeEnabled();
  });

  test('dialog has a file input for uploads', async ({ knowledgeHubPage, page }) => {
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
    await expect(page.getByRole('dialog').locator('input[type="file"]')).toBeAttached();
  });

  test('reopening dialog after Escape shows fresh dialog', async ({ knowledgeHubPage }) => {
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
    await knowledgeHubPage.closeDialog();
    await knowledgeHubPage.openCreateDialog();
    await expect(knowledgeHubPage.createDialogHeading).toBeVisible();
  });
});

test.describe('Knowledge Hub Upload Tab — Details', () => {
  test.beforeEach(async ({ knowledgeHubPage }) => {
    await knowledgeHubPage.mockVectorDbApi([SAMPLE_HUB]);
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
  });

  test('upload zone shows 5 MB file size limit', async ({ page }) => {
    await expect(page.getByText(/5\s*MB/i)).toBeVisible();
  });

  test('upload drop zone is visible', async ({ page }) => {
    await expect(page.getByRole('dialog').locator('input[type="file"]')).toBeAttached();
    // The drop zone is a DropZone wrapper around the Upload file button
    await expect(page.getByRole('button', { name: /upload file/i })).toBeVisible();
  });

  test('accepted file types are mentioned in upload text', async ({ page }) => {
    await expect(
      page.getByText(/PDF|CSV|TXT|DOCX|XLSX/i)
    ).toBeVisible();
  });

  test('Google Drive cloud provider button is visible', async ({ page }) => {
    await expect(page.getByRole('img', { name: 'Google Drive' })).toBeVisible();
  });

  test('Dropbox cloud provider button is visible', async ({ page }) => {
    await expect(page.getByRole('img', { name: 'Dropbox' })).toBeVisible();
  });

  test('OneDrive cloud provider button is visible', async ({ page }) => {
    await expect(page.getByRole('img', { name: 'OneDrive' })).toBeVisible();
  });

  test('OR separator is shown between drop zone and cloud providers', async ({ page }) => {
    await expect(page.getByRole('dialog').getByText('OR', { exact: true })).toBeVisible();
  });

  test('dialog description mentions AI agents', async ({ page }) => {
    await expect(
      page.getByText(/Store the files and knowledge your AI agents will use/i)
    ).toBeVisible();
  });
});

test.describe('Knowledge Hub Create Flow — File Review', () => {
  test.beforeEach(async ({ knowledgeHubPage }) => {
    await knowledgeHubPage.mockVectorDbApi([SAMPLE_HUB]);
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
  });

  test('uploading a file switches to edit-list tab', async ({ knowledgeHubPage, page }) => {
    await knowledgeHubPage.uploadTestFile();
    await expect(page.getByRole('columnheader', { name: 'File Name' })).toBeVisible({ timeout: 10000 });
  });

  test('uploaded file name appears in the file list', async ({ knowledgeHubPage, page }) => {
    await knowledgeHubPage.uploadTestFile();
    await expect(page.getByTestId('file-list-name-cell').filter({ hasText: 'test-document.txt' })).toBeVisible({ timeout: 10000 });
  });

  test('file list shows File Name column header', async ({ knowledgeHubPage, page }) => {
    await knowledgeHubPage.uploadTestFile();
    await expect(page.getByRole('columnheader', { name: 'File Name' })).toBeVisible({ timeout: 10000 });
  });

  test('file list shows File Size column header', async ({ knowledgeHubPage, page }) => {
    await knowledgeHubPage.uploadTestFile();
    await expect(page.getByRole('columnheader', { name: 'File Size' })).toBeVisible({ timeout: 10000 });
  });

  test('file list shows Date column header', async ({ knowledgeHubPage, page }) => {
    await knowledgeHubPage.uploadTestFile();
    await expect(page.getByRole('columnheader', { name: 'Date' })).toBeVisible({ timeout: 10000 });
  });

  test('Next button is visible after file upload', async ({ knowledgeHubPage, page }) => {
    await knowledgeHubPage.uploadTestFile();
    await expect(page.getByTestId('khfooter-next')).toBeVisible({ timeout: 10000 });
  });

  test('clicking Next button navigates to form tab', async ({ knowledgeHubPage, page }) => {
    await knowledgeHubPage.navigateToFormTab();
    await expect(page.locator('#k-h-name')).toBeVisible();
  });

  test('Cancel button is visible in edit-list footer', async ({ knowledgeHubPage, page }) => {
    await knowledgeHubPage.uploadTestFile();
    await expect(page.getByRole('button', { name: /cancel/i })).toBeVisible({ timeout: 10000 });
  });
});

test.describe('Knowledge Hub Form Tab', () => {
  test.beforeEach(async ({ knowledgeHubPage }) => {
    await knowledgeHubPage.mockVectorDbApi([SAMPLE_HUB]);
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
    await knowledgeHubPage.navigateToFormTab();
  });

  test('name input field is visible', async ({ page }) => {
    await expect(page.locator('#k-h-name')).toBeVisible();
  });

  test('name input has correct placeholder', async ({ page }) => {
    await expect(page.locator('#k-h-name')).toHaveAttribute(
      'placeholder',
      /enter knowledge hub name/i
    );
  });

  test('description textarea is visible', async ({ page }) => {
    await expect(page.locator('textarea[name="k-h-description"]')).toBeVisible();
  });

  test('Create (submit) button is visible', async ({ page }) => {
    await expect(page.getByTestId('khub-form-submit')).toBeVisible();
  });

  test('Create button contains "Create" text', async ({ page }) => {
    await expect(page.getByTestId('khub-form-submit')).toContainText(/create/i);
  });

  test('Cancel button is visible', async ({ page }) => {
    await expect(page.getByRole('button', { name: /cancel/i })).toBeVisible();
  });

  test('Back button is visible', async ({ page }) => {
    await expect(page.getByRole('button', { name: /back/i })).toBeVisible();
  });

  test('submitting with short name shows validation error', async ({ page }) => {
    await page.locator('#k-h-name').fill('ab');
    await page.getByTestId('khub-form-submit').click();
    await expect(
      page.getByText(/name must be at least 5 characters/i)
    ).toBeVisible({ timeout: 5000 });
  });

  test('filling valid name clears name error', async ({ page }) => {
    await page.locator('#k-h-name').fill('ab');
    await page.getByTestId('khub-form-submit').click();
    await expect(page.getByText(/name must be at least 5 characters/i)).toBeVisible({ timeout: 5000 });
    await page.locator('#k-h-name').fill('Valid Hub Name');
    await page.getByTestId('khub-form-submit').click();
    await expect(page.getByText(/name must be at least 5 characters/i)).not.toBeVisible({ timeout: 3000 });
  });

  test('Back button navigates back to edit-list tab', async ({ page }) => {
    await page.getByRole('button', { name: /back/i }).click();
    await expect(page.getByRole('columnheader', { name: 'File Name' })).toBeVisible({ timeout: 5000 });
  });
});

test.describe('Knowledge Hub Resources Table', () => {
  test.beforeEach(async ({ knowledgeHubPage }) => {
    await knowledgeHubPage.mockVectorDbApi([SAMPLE_HUB]);
    await knowledgeHubPage.goto();
    await knowledgeHubPage.expectLoaded();
    // Wait for the table to render with mock data
    await knowledgeHubPage.page.waitForSelector('[data-testid="khub-resources-table"]', {
      timeout: 15000,
    });
  });

  test('resources table is visible', async ({ page }) => {
    await expect(page.getByTestId('khub-resources-table')).toBeVisible();
  });

  test('sample hub name appears in the table', async ({ page }) => {
    await expect(page.getByText(SAMPLE_HUB.name)).toBeVisible({ timeout: 10000 });
  });

  test('provider column shows hub provider', async ({ page }) => {
    await expect(page.getByText(SAMPLE_HUB.provider)).toBeVisible({ timeout: 10000 });
  });

  test('table has Knowledge Hub Name column header', async ({ page }) => {
    await expect(
      page.getByTestId('khub-resources-table').getByText(/knowledge hub name/i)
    ).toBeVisible({ timeout: 10000 });
  });

  test('table has Provider column header', async ({ page }) => {
    await expect(
      page.getByTestId('khub-resources-table').getByText(/provider/i)
    ).toBeVisible({ timeout: 10000 });
  });

  test('table has No of Collections column header', async ({ page }) => {
    await expect(
      page.getByTestId('khub-resources-table').getByText(/no of collections/i)
    ).toBeVisible({ timeout: 10000 });
  });

  test('table has Created On column header', async ({ page }) => {
    await expect(
      page.getByTestId('khub-resources-table').getByText(/created on/i)
    ).toBeVisible({ timeout: 10000 });
  });

  test('table has Action column header', async ({ page }) => {
    await expect(
      page.getByTestId('khub-resources-table').getByText(/action/i)
    ).toBeVisible({ timeout: 10000 });
  });

  test('select-all checkbox is present', async ({ page }) => {
    await expect(
      page.getByTestId('khub-resources-table').getByRole('checkbox', { name: /select all/i })
    ).toBeVisible({ timeout: 10000 });
  });

  test('row actions button opens popover menu', async ({ page }) => {
    const actionsBtn = page
      .getByTestId('khub-resources-table')
      .getByRole('button', { name: /actions/i });
    await expect(actionsBtn).toBeVisible({ timeout: 10000 });
    await actionsBtn.click();
    await expect(page.getByRole('button', { name: /edit/i }).first()).toBeVisible();
  });

  test('actions popover shows Edit option', async ({ page }) => {
    await page
      .getByTestId('khub-resources-table')
      .getByRole('button', { name: /actions/i })
      .click();
    await expect(page.getByRole('button', { name: /edit/i }).first()).toBeVisible();
  });

  test('actions popover shows Delete option', async ({ page }) => {
    await page
      .getByTestId('khub-resources-table')
      .getByRole('button', { name: /actions/i })
      .click();
    await expect(page.getByRole('button', { name: /delete/i }).first()).toBeVisible();
  });

  test('clicking Delete opens confirm dialog', async ({ page }) => {
    await page
      .getByTestId('khub-resources-table')
      .getByRole('button', { name: /actions/i })
      .click();
    await page.getByRole('button', { name: /delete/i }).first().click();
    // ConfirmDialog renders with a DialogTitle
    await expect(page.getByRole('dialog').getByText(/delete knowledge hub/i)).toBeVisible({
      timeout: 5000,
    });
  });

  test('delete confirm dialog shows hub name', async ({ page }) => {
    await page
      .getByTestId('khub-resources-table')
      .getByRole('button', { name: /actions/i })
      .click();
    await page.getByRole('button', { name: /delete/i }).first().click();
    await expect(page.getByRole('dialog').getByText(SAMPLE_HUB.name)).toBeVisible({
      timeout: 5000,
    });
  });

  test('delete confirm dialog has a Delete confirm button', async ({ page }) => {
    await page
      .getByTestId('khub-resources-table')
      .getByRole('button', { name: /actions/i })
      .click();
    await page.getByRole('button', { name: /delete/i }).first().click();
    // The ConfirmDialog has a confirm button labelled "Delete"
    const confirmDialog = page.getByRole('dialog').filter({ hasText: /delete knowledge hub/i });
    await expect(
      confirmDialog.getByRole('button', { name: /^delete$/i })
    ).toBeVisible({ timeout: 5000 });
  });

  test('empty state is shown when API returns no hubs', async ({ knowledgeHubPage, page }) => {
    // Override with empty list
    await page.unrouteAll();
    await knowledgeHubPage.mockVectorDbApi([]);
    await knowledgeHubPage.goto();
    // When empty, isInitialPage=true → KnowledgeHubInitial is rendered (data-testid="khub-initial-page")
    await expect(page.getByTestId('khub-initial-page')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('khub-resources-table')).not.toBeVisible();
  });
});

test.describe('Knowledge Hub Add Button — Header vs Initial Page', () => {
  test('header Add Knowledge Hub button is visible when hubs exist', async ({
    knowledgeHubPage,
    page,
  }) => {
    await knowledgeHubPage.mockVectorDbApi([SAMPLE_HUB]);
    await knowledgeHubPage.goto();
    await knowledgeHubPage.expectLoaded();
    await expect(page.getByTestId('add-knowledge-hub-button')).toBeVisible({ timeout: 15000 });
  });

  test('clicking header button opens create dialog', async ({ knowledgeHubPage, page }) => {
    await knowledgeHubPage.mockVectorDbApi([SAMPLE_HUB]);
    await knowledgeHubPage.goto();
    await knowledgeHubPage.expectLoaded();
    await page.getByTestId('add-knowledge-hub-button').click();
    await expect(knowledgeHubPage.createDialogHeading).toBeVisible({ timeout: 5000 });
  });
});
