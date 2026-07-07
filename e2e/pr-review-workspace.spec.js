// @ts-check
/* global window, Buffer */
import { test, expect } from './fixtures/index.js';

// PR Review workspace (/pulse/pr-review) — complete-flow coverage. Self-seeded
// auth + fully mocked workspace APIs (mirrors the skill-mock pattern), running
// under the `pr-review-mock` project. The mock is stateful per page: linking a
// PR or switching the enforcement mode mutates the traceability payload the
// next GET returns, so the specs exercise the real mutation → invalidate →
// refetch → re-render loop end-to-end.

function makeJwt(payload) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.sig`;
}

const seedAuth = async (page) => {
  const token = makeJwt({ sub: 'prw-e2e', exp: Math.floor(Date.now() / 1000) + 3600 });
  const state = {
    token,
    refreshToken: 'prw-e2e-refresh',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    user: {
      id: '33333333-3333-4333-8333-333333333333',
      email: 'prw-e2e@aziron.local',
      first_name: 'PRW',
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

const OVERVIEW = {
  range: '7d',
  generated_at: new Date().toISOString(),
  kpis: {
    reviews: {
      value: 272,
      delta_pct: 12,
      spark: [8, 12, 9, 14, 11, 17, 15, 19, 16, 22, 20, 24, 21, 26],
    },
    completed: { value: 89, delta_pct: 4, spark: [3, 5, 4, 6, 7, 5, 8, 6, 9, 7, 10, 9, 11, 12] },
    median_review_minutes: {
      value: 5.6,
      delta_minutes: -0.8,
      spark: [9, 8, 8, 7, 7, 6, 6, 7, 6, 6, 5, 6, 5, 6],
    },
    blocked: { value: 0, delta: 0, spark: [2, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0] },
    open_queue: {
      value: 52,
      delta: 7,
      spark: [30, 33, 31, 38, 40, 36, 44, 41, 47, 45, 49, 48, 51, 52],
    },
  },
  attention: { failed: 52, inbox_open: 43, gate_blocked: 3 },
  traceability: {
    mode: 'enforced',
    total: 12,
    linked: 9,
    blocked: 3,
    linked_pct: 75,
    dora_status: 'degraded',
  },
  throughput: {
    categories: ['6d', '5d', '4d', '3d', '2d', '1d', 'today'],
    reviews: [20, 28, 24, 21, 25, 29, 23],
    cleared: [16, 23, 20, 17, 21, 25, 19],
    stats: {
      approve: 15,
      changes_requested: 87,
      comment_only: 39,
      median_minutes: 5.6,
      avg_findings_per_pr: 1.5,
      llm_cost_usd: 8.42,
    },
  },
  substats: {
    completed_reviews: 89,
    inline_comments: 216,
    model_minutes: 5.6,
    tokens_per_note: 26000,
  },
  severity: { critical: 3, high: 31, info: 18, note: 9 },
  verdicts: { approve: 15, comment_only: 39, request_changes: 87 },
  models: [
    { name: 'gpt-5-4', share_pct: 68, tokens: 3400000, cost_usd: 150.2 },
    { name: 'claude-opus-4', share_pct: 41, tokens: 2100000, cost_usd: 98.4 },
    { name: 'gpt-5-mini', share_pct: 23, tokens: 1100000, cost_usd: 35.5 },
  ],
  total_spend_usd: 284.1,
  repos: [
    { repo_full_name: 'MayaTechnologies/aziron-ui', reviews: 92, verdict: 'changes' },
    { repo_full_name: 'dummo267/aziron-api', reviews: 61, verdict: 'comment' },
    { repo_full_name: 'dummo267/pulse-core', reviews: 44, verdict: 'approved' },
  ],
  stream: [
    {
      session_id: 'sess-1',
      repo_full_name: 'project-pulse',
      title: 'Full page scroll position restored',
      verdict: 'comment',
      status: 'completed',
      created_at: new Date(Date.now() - 2 * 60000).toISOString(),
    },
    {
      session_id: 'sess-2',
      repo_full_name: 'aziron-ui',
      title: 'style: left side bar scroll position fix',
      verdict: 'changes',
      status: 'completed',
      created_at: new Date(Date.now() - 4 * 60000).toISOString(),
    },
    {
      session_id: 'sess-3',
      repo_full_name: 'pulse-core',
      title: 'Re-run pulse: only show repos bars that log',
      verdict: 'approved',
      status: 'completed',
      created_at: new Date(Date.now() - 6 * 60000).toISOString(),
    },
  ],
};

const GATE_SEED = [
  {
    pr: 792,
    repo: 'aziron-api',
    title: 'Refactor auth middleware session handling',
    author: 'm.torres',
    link: {
      issue_key: 'AZ-1390',
      issue_type: 'Improvement',
      issue_summary: 'Harden proxy session rehydration',
    },
  },
  {
    pr: 874,
    repo: 'aziron-ui',
    title: 'Hotfix: disable retry banner',
    author: 't.nguyen',
    link: null,
    suggestions: [
      {
        issue_key: 'UI-561',
        summary: 'Retry banner shows on transient errors',
        match_pct: 92,
        ticket_id: null,
      },
      {
        issue_key: 'UI-559',
        summary: 'Edge-case: retry UI polish',
        match_pct: 64,
        ticket_id: null,
      },
    ],
  },
  {
    pr: 915,
    repo: 'pulse-core',
    title: 'Cache run metadata in redis',
    author: 'j.lin',
    link: null,
    suggestions: [],
  },
  {
    pr: 318,
    repo: 'aziron-ui',
    title: 'Migrate chart tokens to oklch',
    author: 'd.kane',
    link: { issue_key: 'UI-556', issue_type: 'Task', issue_summary: 'Design-token migration' },
  },
];

function buildTraceability(state) {
  const prs = GATE_SEED.map((p) => {
    const link = state.links[`${p.repo}#${p.pr}`] || p.link;
    return {
      inbox_item_id: `inbox-${p.pr}`,
      repo_full_name: p.repo,
      pr_number: p.pr,
      title: p.title,
      author: p.author,
      html_url: `https://github.com/${p.repo}/pull/${p.pr}`,
      received_at: new Date().toISOString(),
      link,
      suggestions: link ? [] : p.suggestions || [],
    };
  });
  const linked = prs.filter((p) => p.link).length;
  return {
    settings: { mode: state.mode, updated_at: new Date().toISOString() },
    stats: {
      total: prs.length,
      linked,
      blocked: prs.length - linked,
      linked_pct: Math.round((linked / prs.length) * 100),
      dora_status:
        prs.length === linked ? 'complete' : state.mode === 'off' ? 'at_risk' : 'degraded',
    },
    prs,
  };
}

