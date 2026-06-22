// @ts-check
/* global window */
import { test, expect } from './fixtures/index.js';

// Candidate interview room (public, room-token link). Fully API-mocked:
// the ta-mock project provides fake camera/mic devices and auto-accepted
// screen capture, so the lobby device checks run against real getUserMedia /
// getDisplayMedia plumbing. Voice endpoints intentionally return 500 — the
// room must keep working (error notice, no crash) when voice fails.

const SESSION_ID = 'sess-1';

const json = (body, status = 200) => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(body),
});

const mockCandidateRoomApis = async (page) => {
  // Catch-all so nothing escapes to a real backend.
  await page.route('**/api/**', async (route) => {
    await route.fulfill(json({ error: 'not mocked' }, 404));
  });

  await page.route(`**/api/v1/ta/sessions/${SESSION_ID}/live-bot/room-bootstrap`, async (route) => {
    await route.fulfill(
      json({
        consent_status: 'pending',
        candidate_name: 'Priya Sharma',
        requisition_title: 'Senior Backend Engineer (Go)',
        question_count: 6,
      })
    );
  });

  await page.route(`**/api/v1/ta/sessions/${SESSION_ID}/live-bot/room-consent`, async (route) => {
    await route.fulfill(json({ ok: true }));
  });

  await page.route(`**/api/v1/ta/sessions/${SESSION_ID}/live-bot/turn`, async (route) => {
    await route.fulfill(
      json({ bot_line: 'First question…', next_question_index: 1, done: false })
    );
  });

  await page.route(
    `**/api/v1/ta/sessions/${SESSION_ID}/live-bot/transcript-append`,
    async (route) => {
      await route.fulfill(json({ stored: 1 }));
    }
  );

  await page.route(
    `**/api/v1/ta/sessions/${SESSION_ID}/live-bot/room-integrity-event`,
    async (route) => {
      await route.fulfill(json({ stored: 1 }));
    }
  );

  await page.route(`**/api/v1/ta/sessions/${SESSION_ID}/live-bot/proctor-frame`, async (route) => {
    await route.fulfill(json({ flags: [] }));
  });

  // Voice engine endpoints fail — the interview room must tolerate this.
  await page.route('**/api/v1/voice/room/**', async (route) => {
    await route.fulfill(json({ error: 'voice unavailable' }, 500));
  });
};

