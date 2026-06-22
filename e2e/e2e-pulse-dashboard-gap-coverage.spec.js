// @ts-check
import { test, expect } from './fixtures/index.js';

const now = '2026-06-18T12:00:00.000Z';
const earlier = '2026-06-18T10:00:00.000Z';

const sessions = {
  'pr-session': {
    id: 'pr-session',
    title: 'Coverage PR review',
    session_type: 'pr_review',
    status: 'completed',
    repo_full_name: 'org/repo-a',
    pr_url: 'https://github.com/org/repo-a/pull/42',
    pr_number: 42,
    created_at: earlier,
    completed_at: now,
    metadata: {
      llm_usage: {
        input_tokens: 12500,
        output_tokens: 1800,
        cost_usd: 0.042,
        model: 'gpt-coverage',
        provider: 'openai',
        requests: 3,
        cache_read_tokens: 500,
        cache_write_tokens: 250,
      },
    },
  },
  'rca-session': {
    id: 'rca-session',
    title: 'Coverage RCA session',
    session_type: 'rca',
    status: 'completed',
    repo_full_name: 'org/repo-b',
    repo_url: 'https://github.com/org/repo-b',
    created_at: earlier,
    completed_at: now,
    metadata: {
      incident_url: 'https://github.com/org/repo-b/issues/77',
      llm_usage: {
        input_tokens: 22000,
        output_tokens: 2600,
        cost_usd: 0.11,
        model: 'gpt-coverage',
        provider: 'openai',
        requests: 4,
      },
    },
  },
  'fix-session': {
    id: 'fix-session',
    title: 'Coverage fix session',
    session_type: 'fix',
    status: 'running',
    repo_full_name: 'org/repo-a',
    branch_name: 'ai/coverage-fix',
    pr_url: 'https://github.com/org/repo-a/pull/88',
    created_at: earlier,
    metadata: {
      runner_pod: 'runner-coverage-1',
      model: 'gpt-coverage',
      ide: { runner_pod: 'runner-coverage-1', port: 8765 },
    },
  },
  'agent-session': {
    id: 'agent-session',
    title: 'Coverage agent run',
    session_type: 'fix',
    status: 'running',
    repo_full_name: 'org/repo-a',
    branch_name: 'ai/agent-coverage',
    created_at: earlier,
  },
  'agent-failed': {
    id: 'agent-failed',
    title: 'Failed agent run',
    session_type: 'fix',
    status: 'failed',
    repo_full_name: 'org/repo-a',
    created_at: earlier,
  },
};

const stageSessions = {
  'stage-architect': { id: 'stage-architect', title: 'Architect stage', session_type: 'fix', status: 'completed' },
  'stage-rca': { id: 'stage-rca', title: 'RCA stage', session_type: 'rca', status: 'completed' },
  'stage-coder': { id: 'stage-coder', title: 'Coder stage', session_type: 'fix', status: 'running' },
  'stage-qa': { id: 'stage-qa', title: 'QA stage', session_type: 'fix', status: 'queued' },
  'stage-reviewer': { id: 'stage-reviewer', title: 'Reviewer stage', session_type: 'pr_review', status: 'queued' },
};

const inboxItems = [
  {
    id: 'item-pr',
    item_type: 'pull_request',
    title: 'Review coverage PR',
    status: 'new',
    severity: 'major',
    repo_full_name: 'org/repo-a',
    git_connection_id: 'conn-a',
    html_url: 'https://github.com/org/repo-a/pull/42',
    repo_url: 'https://github.com/org/repo-a',
    author: 'octo',
    body: 'PR body',
    created_at: earlier,
  },
  {
    id: 'item-issue',
    item_type: 'issue',
    title: 'Investigate coverage incident',
    status: 'queued',
    severity: 'critical',
    repo_full_name: 'org/repo-b',
    git_connection_id: 'conn-b',
    html_url: 'https://github.com/org/repo-b/issues/77',
    repo_url: 'https://github.com/org/repo-b',
    assignee: 'dev',
    body: 'Issue body',
    created_at: now,
  },
];

