// @ts-check
// Pulse Agent Chat (Claude Code / Codex desktop style). Data-driven via the session
// timeline; we stub /api/v1/pulse/sessions/* so the transcript and steer composer are
// deterministic without a live pulse backend or a running pod.
import { test, expect } from './fixtures/index.js';

const SID = 's1';

const SESSION = {
  id: SID,
  session_type: 'fix',
  status: 'running',
  title: 'Fix · refunds idempotency keys',
  repo_full_name: 'aziro/payments-svc',
  branch_name: 'ai/fix-9f2a1c',
  created_at: '2026-06-06T09:00:00Z',
};

const EVENTS = {
  events: [
    {
      id: 'e1',
      event_type: 'fix.agentic_started',
      status: 'info',
      title: 'Autonomous agent started',
      message: 'FusionX is fixing this in the pod.',
      occurred_at: '2026-06-06T09:00:05Z',
    },
    {
      id: 'e2',
      event_type: 'agent.message',
      status: 'info',
      title: 'assistant',
      message: "I'll add idempotency-key handling to the refund handler.",
      occurred_at: '2026-06-06T09:00:10Z',
    },
    {
      id: 'e3',
      event_type: 'agent.command',
      status: 'info',
      title: 'go test ./internal/refunds/...',
      message: 'ok  aziro/payments-svc/internal/refunds  0.42s  (18/18 PASS)',
      occurred_at: '2026-06-06T09:00:30Z',
    },
  ],
};

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

test.beforeEach(async ({ page }) => {
  await page.route(`**/api/v1/pulse/sessions/${SID}`, (route) => json(route, SESSION));
  await page.route(`**/api/v1/pulse/sessions/${SID}/events`, (route) => json(route, EVENTS));
  await page.route(`**/api/v1/pulse/sessions/${SID}/fix`, (route) => json(route, { pr_url: '' }));
  await page.route(`**/api/v1/pulse/sessions/${SID}/steer`, (route) =>
    json(route, { id: 'm1', message: 'ok' }, 201)
  );
  // EventSource stream: return an empty event-stream so it closes cleanly (the transcript
  // already renders from the initial /events fetch).
  await page.route(`**/api/v1/pulse/sessions/${SID}/events/stream**`, (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: '' })
  );
});

test.describe('Pulse Agent Chat', () => {
  test('renders run header, status, and streamed transcript', async ({ page }) => {
    await page.goto(`/pulse/agent/${SID}`);
    await expect(page).toHaveURL(new RegExp(`/pulse/agent/${SID}`), { timeout: 10000 });

    await expect(page.getByRole('heading', { name: /refunds idempotency keys/i })).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByText('running').first()).toBeVisible();
    await expect(page.getByText('aziro/payments-svc').first()).toBeVisible();
    await expect(page.getByText('ai/fix-9f2a1c').first()).toBeVisible();

    // Transcript content: assistant message + tool/command output
    await expect(page.getByText(/add idempotency-key handling/i)).toBeVisible();
    await expect(page.getByText(/18\/18 PASS/)).toBeVisible();
  });

  test('steer composer sends a message to the agent', async ({ page }) => {
    await page.goto(`/pulse/agent/${SID}`);
    const composer = page.getByPlaceholder(/steer the agent/i);
    await expect(composer).toBeVisible({ timeout: 10000 });
    await composer.fill('Also add a regression test for duplicate keys');

    const steerPosted = page.waitForRequest(
      (req) => req.url().includes(`/api/v1/pulse/sessions/${SID}/steer`) && req.method() === 'POST'
    );
    await page.getByRole('button', { name: /send/i }).click();
    const req = await steerPosted;
    expect(req.postDataJSON()).toMatchObject({
      message: 'Also add a regression test for duplicate keys',
    });

    // Success feedback (sonner toast)
    await expect(page.getByText(/sent to the agent/i)).toBeVisible({ timeout: 10000 });
  });

  test('Stop control is available while the session is active', async ({ page }) => {
    await page.goto(`/pulse/agent/${SID}`);
    await expect(page.getByRole('button', { name: /stop/i })).toBeVisible({ timeout: 10000 });
  });
});
