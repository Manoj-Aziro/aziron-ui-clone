// Demo recording (NOT a CI test): drives the REAL local stack with a real token to capture a
// walkthrough video — the prompt-first landing page, the starter templates, "Your apps", and the
// live agentic build timeline in the studio. Run with:
//   DEMO_TOKEN="<jwt>" npx playwright test canvas-demo --project=chromium --headed
/* global process, window */
import { test } from './fixtures/index.js';

const TOKEN = process.env.DEMO_TOKEN || '';

test.use({
  video: { mode: 'on', size: { width: 1366, height: 900 } },
  viewport: { width: 1366, height: 900 },
});

async function seedAuth(page) {
  const expiresAt = new Date(Date.now() + 12 * 3600 * 1000).toISOString();
  await page.addInitScript(
    ([token, exp]) => {
      window.localStorage.setItem(
        'aziron-auth',
        JSON.stringify({
          token,
          refreshToken: null,
          expiresAt: exp,
          user: {
            id: '175d74d5-466f-4620-9a20-a765e9190349',
            email: 'dominic@aziro.com',
            name: 'Dominic',
          },
        })
      );
    },
    [TOKEN, expiresAt]
  );
}

test('canvas demo — landing → templates → live build', async ({ page }) => {
  // This is a manual demo recording, not a CI test: it drives the REAL local stack with a real
  // token. Without DEMO_TOKEN there is no valid session, so the app bounces to /login and nothing
  // here can pass — skip so the canvas-studio suite stays green. Provide DEMO_TOKEN to record.
  test.skip(!TOKEN, 'Set DEMO_TOKEN to run the demo recording (drives the real local stack).');
  test.setTimeout(120000);
  await seedAuth(page);

  // 1. The prompt-first landing page.
  await page.goto('/canvas');
  await page.getByText('What should we build?').waitFor({ timeout: 20000 });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: '/Users/damirdarasu/workspace/Aziron/canvas-demo/01-landing.png' });

  // 2. Type a prompt.
  const ta = page.getByPlaceholder(/dashboard of revenue/i);
  await ta.click();
  await ta.pressSequentially(
    'A contributor leaderboard for the facebook/react repo — top 10 by commits, with avatars.',
    { delay: 22 }
  );
  await page.waitForTimeout(1200);

  // 3. Show the starter templates (prefill from one).
  await page.getByText('Or start from an idea').scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await page.getByText('Revenue dashboard').click().catch(() => {});
  await page.waitForTimeout(1100);

  // 4. "Your apps" — show the leaderboard the agent built.
  const app = page.getByText('React Contributor Leaderboard').first();
  if (await app.isVisible().catch(() => false)) {
    await app.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1000);
  }

  // 5. Open the studio for the built leaderboard — attaches to the live session + its agentic build
  //    timeline (architect → coder → reviewer). Navigate directly so the recording always lands here.
  const PROJECT_ID =
    process.env.DEMO_PROJECT_ID || '350377e0-f685-484e-96e2-5c3b40269235';
  await page.goto(`/canvas/${PROJECT_ID}`);
  await page.waitForTimeout(10000);
  await page.screenshot({ path: '/Users/damirdarasu/workspace/Aziron/canvas-demo/02-studio.png' });
  await page.mouse.wheel(0, 500).catch(() => {});
  await page.waitForTimeout(4000);
});