const dashboardSessions = [
  sessions['pr-session'],
  sessions['rca-session'],
  sessions['fix-session'],
  {
    id: 'failed-session',
    title: 'Failed review',
    session_type: 'pr_review',
    status: 'failed',
    error_message: 'coverage failure',
    created_at: '2026-06-18T09:00:00.000Z',
  },
  {
    id: 'flow-stage-hidden',
    title: 'Hidden flow stage',
    session_type: 'fix',
    status: 'completed',
    flow_run_id: 'flow-run-1',
    created_at: '2026-06-18T08:00:00.000Z',
  },
];

const flowRun = {
  id: 'flow-run-1',
  flow_definition_id: 'flow-def',
  title: 'Coverage flow run',
  status: 'running',
  current_node_id: 'coder',
  branch_name: 'ai/flow-coverage',
  repo_full_name: 'org/repo-a',
  trigger_url: 'https://github.com/org/repo-a/issues/77',
  pr_url: 'https://github.com/org/repo-a/pull/101',
  cycle_count: 2,
  created_at: earlier,
  summary: 'Coverage flow found the issue. It prepared a fix and is validating it.',
};

const flowStages = [
  { id: 'stage-run-1', node_id: 'architect', mode: 'architect', session_id: 'stage-architect', status: 'completed', started_at: earlier, completed_at: '2026-06-18T10:10:00.000Z' },
  { id: 'stage-run-2', node_id: 'rca', mode: 'rca', session_id: 'stage-rca', status: 'completed', started_at: '2026-06-18T10:10:00.000Z', completed_at: '2026-06-18T10:30:00.000Z' },
  { id: 'stage-run-3', node_id: 'coder', mode: 'coder', session_id: 'stage-coder', status: 'running', started_at: '2026-06-18T10:30:00.000Z' },
  { id: 'stage-run-4', node_id: 'qa', mode: 'qa', session_id: 'stage-qa', status: 'queued' },
  { id: 'stage-run-5', node_id: 'reviewer', mode: 'reviewer', session_id: 'stage-reviewer', status: 'queued' },
];

const flowMemory = [
  '## Architect',
  'Plan the smallest deterministic fix.',
  '## RCA',
  'Root cause in src/pages/Pulse/PulseDashboard.jsx:383 and src/components/pulse/PulseRepoManager.jsx.',
  'Verdict: ROOT_CAUSE_FOUND',
  '## Coder',
  'Edited src/pages/Pulse/PulseDashboard.jsx and src/components/pulse/PulseRepoManager.jsx.',
  '## QA',
  'Verdict: PASS',
  'npm run test:e2e passed.',
  '## Reviewer',
  'Verdict: APPROVE',
  'Opened PR for the coverage fix.',
].join('\n');

function eventsFor(id) {
  const base = [
    {
      id: `${id}-created`,
      event_type: 'session.created',
      title: 'Session created',
      status: 'success',
      occurred_at: earlier,
      metadata: { details: ['repo: org/repo-a'] },
    },
    {
      id: `${id}-read`,
      event_type: 'agent.tool',
      title: 'Read files',
      message: JSON.stringify({ tool: 'read_file', path: 'src/pages/Pulse/PulseDashboard.jsx' }),
      occurred_at: '2026-06-18T10:01:00.000Z',
    },
    {
      id: `${id}-edit`,
      event_type: 'agent.tool',
      title: 'Edited file',
      message: JSON.stringify({
        tool: 'apply_diff',
        path: 'src/components/pulse/PulseRepoManager.jsx',
        diff: '<<<<<<< SEARCH\nold\n=======\nnew\n>>>>>>> REPLACE',
      }),
      occurred_at: '2026-06-18T10:02:00.000Z',
    },
    {
      id: `${id}-cmd`,
      event_type: 'agent.tool',
      title: 'Ran tests',
      message: JSON.stringify({ tool: 'execute_command', command: 'npm run test:e2e' }),
      occurred_at: '2026-06-18T10:03:00.000Z',
    },
    {
      id: `${id}-usage`,
      event_type: 'agent.message',
      title: 'Usage',
      message: JSON.stringify({ tokensIn: 8000, tokensOut: 900, cost: 0.03 }),
      occurred_at: '2026-06-18T10:04:00.000Z',
    },
  ];

  if (id === 'agent-session') {
    return [
      { id: 'agent-1', event_type: 'agent.message', message: 'Hello from the agent', occurred_at: earlier },
      { id: 'agent-2', event_type: 'agent.completed', message: '+ added line\n- removed line', occurred_at: now },
      { id: 'agent-3', event_type: 'agent.tool_call', title: 'Ran a tool', message: 'tool output here' },
      { id: 'agent-4', event_type: 'lifecycle.note', title: 'A system note', message: 'system detail' },
      { id: 'agent-5', event_type: 'misc', status: 'error', title: 'Something broke', message: 'detail' },
      { id: 'agent-6', event_type: 'fix.pr.opened', message: 'Opened PR #88' },
    ];
  }
  if (id === 'fix-session') {
    return [
      ...base,
      { id: 'fix-down', event_type: 'runner.down', title: 'runner went down', message: 'timeout', occurred_at: now },
    ];
  }
  return base;
}

