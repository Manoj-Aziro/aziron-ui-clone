// @ts-check
/* global URL, window */
import { Buffer } from 'node:buffer';
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const now = '2026-06-18T09:00:00.000Z';

const groups = [
  'admin',
  'az_pulse_admin',
  'az_pulse_user',
  'az_ta_admin',
  'az_ta_recruiter',
  'aziron_engineering',
  'ar_admin',
  'finance',
];

function fakeJwt() {
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    exp,
    user_id: 'coverage-user',
    groups,
  })}.e2e`;
}

const candidate = {
  id: 'cand-1',
  name: 'Priya Coverage',
  email: 'priya.coverage@example.com',
  phone: '+91 90000 00000',
  skills: ['React', 'Node', 'Testing'],
  external_source: 'mynexthire',
  resume_url: 'mnh://resume/cand-1',
  cv_file_name: 'Priya-Coverage.pdf',
  created_at: now,
};

const requisition = {
  id: 'req-1',
  title: 'Senior Frontend Engineer',
  department: 'Engineering',
  location: 'Remote',
  status: 'open',
  external_source: 'mynexthire',
  external_id: 'MNH-REQ-1',
  description: 'Build reliable product UI with measurable quality gates.',
  created_at: now,
};

const application = {
  id: 'app-1',
  candidate_id: candidate.id,
  requisition_id: requisition.id,
  status: 'screening',
  stage: 'scorecard_ready',
  precheck_score: 86,
  precheck_summary: {
    strengths: ['React depth', 'Testing discipline'],
    gaps: ['Needs more system design evidence'],
    unclear_claims: ['Performance ownership'],
  },
};

const sessions = [
  {
    id: 'session-1',
    application_id: application.id,
    interview_type: 'technical',
    status: 'scheduled',
    consent_status: 'pending',
    transcript_status: 'missing',
    scheduled_at: '2026-06-18T10:00:00.000Z',
    duration_minutes: 60,
    timezone: 'Asia/Kolkata',
    teams_join_url: 'https://teams.example/coverage',
    join_url: 'https://teams.example/coverage',
    interview_room_status: 'none',
    created_at: now,
  },
  {
    id: 'session-live',
    application_id: application.id,
    interview_type: 'system_design',
    status: 'in_progress',
    consent_status: 'granted',
    transcript_status: 'available',
    scheduled_at: '2026-06-18T11:00:00.000Z',
    duration_minutes: 75,
    timezone: 'Asia/Kolkata',
    teams_join_url: 'https://teams.example/live',
    interview_room_status: 'active',
    interview_room_link_active: true,
    interview_room_url: 'https://interview.example/room/session-live',
    interview_room_expires_at: '2026-06-19T11:00:00.000Z',
    created_at: now,
  },
  {
    id: 'session-done',
    application_id: application.id,
    interview_type: 'behavioral',
    status: 'completed',
    consent_status: 'granted',
    transcript_status: 'available',
    scheduled_at: '2026-06-17T11:00:00.000Z',
    completed_at: '2026-06-17T12:00:00.000Z',
    duration_minutes: 45,
    timezone: 'Asia/Kolkata',
    created_at: '2026-06-17T09:00:00.000Z',
  },
];

const evaluations = [
  {
    id: 'eval-1',
    session_id: 'session-live',
    application_id: application.id,
    overall_score: 82,
    recommendation: 'advance',
    status: 'draft',
  },
];

const plans = [
  {
    id: 'plan-1',
    application_id: application.id,
    title: 'Coverage technical plan',
    question_plan: [{ prompt: 'Explain deterministic UI coverage.' }],
    rubric: { testing: 'Strong examples required' },
    claim_coverage: [{ claim: 'React', evidence: 'Project work' }],
    status: 'draft',
  },
];

const pulseEvents = [
  {
    id: 'pulse-created',
    event_type: 'session.created',
    title: 'Session created',
    message: 'Pulse coverage session created.',
    status: 'success',
    occurred_at: now,
  },
  {
    id: 'pulse-plan',
    event_type: 'agent.thought',
    title: 'Agent reasoning',
    message: JSON.stringify({
      tool: 'update_todo_list',
      todos: [
        { content: 'Inspect [PulseSessionDetail](src/pages/Pulse/PulseSessionDetail.jsx:1)', status: 'completed' },
        { content: 'Exercise diff rendering', status: 'in_progress' },
        { content: 'Return summary', status: 'pending' },
      ],
    }),
    status: 'success',
    occurred_at: '2026-06-18T09:01:00.000Z',
  },
  {
    id: 'pulse-read',
    event_type: 'agent.thought',
    title: 'Read files',
    message: JSON.stringify({
      tool: 'read_file',
      batchFiles: [
        { path: 'src/lib/pulseTimeline.js' },
        { path: 'src/components/pulse/PulseChangesDiff.jsx' },
      ],
    }),
    status: 'success',
    occurred_at: '2026-06-18T09:02:00.000Z',
  },
  {
    id: 'pulse-edit',
    event_type: 'agent.thought',
    title: 'Applied diff',
    message: JSON.stringify({
      tool: 'apply_diff',
      path: 'src/pages/Pulse/PulseDashboard.jsx',
      diff: '@@ -1 +1 @@\n-old\n+new',
    }),
    status: 'success',
    occurred_at: '2026-06-18T09:03:00.000Z',
  },
  {
    id: 'pulse-warning',
    event_type: 'runner.timeout',
    title: 'Runner timeout warning',
    message: 'Runner went down and was requeued.',
    status: 'warning',
    metadata: { details: ['Runner: coverage-runner', 'Retry: 1'] },
    occurred_at: '2026-06-18T09:04:00.000Z',
  },
];

const json = (route, body, status = 200, headers = {}) =>
  route.fulfill({
    status,
    headers,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });

const paged = (rows, extra = {}) => ({
  data: rows,
  items: rows,
  results: rows,
  total: rows.length,
  page: 1,
  limit: 25,
  totalPages: 1,
  pagination: { page: 1, limit: 25, total: rows.length, totalPages: 1 },
  ...extra,
});

function pulseSession(id) {
  const common = {
    id,
    title: `Coverage ${id}`,
    repo_full_name: 'MsysTechnologiesllc/aziron-ui',
    branch_name: 'codex/e2e-pulse-interview-deep-coverage',
    pr_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/999',
    created_at: now,
    metadata: {
      model: 'gpt-5-codex',
      workspace: {
        pulse_id: 'workspace-1',
        branch_name: 'codex/e2e-pulse-interview-deep-coverage',
        model: 'gpt-5-codex',
      },
      ide: { runner_pod: 'coverage-runner', port: 8080 },
    },
  };
  if (id.includes('fix')) {
    return { ...common, session_type: 'fix', status: 'running', flow_run_id: 'run-coverage' };
  }
  if (id.includes('pr')) {
    return { ...common, session_type: 'pr_review', status: 'completed' };
  }
  return { ...common, session_type: 'rca', status: id.includes('missing') ? 'failed' : 'completed' };
}

function responseBodyFor(url, method = 'GET') {
  const lower = url.toLowerCase();
  const path = new URL(url).pathname.toLowerCase();

  if (lower.includes('/events/stream') || lower.includes('/index/stream')) {
    return {
      stream: true,
      body:
        `event: timeline\ndata: ${JSON.stringify({ events: pulseEvents })}\n\n` +
        `event: index_log\ndata: ${JSON.stringify({
          id: 'index-log-1',
          step: 'complete',
          status: 'success',
          message: 'Indexed for coverage',
          occurred_at: now,
        })}\n\ndata: [DONE]\n\n`,
    };
  }

  if (lower.includes('/candidate_cv') || lower.includes('/cv-download')) {
    return {
      blob: true,
      contentType: 'application/pdf',
      headers: { 'x-aziron-file-name': encodeURIComponent('Priya-Coverage.pdf') },
      body: '%PDF-1.4 coverage',
    };
  }

  if (path === '/api/v1/search/discovery/models' || lower.includes('/discovery/models')) {
    return { data: { data: [{ provider: 'OpenAI', models: ['gpt-5-codex'] }] } };
  }
  if (lower.includes('/discovery/tools')) {
    return { data: { data: [{ id: 'web_search', name: 'Web Search', category: 'research' }] } };
  }
  if (lower.includes('/vectordb') || lower.includes('/vector')) {
    return { data: { data: [{ id: 'kb-1', name: 'Coverage KB', collections: ['engineering'] }] } };
  }
  if (lower.includes('/vault')) {
    return { data: [{ key: 'COVERAGE_CONTEXT', value: 'Pulse interview coverage' }] };
  }

  if (path === '/api/v1/app-connections') {
    return {
      connections: [
        {
          id: 'app-github-1',
          provider: 'github',
          status: 'active',
          account_email: 'coverage@example.com',
          provider_user_id: 'coverage-user',
          metadata: { login: 'coverage-user' },
        },
      ],
    };
  }

  if (lower.includes('/pulse/app-connections/github/repositories')) {
    return {
      repositories: [
        {
          app_connection_id: 'app-github-1',
          full_name: 'MsysTechnologiesllc/aziron-ui',
          clone_url: 'https://github.com/MsysTechnologiesllc/aziron-ui.git',
          html_url: 'https://github.com/MsysTechnologiesllc/aziron-ui',
          default_branch: 'develop',
          private: true,
          language: 'JavaScript',
          account_email: 'coverage@example.com',
        },
      ],
    };
  }

  if (path === '/api/v1/pulse/dashboard') {
    return {
      inbox_open: 3,
      pr_reviews: 4,
      active_sessions: 2,
      rcas_completed: 5,
      completed_sessions: 7,
      failed_sessions: 1,
      fix_sessions: 2,
      indexed_repos: 1,
      repositories: 2,
      repo_links: 1,
      indexed_symbols: 1200,
    };
  }
  if (path === '/api/v1/pulse/inbox') {
    return {
      items: [
        {
          id: 'inbox-pr',
          item_type: 'pull_request',
          title: 'Review coverage PR',
          status: 'new',
          severity: 'high',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          html_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/999',
          author_login: 'coverage-user',
          created_at: now,
        },
        {
          id: 'inbox-issue',
          item_type: 'issue',
          title: 'Investigate coverage gap',
          status: 'queued',
          severity: 'medium',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          html_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/issues/998',
          author_login: 'coverage-user',
          created_at: now,
        },
      ],
    };
  }
  if (path === '/api/v1/pulse/sessions') {
    return {
      sessions: [
        pulseSession('session-pr'),
        pulseSession('session-fix'),
        { ...pulseSession('session-rca'), title: 'Coverage RCA', status: 'failed', error_message: 'Synthetic failure' },
      ],
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+$/)) {
    return pulseSession(path.split('/').pop());
  }
  if (lower.includes('/pulse/sessions/') && lower.includes('/events')) {
    return { events: pulseEvents };
  }
  if (lower.includes('/pulse/sessions/') && lower.includes('/context')) {
    return { bundles: [{ id: 'ctx-1', bundle_type: 'rca', token_estimate: 1200 }] };
  }
  if (lower.includes('/pulse/sessions/') && lower.includes('/evidence')) {
    return { evidence: [{ id: 'ev-1', kind: 'command', summary: 'npm run e2e passed' }] };
  }
  if (lower.includes('/pulse/sessions/session-error/changes')) {
    return { status: 500, body: { error: 'Synthetic changes failure' } };
  }
  if (lower.includes('/pulse/sessions/session-empty/changes')) {
    return { files: [], diffs: [], base: 'develop', head: 'codex/empty' };
  }
  if (lower.includes('/pulse/sessions/') && lower.includes('/changes')) {
    return {
      base: 'develop',
      head: 'codex/e2e-pulse-interview-deep-coverage',
      files: [
        { path: 'src/lib/pulseTimeline.js', additions: 12, deletions: 3 },
        { path: 'src/pages/interview/Sessions.jsx', additions: 8, deletions: 2 },
      ],
      diffs: [
        {
          path: 'src/lib/pulseTimeline.js',
          unified: '@@ -1 +1 @@\n-old timeline\n+new timeline',
        },
        {
          path: 'src/pages/interview/Sessions.jsx',
          unified: '@@ -4 +4 @@\n- old session\n+ new session',
        },
      ],
    };
  }
  if (lower.includes('/pulse/sessions/') && lower.includes('/branches')) {
    return {
      branches: [
        { name: 'develop', sha: 'abcdef1', committed_at: now, is_default: true },
        { name: 'release/coverage', sha: 'fedcba1', committed_at: now },
      ],
    };
  }
  if (lower.includes('/pulse/sessions/') && lower.includes('/pr-review')) {
    return {
      summary: 'Review completed with actionable findings.',
      verdict: 'request_changes',
      review_status: 'posted',
      findings: {
        comment_mapping: {
          inline_comments_count: 1,
          suggested_changes_count: 1,
          fix_session_candidates: 1,
          skipped_count: 0,
        },
        comments: [
          {
            finding_id: 'finding-1',
            severity: 'medium',
            path: 'src/lib/pulseTimeline.js',
            line: 42,
            body: 'Exercise truncated tool payloads.',
            fix_mode: 'fix_session',
            fix_prompt: 'Add branch coverage for malformed payloads.',
          },
        ],
      },
    };
  }
  if (lower.includes('/pulse/sessions/') && lower.includes('/rca')) {
    return { root_cause: 'Synthetic deterministic RCA', confidence: 'high' };
  }
  if (lower.includes('/pulse/sessions/') && lower.includes('/fix')) {
    return {
      branch_name: 'codex/e2e-pulse-interview-deep-coverage',
      metadata: { workspace: { pulse_id: 'workspace-1', branch_name: 'codex/e2e' } },
    };
  }
  if (lower.includes('/pulse/sessions/') && method !== 'GET') {
    return { id: 'session-next', ok: true, pr_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/999' };
  }
  if (lower.includes('/pulse/flow-runs/run-coverage')) {
    return {
      run: {
        id: 'run-coverage',
        flow_definition_id: 'flow-coverage',
        status: 'running',
        current_node_id: 'coder',
        cycle_count: 1,
        repo_full_name: 'MsysTechnologiesllc/aziron-ui',
        trigger_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/issues/998',
        pr_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/999',
        created_at: now,
      },
    };
  }
  if (path === '/api/v1/pulse/flow-runs') {
    return {
      runs: [
        {
          id: 'run-coverage',
          flow_definition_id: 'flow-coverage',
          status: 'running',
          current_node_id: 'coder',
          cycle_count: 1,
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          trigger_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/issues/998',
          created_at: now,
        },
      ],
    };
  }
  if (path === '/api/v1/pulse/autonomy') {
    return {
      auto_mode_enabled: true,
      review_enabled: true,
      rca_enabled: true,
      fix_enabled: false,
    };
  }
  if (path === '/api/v1/pulse/git-connections') {
    return {
      connections: [
        {
          id: 'conn-1',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          repo_url: 'https://github.com/MsysTechnologiesllc/aziron-ui',
          default_branch: 'develop',
          review_enabled: true,
          fix_enabled: true,
          status: 'active',
        },
      ],
    };
  }
  if (lower.includes('/pulse/git-connections/') && lower.includes('/branches')) {
    return { branches: ['develop', 'main', 'release/coverage'] };
  }
  if (lower.includes('/pulse/git-connections/') && lower.includes('/backfill-inbox')) {
    return { inserted: 1, updated: 1, pull_requests: 1, issues: 1 };
  }
  if (lower.includes('/pulse/git-connections/from-app-connection')) {
    return {
      id: 'conn-2',
      repo_full_name: 'MsysTechnologiesllc/aziron-ui',
      default_branch: 'develop',
    };
  }
  if (path === '/api/v1/pulse/repo-intelligence') {
    return {
      repositories: [
        {
          id: 'repo-intel-1',
          git_connection_id: 'conn-1',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          status: 'ready',
          file_count: 768,
          symbol_count: 1200,
          edge_count: 480,
          last_indexed_at: now,
          metadata: { index_mode: 'fresh', total_s: 7.2, repo_path: '/tmp/hidden' },
        },
        {
          id: 'repo-intel-2',
          git_connection_id: 'conn-2',
          repo_full_name: 'MsysTechnologiesllc/backend',
          status: 'indexing',
          file_count: 80,
          symbol_count: 300,
          edge_count: 90,
        },
      ],
    };
  }
  if (lower.includes('/pulse/repo-intelligence/suggestions')) {
    return {
      suggestions: [
        {
          id: 'suggestion-1',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          source: 'github_activity',
          confidence: 0.91,
        },
      ],
    };
  }
  if (lower.includes('/pulse/repo-intelligence/dependencies')) {
    return {
      dependencies: [
        {
          id: 'dep-1',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          package_name: 'react',
          current_version: '19.1.1',
        },
      ],
    };
  }
  if (lower.includes('/pulse/repo-intelligence/') || lower.includes('/pulse/autonomy')) {
    return { ok: true, auto_mode_enabled: true, review_enabled: true, rca_enabled: true };
  }

  if (path === '/api/v1/ta/dashboard') {
    return { scheduled_sessions: 2, completed_sessions: 4, open_requisitions: 1 };
  }
  if (path === '/api/v1/ta/requisitions') return paged([requisition]);
  if (path.match(/^\/api\/v1\/ta\/requisitions\/[^/]+$/)) return requisition;
  if (path === '/api/v1/ta/candidates') return paged([candidate]);
  if (path.match(/^\/api\/v1\/ta\/candidates\/[^/]+$/)) return candidate;
  if (path === '/api/v1/ta/applications') return paged([application]);
  if (path.match(/^\/api\/v1\/ta\/applications\/[^/]+\/focus-areas$/)) {
    return paged([
      {
        id: 'focus-1',
        title: 'Testing maturity',
        competency: 'Quality',
        expected_evidence: 'Explains coverage design and tradeoffs.',
        priority: 2,
      },
    ]);
  }
  if (path.match(/^\/api\/v1\/ta\/applications\/[^/]+$/)) return application;
  if (path.includes('/precheck')) return { ...application, precheck_score: 91 };
  if (path.includes('/plans/generate')) return plans[0];
  if (path === '/api/v1/ta/plans') return paged(plans);
  if (path.match(/^\/api\/v1\/ta\/plans\/[^/]+/)) return plans[0];
  if (path === '/api/v1/ta/sessions') return paged(sessions);
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/status$/)) {
    return {
      enabled: true,
      status: 'joined',
      transcript_segments: 3,
      validation: {
        status: 'ok',
        checks: [{ capability: 'calendar', status: 'ok', records: 1 }],
      },
      events: [
        { action: 'join', status: 'joined', graph_call_id: 'call-1', created_at: now },
      ],
    };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/manifest$/)) {
    return {
      questions: [{ section: 'Frontend', text: 'Explain browser-side E2E coverage.' }],
      candidate: { name: candidate.name },
      requisition: { title: requisition.title },
    };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-monitor$/)) {
    return {
      session: sessions[1],
      manifest: { questions: [{ text: 'Coverage question' }] },
      transcript: [{ speaker_role: 'candidate', text: 'Coverage answer', created_at: now }],
      integrity: [{ kind: 'screen', flags: ['focus_lost'], created_at: now }],
    };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+$/)) {
    const id = path.split('/').pop();
    return sessions.find((session) => session.id === id) || sessions[0];
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/room-link$/)) {
    return {
      interview_room_url: 'https://interview.example/room/session-1',
      interview_room_expires_at: '2026-06-19T10:00:00.000Z',
      rotated: method === 'POST',
    };
  }
  if (path.includes('/send-invite')) {
    return {
      interview_room_url: 'https://interview.example/room/session-1',
      interview_room_expires_at: '2026-06-19T10:00:00.000Z',
      email: { status: 'sent', recipient: 'qa@example.com', redirected: true },
    };
  }
  if (path.includes('/complete-interview')) {
    return { status: 'scorecard_ready', evaluation: evaluations[0], message: 'Ready' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\//)) {
    return { ok: true, status: 'graph_created', id: 'session-next', teams_join_url: 'https://teams.example/next' };
  }
  if (path === '/api/v1/ta/evaluations') return paged(evaluations);
  if (path === '/api/v1/ta/ats/connectors') {
    return {
      connectors: [
        {
          provider: 'mynexthire',
          name: 'MyNextHire',
          status: 'active',
          base_url_configured: true,
          auth_type: 'bearer_token',
          auth_token_configured: true,
          ready_for_sync: true,
          settings: {
            applications_path: '/core-apis/v1/tracker/offer-accepted-plus/list',
            candidate_name_keys: 'candidate.name',
          },
          last_sync: { status: 'success', records_read: 12, at: now },
        },
        {
          provider: 'greenhouse',
          name: 'Greenhouse',
          status: 'disabled',
          auth_type: 'oauth_client_credentials',
          ready_for_sync: false,
          base_url_configured: false,
          settings: {},
        },
      ],
    };
  }
  if (lower.includes('/api/v1/ta/ats/') && lower.includes('/validate')) {
    return {
      status: 'ok',
      checks: [
        { capability: 'requisitions', status: 'ok', records: 3 },
        { capability: 'candidates', status: 'failed', error: 'Synthetic warning' },
      ],
    };
  }
  if (lower.includes('/api/v1/ta/ats/') && lower.includes('/sync')) {
    return {
      status: 'dry_run',
      dry_run: true,
      records_read: 12,
      requisitions_imported: 1,
      candidates_imported: 1,
      applications_imported: 1,
      skipped: 0,
    };
  }
  if (path.match(/^\/api\/v1\/ta\/ats\/connectors\/[^/]+$/)) {
    return { provider: path.split('/').pop(), status: 'active', ready_for_sync: true };
  }
  if (path === '/api/v1/ta/settings') return { retention_days: 90, live_bot_enabled: true };
  if (path === '/api/v1/ta/retention/policy') return { days: 90, mode: 'standard' };
  if (path.includes('/api/v1/ta/retention/purge')) return { purged: 0 };
  if (path === '/api/v1/ta/audit') {
    return paged([
      {
        id: 'audit-1',
        action: 'session.completed',
        resource_type: 'session',
        resource_id: 'session-live',
        actor_user_id: 'coverage-user',
        created_at: now,
      },
    ]);
  }
  if (path === '/api/v1/files/extract') {
    return { text: '# Extracted JD\nBuild deterministic coverage.' };
  }

  return {
    ok: true,
    id: 'coverage-id',
    data: [],
    items: [],
    results: [],
    total: 0,
    totalPages: 1,
  };
}

async function seedAuth(page) {
  const authState = {
    token: fakeJwt(),
    refreshToken: 'coverage-refresh',
    expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    user: {
      id: 'coverage-user',
      email: 'coverage@example.com',
      name: 'Coverage User',
      role: 'admin',
      super_user: true,
      groups,
    },
  };

  await page.addInitScript((state) => {
    window.localStorage.setItem('aziron-auth', JSON.stringify(state));
    window.localStorage.setItem('aziron:left-sidebar-open', 'false');
  }, authState);
}

async function installRoutes(page) {
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const accept = request.headers().accept || '';
    const url = request.url();
    const method = request.method();

    if (
      url.toLowerCase().includes('/stream') ||
      url.toLowerCase().includes('/events') ||
      accept.includes('text/event-stream')
    ) {
      const body = responseBodyFor(url, method);
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: body.stream ? body.body : `data: ${JSON.stringify(body)}\n\ndata: [DONE]\n\n`,
      });
    }

    const response = responseBodyFor(url, method);
    if (response.blob) {
      return route.fulfill({
        status: 200,
        contentType: response.contentType,
        headers: response.headers,
        body: response.body,
      });
    }
    if (typeof response.status === 'number') {
      return json(route, response.body, response.status);
    }
    return json(route, response);
  });
}

test.describe('Pulse and interview deep browser coverage exerciser', () => {
  test('renders real pulse and interview surfaces with deterministic branches', async ({ page }) => {
    test.setTimeout(180000);
    await seedAuth(page);
    await installRoutes(page);
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exercisePulseInterviewDeepCoverage } = await import(
        '/e2e/fixtures/pulse-interview-deep-coverage-exerciser.jsx'
      );
      return exercisePulseInterviewDeepCoverage();
    });

    expect(summary.helperCalls, JSON.stringify(summary, null, 2)).toBeGreaterThan(20);
    expect(summary.rendered, JSON.stringify(summary, null, 2)).toBeGreaterThan(10);
    expect(summary.interactions, JSON.stringify(summary, null, 2)).toBeGreaterThan(10);
    expect(summary.coveredModules, JSON.stringify(summary, null, 2)).toContain(
      'src/lib/pulseTimeline.js'
    );
  });
});
