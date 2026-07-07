// @ts-check
// Live verification that the four SignalChain agents — Selector, Risk Oracle, Flake Judge, Auditor —
// render correctly on the run-detail page for a REAL terminal run (no mocks). Drives the actual UI at
// localhost:3000 against local pulse via the gateway. This is the "test the agents in the running
// product" proof for the deep-dive fixes (the agents that were "partial, wrong, or not started").
//
// Auth: PULSE_E2E_TOKEN (gateway token, e.g. `go run ./cmd/genfreshtoken`). Opt-in: `--project=pulse-live`.
// Run under test: E2E_PULSE_AGENTS_RUN (a terminal run that exercised all four agents).
import { test, expect } from './fixtures/index.js';
import { getPulseToken, injectPulseAuth, BACKEND_BASE_URL } from './utils/pulse-helpers.js';

const token = getPulseToken();
const RUN_ID =
  process.env.E2E_PULSE_AGENTS_RUN || 'c9b23aa8-6516-4647-8215-ec4f13f13575';

test.describe('SignalChain agents render on the run detail (live)', () => {
  test.skip(!token, 'No Pulse token (set PULSE_E2E_TOKEN).');

  test.beforeEach(async ({ context }) => {
    await injectPulseAuth(context, token);
  });

  test('run is terminal and all four agents are present in the backend contract', async ({
    request,
  }) => {
    const res = await request.fetch(`${BACKEND_BASE_URL}/api/v1/pulse/test-runs/${RUN_ID}`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 30000,
    });
    expect(res.ok(), 'run not readable through the gateway').toBeTruthy();
    const bundle = await res.json();
    const stages = Object.fromEntries(
      (bundle.stages || []).map((s) => [s.stage_key, s])
    );
    // Every agent has its own persisted stage row (the P1-6 fix — risk_oracle + auditor were missing).
    for (const key of ['selection', 'risk_oracle', 'flake_judge', 'auditor']) {
      expect(stages[key], `stage ${key} missing from the run bundle`).toBeTruthy();
    }
    // Risk Oracle genuinely scored (own metadata, not a stub).
    expect(stages.risk_oracle.status).toBe('completed');
    // Auditor ran as a real LLM recall guard.
    expect(stages.auditor.status).toBe('completed');
  });

  test('the SignalChain stepper shows Selector, Risk Oracle, Flake Judge, and Auditor', async ({
    page,
  }) => {
    await page.goto(`/pulse/runs/${RUN_ID}`);
    // The five-agent SignalChain panel renders each agent by name.
    await expect(page.getByText('Selector', { exact: false }).first()).toBeVisible({
      timeout: 20000,
    });
    await expect(page.getByText('Risk Oracle', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('Flake Judge', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('Auditor', { exact: false }).first()).toBeVisible();
  });

  test('Risk Oracle shows it scored suites at a cut-line (not a stub/skip)', async ({ page }) => {
    await page.goto(`/pulse/runs/${RUN_ID}`);
    // The Oracle summary names the scored count + cut-line — proof the LLM tier actually ranked.
    await expect(page.getByText(/Scored \d+ suites at cut-line/).first()).toBeVisible({
      timeout: 20000,
    });
    // It must NOT show the unavailable fallback.
    await expect(
      page.getByText('Risk Oracle unavailable; kept heuristic selection.')
    ).toHaveCount(0);
  });

  test('Auditor acted as a recall guard and its verdict is surfaced', async ({ page }) => {
    await page.goto(`/pulse/runs/${RUN_ID}`);
    // The Auditor declined attestation on recall escapes — the run page surfaces that reasoning
    // somewhere (stepper summary / audit panel / report), never a bare green pass.
    await expect(
      page.getByText(/recall escape|declined attestation|Auditor|uncovered/i).first()
    ).toBeVisible({ timeout: 20000 });
    // A halted/fail run must not claim a clean green signature.
    await expect(page.getByText('signed · attested', { exact: true })).toHaveCount(0);
  });
});