function sessionFor(id) {
  return sessions[id] || stageSessions[id] || {
    id,
    title: `Coverage ${id}`,
    session_type: 'fix',
    status: 'completed',
    created_at: earlier,
  };
}

function prReviewOutput() {
  return {
    verdict: 'request_changes',
    review_status: 'posted',
    posted_at: now,
    summary: 'Request changes because the coverage gap needs an assertion.',
    findings: {
      comment_mapping: {
        inline_comments_count: 2,
        suggested_changes_count: 1,
        fix_session_candidates: 1,
        skipped_count: 1,
      },
      comments: [
        {
          finding_id: 'finding-major',
          severity: 'major',
          path: 'src/pages/Pulse/PulseDashboard.jsx',
          line: 383,
          body: 'Dashboard flow rows need deterministic browser coverage.',
          confidence: 'high',
          fix_mode: 'fix_session',
          fix_prompt: 'Patch the dashboard coverage path.',
        },
        {
          finding_id: 'finding-minor',
          severity: 'minor',
          path: 'src/components/pulse/PulseRepoManager.jsx',
          line: 43,
          body: 'Branch dropdown needs an exercised search path.',
          fix_mode: 'suggestion',
          suggested_change: '- old\n+ new',
          suggestion_status: 'downgraded',
          suggestion_skip_reason: 'multi-line suggestion was unsafe',
        },
      ],
    },
  };
}

function rcaOutput() {
  return {
    root_cause: 'Coverage missed the alternate dashboard and repo-manager UI paths.',
    impact_summary: 'All-files E2E coverage stays below the gate.',
    recommended_fix: 'Render deterministic Pulse scenarios with mocked APIs.',
    approval_status: 'approved',
    confidence: 'high',
    contributing_factors: ['Dashboard drilldowns were not opened.', 'Repo branch selector was not searched.'],
    evidence_refs: {
      incident_url: 'https://github.com/org/repo-b/issues/77',
      context_files: ['src/pages/Pulse/PulseDashboard.jsx', 'src/components/pulse/PulseRepoManager.jsx'],
    },
  };
}

function fixOutput(id = 'fix-session') {
  return {
    branch_name: id === 'stage-coder' ? 'ai/flow-coverage' : 'ai/coverage-fix',
    tests_status: 'passed',
    approval_status: 'approved',
    metadata: {
      workspace: {
        pulse_id: id === 'fix-session' ? 'pulse-workspace-1' : '',
        branch_name: 'ai/coverage-fix',
        runtime: 'vscode.dev+fusionx',
        llm_model: 'gpt-coverage',
        llm_provider: 'openai',
      },
    },
  };
}

