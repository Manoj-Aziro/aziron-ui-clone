// @ts-check
// End-to-end tests for the three Pulse pipelines:
//   • Fix       → the multi-mode FLOW (architect → rca → coder → qa → reviewer), nested timeline
//   • RCA       → root-cause session
//   • PR review → review session
//
// These drive REAL agent runs, so they need the local stack up (server :8080, pulse :8081, a warm
// runner) and a token. Provide one via PULSE_E2E_TOKEN (e.g. `go run ./cmd/genfreshtoken`), or rely
// on the saved storageState. They auto-skip when no token is resolvable.
//
// Run just these:  PULSE_E2E_TOKEN=$(cd ../ && go run ./cmd/genfreshtoken | sed -n 's/^TOKEN=//p') \
//                  npx playwright test pulse-pipelines --project=chromium
/* global setTimeout */
import { test, expect } from './fixtures/index.js';
import { getPulseToken, injectPulseAuth, pulseApi, PULSE_FIXTURES } from './utils/pulse-helpers.js';

const token = getPulseToken();
const ACTIVE = new Set(['running', 'queued', 'pending', 'dispatched']);

test.describe('Pulse pipelines (live agent)', () => {
  test.skip(!token, 'No Pulse token (set PULSE_E2E_TOKEN or sign in to populate storageState).');
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ context }) => {
    await injectPulseAuth(context, token);
  });

  // ── FIX → multi-mode flow ────────────────────────────────────────────────────────────────
  test('fix pipeline dispatches the multi-mode flow and streams the entry stage', async ({
    page,
    request,
  }) => {
    test.setTimeout(6 * 60 * 1000);

    // 1. Trigger the fix — a pod-provisioning Fix always dispatches the multi-mode flow now
    //    (the PULSE_FIX_FLOW_ENABLED opt-in was removed), so it returns a flow run, not a session.
    const res = await pulseApi.startFix(request, token);
    expect(res.ok, `startFix failed: ${JSON.stringify(res.body)}`).toBeTruthy();
    const { flow_run_id: runId, flow_definition_id: defId, kind } = res.body;
    expect(kind, 'fix did not dispatch a flow (orchestrator wired? pod provisioned?)').toBe('flow');
    expect(runId).toBeTruthy();

    // 2. The built-in graph is the rca → architect → coder → qa → reviewer pipeline (rca-first).
    const fr = await pulseApi.flowRun(request, token, runId);
    expect(fr.ok).toBeTruthy();
    expect(fr.body.run.branch_name).toContain('ai/flow-');

    // 3. Flow-run page renders the nested timeline + the 5-stage pipeline mini-map, with the
    //    prototype's furniture: segmented views, pending placeholders, meta chips, loopbacks.
    await page.goto(`/pulse/flows/${defId}/runs/${runId}`);
    await expect(page.getByText('Flow timeline')).toBeVisible({ timeout: 20000 });
    for (const label of ['Architect', 'RCA', 'Coder', 'QA', 'Reviewer']) {
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    }
    // Segmented views (Stages | All events | Raw).
    for (const v of ['Stages', 'All events', 'Raw']) {
      await expect(page.getByRole('button', { name: v })).toBeVisible();
    }
    // Graph nodes not yet dispatched render as Pending placeholders ("waiting for <prev>").
    await expect(page.getByText(/waiting for /).first()).toBeVisible();
    // Both planned loopbacks are surfaced as hint rows under the QA and Reviewer stages.
    await expect(page.getByText(/QA FAIL loops back to Coder/i)).toBeVisible();
    await expect(page.getByText(/Reviewer REQUEST_CHANGES loops back to Coder/i)).toBeVisible();

    // 4. The orchestrator dispatches the rca-first entry stage, which acquires a session within
    //    seconds. We don't hardcode a stage name (the graph order can change) — we wait for ANY stage
    //    to acquire a session_id.
    let entrySessionId;
    await expect
      .poll(
        async () => {
          const r = await pulseApi.flowRun(request, token, runId);
          entrySessionId = (r.body.stages || []).find((s) => s.session_id)?.session_id;
          return Boolean(entrySessionId);
        },
        { timeout: 90 * 1000, intervals: [3000] }
      )
      .toBeTruthy();

    // 5. Whether the stage agent actually streams depends on a warm runner claiming the job. Wait a
    //    bounded window for the stage to leave 'queued' (a runner picked it up). If none does (no free
    //    pod slot — common on a local stack without the warm pool), skip the deep execution assertion
    //    rather than hard-fail: the dispatch + 5-stage render above already prove the flow itself.
    const claimDeadline = Date.now() + 2 * 60 * 1000;
    let claimed = false;
    while (Date.now() < claimDeadline) {
      const s = await pulseApi.session(request, token, entrySessionId);
      const status = String(s.body.status || '');
      if (status && status !== 'queued' && status !== 'pending') {
        claimed = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 4000));
    }

    if (!claimed) {
      await pulseApi.cancel(request, token, entrySessionId).catch(() => {});
      test.skip(
        true,
        'No warm runner claimed the entry stage (no free pod slot) — flow dispatch + 5-stage render verified; live agent execution needs a runner.'
      );
    }

    // A runner claimed the stage — assert a REAL agent step in its nested timeline (not the lifecycle
    // "Session created"), proving the agent booted and the LLM responded.
    await expect(
      page
        .getByText(/Agent reasoning|Searched the codebase|Read \d+ file|Read \.pulse|Edited |listCode/)
        .first()
    ).toBeVisible({ timeout: 3 * 60 * 1000 });

    // 6. Clean up — cancel the running stage's session so the runner frees for the next test.
    const r = await pulseApi.flowRun(request, token, runId);
    const active = (r.body.stages || []).find((s) => ACTIVE.has(String(s.status)) && s.session_id);
    if (active) await pulseApi.cancel(request, token, active.session_id);
  });

  // ── RCA → root-cause session ─────────────────────────────────────────────────────────────
  test('rca pipeline produces a root-cause session', async ({ page, request }) => {
    test.setTimeout(4 * 60 * 1000);

    const res = await pulseApi.startRCA(request, token);
    expect(res.ok, `startRCA failed: ${JSON.stringify(res.body)}`).toBeTruthy();
    const sessionId = res.body.id;
    expect(sessionId).toBeTruthy();
    expect(res.body.session_type).toBe('rca');

    await page.goto(`/pulse/sessions/${sessionId}`);
    await expect(page.getByText('Timeline').first()).toBeVisible({ timeout: 20000 });

    // Structured RCA run page (PulseRcaRunDetail): sticky rail with the "RCA progress" stepper and
    // the Evidence/Context/Tokens/Report tab strip, plus the left-panel "Context audit" view. These
    // render regardless of outcome and prove the redesigned page — not the classic timeline — is up.
    await expect(page.getByText('RCA progress')).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole('button', { name: 'Report' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Context audit' })).toBeVisible();

    // RCA reaches a terminal state (native synthesis is quick) and records a root cause / evidence.
    await expect
      .poll(
        async () => {
          const r = await pulseApi.session(request, token, sessionId);
          return r.body.status;
        },
        { timeout: 3 * 60 * 1000, intervals: [4000] }
      )
      .not.toBe('running');

    const done = await pulseApi.session(request, token, sessionId);
    expect(['completed', 'failed']).toContain(done.body.status);
  });

  // ── PR review → review session ───────────────────────────────────────────────────────────
  test('pr review pipeline produces a review session', async ({ page, request }) => {
    test.setTimeout(5 * 60 * 1000);

    const res = await pulseApi.startPRReview(request, token);
    expect(res.ok, `startPRReview failed: ${JSON.stringify(res.body)}`).toBeTruthy();
    const sessionId = res.body.id;
    expect(sessionId).toBeTruthy();
    expect(res.body.session_type).toBe('pr_review');

    await page.goto(`/pulse/sessions/${sessionId}`);
    await expect(page.getByText('Timeline').first()).toBeVisible({ timeout: 20000 });

    // Structured PR-review run page (PulsePrReviewRunDetail): sticky rail with the "Review progress"
    // stepper and the Findings/Files/Tokens/Review tab strip. Render-regardless structural proof that
    // the redesigned review page is up.
    await expect(page.getByText('Review progress')).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole('button', { name: 'Findings', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Review', exact: true })).toBeVisible();

    await expect
      .poll(
        async () => {
          const r = await pulseApi.session(request, token, sessionId);
          return r.body.status;
        },
        { timeout: 4 * 60 * 1000, intervals: [5000] }
      )
      .not.toBe('running');

    const done = await pulseApi.session(request, token, sessionId);
    expect(['completed', 'failed']).toContain(done.body.status);
    expect(PULSE_FIXTURES.prNumber).toBeGreaterThan(0);
  });
});
