// @ts-check
// Verifies the TWO completed demo flow-run pages render correctly against the real backend:
//   • aziron-ui finding-fix flow (WITH skills)  → skill chips on stages + Repo skills rail + PR link
//   • Aziron UT fix flow        (WITHOUT skills) → UT stages + UT&Coverage pane + PR link, no skills
//
// These load ALREADY-COMPLETED runs (no waiting on execution), so they're fast. Auth from
// PULSE_E2E_TOKEN. Run: npx playwright test pulse-demo-verify-live --project=pulse-live
import { test, expect } from './fixtures/index.js';
import { getPulseToken, injectPulseAuth } from './utils/pulse-helpers.js';

const token = getPulseToken();

// The two completed demo runs (overridable via env).
const UI_DEF = process.env.E2E_UI_FLOW_DEF || '61f92974-5b76-4eed-b4b7-46cf22cb510f';
const UI_RUN = process.env.E2E_UI_FLOW_RUN || 'b8e64f71-05a3-4a38-a513-6edee0634cf9';
const UT_DEF = process.env.E2E_UT_FLOW_DEF || '9aaea881-afca-4eaf-b9eb-b207eab68794';
const UT_RUN = process.env.E2E_UT_FLOW_RUN || '67b22af4-960f-4757-a7bc-e6a6d16a397a';

test.describe('Pulse demo verification (completed live runs)', () => {
  test.skip(!token, 'No Pulse token (set PULSE_E2E_TOKEN).');
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ context }) => {
    await injectPulseAuth(context, token);
  });

  test('aziron-ui fix flow renders WITH repo skills + PR link', async ({ page }) => {
    test.setTimeout(60000);
    await page.goto(`/pulse/flows/${UI_DEF}/runs/${UI_RUN}`);

    // Header: completed + a View PR affordance.
    await expect(page.getByText('Flow timeline')).toBeVisible({ timeout: 20000 });
    await expect(page.getByText('completed', { exact: false }).first()).toBeVisible();

    // The five builtin stages all render.
    for (const label of ['RCA', 'Architect', 'Coder', 'QA', 'Reviewer']) {
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    }

    // The dynamic-skills payload: each mapped skill's slug appears somewhere on the page
    // (stage-card "Skill: <slug>" chips + the rail "Repo skills" row).
    for (const slug of ['incident-commander-rca', 'qa-ci-coverage-gate', 'em-pr-review-throughput']) {
      await expect(page.getByText(slug, { exact: false }).first()).toBeVisible();
    }
    await expect(page.getByText(/Repo skills|Skill:/i).first()).toBeVisible();

    // A View PR link points at the opened aziron-ui PR.
    const prLink = page.locator('a[href*="/aziron-ui/pull/"]').first();
    await expect(prLink).toBeVisible();

    await page.screenshot({ path: 'test-results/demo-aziron-ui-skills.png', fullPage: true });
  });

  test('Aziron UT fix flow renders UT stages + coverage pane, NO skills (contrast)', async ({ page }) => {
    test.setTimeout(60000);
    await page.goto(`/pulse/flows/${UT_DEF}/runs/${UT_RUN}`);

    await expect(page.getByText('Flow timeline')).toBeVisible({ timeout: 20000 });
    await expect(page.getByText('completed', { exact: false }).first()).toBeVisible();

    // The UT flow's first-class stage labels (the presentation work): QA Automation + Coverage Verify.
    for (const label of ['QA Automation', 'Coder', 'Coverage Verify', 'Reviewer']) {
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    }

    // Contrast: this repo has no .agents/skills, so NO skill chips render.
    await expect(page.getByText(/Skill:/i)).toHaveCount(0);
    await expect(page.getByText('incident-commander-rca', { exact: false })).toHaveCount(0);

    // A View PR link points at the opened Aziron PR.
    await expect(page.locator('a[href*="/Aziron/pull/"]').first()).toBeVisible();

    // UT & Coverage rail pane: open the Risk & Tests tab, expect the pane + a back-link to the run.
    const riskTab = page.getByRole('button', { name: /Risk & Tests/i }).first();
    if (await riskTab.isVisible().catch(() => false)) {
      await riskTab.click();
      await expect(page.getByText(/UT & Coverage|Coverage/i).first()).toBeVisible({ timeout: 15000 });
    }

    await page.screenshot({ path: 'test-results/demo-aziron-ut-noskills.png', fullPage: true });
  });
});
