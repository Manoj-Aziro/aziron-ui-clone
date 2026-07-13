import { expect, test } from '@playwright/test';

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const confirmationToken = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
  jti: '3dc8e980-8cc4-4699-9c16-c2b21a26b9f8',
  repo_full_name: 'org/repo',
  pr_number: 42,
  finding_id: 'finding-7',
  source_head_sha: 'abc123def456',
  source_head_ref: 'feature/fix',
  source_base_ref: 'main',
  exp: 2_000_000_000,
})}.signature`;

test('confirms once and opens only the published Pulse pull request', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'aziron-auth',
      JSON.stringify({ token: 'e2e-auth-token', user: { username: 'tester' } })
    );
  });

  let starts = 0;
  let polls = 0;
  await page.route('**/api/v1/pulse/fix/start', async (route) => {
    starts += 1;
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual({ token: confirmationToken });
    await route.fulfill({
      status: 202,
      contentType: 'application/json',
      body: JSON.stringify({
        command_id: 'command-1',
        status: 'queued',
        status_url: '/api/v1/pulse/fix/requests/command-1',
        reused: false,
      }),
    });
  });
  await page.route('**/api/v1/pulse/fix/requests/command-1', async (route) => {
    polls += 1;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        polls === 1
          ? { status: 'running' }
          : { status: 'completed', pr_url: 'https://github.com/org/repo/pull/99' }
      ),
    });
  });
  await page.route('https://github.com/org/repo/pull/99', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Published PR</h1>' })
  );

  await page.goto(`/pulse/fix/confirm?token=${encodeURIComponent(confirmationToken)}`);
  await expect(page.getByText('finding-7')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm and start fix' }).click();
  await expect(
    page.getByText(/queued in the durable|preparing, validating, and publishing/i)
  ).toBeVisible();
  await expect(page).toHaveURL('https://github.com/org/repo/pull/99', { timeout: 10_000 });
  expect(starts).toBe(1);
  expect(polls).toBeGreaterThanOrEqual(2);
});
