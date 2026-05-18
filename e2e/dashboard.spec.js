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

// ─── Group 3: Message Sending (real API) ────────────────────────────────────
// Uses a real POST /api/v1/search call — no mocks.
// Each test navigates to /dashboard and sends a short message.

test.describe('Dashboard Chat — Message Sending', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('sending a message changes URL to /dashboard/:conversationId', async ({ dashboardPage }) => {
    await dashboardPage.sendMessageAndWait('Say exactly: hello');
    await expect(dashboardPage.page).toHaveURL(/\/dashboard\/.+/);
  });

  test('sent message text appears in the conversation', async ({ dashboardPage, page }) => {
    const msg = 'ping-e2e-dashboard-001';
    await dashboardPage.sendMessageAndWait(msg);
    await expect(page.getByText(msg)).toBeVisible({ timeout: 10000 });
  });

  test('send button shows Stop state while streaming', async ({ dashboardPage, page }) => {
    // Delay the request before forwarding to the real server so Stop state is observable.
    // Use an anchored regex so only /api/v1/search is matched, not /api/v1/search/discovery/*.
    await page.route(/\/api\/v1\/search$/, async (route) => {
      await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });

    await dashboardPage.chatInput.fill('Say exactly: hello');
    await dashboardPage.sendButton.click();
    await expect(dashboardPage.sendButton).toHaveAttribute('aria-label', /stop/i, {
      timeout: 5000,
    });

    await dashboardPage.waitForResponse();
  });

  test('assistant response appears after stream completes', async ({ dashboardPage, page }) => {
    await dashboardPage.sendMessage('Say exactly: hello');
    await dashboardPage.waitForResponse();
    // Use .last() to target the assistant response rather than the sent message text
    await expect(page.getByText(/hello/i).last()).toBeVisible({ timeout: 30000 });
  });

  test('input is cleared after sending', async ({ dashboardPage }) => {
    await dashboardPage.sendMessage('Say exactly: hello');
    await expect(dashboardPage.chatInput).toHaveText('', { timeout: 5000 });
  });

  test('can send a second message in the same conversation', async ({ dashboardPage, page }) => {
    await dashboardPage.sendMessageAndWait('Say exactly: first');
    await dashboardPage.waitForResponse();
    const msg2 = 'ping-e2e-dashboard-second';
    await dashboardPage.sendMessage(msg2);
    await expect(page.getByText(msg2)).toBeVisible({ timeout: 10000 });
  });

  test('Stop button cancels streaming and returns to send state', async ({ dashboardPage, page }) => {
    // Delay the response for 5 s so the Stop state is observable and clickable.
    // Use an anchored regex so only /api/v1/search is matched, not /api/v1/search/discovery/*.
    await page.route(/\/api\/v1\/search$/, async (route) => {
      await new Promise((r) => setTimeout(r, 5000));
      await route.continue().catch(() => {});
    });

    await dashboardPage.sendMessage('Say exactly: hello');
    await expect(dashboardPage.sendButton).toHaveAttribute('aria-label', /stop/i, {
      timeout: 5000,
    });
    await dashboardPage.sendButton.click();
    await expect(dashboardPage.sendButton).toHaveAttribute('aria-label', /send/i, {
      timeout: 10000,
    });
  });
});

// ─── Group 4: Conversation Persistence ──────────────────────────────────────
// Conversations live in localStorage (Redux state hydrated from storage).
// Persistence tests must stay within the same browser context so localStorage is shared.

test.describe('Dashboard Chat — Conversation Persistence', () => {
  test.describe.configure({ mode: 'serial' });

  test('conversation URL is preserved when navigating away and back', async ({
    dashboardPage,
    page,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    const msg = 'ping-e2e-persist-nav';
    await dashboardPage.sendMessageAndWait(msg);
    const convUrl = page.url();
    // Navigate away (landing page clears active conversation)
    await page.goto('/dashboard');
    await expect(dashboardPage.chatInput).toBeVisible({ timeout: 15000 });
    // Navigate back — same session, so localStorage has the conversation
    await page.goto(convUrl);
    await expect(page).toHaveURL(convUrl, { timeout: 10000 });
  });

  test('previous message is visible after returning to conversation URL', async ({
    dashboardPage,
    page,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    const msg = 'ping-e2e-persist-msg';
    await dashboardPage.sendMessageAndWait(msg);
    const convUrl = page.url();
    await page.goto('/dashboard');
    await page.goto(convUrl);
    await expect(page.getByText(msg)).toBeVisible({ timeout: 15000 });
  });

  test('navigating to /dashboard starts a fresh empty view', async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await expect(dashboardPage.page).toHaveURL(/\/dashboard$/);
    await expect(dashboardPage.chatInput).toBeVisible();
  });
});
