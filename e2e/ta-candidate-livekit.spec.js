// @ts-check
/* global navigator, TextEncoder, window */
import { test, expect } from './fixtures/index.js';

// Phase 3: the candidate room joins a LiveKit room and renders Ava's state /
// captions / transcript / progress from the agent's data messages. A real SFU
// can't run headlessly, so we inject a fake Room via the hook's test seam
// (window.__candidateLiveKitFactory__) and drive the agent data protocol.

const SESSION_ID = 'sess-1';
const json = (body, status = 200) => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(body),
});

const mockRoomApis = async (page) => {
  await page.route('**/api/**', (route) => route.fulfill(json({ error: 'not mocked' }, 404)));
  await page.route(`**/sessions/${SESSION_ID}/live-bot/room-bootstrap`, (route) =>
    route.fulfill(
      json({
        consent_status: 'pending',
        candidate_name: 'Priya Sharma',
        requisition_title: 'Senior Backend Engineer (Go)',
        question_count: 6,
      })
    )
  );
  await page.route(`**/sessions/${SESSION_ID}/live-bot/room-consent`, (route) =>
    route.fulfill(json({ ok: true }))
  );
  await page.route(`**/sessions/${SESSION_ID}/live-bot/room-integrity-event`, (route) =>
    route.fulfill(json({ stored: 1 }))
  );
  await page.route(`**/sessions/${SESSION_ID}/live-bot/proctor-frame`, (route) =>
    route.fulfill(json({ flags: [] }))
  );
  // The new LiveKit session endpoint returns join credentials.
  await page.route(`**/sessions/${SESSION_ID}/live-bot/livekit-session`, (route) =>
    route.fulfill(
      json({
        enabled: true,
        url: 'ws://127.0.0.1:7880',
        room_name: 'aziron-livekit-' + SESSION_ID,
        token: 'fake.livekit.token',
        identity: 'candidate-' + SESSION_ID,
        expires_in_seconds: 900,
      })
    )
  );
};

// A controllable fake LiveKit Room installed before the app loads. It records
// connect()/publishTrack() and lets the test emit agent data messages.
const installFakeLiveKit = async (page) => {
  await page.addInitScript(() => {
    const enc = new TextEncoder();
    class FakeRoom {
      constructor() {
        this._handlers = {};
        this.localParticipant = {
          publishTrack: async (track, options) => {
            window.__lkPublished = (window.__lkPublished || 0) + 1;
            // Record whether the published track is the one captured in the lobby
            // (tagged by the getUserMedia wrapper) so a test can assert the hook
            // reuses the lobby mic instead of re-requesting it mid-interview.
            window.__lkPublishedFromLobby = !!(track && track.__fromLobby);
            window.__lkPublishedLabel = track ? track.label : null;
            // The publish options the agent relies on — the source MUST be
            // "microphone" or the agent worker ignores the candidate's audio.
            window.__lkPublishOptions = options || null;
          },
        };
        window.__lkRoom = this;
      }
      on(event, cb) {
        (this._handlers[event] = this._handlers[event] || []).push(cb);
        return this;
      }
      emit(event, ...args) {
        (this._handlers[event] || []).forEach((cb) => cb(...args));
      }
      async connect(url, token) {
        window.__lkConnect = { url, token };
        return undefined;
      }
      disconnect() {
        window.__lkDisconnected = true;
      }
      // Test helper: deliver an agent data message (DataReceived).
      __agentSend(obj) {
        this.emit('dataReceived', enc.encode(JSON.stringify(obj)));
      }
    }
    // livekit-client RoomEvent string values used by the hook.
    window.__candidateLiveKitFactory__ = () => new FakeRoom();
  });
};

