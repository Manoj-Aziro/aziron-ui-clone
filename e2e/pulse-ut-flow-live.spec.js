// @ts-check
// Live end-to-end test of the second Pulse use case: run UTs on a PR, detect change-induced
// failures / changed-line coverage drop, and dispatch the multi-stage UT fix flow
// (qa_automation → coder → coverage_verify → reviewer) with repo skills (.agents/skills)
// injected into the QA-shaped stages.
//
// Needs the local stack (gateway :8080, pulse :8081, warm runner pool) and a token
// (PULSE_E2E_TOKEN or saved storageState). Opt-in via `--project=pulse-live`.
//
// Fixture inputs (env overrides):
//   E2E_PULSE_UT_RUN_ID  — reuse an existing test run (skips the slow execution wait when terminal)
//   E2E_PULSE_UT_PR_URL  — PR to run UTs on when creating a fresh run (default: fixture repo PR 415)
/* global setTimeout */
import { test, expect } from './fixtures/index.js';
import {
  getPulseToken,
  injectPulseAuth,
  pulseApi,
  BACKEND_BASE_URL,
  PULSE_FIXTURES,
} from './utils/pulse-helpers.js';

const token = getPulseToken();
const UT_PR_URL =
  process.env.E2E_PULSE_UT_PR_URL ||
  `https://github.com/${PULSE_FIXTURES.repoFullName}/pull/415`;
const TERMINAL = new Set(['completed', 'blocked', 'cancelled', 'failed']);
const ACTIVE = new Set(['running', 'queued', 'pending', 'dispatched']);

