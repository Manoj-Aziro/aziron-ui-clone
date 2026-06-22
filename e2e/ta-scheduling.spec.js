// @ts-check
/* global window */
import { test, expect } from './fixtures/index.js';

// Interview scheduling UX on the session detail page: candidate room-link
// lifecycle (mint / rotate / revoke), reschedule dialog, and the live-monitor
// shortcut. Fully API-mocked and auth-self-seeded (az_ta_admin), like the
// other talent-assurance specs. Runs under the `ta-mock` project.

const SESSION_ID = 'sess-1';
const ROOM_URL = 'https://rooms.aziron.dev/r/tok-abc123';
const EXPIRES_AT = '2026-06-20T10:00:00Z';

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

const baseSession = {
  id: SESSION_ID,
  application_id: 'app-1',
  status: 'scheduled',
  interview_type: 'technical',
  consent_status: 'pending',
  transcript_status: 'pending',
  scheduled_at: '2026-06-20T09:30:00Z',
  duration_minutes: 60,
  timezone: 'Asia/Kolkata',
  notes: 'Focus on Go concurrency.',
  interview_room_status: 'none',
  interview_room_link_active: false,
  interview_room_expires_at: null,
  participants: [],
};

const application = {
  id: 'app-1',
  candidate_id: 'cand-1',
  requisition_id: 'req-1',
  status: 'scheduled',
};

const candidate = {
  id: 'cand-1',
  name: 'Priya Sharma',
  email: 'priya.sharma@example.com',
  cv_text: 'Go engineer, owns ledger service.',
};

const requisition = {
  id: 'req-1',
  title: 'Senior Backend Engineer (Go)',
  jd_text: 'Own the ledger and payments platform services.',
};

const mintResponse = (rotated = false) => ({
  interview_room_url: ROOM_URL,
  interview_room_status: 'active',
  interview_room_expires_at: EXPIRES_AT,
  rotated,
});

// Mocks every endpoint SessionDetail touches. `roomLinkQueue` lets a test
// script the responses of POST /room-link (e.g. 409 first, then 200).
const setupMocks = async (page, { session = {}, roomLinkQueue = null } = {}) => {
  const state = {
    session: { ...baseSession, ...session },
    roomLinkBodies: [],
    putBodies: [],
  };

  // Catch-all so nothing escapes to a real backend (live-bot status/manifest
  // land here with a tolerated 404). Registered first = matched last.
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

  await page.route('**/api/v1/ta/evaluations**', async (route) => {
    await route.fulfill(json({ data: [], total: 0, page: 1, limit: 250 }));
  });
  await page.route('**/api/v1/ta/applications/app-1', async (route) => {
    await route.fulfill(json(application));
  });
  await page.route('**/api/v1/ta/candidates/cand-1', async (route) => {
    await route.fulfill(json(candidate));
  });
  await page.route('**/api/v1/ta/requisitions/req-1', async (route) => {
    await route.fulfill(json(requisition));
  });

  await page.route(`**/api/v1/ta/sessions/${SESSION_ID}`, async (route) => {
    const method = route.request().method();
    if (method === 'PUT') {
      const body = route.request().postDataJSON();
      state.putBodies.push(body);
      state.session = { ...state.session, ...body };
      await route.fulfill(json(state.session));
      return;
    }
    await route.fulfill(json(state.session));
  });

  await page.route(`**/api/v1/ta/sessions/${SESSION_ID}/room-link`, async (route) => {
    const method = route.request().method();
    if (method === 'DELETE') {
      state.session = {
        ...state.session,
        interview_room_status: 'revoked',
        interview_room_link_active: false,
        interview_room_expires_at: null,
      };
      await route.fulfill(json({ interview_room_status: 'revoked' }));
      return;
    }
    const raw = route.request().postData();
    state.roomLinkBodies.push(raw ? JSON.parse(raw) : {});
    const scripted = roomLinkQueue?.shift();
    const response = scripted || { status: 200, body: mintResponse() };
    if (response.status < 400) {
      state.session = {
        ...state.session,
        interview_room_status: 'active',
        interview_room_link_active: true,
        interview_room_expires_at: EXPIRES_AT,
      };
    }
    await route.fulfill(json(response.body, response.status));
  });

  await page.route(`**/api/v1/ta/sessions/${SESSION_ID}/live-monitor**`, async (route) => {
    await route.fulfill(
      json({
        session: { ...state.session, status: 'in_progress' },
        progress: { question_index: 0, live: true, attention: {} },
        manifest: {
          question_count: 1,
          questions: [{ section: 'Warm-up', text: 'Walk me through your current role.' }],
          candidate: { name: candidate.name },
          requisition: { title: requisition.title },
        },
        transcript: [],
        integrity: [],
        now: new Date().toISOString(),
      })
    );
  });

  return state;
};