test.describe('Candidate room — LiveKit voice', () => {
  test('joins the room, publishes mic, and renders agent state/transcript/progress', async ({
    page,
  }) => {
    await installFakeLiveKit(page);
    await mockRoomApis(page);
    const livekitRequest = page.waitForRequest((r) => r.url().includes('livekit-session'));

    await page.goto(`/interview/room/${SESSION_ID}?t=tok`);

    // Lobby → join.
    await page.getByRole('button', { name: 'Enable' }).click();
    await page.getByRole('button', { name: 'Share' }).click();
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /join interview/i }).click();
    await expect(page.getByText('AI Interviewer').first()).toBeVisible();

    // The room minted a LiveKit session and connected with the token.
    await livekitRequest;
    await expect
      .poll(() => page.evaluate(() => window.__lkConnect?.token))
      .toBe('fake.livekit.token');
    // Mic was published.
    await expect.poll(() => page.evaluate(() => window.__lkPublished || 0)).toBeGreaterThan(0);

    // Agent publishes data: state + progress + Ava's line + a candidate turn.
    await page.evaluate(() => {
      window.__lkRoom.__agentSend({ type: 'state', state: 'speaking' });
      window.__lkRoom.__agentSend({ type: 'progress', question_index: 1, question_count: 6 });
      window.__lkRoom.__agentSend({
        type: 'transcript',
        role: 'interviewer',
        text: 'Walk me through the ledger service you own.',
        final: true,
      });
      window.__lkRoom.__agentSend({
        type: 'transcript',
        role: 'candidate',
        text: 'It handles 40k requests a second.',
        final: true,
      });
    });

    // Caption + transcript reflect the agent data (Ava's line shows in both the
    // caption and the transcript rail, so scope to the rail / use first()).
    await expect(
      page.getByText('Walk me through the ledger service you own.').first()
    ).toBeVisible();
    await expect(
      page.getByRole('complementary').getByText('It handles 40k requests a second.')
    ).toBeVisible();
    await expect(page.getByText('Question 1 of 6')).toBeVisible();

    // Done → completion screen.
    await page.evaluate(() => window.__lkRoom.__agentSend({ type: 'done' }));
    await expect(page.getByText(/interview complete/i)).toBeVisible({ timeout: 6000 });
    await expect.poll(() => page.evaluate(() => window.__lkDisconnected)).toBe(true);
  });

  test('publishes the mic with noise-suppression constraints', async ({ page }) => {
    await installFakeLiveKit(page);
    // Record the audio constraints every getUserMedia call requests.
    await page.addInitScript(() => {
      window.__audioConstraints = [];
      const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = (c) => {
        if (c && c.audio) window.__audioConstraints.push(c.audio);
        return orig(c);
      };
    });
    await mockRoomApis(page);

    await page.goto(`/interview/room/${SESSION_ID}?t=tok`);
    await page.getByRole('button', { name: 'Enable' }).click();
    await page.getByRole('button', { name: 'Share' }).click();
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /join interview/i }).click();
    await expect(page.getByText('AI Interviewer').first()).toBeVisible();

    // The voice hook requested the mic with noise suppression + echo cancellation.
    await expect
      .poll(() =>
        page.evaluate(() =>
          (window.__audioConstraints || []).some(
            (a) => a && a.noiseSuppression === true && a.echoCancellation === true
          )
        )
      )
      .toBe(true);
  });

  test('degrades gracefully when LiveKit is not configured', async ({ page }) => {
    await installFakeLiveKit(page);
    await mockRoomApis(page);
    // Override: LiveKit disabled.
    await page.route(`**/sessions/${SESSION_ID}/live-bot/livekit-session`, (route) =>
      route.fulfill(json({ enabled: false, error: 'LiveKit is not configured' }))
    );

    await page.goto(`/interview/room/${SESSION_ID}?t=tok`);
    await page.getByRole('button', { name: 'Enable' }).click();
    await page.getByRole('button', { name: 'Share' }).click();
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /join interview/i }).click();

    // The interview stage still renders (proctoring/enforcement independent of voice).
    await expect(page.getByText('AI Interviewer').first()).toBeVisible();
    await expect(page.getByText(/not (available|configured)/i)).toBeVisible();
    // No connection attempt was made.
    expect(await page.evaluate(() => window.__lkConnect)).toBeFalsy();
  });
});

