// @ts-check
/* global window */
import { test, expect } from './fixtures/index.js';

// Recruiter live monitor for an in-progress AI interview. Fully API-mocked and
// auth-self-seeded (az_ta_admin), like the other talent-assurance specs.

const SESSION_ID = 'sess-1';

const seedAuthState = async (page, groups) => {
  const authState = {
    token: 'ta-e2e-access-token',
    refreshToken: 'ta-e2e-refresh-token',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    user: {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'ta-e2e@aziron.local',
      role: 'user',
      groups,
    },
  };

  await page.addInitScript((state) => {
    window.localStorage.setItem('aziron-auth', JSON.stringify(state));
    window.localStorage.setItem('aziron:left-sidebar-open', 'true');
  }, authState);
};

const json = (body, status = 200) => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(body),
});

const QUESTIONS = [
  { section: 'Warm-up', text: 'Walk me through your current role and the systems you own.' },
  { section: 'Go concurrency', text: 'How would you detect and fix a goroutine leak?' },
  { section: 'System design', text: 'Design a distributed rate limiter for a public API.' },
  { section: 'Data & storage', text: 'Triage a Postgres query that degraded from 20ms to 9s.' },
  { section: 'Incident story', text: 'Tell me about a production incident you led.' },
  { section: 'Wrap-up', text: 'What questions do you have about the team or the role?' },
];

const baseSession = {
  id: SESSION_ID,
  status: 'in_progress',
  consent_status: 'granted',
  transcript_status: 'pending',
  interview_type: 'technical',
};

const baseProgress = {
  question_index: 2,
  last_seen_at: '2026-06-13T10:00:00Z',
  attention: { attention_pct: 88, glances: 3, warnings: 0, pauses: 1 },
  live: true,
};

const mockLiveMonitorApis = async (page) => {
  // Catch-all so nothing escapes to a real backend.
  await page.route('**/api/**', async (route) => {
    await route.fulfill(json({ error: 'not mocked' }, 404));
  });

  await page.route('**/api/v1/apps**', async (route) => {
    await route.fulfill(
      json({
        data: [
          {
            name: 'Talent Assurance',
            slug: 'talent-assurance-service',
            route_prefix: '/ta',
            access_mode: 'groups_only',
            status: 'active',
          },
        ],
      })
    );
  });

  // The first call asks for the manifest (`include=manifest`); branch on the
  // query string rather than call count so React StrictMode's discarded
  // double-mount in dev does not consume the seeded payload.
  let deltaSent = false;
  await page.route(`**/api/v1/ta/sessions/${SESSION_ID}/live-monitor**`, async (route) => {
    const isFirst = route.request().url().includes('include=manifest');
    if (isFirst) {
      await route.fulfill(
        json({
          session: baseSession,
          progress: baseProgress,
          manifest: {
            question_count: 6,
            questions: QUESTIONS,
            candidate: { name: 'Priya Sharma' },
            requisition: { title: 'Senior Backend Engineer (Go)' },
          },
          transcript: [
            {
              speaker_role: 'interviewer',
              speaker_name: 'Ava',
              text: 'Walk me through your current role and the systems you own.',
              created_at: '2026-06-13T09:58:00Z',
            },
            {
              speaker_role: 'candidate',
              speaker_name: 'Priya Sharma',
              text: 'I own the payments ledger service at Finlay.',
              created_at: '2026-06-13T09:58:30Z',
            },
          ],
          integrity: [
            {
              kind: 'enforcement',
              analysis: { type: 'camera_off', detail: 'Camera turned off by candidate' },
              flags: ['camera_off'],
              created_at: '2026-06-13T09:59:00Z',
            },
          ],
          now: '2026-06-13T10:00:00Z',
        })
      );
      return;
    }
    const transcript = deltaSent
      ? []
      : [
          {
            speaker_role: 'interviewer',
            speaker_name: 'Ava',
            text: 'How would you detect a goroutine leak in production?',
            created_at: '2026-06-13T10:00:02Z',
          },
        ];
    deltaSent = true;
    await route.fulfill(
      json({
        session: baseSession,
        progress: baseProgress,
        transcript,
        integrity: [],
        now: '2026-06-13T10:00:03Z',
      })
    );
  });
};

test.describe('Session live monitor', () => {
  test('streams transcript, attention, integrity, and plan progress', async ({ page }) => {
    await seedAuthState(page, ['az_ta_admin']);
    await mockLiveMonitorApis(page);

    await page.goto(`/interview/sessions/${SESSION_ID}/monitor`);

    // Header: candidate · requisition · type chip · LIVE badge · progress.
    await expect(page.getByText('Priya Sharma').first()).toBeVisible();
    await expect(page.getByText(/senior backend engineer/i).first()).toBeVisible();
    await expect(page.getByText('LIVE', { exact: true })).toBeVisible();
    await expect(page.getByText('Question 3 of 6')).toBeVisible();

    // Transcript feed shows both seeded segments.
    await expect(
      page.getByText('Walk me through your current role and the systems you own.').first()
    ).toBeVisible();
    await expect(page.getByText('I own the payments ledger service at Finlay.')).toBeVisible();

    // Attention meter + integrity feed.
    await expect(page.getByText('88%')).toBeVisible();
    await expect(page.getByText('3 off-screen glances')).toBeVisible();
    await expect(page.getByText('Camera turned off by candidate')).toBeVisible();

    // Plan shows the active question (index 2 → third question).
    await expect(page.locator('[data-state="active"]')).toContainText(
      'Design a distributed rate limiter'
    );

    // After a poll tick (3s) the new transcript segment is appended.
    await expect(
      page.getByText('How would you detect a goroutine leak in production?')
    ).toBeVisible({ timeout: 10000 });
  });
});