function responseFor(url, method) {
  const parsed = new URL(url);
  const path = parsed.pathname;

  if (method === 'OPTIONS') return {};
  if (path.includes('/events/stream') || path.includes('/index/stream')) return {};

  if (path === '/api/v1/app-connections') {
    return {
      connections: [
        { id: 'app-gh-1', provider: 'github', status: 'active', account_email: 'dev@example.com', metadata: { login: 'dev' } },
      ],
    };
  }
  if (path === '/api/v1/pulse/app-connections/github/repositories') {
    return {
      repositories: [
        { app_connection_id: 'app-gh-1', full_name: 'org/repo-a', clone_url: 'https://github.com/org/repo-a.git', default_branch: 'main', private: true, account_email: 'dev@example.com' },
        { app_connection_id: 'app-gh-1', full_name: 'org/repo-c', clone_url: 'https://github.com/org/repo-c.git', default_branch: 'main', private: false, language: 'TypeScript', account_email: 'dev@example.com', html_url: 'https://github.com/org/repo-c' },
      ],
    };
  }

  if (path === '/api/v1/pulse/dashboard') {
    return {
      inbox_open: 2,
      pr_reviews: 5,
      active_sessions: 1,
      rcas_completed: 3,
      completed_sessions: 7,
      failed_sessions: 1,
      fix_sessions: 4,
      repositories: 3,
      indexed_repos: 1,
      indexed_symbols: 250,
      repo_links: 2,
    };
  }
  if (path === '/api/v1/pulse/inbox') return { items: inboxItems };
  if (path === '/api/v1/pulse/autonomy') {
    if (method === 'PUT') return { auto_mode_enabled: false, review_enabled: true, rca_enabled: false, fix_enabled: true };
    return { auto_mode_enabled: true, review_enabled: true, rca_enabled: true, fix_enabled: false };
  }
  if (path === '/api/v1/pulse/sessions/cancel-all') return { stopped: 2 };
  if (path === '/api/v1/pulse/sessions/pr-review') return { id: 'new-pr-session' };
  if (path === '/api/v1/pulse/sessions/rca') return { id: 'new-rca-session' };
  if (path === '/api/v1/pulse/sessions/fix') {
    return { id: 'new-fix-session', flow_run_id: 'new-flow-run', flow_definition_id: 'flow-def' };
  }
  if (path === '/api/v1/pulse/sessions') {
    return { sessions: dashboardSessions };
  }

  const sessionMatch = path.match(/^\/api\/v1\/pulse\/sessions\/([^/]+)(?:\/(.+))?$/);
  if (sessionMatch) {
    const id = decodeURIComponent(sessionMatch[1]);
    const subpath = sessionMatch[2] || '';
    if (subpath === 'events') return { events: eventsFor(id) };
    if (subpath === 'pr-review') return prReviewOutput();
    if (subpath === 'rca') return rcaOutput();
    if (subpath === 'fix') return fixOutput(id);
    if (subpath === 'context') {
      return {
        bundles: [
          {
            id: `${id}-context`,
            bundle_type: 'code',
            token_estimate: 4200,
            file_paths: ['src/pages/Pulse/PulseDashboard.jsx', 'src/pages/Pulse/PulseSessionDetail.jsx'],
            dependencies: { imports: ['PulseRepoManager'] },
          },
        ],
      };
    }
    if (subpath === 'evidence') {
      return {
        evidence: [
          { id: `${id}-evidence`, title: 'Playwright trace', evidence_type: 'test', source: 'e2e', confidence: 'high', summary: 'Focused spec exercised the branch.' },
        ],
      };
    }
    if (subpath === 'changes') {
      return {
        files: [
          { path: 'src/pages/Pulse/PulseDashboard.jsx', additions: 12, deletions: 3 },
          { path: 'src/components/pulse/PulseRepoManager.jsx', additions: 9, deletions: 1 },
        ],
      };
    }
    if (subpath === 'branches') return { branches: ['main', 'release/2026'] };
    if (subpath === 'cancel') return { ok: true };
    if (subpath === 'retrigger') return { id: `${id}-rerun` };
    if (subpath === 'steer') return { ok: true };
    if (/^findings\/[^/]+\/fix$/.test(subpath)) return { id: 'finding-fix-session' };
    return sessionFor(id);
  }

  if (path === '/api/v1/pulse/git-connections') {
    return {
      connections: [
        { id: 'conn-a', repo_full_name: 'org/repo-a', default_branch: 'main', review_enabled: true, fix_enabled: false },
        { id: 'conn-b', repo_full_name: 'org/repo-b', default_branch: 'trunk', review_enabled: false, fix_enabled: true },
      ],
    };
  }
  const gitMatch = path.match(/^\/api\/v1\/pulse\/git-connections\/([^/]+)(?:\/(.+))?$/);
  if (gitMatch) {
    const subpath = gitMatch[2] || '';
    if (subpath === 'branches') return { branches: ['main', 'release/2026', 'coverage-branch'] };
    if (subpath === 'backfill-inbox') return { inserted: 2, updated: 1, pull_requests: 1, issues: 1 };
    return { ok: true };
  }
  if (path === '/api/v1/pulse/git-connections/from-app-connection') return { id: 'conn-new', repo_full_name: 'org/repo-c' };

  if (path === '/api/v1/pulse/repo-intelligence') {
    return {
      repositories: [
        { repo_full_name: 'org/repo-a', status: 'ready', file_count: 100, symbol_count: 250, edge_count: 400, link_count: 8, package_dependency_count: 4 },
        { repo_full_name: 'org/repo-b', status: 'indexing', file_count: 25, symbol_count: 80, edge_count: 90, link_count: 1, package_dependency_count: 2 },
      ],
    };
  }
  if (path === '/api/v1/pulse/repo-intelligence/suggestions') {
    return {
      suggestions: [
        { id: 'suggestion-1', source_repo_full_name: 'org/repo-a', target_repo_full_name: 'org/repo-b', manifest_path: 'package.json', confidence: 0.92 },
      ],
    };
  }
  if (path === '/api/v1/pulse/repo-intelligence/dependencies') {
    return {
      dependencies: [
        { repo_snapshot_id: 'snap-1', manifest_path: 'package.json', ecosystem: 'npm', package_name: '@playwright/test', scope: 'dev', version_spec: '^1.56.0' },
      ],
    };
  }
  if (/\/api\/v1\/pulse\/repo-intelligence\/suggestions\/[^/]+\/(approve|reject)$/.test(path)) return { ok: true };
  if (/\/api\/v1\/pulse\/repo-intelligence\/[^/]+\/index$/.test(path)) return { ok: true };

  if (path === '/api/v1/pulse/flow-runs') return { runs: [flowRun, { ...flowRun, id: 'flow-run-failed', status: 'failed', error_message: 'flow failed', pr_url: '', trigger_url: '', created_at: '2026-06-18T08:00:00.000Z' }] };
  const flowRunMatch = path.match(/^\/api\/v1\/pulse\/flow-runs\/([^/]+)(?:\/(.+))?$/);
  if (flowRunMatch) {
    if (flowRunMatch[2] === 'cancel') return { ok: true };
    return { run: flowRun, stages: flowStages, memory: flowMemory };
  }
  const flowMatch = path.match(/^\/api\/v1\/pulse\/flows\/([^/]+)$/);
  if (flowMatch) {
    return {
      id: flowMatch[1],
      name: 'Coverage Auto Fix',
      graph: {
        nodes: [
          { id: 'architect', mode: 'architect' },
          { id: 'rca', mode: 'rca' },
          { id: 'coder', mode: 'coder' },
          { id: 'qa', mode: 'qa' },
          { id: 'reviewer', mode: 'reviewer' },
        ],
      },
    };
  }

  return { ok: true, data: [], items: [], results: [] };
}

