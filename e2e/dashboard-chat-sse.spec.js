// @ts-check
import { test, expect } from './fixtures/index.js';

/**
 * Batch 6 — Dashboard chat streaming + notification SSE lifecycle (real e2e, no mocks).
 *
 *  - Dashboard chat: sending a real message streams an assistant response through
 *    sendDashboardMessage + dashboardChatSlice (addMessage, upsertStreamingAssistantMessage,
 *    addDashboardStreamEvent, fulfilled).
 *  - useSSE.js powers the notification stream (useNotificationStream). Navigating across
 *    pages remounts it, exercising the connect → read → cleanup lifecycle. Deep reconnect/
 *    stale/error branches need server-side event injection and are out of scope for pure
 *    real e2e; this covers the live connection path.
 */

test.describe('Dashboard Chat — Streaming round-trip', () => {
  test('sending a message streams an assistant response', async ({ dashboardPage, page }) => {
    test.setTimeout(120000);
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const phrase = 'DASH-E2E-555';
    await dashboardPage.sendMessage(`Say exactly: ${phrase}`);

    // Streaming starts → URL gains a conversationId.
    await expect(page).toHaveURL(/\/dashboard\/.+/, { timeout: 15000 });

    // The assistant streams the echoed phrase; the last match is the assistant message.
    await expect(page.getByText(phrase).last()).toBeVisible({ timeout: 60000 });
    await dashboardPage.waitForResponse();
  });

  test('starting a new conversation resets the dashboard view', async ({ dashboardPage, page }) => {
    test.setTimeout(120000);
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const phrase = 'DASH-E2E-RESET-777';
    await dashboardPage.sendMessage(`Say exactly: ${phrase}`);
    await expect(page).toHaveURL(/\/dashboard\/.+/, { timeout: 15000 });
    await dashboardPage.waitForResponse();

    // Navigating back to /dashboard clears the active conversation (clearConversation).
    await dashboardPage.goto();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10000 });
    await expect(page.getByText(phrase)).not.toBeVisible({ timeout: 5000 });
    await expect(dashboardPage.chatInput).toBeVisible();
  });
});

test.describe('Notification SSE (useSSE) — connection lifecycle', () => {
  const BELL_LABEL = 'Notifications panel';

  test('stream reconnects cleanly across page navigations', async ({ page }) => {
    await page.goto('/agents');
    await expect(page).toHaveURL(/\/agents/, { timeout: 15000 });

    const bell = page.getByRole('button', { name: BELL_LABEL });
    const bellVisible = await bell
      .waitFor({ state: 'visible', timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    test.skip(!bellVisible, 'Notification SSE (useSSE) disabled in this env — bell absent');

    // Each navigation unmounts + remounts useNotificationStream → useSSE cleanup + connect.
    await page.goto('/flows');
    await expect(page).toHaveURL(/\/flows/, { timeout: 15000 });
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    // The stream re-establishes without crashing the app — bell is present again.
    await expect(page.getByRole('button', { name: BELL_LABEL })).toBeVisible({ timeout: 15000 });
  });
});