// Stateful workspace API mock. Returns recorders so specs can assert calls.
async function mockWorkspaceApi(page, { overviewStatus = 200 } = {}) {
  const state = { mode: 'enforced', links: {} };
  const calls = { overview: [], linkPosts: [], modePuts: [] };
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    const json = (body, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

    if (path.endsWith('/pulse/pr-review/overview')) {
      calls.overview.push(url.searchParams.get('range') || '7d');
      if (overviewStatus !== 200) return json({ error: 'overview exploded' }, overviewStatus);
      return json({ ...OVERVIEW, range: url.searchParams.get('range') || '7d' });
    }
    if (path.endsWith('/pulse/pr-review/traceability') && method === 'GET') {
      return json(buildTraceability(state));
    }
    if (path.endsWith('/pulse/pr-review/traceability/settings') && method === 'PUT') {
      const body = JSON.parse(route.request().postData() || '{}');
      calls.modePuts.push(body.mode);
      state.mode = body.mode;
      return json({ settings: { mode: state.mode, updated_at: new Date().toISOString() } });
    }
    if (path.endsWith('/pulse/pr-review/traceability/links') && method === 'POST') {
      const body = JSON.parse(route.request().postData() || '{}');
      calls.linkPosts.push(body);
      state.links[`${body.repo_full_name}#${body.pr_number}`] = {
        issue_key: body.issue_key,
        issue_type: body.issue_type || 'Story',
        issue_summary: body.issue_summary || 'Linked from backlog',
      };
      return json({ link: state.links[`${body.repo_full_name}#${body.pr_number}`] });
    }
    if (path.endsWith('/api/v1/pulse/inbox')) return json({ items: [] });
    if (path.match(/\/api\/v1\/pulse\/sessions$/)) return json({ sessions: [] });
    if (path.match(/\/api\/v1\/pulse\/sessions\/sess-\d+$/)) {
      return json({
        id: path.split('/').pop(),
        status: 'completed',
        session_type: 'pr_review',
        title: 'PR review',
        created_at: new Date().toISOString(),
      });
    }
    if (path.endsWith('/api/v1/pulse/git-connections')) return json({ connections: [] });
    return json({});
  });
  return calls;
}