async function installPulseRoutes(page) {
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const url = request.url();
    const method = request.method();

    if (method === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.includes('/events/stream') || url.includes('/index/stream')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        headers: { 'access-control-allow-origin': '*' },
        body: 'event: timeline\ndata: {"events":[]}\n\n',
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(responseFor(url, method)),
    });
  });
}

test.describe('Pulse dashboard gap coverage exerciser', () => {
  test('renders and interacts with Pulse gap targets', async ({ page }) => {
    test.setTimeout(240000);
    await installPulseRoutes(page);
    let lastNavigationError;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        await page.goto('/src/lib/getErrorMessage.js', { waitUntil: 'domcontentloaded' });
        lastNavigationError = null;
        break;
      } catch (error) {
        lastNavigationError = error;
        await page.waitForTimeout(500);
      }
    }
    if (lastNavigationError) {
      throw lastNavigationError;
    }
    await page.evaluate(async () => {
      const RefreshRuntime = await import('/@react-refresh');
      RefreshRuntime.injectIntoGlobalHook(window);
      window.$RefreshReg$ = () => {};
      window.$RefreshSig$ = () => (type) => type;
    });

    const summary = await page.evaluate(async () => {
      const { exercisePulseDashboardGapCoverage } = await import(
        '/e2e/fixtures/pulse-dashboard-gap-coverage-exerciser.jsx'
      );
      return exercisePulseDashboardGapCoverage();
    });

    expect(summary.scenarios, JSON.stringify(summary, null, 2)).toBeGreaterThanOrEqual(8);
    expect(summary.rendered, JSON.stringify(summary, null, 2)).toBeGreaterThanOrEqual(8);
    expect(summary.actions, JSON.stringify(summary, null, 2)).toBeGreaterThanOrEqual(18);
    expect(summary.errors, JSON.stringify(summary, null, 2)).toHaveLength(0);
  });
});
