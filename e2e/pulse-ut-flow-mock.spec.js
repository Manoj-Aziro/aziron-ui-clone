// @ts-check
/* global window, Buffer */
import { test, expect } from './fixtures/index.js';

// UT fix-flow surfaces, fully API-mocked + auth-self-seeded (no login dependency), mirroring the
// skill-mock pattern. Runs under the `pulse-ut-mock` project. Deterministic fixtures exercise:
//   1. the UT flow-run page — first-class qa_automation / coverage_verify stage presentation,
//      per-stage skill chips, the "Repo skills" rail row, the UT · PASS outcome chip, and the
//      "UT & Coverage" pane (verdict / counts / diff-vs-floor / files / test-run link);
//   2. the test-run page — the durable report_summary fix-flow link into the flow run;
//   3. a classic five-stage fix flow as a regression page (no UT/skills artifacts leak in).

function makeJwt(payload) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.sig`;
}

const seedAuth = async (page) => {
  const token = makeJwt({ sub: 'pulse-ut-e2e', exp: Math.floor(Date.now() / 1000) + 3600 });
  const state = {
    token,
    refreshToken: 'pulse-ut-e2e-refresh',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    user: {
      id: '33333333-3333-4333-8333-333333333333',
      email: 'pulse-ut-e2e@aziron.local',
      first_name: 'Pulse',
      last_name: 'E2E',
      role: 'user',
      groups: [],
    },
  };
  await page.addInitScript((s) => {
    window.localStorage.setItem('aziron-auth', JSON.stringify(s));
    window.localStorage.setItem('aziron:left-sidebar-open', 'true');
  }, state);
};

// ── fixtures ────────────────────────────────────────────────────────────────────────────────────

const UT_FLOW_DEF = {
  id: 'ut-fix-def',
  name: 'UT fix (multi-mode)',
  graph: {
    nodes: [
      { id: 'qa_automation', mode: 'qa', label: 'QA Automation - Coverage Triage' },
      { id: 'coder', mode: 'coder' },
      { id: 'coverage_verify', mode: 'qa', label: 'QA - Coverage Verification' },
      { id: 'reviewer', mode: 'reviewer' },
    ],
    edges: [
      { from: 'qa_automation', to: 'coder', condition: 'always' },
      { from: 'coder', to: 'coverage_verify', condition: 'always' },
      { from: 'coverage_verify', to: 'coder', condition: 'qa_fail' },
      { from: 'coverage_verify', to: 'reviewer', condition: 'always' },
    ],
  },
};

const UT_MEMORY = [
  '## QA Automation - Coverage Triage',
  '- Triaged 3 failing suites; 2 change-induced.',
  '',
  '## Coder',
  '- Patched src/lib/date.js off-by-one; added missing UTC guard tests.',
  '',
  '## QA - Coverage Verification (PASS/FAIL)',
  'Verdict: PASS',
  '- Independent rerun green; diff coverage 82.4% >= floor 70%.',
].join('\n');

const UT_FLOW_RUN = {
  run: {
    id: 'ut-run-1',
    status: 'running',
    title: 'Fix failing unit tests (PR #372)',
    branch_name: 'ai/ut-fix-372',
    cycle_count: 0,
    test_run_id: 'tr-77',
    skills_applied: [
      {
        node_id: 'qa_automation',
        role: 'qa',
        slug: 'ut-triage',
        name: 'UT Triage',
        path: '.agents/skills/ut-triage/SKILL.md',
      },
      {
        node_id: 'coverage_verify',
        role: 'qa',
        slug: 'ut-triage',
        name: 'UT Triage',
        path: '.agents/skills/ut-triage/SKILL.md',
      },
    ],
  },
  stages: [
    {
      id: 'st-1',
      node_id: 'qa_automation',
      mode: 'qa',
      status: 'completed',
      started_at: '2026-07-02T10:00:00Z',
      finished_at: '2026-07-02T10:02:00Z',
    },
    {
      id: 'st-2',
      node_id: 'coder',
      mode: 'coder',
      status: 'completed',
      started_at: '2026-07-02T10:02:10Z',
      finished_at: '2026-07-02T10:09:00Z',
    },
    {
      id: 'st-3',
      node_id: 'coverage_verify',
      mode: 'qa',
      status: 'completed',
      started_at: '2026-07-02T10:09:10Z',
      finished_at: '2026-07-02T10:12:00Z',
    },
    {
      id: 'st-4',
      node_id: 'reviewer',
      mode: 'reviewer',
      status: 'running',
      started_at: '2026-07-02T10:12:10Z',
    },
  ],
  memory: UT_MEMORY,
};

const CLASSIC_FLOW_DEF = {
  id: 'fix-def',
  name: 'Auto-fix (multi-mode)',
  graph: {
    nodes: [
      { id: 'rca', mode: 'rca' },
      { id: 'architect', mode: 'architect' },
      { id: 'coder', mode: 'coder' },
      { id: 'qa', mode: 'qa' },
      { id: 'reviewer', mode: 'reviewer' },
    ],
    edges: [
      { from: 'qa', to: 'coder', condition: 'qa_fail' },
      { from: 'reviewer', to: 'coder', condition: 'review_changes' },
    ],
  },
};

const CLASSIC_MEMORY = [
  '## RCA',
  '- Root cause: stale cache key in src/lib/cache.js.',
  '',
  '## Coder',
  '- Invalidated the cache key on write.',
  '',
  '## QA',
  'Verdict: PASS',
  '',
  '## Reviewer',
  'Verdict: APPROVE',
].join('\n');

const CLASSIC_FLOW_RUN = {
  run: {
    id: 'classic-run-1',
    status: 'completed',
    title: 'Fix: stale cache key',
    branch_name: 'ai/fix-cache-key',
    cycle_count: 0,
  },
  stages: [
    { id: 'cs-1', node_id: 'rca', mode: 'rca', status: 'completed' },
    { id: 'cs-2', node_id: 'architect', mode: 'architect', status: 'completed' },
    { id: 'cs-3', node_id: 'coder', mode: 'coder', status: 'completed' },
    { id: 'cs-4', node_id: 'qa', mode: 'qa', status: 'completed' },
    { id: 'cs-5', node_id: 'reviewer', mode: 'reviewer', status: 'completed' },
  ],
  memory: CLASSIC_MEMORY,
};

const TEST_RUN_BUNDLE = {
  run: {
    id: 'tr-77',
    status: 'completed',
    verdict: 'fail_real',
    repo_full_name: 'MsysTechnologiesllc/Aziron',
    pr_number: 372,
    created_at: '2026-07-02T09:00:00Z',
    report_summary: {
      selected: 12,
      executed: 44,
      passed: 41,
      failed: 3,
      diff_coverage: 52.4,
      coverage_floor: 70,
      fix_flow_run_id: 'ut-run-1',
      fix_flow_definition_id: 'ut-fix-def',
    },
  },
  stages: [],
  artifacts: [],
  selection: [],
};

const COVERAGE_LENS = {
  diff_coverage: 52.4,
  changed_files: 2,
  changed_files_measured: 2,
  areas: [
    { area: 'src/lib/date.js', lines_pct: 41.2, changed: true },
    { area: 'src/lib/format.js', lines_pct: 63.5, changed: true },
    { area: 'src/lib/other.js', lines_pct: 88.0, changed: false },
  ],
};

const mockApi = async (page) => {
  // Generic empty fallback for unrelated app-shell calls (registered FIRST so the specific
  // routes below take precedence — Playwright matches newest-first).
  await page.route('**/api/v1/**', (route) =>
    route.fulfill({
      status: 200,
      json: {
        items: [],
        data: [],
        skills: [],
        agents: [],
        flows: [],
        results: [],
        notifications: [],
        connections: [],
        settings: {},
      },
    })
  );

  await page.route('**/api/v1/pulse/flows/ut-fix-def', (route) =>
    route.fulfill({ json: UT_FLOW_DEF })
  );
  await page.route('**/api/v1/pulse/flows/fix-def', (route) =>
    route.fulfill({ json: CLASSIC_FLOW_DEF })
  );
  await page.route('**/api/v1/pulse/flow-runs/ut-run-1', (route) =>
    route.fulfill({ json: UT_FLOW_RUN })
  );
  await page.route('**/api/v1/pulse/flow-runs/classic-run-1', (route) =>
    route.fulfill({ json: CLASSIC_FLOW_RUN })
  );
  await page.route('**/api/v1/pulse/test-runs/tr-77', (route) =>
    route.fulfill({ json: TEST_RUN_BUNDLE })
  );
  // Coverage lens is the only lens with real data; the rest fall back to empty objects.
  await page.route('**/api/v1/pulse/test-runs/tr-77/lens/**', (route) =>
    route.fulfill({ json: {} })
  );
  await page.route('**/api/v1/pulse/test-runs/tr-77/lens/coverage', (route) =>
    route.fulfill({ json: COVERAGE_LENS })
  );
};

test.describe('Pulse UT fix flow (mocked)', () => {
  test.beforeEach(async ({ page }) => {
    await seedAuth(page);
    await mockApi(page);
  });

  test('UT flow run renders first-class stage labels, skill chips, and the UT chip', async ({
    page,
  }) => {
    await page.goto('/pulse/flows/ut-fix-def/runs/ut-run-1');

    // Distinct presentation for the two qa-mode stages.
    const triage = page.getByTestId('flow-stage-head-qa_automation');
    await expect(triage).toBeVisible({ timeout: 20000 });
    await expect(triage.getByText('QA Automation', { exact: true })).toBeVisible();
    await expect(triage.getByText('coverage triage · read tests')).toBeVisible();
    const verify = page.getByTestId('flow-stage-head-coverage_verify');
    await expect(verify.getByText('Coverage Verify', { exact: true })).toBeVisible();
    await expect(verify.getByText('independent rerun · PASS/FAIL')).toBeVisible();

    // Per-stage skill chips from run.skills_applied.
    await expect(page.getByTestId('flow-stage-skill-qa_automation')).toHaveText(/Skill: ut-triage/);
    await expect(page.getByTestId('flow-stage-skill-coverage_verify')).toHaveText(
      /Skill: ut-triage/
    );

    // Rail Summary: the unique-skills row + the UT verdict chip from flow memory.
    const railSkills = page.getByTestId('flow-repo-skills');
    await expect(railSkills).toBeVisible();
    await expect(railSkills.getByText('ut-triage')).toBeVisible();
    await expect(page.getByText('UT · PASS', { exact: true })).toBeVisible();
  });

  test('UT & Coverage pane shows verdict, counts, diff-vs-floor, files, and the run link', async ({
    page,
  }) => {
    await page.goto('/pulse/flows/ut-fix-def/runs/ut-run-1');
    await expect(page.getByTestId('flow-stage-head-qa_automation')).toBeVisible({
      timeout: 20000,
    });

    await page.getByRole('button', { name: 'Risk & Tests' }).click();
    const pane = page.getByTestId('flow-ut-coverage');
    await expect(pane).toBeVisible();
    await expect(pane.getByTestId('flow-ut-verdict')).toHaveText('fail real');
    await expect(pane.getByText('failed')).toBeVisible();
    await expect(pane.getByText('41', { exact: true })).toBeVisible();
    await expect(pane.getByTestId('flow-ut-diff-coverage')).toContainText(
      'diff coverage 52.4% vs floor 70%'
    );
    await expect(pane.getByTestId('flow-ut-diff-coverage')).toContainText('below floor');
    await expect(pane.getByText('src/lib/date.js')).toBeVisible();
    await expect(pane.getByText('src/lib/format.js')).toBeVisible();
    await expect(pane.getByTestId('flow-ut-run-link')).toHaveAttribute(
      'href',
      '/pulse/runs/tr-77'
    );
  });

  test('test-run page renders the durable UT fix flow link and it navigates to the flow', async ({
    page,
  }) => {
    await page.goto('/pulse/runs/tr-77');
    const link = page.getByTestId('ut-fix-flow-link');
    await expect(link).toBeVisible({ timeout: 20000 });
    await expect(link).toHaveAttribute('href', '/pulse/flows/ut-fix-def/runs/ut-run-1');

    await link.click();
    await expect(page.getByTestId('flow-stage-head-qa_automation')).toBeVisible({
      timeout: 20000,
    });
  });

  test('classic five-stage fix flow still renders untouched (regression)', async ({ page }) => {
    await page.goto('/pulse/flows/fix-def/runs/classic-run-1');

    for (const node of ['rca', 'architect', 'coder', 'qa', 'reviewer']) {
      await expect(page.getByTestId(`flow-stage-head-${node}`)).toBeVisible({ timeout: 20000 });
    }
    await expect(
      page.getByTestId('flow-stage-head-qa').getByText('QA', { exact: true })
    ).toBeVisible();
    await expect(page.getByText('QA · PASS', { exact: true })).toBeVisible();
    await expect(page.getByText('Review · APPROVE', { exact: true })).toBeVisible();

    // No UT / skills artifacts leak into the classic flow.
    await expect(page.getByText('UT · PASS', { exact: true })).toHaveCount(0);
    await expect(page.getByTestId('flow-repo-skills')).toHaveCount(0);
    await expect(page.getByTestId('flow-ut-coverage')).toHaveCount(0);
  });
});