// The three fixes from a live voice test: (1) the agent couldn't hear the
// candidate because the mic wasn't published from the lobby grant; (2) a refresh
// dropped the conversation instead of resuming it (and wasn't recorded); (3) the
// candidate only saw "N integrity issues" rather than what they were.
test.describe('Candidate room — live-test fixes', () => {
  // Tag every getUserMedia audio track as lobby-captured and count audio
  // requests, so a test can prove the published mic is the lobby track and that
  // the hook did NOT issue a second mid-interview getUserMedia for audio.
  const instrumentMic = async (page) => {
    await page.addInitScript(() => {
      window.__gumAudioCalls = 0;
      const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (c) => {
        const stream = await orig(c);
        if (c && c.audio) {
          window.__gumAudioCalls += 1;
          stream.getAudioTracks().forEach((t) => {
            t.__fromLobby = true;
          });
        }
        return stream;
      };
    });
  };

  const joinInterview = async (page) => {
    await page.getByRole('button', { name: 'Enable' }).click();
    await page.getByRole('button', { name: 'Share' }).click();
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /join interview/i }).click();
    await expect(page.getByText('AI Interviewer').first()).toBeVisible();
  };

  test('publishes the lobby-captured mic, without a second getUserMedia', async ({ page }) => {
    await installFakeLiveKit(page);
    await instrumentMic(page);
    await mockRoomApis(page);

    await page.goto(`/interview/room/${SESSION_ID}?t=tok`);
    await joinInterview(page);

    // The mic published to LiveKit is the track captured in the lobby...
    await expect.poll(() => page.evaluate(() => window.__lkPublishedFromLobby)).toBe(true);
    // ...and only ONE audio getUserMedia happened (the lobby grant) — no separate
    // mid-interview request, which is what triggered the macOS "permission denied".
    expect(await page.evaluate(() => window.__gumAudioCalls)).toBe(1);
    // ...and it is published with source "microphone" — without this the agent
    // worker (accepted_sources: [SOURCE_MICROPHONE]) ignores the candidate audio
    // and never responds.
    expect(await page.evaluate(() => window.__lkPublishOptions?.source)).toBe('microphone');
  });

  test('on refresh, resumes the conversation and records a page_refresh event', async ({ page }) => {
    await installFakeLiveKit(page);
    await mockRoomApis(page);

    // Capture every integrity-event POST body.
    const integrityEvents = [];
    await page.route(`**/sessions/${SESSION_ID}/live-bot/room-integrity-event`, (route) => {
      try {
        integrityEvents.push(JSON.parse(route.request().postData() || '{}'));
      } catch {
        /* ignore */
      }
      route.fulfill(json({ stored: 1 }));
    });

    // A resumed bootstrap returns the prior transcript + the current question
    // index, so the candidate picks up where they left off.
    await page.route(`**/sessions/${SESSION_ID}/live-bot/room-bootstrap`, (route) =>
      route.fulfill(
        json({
          consent_status: 'pending',
          candidate_name: 'Priya Sharma',
          requisition_title: 'Senior Backend Engineer (Go)',
          question_count: 6,
          resumed: true,
          question_index: 2,
          transcript: [
            {
              speaker_role: 'interviewer',
              text: 'Tell me about a system you designed end to end.',
              created_at: '2026-06-13T10:00:00Z',
            },
            {
              speaker_role: 'candidate',
              text: 'I led the payments ledger rewrite last year.',
              created_at: '2026-06-13T10:00:30Z',
            },
          ],
        })
      )
    );

    await page.goto(`/interview/room/${SESSION_ID}?t=tok`);

    // The refresh is recorded for the recruiter (fires on bootstrap, before join).
    await expect
      .poll(() =>
        integrityEvents.some((e) => (e.events || []).some((x) => x.type === 'page_refresh'))
      )
      .toBe(true);

    await joinInterview(page);

    // The prior exchange is seeded into the transcript rail so the candidate sees
    // the conversation so far rather than a blank slate.
    const rail = page.getByRole('complementary');
    await expect(rail.getByText('Tell me about a system you designed end to end.')).toBeVisible();
    await expect(rail.getByText('I led the payments ledger rewrite last year.')).toBeVisible();
  });

  test('shows the actual integrity issues, humanized, not just a count', async ({ page }) => {
    await installFakeLiveKit(page);
    await mockRoomApis(page);
    // The proctor backend flags two concrete issues.
    await page.route(`**/sessions/${SESSION_ID}/live-bot/proctor-frame`, (route) =>
      route.fulfill(json({ flags: ['looking_away', 'phone_detected'] }))
    );

    await page.goto(`/interview/room/${SESSION_ID}?t=tok`);
    await joinInterview(page);

    // The chip summarizes the count AND lists the humanized notes (not raw flags).
    await expect(page.getByText('2 integrity notes')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Looking away from the screen')).toBeVisible();
    await expect(page.getByText('Phone or device visible')).toBeVisible();
    // The raw flag tokens are never shown to the candidate.
    await expect(page.getByText('looking_away')).toHaveCount(0);
  });
});
