// @ts-check
// ViewApiKeyDialog — UsersGroupsTab + ActivityLogsTab via tab navigation.
// Skips when TabsList/TabsTrigger are commented out in ViewApiKeyDialog.jsx (current production).
import { test, expect } from './fixtures/index.js';
import { mockProviderKeysApis, SAMPLE_PROVIDER_KEYS } from './utils/settings-helpers.js';

const viewKeyPath = `/settings/api-keys/view/${encodeURIComponent(SAMPLE_PROVIDER_KEYS[0].key_name)}`;

async function openViewKeyTabs(page) {
  const usersTab = page.getByText('Users & Groups', { exact: true });
  if (!(await usersTab.isVisible({ timeout: 5000 }).catch(() => false))) {
    test.skip(true, 'ViewApiKeyDialog tab triggers are commented out in production — Users/Activity tabs unreachable via UI');
    return false;
  }
  return true;
}

test.describe('Settings — API Keys — View Dialog Tabs', () => {
  test.beforeEach(async ({ page, settingsPage }) => {
    await mockProviderKeysApis(page);
    await settingsPage.goto('api-keys');
    await settingsPage.expectLoaded();
    await page.goto(viewKeyPath);
    await expect(page.getByText('Integration Key').first()).toBeVisible({ timeout: 15000 });
  });

  test('Users & Groups tab shows empty state and add-user flow', async ({ page }) => {
    if (!(await openViewKeyTabs(page))) return;
    await page.getByText('Users & Groups', { exact: true }).click();
    await expect(page.getByText('No users are assigned.')).toBeVisible();

    await page.getByRole('button', { name: /Add User\/Group/i }).click();
    await page.getByPlaceholder('Search to add user').fill('John');
    await page.getByRole('button', { name: /John Doe/i }).click();

    await expect(page.getByText('John Doe').first()).toBeVisible();
    await expect(page.getByText(/Assigned Users\/Groups/i)).toBeVisible();
  });

  test('Users & Groups tab supports sort and remove user', async ({ page }) => {
    if (!(await openViewKeyTabs(page))) return;
    await page.getByText('Users & Groups', { exact: true }).click();
    await page.getByRole('button', { name: /Add User\/Group/i }).click();
    await page.getByPlaceholder('Search to add user').fill('Jane');
    await page.getByRole('button', { name: /Jane Smith/i }).click();
    await page.getByRole('button', { name: /Add User\/Group/i }).click();
    await page.getByPlaceholder('Search to add user').fill('Alice');
    await page.getByRole('button', { name: /Alice Johnson/i }).click();

    await page.getByRole('button', { name: /^Name$/i }).click();
    await page.getByRole('button', { name: /^Name$/i }).click();

    await page.getByRole('button', { name: /^Remove$/i }).first().click();
    await expect(page.getByText('Jane Smith')).not.toBeVisible();
    await expect(page.getByText('Alice Johnson')).toBeVisible();
  });

  test('Activity Logs tab supports search and column sort', async ({ page }) => {
    if (!(await openViewKeyTabs(page))) return;
    await page.getByText('Activity Logs', { exact: true }).click();
    await expect(page.getByPlaceholder('Search by user...')).toBeVisible();
    await expect(page.getByText('API Key Created')).toBeVisible();

    await page.getByPlaceholder('Search by user...').fill('Jane');
    await expect(page.getByText('User Uploaded Profile')).toBeVisible();
    await expect(page.getByText('API Key Created')).not.toBeVisible();

    await page.getByRole('button', { name: /Date & Time/i }).click();
    await page.getByRole('button', { name: /Date & Time/i }).click();
    await page.getByPlaceholder('Search by user...').fill('');
    await expect(page.getByText('API Key Created')).toBeVisible();
  });

  test('Back to API Keys returns to table view', async ({ page }) => {
    await page.getByRole('button', { name: /Back to API Keys/i }).click();
    await expect(page.getByPlaceholder(/search api key/i)).toBeVisible({ timeout: 15000 });
  });
});