async function api(request, method, path, body) {
  const res = await request.fetch(`${BACKEND_BASE_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    data: body ? JSON.stringify(body) : undefined,
    timeout: 30000,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { error: text };
  }
  return { status: res.status(), ok: res.ok(), body: json };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test.describe('Pulse UT fix flow (live)', () => {
  test.skip(!token, 'No Pulse token (set PULSE_E2E_TOKEN or sign in to populate storageState).');
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ context }) => {
    await injectPulseAuth(context, token);
  });

  // Skills are DYNAMIC per repo: a connection whose repo commits .agents/skills gets role
  // mappings (any slugs — keyword or exact match); a repo without them runs bare. Drive the
  // expectation with E2E_EXPECT_SKILLS=1|0 (default 1, matching the original fixture setup).
  const EXPECT_SKILLS = (process.env.E2E_EXPECT_SKILLS ?? '1') === '1';

  async function mappedRoles(request) {
    const res = await api(
      request,
      'GET',
      `/api/v1/pulse/git-connections/${PULSE_FIXTURES.gitConnectionId}/skills`
    );
    expect(res.ok, `skills endpoint failed: ${JSON.stringify(res.body)}`).toBeTruthy();
    const roles = res.body.roles || {};
    // roles is pre-seeded with null placeholders for unmapped roles — keep only real mappings.
    return Object.fromEntries(Object.entries(roles).filter(([, v]) => v && v.slug));
  }

  test('repo skills catalog matches the with/without-skills expectation', async ({ request }) => {
    const roles = await mappedRoles(request);
    if (EXPECT_SKILLS) {
      expect(roles.qa?.slug, 'QA role not mapped — does the repo commit .agents/skills on the connection base branch?').toBeTruthy();
      expect(roles.qa?.path).toMatch(/SKILL\.md$/);
      expect(roles.rca?.slug).toBeTruthy();
      expect(roles.pr_review?.slug).toBeTruthy();
    } else {
      expect(Object.keys(roles), `expected a skill-less repo, got mappings: ${JSON.stringify(roles)}`).toHaveLength(0);
    }
  });

  test('failing UT run dispatches the skill-injected multi-stage UT fix flow', async ({
    page,
    request,
  }) => {
    // A fresh pulse-selected run on the big repo can take a while on a local stack.
    test.setTimeout(30 * 60 * 1000);

    // 1. Resolve or create the source test run.
    let runId = (process.env.E2E_PULSE_UT_RUN_ID || '').trim();
    if (!runId) {
      const created = await api(request, 'POST', '/api/v1/pulse/test-runs', {
        source: { type: 'pr', prUrl: UT_PR_URL },
        scope: { unit: true, e2e: false },
        selection: { mode: 'pulse_selected' },
      });
      expect(created.ok, `test-run create failed: ${JSON.stringify(created.body)}`).toBeTruthy();
      runId = created.body.run?.id;
      expect(runId).toBeTruthy();
    }

    // 2. Wait for the run to reach a terminal state (selection + shard execution on the warm pool).
    let run;
    const deadline = Date.now() + 25 * 60 * 1000;
    for (;;) {
      const res = await api(request, 'GET', `/api/v1/pulse/test-runs/${runId}`);
      run = res.body.run || res.body;
      if (TERMINAL.has(String(run?.status))) break;
      if (Date.now() > deadline) break;
      await sleep(10000);
    }
    test.skip(
      !TERMINAL.has(String(run?.status)),
      `test run ${runId} did not finish in time (status=${run?.status}) — stack too slow for live e2e`
    );
    test.skip(
      String(run?.status) !== 'completed',
      `test run ${runId} ended ${run?.status} (infra) — cannot exercise the fix dispatch`
    );

    const report = run.report_summary || {};

    // 3. Resolve the fix flow: prefer the finalizer's autonomous dispatch (ut_fix_enabled),
    //    fall back to the manual repair endpoint.
    let flowRunId = report.fix_flow_run_id;
    let flowDefId = report.fix_flow_definition_id;
    if (!flowRunId) {
      const fix = await api(request, 'POST', `/api/v1/pulse/test-runs/${runId}/fix-failing-tests`);
      if (fix.status === 409) {
        // No change-induced failures on this PR right now (or cooldown) — try coverage repair.
        const cov = await api(request, 'POST', `/api/v1/pulse/test-runs/${runId}/raise-coverage`);
        test.skip(
          !cov.ok || !cov.body.flow_run_id,
          `neither failure- nor coverage-repair dispatched a flow (fix: ${JSON.stringify(
            fix.body
          )}, cov: ${cov.status} ${JSON.stringify(cov.body)})`
        );
        flowRunId = cov.body.flow_run_id;
        flowDefId = cov.body.flow_definition_id;
      } else {
        expect(fix.ok, `fix-failing-tests failed: ${fix.status} ${JSON.stringify(fix.body)}`).toBeTruthy();
        expect(fix.body.kind, 'expected a multi-stage flow dispatch, not a single-shot session').toBe('flow');
        flowRunId = fix.body.flow_run_id;
        flowDefId = fix.body.flow_definition_id;
      }
    }
    expect(flowRunId, 'no UT fix flow was dispatched').toBeTruthy();

    // 4. API contract: flow run links back to the source test run; applied skills mirror the
    //    repo's own catalog — present with the repo's mapped QA slug, absent for bare repos.
    const roles = await mappedRoles(request);
    const fr = await pulseApi.flowRun(request, token, flowRunId);
    expect(fr.ok).toBeTruthy();
    const flowRun = fr.body.run || {};
    expect(flowRun.test_run_id, 'flow_runs.test_run_id must link the source test run').toBe(runId);
    expect(flowRun.branch_name).toContain('ai/flow-');
    const skills = flowRun.skills_applied || [];
    if (roles.qa) {
      expect(
        skills.some((s) => s.role === 'qa' && s.slug === roles.qa.slug),
        `QA repo skill '${roles.qa.slug}' not applied to a QA stage: ${JSON.stringify(skills)}`
      ).toBeTruthy();
    } else {
      expect(
        skills,
        `skill-less repo must record no applied skills: ${JSON.stringify(skills)}`
      ).toHaveLength(0);
    }

    // 5. UI: the flow-run page renders the UT stages first-class, the applied repo skills
    //    (only when the repo has them), and the UT & Coverage pane linking back to the run.
    await page.goto(`/pulse/flows/${flowDefId}/runs/${flowRunId}`);
    await expect(page.getByText('Flow timeline')).toBeVisible({ timeout: 20000 });
    for (const label of ['QA Automation', 'Coder', 'Coverage Verify', 'Reviewer']) {
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    }
    if (roles.qa) {
      await expect(page.getByText(/Repo skills/i).first()).toBeVisible();
    } else {
      await expect(page.getByText(/Repo skills/i)).toHaveCount(0);
    }

    // Risk & Tests rail tab → UT & Coverage pane with the durable back-link.
    await page.getByRole('button', { name: /Risk & Tests/i }).click();
    await expect(page.getByText(/UT & Coverage/i).first()).toBeVisible({ timeout: 15000 });
    const backLink = page.locator(`a[href*="/pulse/runs/${runId}"]`).first();
    await expect(backLink).toBeVisible();

    // 6. The orchestrator dispatches qa_automation as the entry stage — it should acquire a
    //    session quickly; whether an agent streams depends on a free warm runner (skip-not-fail).
    let entrySessionId;
    await expect
      .poll(
        async () => {
          const r = await pulseApi.flowRun(request, token, flowRunId);
          entrySessionId = (r.body.stages || []).find((s) => s.session_id)?.session_id;
          return Boolean(entrySessionId);
        },
        { timeout: 90 * 1000, intervals: [3000] }
      )
      .toBeTruthy();

    // 7. Clean up: cancel active stage sessions so warm runners free up.
    const fin = await pulseApi.flowRun(request, token, flowRunId);
    for (const s of fin.body.stages || []) {
      if (ACTIVE.has(String(s.status)) && s.session_id) {
        await pulseApi.cancel(request, token, s.session_id).catch(() => {});
      }
    }
  });
});