async function openWorkspace(page, pathname = '/pulse/pr-review') {
  await page.goto(pathname);
  await expect(page.getByRole('button', { name: 'Traceability gate' })).toBeVisible();
}

test.describe('PR Review workspace — complete flow', () => {
  test('dashboard renders every panel from the server-computed overview', async ({ page }) => {
    await seedAuth(page);
    const calls = await mockWorkspaceApi(page);
    await openWorkspace(page);

    // KPI cards: values + deltas
    await expect(page.getByText('PRs reviewed')).toBeVisible();
    await expect(page.getByText('272', { exact: true })).toBeVisible();
    await expect(page.getByText('+12%')).toBeVisible();
    await expect(page.getByText('−0.8m')).toBeVisible();
    await expect(page.getByText('Open queue')).toBeVisible();

    // Needs attention rows + destinations
    await expect(page.getByText(/review sessions failed and need triage/)).toBeVisible();
    await expect(page.getByRole('link', { name: /Open runs/ })).toHaveAttribute(
      'href',
      '/pulse/runs'
    );
    await expect(page.getByText(/blocked at the merge gate — no Jira issue linked/)).toBeVisible();

    // Traceability guardrail summary
    await expect(page.getByText('Traceability guardrail')).toBeVisible();
    await expect(page.getByText('75%')).toBeVisible();
    await expect(page.getByText('Open at gate')).toBeVisible();
    await expect(page.getByText('degraded', { exact: true })).toBeVisible();

    // Throughput side stats + substats
    await expect(page.getByText('Changes requested', { exact: true })).toBeVisible();
    await expect(page.getByText('$8.42')).toBeVisible();
    await expect(page.getByText('Inline comments')).toBeVisible();
    await expect(page.getByText('216', { exact: true })).toBeVisible();
    await expect(page.getByText('26K', { exact: true })).toBeVisible();

    // Severity, verdicts, models, repos
    await expect(page.getByText('61 total')).toBeVisible();
    await expect(page.getByText('verdicts', { exact: true })).toBeVisible();
    await expect(page.getByText('141', { exact: true })).toBeVisible();
    await expect(page.getByText('gpt-5-4')).toBeVisible();
    await expect(page.getByText('$284.10')).toBeVisible();
    await expect(page.getByText('MayaTechnologies/aziron-ui')).toBeVisible();

    // Live stream rail
    const stream = page.getByLabel('Live review stream');
    await expect(stream.getByText('project-pulse')).toBeVisible();
    await expect(stream.getByRole('link', { name: 'View all reviews' })).toHaveAttribute(
      'href',
      '/pulse/runs'
    );
    expect(calls.overview[0]).toBe('7d');
  });

  test('range toggle re-queries the API and persists across reload', async ({ page }) => {
    // reload recompiles lazy chunks on the dev server; parallel workers make
    // that slow enough to blow the default budget
    test.setTimeout(60000);
    await seedAuth(page);
    const calls = await mockWorkspaceApi(page);
    await openWorkspace(page);

    await page.getByRole('button', { name: '24h', exact: true }).click();
    await expect(page.getByRole('button', { name: '24h', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect.poll(() => calls.overview.includes('24h')).toBe(true);

    await page.reload();
    await expect(page.getByRole('button', { name: 'Traceability gate' })).toBeVisible();
    await expect(page.getByRole('button', { name: '24h', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect
      .poll(() => calls.overview.filter((r) => r === '24h').length, { timeout: 15000 })
      .toBeGreaterThan(1);
  });

  test('live stream rows deep-link to the review session', async ({ page }) => {
    await seedAuth(page);
    await mockWorkspaceApi(page);
    await openWorkspace(page);

    await page
      .getByLabel('Live review stream')
      .getByRole('link', { name: /Full page scroll position restored/ })
      .click();
    await expect(page).toHaveURL(/\/pulse\/sessions\/sess-1$/);
  });

  test('dashboard cross-links open the guardrail console and the journey', async ({ page }) => {
    await seedAuth(page);
    await mockWorkspaceApi(page);
    await openWorkspace(page);

    await page.getByRole('button', { name: /Open guardrail/ }).click();
    await expect(page.getByText('Merge gate — open pull requests')).toBeVisible();
    await expect(page).toHaveURL(/view=trace/);

    await page.getByRole('button', { name: 'Dashboard', exact: true }).click();
    await page.getByRole('button', { name: /Shift-left linkage/ }).click();
    await expect(page.getByText('Branch created')).toBeVisible();
    await expect(page).toHaveURL(/view=shift/);
  });

  test('gate console filters PRs by linked/blocked stat cards', async ({ page }) => {
    await seedAuth(page);
    await mockWorkspaceApi(page);
    await openWorkspace(page, '/pulse/pr-review?view=trace');

    await expect(page.getByTestId('gate-row-792')).toBeVisible();
    await expect(page.getByTestId('gate-row-874')).toBeVisible();

    await page.getByRole('button', { name: /Blocked by gate/ }).click();
    await expect(page.getByTestId('gate-row-792')).toHaveCount(0);
    await expect(page.getByTestId('gate-row-874')).toBeVisible();
    await expect(page.getByTestId('gate-row-915')).toBeVisible();

    await page
      .getByRole('button', { name: /Linked/ })
      .first()
      .click();
    await expect(page.getByTestId('gate-row-874')).toHaveCount(0);
    await expect(page.getByTestId('gate-row-792')).toBeVisible();

    // clicking the active filter again clears it
    await page
      .getByRole('button', { name: /Linked/ })
      .first()
      .click();
    await expect(page.getByTestId('gate-row-874')).toBeVisible();
  });

  test('linking a blocked PR via a backlog suggestion updates the whole console', async ({
    page,
  }) => {
    await seedAuth(page);
    const calls = await mockWorkspaceApi(page);
    await openWorkspace(page, '/pulse/pr-review?view=trace');

    const row = page.getByTestId('gate-row-874');
    await expect(row.getByText('Merge blocked')).toBeVisible();
    await row.getByRole('button', { name: /Link a Jira issue/ }).click();
    await row.getByRole('button', { name: /UI-561/ }).click();

    // POST payload, then mutation → refetch → row + stats re-render
    await expect.poll(() => calls.linkPosts.length).toBe(1);
    expect(calls.linkPosts[0]).toMatchObject({
      repo_full_name: 'aziron-ui',
      pr_number: 874,
      issue_key: 'UI-561',
      method: 'suggestion',
    });
    await expect(row.getByText('Traceable end-to-end')).toBeVisible();
    // the issue key shows twice: the link badge + the traceability-chain node
    await expect(row.getByText('UI-561')).toHaveCount(2);
    await expect(page.getByText('aziron-ui #874 linked to UI-561')).toBeVisible(); // toast
    await expect(page.getByRole('button', { name: /Blocked by gate/ })).toContainText('1');
    await expect(page.getByText('75%')).toBeVisible(); // ring: 3 of 4 linked
  });

  test('manual key entry validates the Jira key format before posting', async ({ page }) => {
    await seedAuth(page);
    const calls = await mockWorkspaceApi(page);
    await openWorkspace(page, '/pulse/pr-review?view=trace');

    const row = page.getByTestId('gate-row-915');
    await row.getByRole('button', { name: /Link a Jira issue/ }).click();
    const input = row.getByLabel('Jira issue key');

    await input.fill('not a key');
    await row.getByRole('button', { name: 'Link', exact: true }).click();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(calls.linkPosts).toHaveLength(0);

    await input.fill('pc-908');
    await row.getByRole('button', { name: 'Link', exact: true }).click();
    await expect.poll(() => calls.linkPosts.length).toBe(1);
    expect(calls.linkPosts[0]).toMatchObject({ issue_key: 'PC-908', method: 'manual' });
    await expect(row.getByText('Traceable end-to-end')).toBeVisible();
  });

  test('enforcement mode round-trips and relabels the console', async ({ page }) => {
    await seedAuth(page);
    const calls = await mockWorkspaceApi(page);
    await openWorkspace(page, '/pulse/pr-review?view=trace');

    await expect(page.getByText(/Merges are blocked at the DevOps gate/)).toBeVisible();
    await expect(page.getByTestId('gate-row-874').getByText('Merge blocked')).toBeVisible();

    await page.getByRole('button', { name: 'Advisory' }).click();
    await expect.poll(() => calls.modePuts).toEqual(['advisory']);
    await expect(page.getByText(/Unlinked PRs may merge but are flagged/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Flagged \(advisory\)/ })).toBeVisible();
    await expect(
      page.getByTestId('gate-row-874').getByText(/missing from Jellyfish flow/)
    ).toBeVisible();

    await page.getByRole('button', { name: 'Off', exact: true }).click();
    await expect.poll(() => calls.modePuts).toEqual(['advisory', 'off']);
    await expect(page.getByRole('button', { name: /Unlinked \(allowed\)/ })).toBeVisible();
    await expect(page.getByText('at risk')).toBeVisible();
  });

  test('shift-left journey walks all five stages interactively', async ({ page }) => {
    await seedAuth(page);
    await mockWorkspaceApi(page);
    await openWorkspace(page, '/pulse/pr-review?view=shift');

    // stages present
    for (const heading of [
      'Branch created',
      'First commit',
      'While you code',
      'The required check appears',
      'The enforcement point',
    ]) {
      await expect(page.getByText(heading, { exact: true })).toBeVisible();
    }

    // IDE nudge: suggestion popover links the branch (exact name — the PR-open
    // stage renders a similar suggestion button suffixed with "92% match")
    await page.getByRole('button', { name: /No Jira issue — link/ }).click();
    await page
      .getByRole('button', { name: 'UI-561 Retry banner shows on transient errors', exact: true })
      .click();
    await expect(page.getByText('suggested from backlog')).toHaveCount(0);

    // PR-open required check: failing → pick suggestion → passing + merge enabled
    const mergeBtn = page.getByRole('button', { name: 'Merge pull request' });
    await expect(mergeBtn).toBeDisabled();
    await expect(page.getByText('Failing', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /UI-561.*Retry banner shows/ }).click();
    await expect(page.getByText('Passing')).toBeVisible();
    await expect(page.getByText('All required checks passed.')).toBeVisible();
    await expect(mergeBtn).toBeEnabled();

    // final CTA lands on the gate console
    await page.getByRole('button', { name: /Open the Traceability Guardrail console/ }).click();
    await expect(page.getByText('Merge gate — open pull requests')).toBeVisible();
  });

  test('header search opens the command palette and refresh re-queries', async ({ page }) => {
    await seedAuth(page);
    const calls = await mockWorkspaceApi(page);
    await openWorkspace(page);

    await page.getByRole('button', { name: 'Search reviews, repos, findings' }).click();
    await expect(page.getByPlaceholder('Search repos, PRs, issues, sessions…')).toBeVisible();
    await page.keyboard.press('Escape');

    const before = calls.overview.length;
    await page.getByRole('button', { name: 'Refresh data' }).click();
    await expect.poll(() => calls.overview.length).toBeGreaterThan(before);
  });

  test('degrades gracefully when the overview API fails', async ({ page }) => {
    // The error toast itself is ephemeral (sonner auto-dismisses) and its
    // firing is covered deterministically by the vitest page suite; here we
    // assert the durable contract — the client stops retrying and the
    // dashboard renders the resilient zero state instead of crashing.
    test.setTimeout(60000);
    await seedAuth(page);
    const calls = await mockWorkspaceApi(page, { overviewStatus: 500 });
    await openWorkspace(page);

    // react-query retries a bounded number of times, then settles.
    await expect.poll(() => calls.overview.length, { timeout: 20000 }).toBeGreaterThanOrEqual(2);
    const settled = calls.overview.length;
    await page.waitForTimeout(3000);
    expect(calls.overview.length - settled).toBeLessThanOrEqual(1);

    // Errored query → zero-state dashboard, not a blank page.
    await expect(page.getByText('PRs reviewed')).toBeVisible();
    await expect(page.getByText(/All clear/)).toBeVisible();
    await expect(
      page.getByLabel('Live review stream').getByText(/No review sessions in this range yet/)
    ).toBeVisible();
  });
});

test.describe('PR Review workspace — mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('dashboard and tabs stay usable on a phone viewport', async ({ page }) => {
    await seedAuth(page);
    await mockWorkspaceApi(page);
    await openWorkspace(page);

    await expect(page.getByText('PRs reviewed')).toBeVisible();
    await expect(page.getByText('272', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Traceability gate' }).click();
    await expect(page.getByText('Merge gate — open pull requests')).toBeVisible();
  });
});