test.describe('Interview scheduling UX', () => {
  test.beforeEach(async ({ page }) => {
    await seedAuthState(page, ['az_ta_admin']);
  });

  test('mints a candidate room link and surfaces the one-time URL row', async ({ page }) => {
    await setupMocks(page);

    await page.goto(`/interview/sessions/${SESSION_ID}`);

    await expect(page.getByText('Candidate Room Link').first()).toBeVisible();
    await expect(page.getByText('Not generated', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Generate candidate link' }).click();

    await expect(page.getByText(ROOM_URL)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copy', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open room' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Email invite', exact: true })).toBeVisible();
    // The new server-send action mints + emails the link in one click.
    await expect(page.getByRole('button', { name: /generate & email invite/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /download invite/i })).toBeVisible();
    await expect(page.getByText(/shown only once — copy or send it now/i)).toBeVisible();

    // Status chip updates after the reload (session GET now reports active).
    await expect(page.getByText('Active', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Revoke link' })).toBeVisible();
  });

  test('409 on mint opens the rotate confirm and re-posts with rotate:true', async ({ page }) => {
    const state = await setupMocks(page, {
      roomLinkQueue: [
        {
          status: 409,
          body: {
            error: 'an active room link already exists',
            interview_room_expires_at: EXPIRES_AT,
            interview_room_link_active: true,
          },
        },
        { status: 200, body: mintResponse(true) },
      ],
    });

    await page.goto(`/interview/sessions/${SESSION_ID}`);
    await page.getByRole('button', { name: 'Generate candidate link' }).click();

    // Rotate warning dialog.
    await expect(page.getByText('Replace the active candidate link?')).toBeVisible();
    await expect(page.getByText(/stops the old link from working/i)).toBeVisible();

    await page.getByRole('button', { name: 'Rotate link' }).click();

    await expect(page.getByText(ROOM_URL)).toBeVisible();
    expect(state.roomLinkBodies).toHaveLength(2);
    expect(state.roomLinkBodies[0]).toEqual({});
    expect(state.roomLinkBodies[1]).toEqual({ rotate: true });
  });

  test('revokes an active link and shows the Revoked chip', async ({ page }) => {
    await setupMocks(page, {
      session: {
        interview_room_status: 'active',
        interview_room_link_active: true,
        interview_room_expires_at: EXPIRES_AT,
      },
    });

    await page.goto(`/interview/sessions/${SESSION_ID}`);

    await expect(page.getByText('Active', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Revoke link' }).click();

    await expect(page.getByText('Revoked', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Revoke link' })).toHaveCount(0);
  });

  test('reschedule dialog PUTs only the changed fields', async ({ page }) => {
    const state = await setupMocks(page);

    await page.goto(`/interview/sessions/${SESSION_ID}`);
    await page.getByRole('button', { name: 'Edit schedule' }).click();

    await expect(page.getByRole('heading', { name: 'Edit schedule' })).toBeVisible();
    await page.getByLabel('Duration (minutes)').fill('45');
    await page.getByRole('button', { name: 'Save changes' }).click();

    await expect(page.getByRole('heading', { name: 'Edit schedule' })).toHaveCount(0);
    expect(state.putBodies).toHaveLength(1);
    expect(state.putBodies[0]).toEqual({ duration_minutes: 45 });
  });

  test('in-progress session exposes Monitor live and navigates to the monitor', async ({
    page,
  }) => {
    await setupMocks(page, { session: { status: 'in_progress' } });

    await page.goto(`/interview/sessions/${SESSION_ID}`);

    const monitorButton = page.getByRole('button', { name: 'Monitor live' });
    await expect(monitorButton).toBeVisible();
    await monitorButton.click();

    await expect(page).toHaveURL(
      new RegExp(`/interview/sessions/${SESSION_ID}/monitor`),
      { timeout: 10000 }
    );
    await expect(page.getByText(candidate.name).first()).toBeVisible();
  });

  test('completed session can start the next interview round (L2)', async ({ page }) => {
    const state = await setupMocks(page, { session: { status: 'completed', round: 'L1' } });
    const newId = 'sess-2';
    let reinterviewBody = null;
    await page.route(`**/api/v1/ta/sessions/${SESSION_ID}/reinterview`, async (route) => {
      reinterviewBody = route.request().postDataJSON();
      await route.fulfill(
        json({
          id: newId,
          application_id: 'app-1',
          status: 'scheduled',
          interview_type: reinterviewBody.interview_type,
          round: reinterviewBody.round || 'L2',
          round_index: 2,
          parent_session_id: SESSION_ID,
          participants: [],
        })
      );
    });
    // The page reloads on the new session id after navigation.
    await page.route(`**/api/v1/ta/sessions/${newId}`, async (route) => {
      await route.fulfill(
        json({ ...state.session, id: newId, status: 'scheduled', round: 'L2', round_index: 2 })
      );
    });

    await page.goto(`/interview/sessions/${SESSION_ID}`);

    // The re-interview action is available for a completed session.
    const reinterview = page.getByRole('button', { name: /re-interview \(next round\)/i });
    await expect(reinterview).toBeVisible();
    await reinterview.click();

    // Pick a level + perspective and create the round.
    await page.getByLabel(/round \/ level/i).fill('L2');
    await page.getByLabel(/interview type/i).selectOption('system_design');
    await page.getByRole('button', { name: /create next round/i }).click();

    // Navigated to the new round's session.
    await expect(page).toHaveURL(new RegExp(`/interview/sessions/${newId}`), { timeout: 10000 });
    expect(reinterviewBody).toMatchObject({ round: 'L2', interview_type: 'system_design' });
  });
});