test.describe('Candidate interview room', () => {
  test('lobby gating, interview stage, and camera enforcement', async ({ page }) => {
    await mockCandidateRoomApis(page);

    await page.goto(`/interview/room/${SESSION_ID}?t=tok`);

    // Lobby: device checklist + consent, Join gated until everything is ready.
    await expect(page.getByText('Senior Backend Engineer (Go)')).toBeVisible();
    const joinButton = page.getByRole('button', { name: /join interview/i });
    await expect(joinButton).toBeDisabled();

    // Camera (fake device).
    await page.getByRole('button', { name: 'Enable' }).click();
    await expect(page.getByText('On', { exact: true })).toBeVisible();
    await expect(joinButton).toBeDisabled();

    // Entire-screen share (fake capture; displaySurface may be missing — accepted).
    await page.getByRole('button', { name: 'Share' }).click();
    await expect(page.getByText('Sharing', { exact: true })).toBeVisible();
    await expect(joinButton).toBeDisabled();

    // Consent checkbox unlocks Join.
    await page.getByRole('checkbox').check();
    await expect(joinButton).toBeEnabled();
    await joinButton.click();

    // Interview stage with the question progress chip. Voice is down (mocked
    // 500) but the room still renders and surfaces the voice error notice.
    await expect(page.getByText('Question 1 of 6')).toBeVisible();
    await expect(page.getByText('AI Interviewer').first()).toBeVisible();

    // Enforcement: toggling the camera off pauses the interview, shows the
    // guard overlay, and reports an enforcement integrity event.
    const integrityRequest = page.waitForRequest(
      (request) =>
        request.url().includes('room-integrity-event') && request.method() === 'POST'
    );
    await page.getByRole('button', { name: 'Turn camera off' }).click();

    await expect(page.getByRole('heading', { name: /camera required/i })).toBeVisible();
    await expect(page.getByText(/auto-flagging for recruiter review/i)).toBeVisible();
    const request = await integrityRequest;
    const payload = request.postDataJSON();
    expect(payload.kind).toBe('enforcement');
    expect(payload.events[0].type).toBe('camera_off');

    // Re-granting the camera resumes the interview and clears the overlay.
    await page.getByRole('button', { name: /turn camera back on/i }).click();
    await expect(page.getByRole('heading', { name: /camera required/i })).toBeHidden();
    await expect(page.getByText('Question 1 of 6')).toBeVisible();
  });

  test('attention meter reflects real proctor results (looking away)', async ({ page }) => {
    await mockCandidateRoomApis(page);
    // Override proctor-frame with a real backend-shaped analysis: candidate
    // looking away, low per-frame attention.
    await page.route(
      `**/api/v1/ta/sessions/${SESSION_ID}/live-bot/proctor-frame`,
      async (route) => {
        const kind = (route.request().postDataJSON() || {}).kind;
        await route.fulfill(
          json(
            kind === 'webcam'
              ? {
                  stored: true,
                  kind,
                  flags: ['looking_away'],
                  analysis: {
                    status: 'ok',
                    faces_visible: 1,
                    candidate_looking_away: true,
                    attention_pct: 20,
                    summary: 'Candidate looking away from the screen.',
                  },
                }
              : { stored: true, kind, flags: [], analysis: { status: 'ok', attention_pct: 100 } }
          )
        );
      }
    );

    await page.goto(`/interview/room/${SESSION_ID}?t=tok`);
    await page.getByRole('button', { name: 'Enable' }).click();
    await page.getByRole('button', { name: 'Share' }).click();
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /join interview/i }).click();
    await expect(page.getByText('Question 1 of 6')).toBeVisible();

    // The transparency pill must drop below 100% and show the real presence...
    await expect(page.getByText('· looking away')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Attention\s+(?!100%)\d+%/)).toBeVisible({ timeout: 15000 });
    // ...and the candidate sees the humanized integrity note, not a raw flag.
    await expect(page.getByText('Looking away from the screen')).toBeVisible();
    await expect(page.getByText('looking_away')).toHaveCount(0);
  });

  test('blocks the interview when multiple displays are detected', async ({ page }) => {
    await mockCandidateRoomApis(page);
    // Simulate an extended desktop (a second monitor).
    await page.addInitScript(() => {
      try {
        Object.defineProperty(window.screen, 'isExtended', { value: true, configurable: true });
      } catch {
        /* ignore */
      }
    });

    // ?singleScreen=1 forces enforcement on, independent of the dev .env flag.
    await page.goto(`/interview/room/${SESSION_ID}?t=tok&singleScreen=1`);
    await page.getByRole('button', { name: 'Enable' }).click();
    await page.getByRole('button', { name: 'Share' }).click();

    // Share is rejected with a single-screen requirement message.
    await expect(page.getByText(/single screen|displays detected/i)).toBeVisible();
  });

  test('allows multiple displays when single-screen is disabled (dev/testing)', async ({ page }) => {
    await mockCandidateRoomApis(page);
    // Same extended-desktop simulation as the enforced case...
    await page.addInitScript(() => {
      try {
        Object.defineProperty(window.screen, 'isExtended', { value: true, configurable: true });
      } catch {
        /* ignore */
      }
    });

    // ...but ?singleScreen=0 disables the requirement, so the interview proceeds.
    await page.goto(`/interview/room/${SESSION_ID}?t=tok&singleScreen=0`);
    await page.getByRole('button', { name: 'Enable' }).click();
    await page.getByRole('button', { name: 'Share' }).click();

    // The multiple-display detection is surfaced as a non-blocking dev-mode
    // notice (not the blocking "try again" error)...
    await expect(page.getByText(/disabled for dev mode/i)).toBeVisible();
    await expect(page.getByText(/try again/i)).toHaveCount(0);

    // ...and the candidate can still join and reach the interview stage.
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /join interview/i }).click();
    await expect(page.getByText('AI Interviewer').first()).toBeVisible();
  });
});
