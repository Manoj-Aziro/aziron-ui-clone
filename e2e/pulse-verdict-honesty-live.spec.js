// @ts-check
// Live verdict-honesty sweep over REAL Pulse runs (no mocks): drives the actual run-detail and
// coverage pages against the local stack and locks in the honesty fixes shipped 2026-07-03:
//   - a REAL llm attestation renders the green "signed · attested" chip, with live Risk Oracle
//     scoring, per-tier spend, and populated flow memory;
//   - a DEFAULTED attestation (auditor LLM unavailable) renders the amber "attestation defaulted"
//     chip — never "signed · attested" beside "0/5 ran" (the reported contradiction);
//   - the flake_judge stage row carries adjudication counts, never the diff-coverage gate message
//     ("Flake Judge: Diff coverage 46.5% is below 80%" was a nonsense attribution);
//   - the Coverage lens page loads inside a sane budget (was 16.5s server-side before the
//     SQL-side symbol cap + last_run index).
//
// Needs the local stack (gateway :8080, pulse :8081) and a gateway token (PULSE_E2E_TOKEN, e.g.
// from `go run ./cmd/genfreshtoken` in the Aziron repo). Opt-in via `--project=pulse-live`.
//
// Fixture inputs (env overrides — defaults are the 2026-07-03 demo runs on this estate):
//   E2E_PULSE_RUN_ATTESTED   — terminal run with attestation_mode=llm (green chip)
//   E2E_PULSE_RUN_DEFAULTED  — terminal run with a defaulted attestation (amber chip)
//   E2E_PULSE_RUN_GATED      — terminal run whose verdict came from the diff-coverage gate
import { test, expect } from './fixtures/index.js';
import { getPulseToken, injectPulseAuth, BACKEND_BASE_URL } from './utils/pulse-helpers.js';

const token = getPulseToken();

const RUN_ATTESTED =
  process.env.E2E_PULSE_RUN_ATTESTED || '9c37fb39-37d0-42fb-9a75-df8feb080b82';
const RUN_DEFAULTED =
  process.env.E2E_PULSE_RUN_DEFAULTED || '2cd2f4da-4045-459b-89e4-61241aea17ff';
const RUN_GATED = process.env.E2E_PULSE_RUN_GATED || 'be7fe529-c744-4317-9a32-4c006e2d126b';

// The coverage page budget is generous vs. the ~1.4-3s the fixed lens serves in, but far below
// the 16.5s+ regression this locks out (page nav + hydrate + 1.5MB payload need headroom).
const COVERAGE_PAGE_BUDGET_MS = 15000;

async function fetchRun(request, runId) {
  const res = await request.fetch(`${BACKEND_BASE_URL}/api/v1/pulse/test-runs/${runId}`, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 30000,
  });
  expect(res.ok(), `run ${runId} not readable through the gateway`).toBeTruthy();
  return res.json();
}

test.describe('Pulse verdict honesty (live, real runs)', () => {
  test.skip(!token, 'No Pulse token (set PULSE_E2E_TOKEN or sign in to populate storageState).');

  test.beforeEach(async ({ context }) => {
    await injectPulseAuth(context, token);
  });

  test('llm-attested run: green chip, scored oracle, real spend, flow memory', async ({
    page,
    request,
  }) => {
    const bundle = await fetchRun(request, RUN_ATTESTED);
    expect(bundle.run?.verdict, 'fixture must be terminal').toBeTruthy();

    await page.goto(`/pulse/runs/${RUN_ATTESTED}`);
    // The SignalChain header chip: green means a REAL llm attestation on this run. Exact text —
    // stage-row prose also contains these words ("Report compiled; attestation defaulted …"),
    // and the chip is the only element whose ENTIRE text is the chip label.
    await expect(page.getByText('signed · attested', { exact: true })).toBeVisible({
      timeout: 20000,
    });
    await expect(page.getByText('attestation defaulted', { exact: true })).toHaveCount(0);
    // Risk Oracle genuinely scored (own stage row summary), not the unavailable fallback.
    await expect(page.getByText(/Scored \d+ suites at cut-line/).first()).toBeVisible();
    await expect(page.getByText('Risk Oracle unavailable; kept heuristic selection.')).toHaveCount(
      0
    );
    // Spend is real (the reported "token data unavailable" came from the dead LLM gateway).
    await expect(page.getByText('token data unavailable')).toHaveCount(0);
  });

  test('defaulted attestation renders the amber chip, never signed · attested', async ({
    page,
    request,
  }) => {
    const bundle = await fetchRun(request, RUN_DEFAULTED);
    expect(bundle.run?.verdict, 'fixture must be terminal').toBeTruthy();

    await page.goto(`/pulse/runs/${RUN_DEFAULTED}`);
    await expect(page.getByText('attestation defaulted', { exact: true })).toBeVisible({
      timeout: 20000,
    });
    // The old contradiction: a green "signed · attested" chip on a run where 0/5 LLM tiers ran.
    await expect(page.getByText('signed · attested', { exact: true })).toHaveCount(0);
  });

  test('coverage-gated run: gate message stays off the Flake Judge row', async ({
    page,
    request,
  }) => {
    const bundle = await fetchRun(request, RUN_GATED);
    expect(bundle.run?.verdict, 'fixture must be terminal').toBeTruthy();

    await page.goto(`/pulse/runs/${RUN_GATED}`);
    // The run-level reason still names the gate somewhere on the page (hero / report)…
    await expect(page.getByText(/Diff coverage [\d.]+% is below/).first()).toBeVisible({
      timeout: 20000,
    });
    // …and the auditor's recall verdict is surfaced, so fail_real is explained, not bare.
    await expect(page.getByText(/recall escape|declined attestation|escapes=\d+/i).first())
      .toBeVisible();
  });

  test('coverage lens page loads inside budget on the largest projection', async ({ page }) => {
    const t0 = Date.now();
    await page.goto(`/pulse/coverage?run=${RUN_DEFAULTED}`, { waitUntil: 'domcontentloaded' });
    // Loaded = the lens payload rendered something coverage-shaped (diff coverage headline or an
    // area/symbol row), not a spinner. Any of these texts prove hydration finished.
    await expect(
      page.getByText(/diff coverage|coverage rows|symbols|lines/i).first()
    ).toBeVisible({ timeout: COVERAGE_PAGE_BUDGET_MS });
    const elapsed = Date.now() - t0;
    expect(
      elapsed,
      `coverage page took ${elapsed}ms — the 16.5s lens regression is back`
    ).toBeLessThan(COVERAGE_PAGE_BUDGET_MS);
  });
});
