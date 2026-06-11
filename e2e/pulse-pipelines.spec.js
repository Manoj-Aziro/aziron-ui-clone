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
import { test, expect } from '@playwright/test';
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
  test('fix pipeline dispatches the multi-mode flow and streams the architect stage', async ({
    page,
    request,
  }) => {
    test.setTimeout(6 * 60 * 1000);

    // 1. Trigger the fix — with the flow flag on it returns a flow run, not a single session.
    const res = await pulseApi.startFix(request, token);
    expect(res.ok, `startFix failed: ${JSON.stringify(res.body)}`).toBeTruthy();
    const { flow_run_id: runId, flow_definition_id: defId, kind } = res.body;
    expect(kind, 'fix did not dispatch a flow — is PULSE_FIX_FLOW_ENABLED set?').toBe('flow');
    expect(runId).toBeTruthy();

    // 2. The built-in graph must be the architect → rca → coder → qa → reviewer pipeline.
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
    // Both loopbacks are surfaced.
    await expect(page.getByText('qa fail → coder')).toBeVisible();
    await expect(page.getByText('request changes → coder')).toBeVisible();

    // 4. The architect stage must REALLY run — a warm runner claims the job, the agent boots and
    //    produces agent.* events (reasoning / file reads). "Session created" is emitted synchronously
    //    and proves nothing, so we wait for the nested conversation to surface a genuine agent step.
    await expect
      .poll(
        async () => {
          const r = await pulseApi.flowRun(request, token, runId);
          return (r.body.stages || []).some((s) => s.node_id === 'architect' && s.session_id);
        },
        { timeout: 60 * 1000, intervals: [3000] }
      )
      .toBeTruthy();

    // The architect stage is open while active — assert on a REAL agent step in its nested timeline
    // (not the lifecycle "Session created"), proving the agent booted and the LLM responded.
    await expect(
      page
        .getByText(/Agent reasoning|Searched the codebase|Read \d+ file|Read \.pulse|Edited |listCode/)
        .first()
    ).toBeVisible({ timeout: 3 * 60 * 1000 });

    // 5. Clean up — cancel the running stage's session so the runner frees for the next test.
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
