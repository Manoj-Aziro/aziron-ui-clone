// @ts-check
import { test, expect } from './fixtures/index.js';

test.describe('Dashboard', () => {
  test('loads and shows chat input', async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('chat input accepts text', async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.chatInput.click();
    await dashboardPage.chatInput.pressSequentially('Hello, test message');
    await expect(dashboardPage.chatInput).toContainText('Hello, test message');
  });

  test('send button is visible', async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await expect(dashboardPage.sendButton).toBeVisible();
  });

  test('send button is disabled when input is empty', async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await expect(dashboardPage.sendButton).toBeDisabled();
  });

  test('send button enables when text is entered', async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.chatInput.click();
    await dashboardPage.chatInput.pressSequentially('Test message');
    await expect(dashboardPage.sendButton).toBeEnabled();
  });

  test('page title contains Aziron', async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await expect(dashboardPage.page).toHaveTitle(/Aziron/i);
  });
});

test.describe('Dashboard Chat Interaction', () => {
  test('clearing input disables send button', async ({ dashboardPage, page }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.chatInput.click();
    await dashboardPage.chatInput.pressSequentially('Some text');
    await expect(dashboardPage.sendButton).toBeEnabled();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Backspace');
    await expect(dashboardPage.sendButton).toBeDisabled();
  });

  test('chat input is focusable', async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.chatInput.click();
    await expect(dashboardPage.chatInput).toBeFocused();
  });

  test('chat input supports multi-line text entry', async ({ dashboardPage, page }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.chatInput.click();
    await dashboardPage.chatInput.pressSequentially('Line one');
    await page.keyboard.press('Shift+Enter');
    await dashboardPage.chatInput.pressSequentially('Line two');
    await expect(dashboardPage.chatInput).toContainText('Line one');
  });
});
