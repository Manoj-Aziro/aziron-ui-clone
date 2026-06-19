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
  id: 'cand-coverage',
  name: 'Priya Deep Coverage',
  email: 'priya.deep.coverage@example.com',
  phone: '+91 90000 10001',
  skills: ['React', 'Accessibility', 'Deterministic testing'],
  resume_url: 'mnh://resume/cand-coverage',
  cv_file_name: 'Priya-Deep-Coverage.pdf',
  created_at: now,
};

const requisition = {
  id: 'req-coverage',
  title: 'Senior Frontend Engineer',
  department: 'Engineering',
  location: 'Remote',
  status: 'open',
  external_source: 'mynexthire',
  external_id: 'MNH-REQ-COV',
  description: 'Build reliable product UI with measurable browser coverage.',
  created_at: now,
};

const application = {
  id: 'app-coverage',
  candidate_id: candidate.id,
  requisition_id: requisition.id,
  status: 'screening',
  stage: 'scorecard_ready',
  precheck_score: 88,
};

const sessions = {
  'session-scheduled': {
    id: 'session-scheduled',
    application_id: application.id,
    interview_type: 'technical',
    status: 'scheduled',
    consent_status: 'pending',
    transcript_status: 'missing',
    scheduled_at: '2026-06-20T10:00:00.000Z',
    duration_minutes: 60,
    timezone: 'Asia/Kolkata',
    teams_join_url: '',
    join_url: '',
    notes: 'Initial coverage session',
    interview_room_status: 'none',
    interview_room_link_active: false,
    invite_email_override: 'qa-invites@example.com',
    participants: [
      { id: 'p1', display_name: 'Coverage Panelist', email: 'panel@example.com' },
    ],
    created_at: now,
  },
  'session-live': {
    id: 'session-live',
    application_id: application.id,
    interview_type: 'system_design',
    status: 'in_progress',
    round: 'Round 2',
    consent_status: 'granted',
    transcript_status: 'available',
    scheduled_at: '2026-06-20T12:00:00.000Z',
    duration_minutes: 75,
    timezone: 'Asia/Kolkata',
    teams_join_url: 'https://teams.example/live',
    join_url: 'https://teams.example/live',
    interview_room_status: 'active',
    interview_room_link_active: true,
    interview_room_expires_at: '2026-06-21T12:00:00.000Z',
    interview_room_question_index: 1,
    interview_room_last_seen_at: now,
    participants: [
      { id: 'p2', display_name: 'Live Panelist', email: 'live-panel@example.com' },
    ],
    created_at: now,
  },
  'session-completed': {
    id: 'session-completed',
    application_id: application.id,
    interview_type: 'behavioral',
    status: 'completed',
    consent_status: 'granted',
    transcript_status: 'available',
    scheduled_at: '2026-06-17T12:00:00.000Z',
    completed_at: '2026-06-17T13:00:00.000Z',
    duration_minutes: 45,
    timezone: 'Asia/Kolkata',
    interview_room_status: 'revoked',
    interview_room_link_active: false,
    created_at: '2026-06-17T09:00:00.000Z',
  },
};

const evaluations = [
  {
    id: 'eval-live',
    session_id: 'session-live',
    application_id: application.id,
    overall_score: 82,
    recommendation: 'advance',
    status: 'draft',
  },
  {
    id: 'eval-completed',
    session_id: 'session-completed',
    application_id: application.id,
    overall_score: 91,
    recommendation: 'hire',
    status: 'finalized',
  },
];

const liveBot = {
  enabled: true,
  status: 'joined',
  transcript_segments: 4,
  validation: {
    status: 'ok',
    checks: [
      { capability: 'calendar', status: 'ok', records: 1 },
      { capability: 'transcript', status: 'warning', error: 'Synthetic lag' },
    ],
  },
  events: [
    { id: 'bot-join', action: 'join', status: 'joined', graph_call_id: 'call-1', created_at: now },
    { id: 'bot-leave-old', action: 'leave', status: 'left', created_at: '2026-06-17T09:00:00Z' },
  ],
};

const botManifest = {
  status: 'ready',
  questions: [
    { index: 0, section: 'frontend', question: 'Explain deterministic browser coverage.' },
    { index: 1, section: 'testing', question: 'How do you avoid live credentials in E2E?' },
    { index: 2, section: 'systems', question: 'Design a reliable coverage dashboard.' },
    { index: 3, section: 'debugging', question: 'What would you inspect after a flaky run?' },
  ],
};

const settingsPayload = {
  teams: {
    transcript_mode: 'manual_upload',
    graph_configured: true,
    organizer_configured: true,
    graph_base_url: 'https://graph.microsoft.com',
    recordings_stored: false,
  },
  model: {
    provider: 'openai',
    model: 'gpt-5-codex',
    endpoint_configured: true,
    mandatory: false,
    timeout_seconds: 45,
  },
  documents: {
    max_upload_mb: 25,
    docling_configured: true,
    malware_scan_configured: true,
    malware_scan_required: false,
  },
  retention: {
    cv: 365,
    transcript: 180,
    audit: 730,
  },
  score_rubric: {
    communication: { weight: 0.3 },
    technical_depth: { weight: 0.4 },
    evidence_quality: { weight: 0.3 },
  },
};

const connectors = [
  {
    provider: 'mynexthire',
    name: 'MyNextHire',
    status: 'active',
    base_url: 'https://mnh.example.com',
    base_url_configured: true,
    auth_type: 'client_headers',
    auth_token_configured: false,
    client_header_configured: true,
    client_id_env: 'TA_MNH_CLIENT_ID',
    client_secret_env: 'TA_MNH_CLIENT_SECRET',
    webhook_secret_configured: true,
    ready_for_sync: true,
    settings: {
      auth_type: 'client_headers',
      config_source: 'app_connect',
      app_connect_account: 'mnh-account@example.com',
      applications_path: '/core-apis/v1/tracker/offer-accepted-plus/list',
      candidates_path: '/core-apis/v1/candidates',
      requisitions_path: '/core-apis/v1/requisitions',
      candidate_name_keys: 'candidate.name,profile.fullName',
    },
    last_sync: { status: 'success', records_read: 18, at: now },
  },
  {
    provider: 'greenhouse',
    name: 'Greenhouse',
    status: 'disabled',
    base_url: '',
    base_url_configured: false,
    auth_type: 'bearer_token',
    auth_token_configured: false,
    webhook_secret_configured: false,
    ready_for_sync: false,
    settings: { auth_type: 'bearer_token', config_source: 'ta_connector' },
  },
];

const apiKeys = [
  {
    id: 'key-primary',
    key_name: 'Coverage Provider',
    display_name: 'Coverage Provider',
    provider: 'openai',
    status: 'Active',
    description: 'Provider key for deterministic coverage',
    allowed_models: ['gpt-4.1-mini'],
    masked_api_key: 'sk-...cov',
    created_at: '2026-06-17T08:00:00.000Z',
    updated_at: now,
  },
  {
    id: 'key-secondary',
    key_name: 'Secondary Provider',
    display_name: 'Secondary Provider',
    provider: 'anthropic',
    status: 'Inactive',
    description: 'Fallback key',
    allowed_models: [],
    masked_api_key: 'sk-...sec',
    created_at: '2026-06-16T08:00:00.000Z',
    updated_at: '2026-06-17T08:00:00.000Z',
  },
];

const pulseEvents = [
  {
    id: 'event-ready',
    event_type: 'code_index.ready',
    title: 'Code index ready',
    message: 'Graph, lexical, and semantic signals are available.',
    status: 'success',
    occurred_at: now,
    metadata: {
      index_mode: 'fresh',
      repo_path: '/tmp/hidden',
      total_s: 8.4,
      timings: { git_s: 1.2, scan_s: 3.3, save_s: 0.8 },
    },
  },
  {
    id: 'event-plan',
    event_type: 'agent.thought',
    title: 'Plan accepted',
    message: JSON.stringify({ tool: 'update_todo_list', todos: [{ content: 'Cover UI', status: 'completed' }] }),
    status: 'success',
    occurred_at: '2026-06-18T09:01:00.000Z',
  },
];

const flowRun = {
  run: {
    id: 'flow-run-canvas',
    flow_id: 'flow-canvas',
    title: 'Canvas coverage flow',
    status: 'running',
    current_node_id: 'build',
    branch_name: 'canvas-main',
    created_at: now,
  },
  memory:
    '## Intent\nBuild a deterministic coverage app.\n\n## QA\nExercise changes, versions, sources, memory, usage, and actions rail sections.',
  stages: [
    {
      id: 'stage-qa',
      node_id: 'qa',
      mode: 'qa',
      session_id: 'session-canvas-qa',
      status: 'completed',
      started_at: '2026-06-18T09:05:00.000Z',
    },
    {
      id: 'stage-build',
      node_id: 'build',
      mode: 'coder',
      session_id: 'session-canvas',
      status: 'running',
      started_at: '2026-06-18T09:10:00.000Z',
    },
  ],
};

function json(route, body, status = 200, headers = {}) {
  return route.fulfill({
    status,
    headers,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

function paged(rows) {
  return {
    data: rows,
    items: rows,
    results: rows,
    total: rows.length,
    page: 1,
    limit: 25,
    totalPages: 1,
    pagination: { page: 1, limit: 25, total: rows.length, totalPages: 1 },
  };
}

function pulseSession(id) {
  return {
    id,
    title: `Coverage ${id}`,
    session_type: id.includes('canvas') ? 'canvas' : 'fix',
    status: id.includes('qa') ? 'completed' : 'running',
    repo_full_name: 'MsysTechnologiesllc/aziron-ui',
    branch_name: 'canvas-main',
    created_at: now,
    metadata: {
      model: 'gpt-5-codex',
      workspace: { pulse_id: 'workspace-coverage', branch_name: 'canvas-main' },
      ide: { runner_pod: 'coverage-runner', port: 8080 },
    },
  };
}

function responseBodyFor(url, method = 'GET', postData = '') {
  const parsed = new URL(url);
  const path = parsed.pathname;
  const lower = url.toLowerCase();
  const body = (() => {
    try {
      return postData ? JSON.parse(postData) : {};
    } catch {
      return {};
    }
  })();

  if (lower.includes('/events/stream') || lower.includes('/index/stream')) {
    return {
      stream: true,
      body:
        `event: index_log\ndata: ${JSON.stringify({
          id: 'idx-1',
          step: 'clone',
          status: 'running',
          message: 'Cloning coverage repo',
          metadata: { repo_path: '/tmp/secret', visible: 'yes' },
          occurred_at: now,
        })}\n\n` +
        `event: index_log\ndata: ${JSON.stringify({
          id: 'idx-2',
          step: 'complete',
          status: 'success',
          message: 'Indexed coverage repo',
          metadata: { total_s: 8.4, repo_url: 'https://hidden.example/repo.git' },
          occurred_at: now,
        })}\n\ndata: [DONE]\n\n`,
    };
  }

  if (path === '/api/v1/search/discovery/models') {
    return { data: { openai: [{ provider: 'openai', models: ['gpt-5-codex', 'gpt-4.1'] }] } };
  }

  if (path === '/api/v1/admin/settings/providers/keys') {
    return { data: apiKeys, total: apiKeys.length };
  }
  if (path.startsWith('/api/v1/admin/settings/providers/keys/')) {
    const keyName = decodeURIComponent(path.split('/').pop() || '');
    return { data: apiKeys.find((key) => key.key_name === keyName) || apiKeys[0] };
  }
  if (path === '/api/v1/users/allowed-providers') {
    return { data: ['openai', { id: 'anthropic', name: 'Anthropic' }] };
  }
  if (path === '/api/v1/admin/settings/providers/key/validate') {
    return {
      success: true,
      models: ['gpt-4.1-mini', 'gpt-4o-mini'],
      data: { models: ['gpt-4.1-mini'] },
    };
  }
  if (path === '/api/v1/admin/settings/providers/key' && method === 'POST') {
    return { api_key: 'sk-created-coverage', created_at: now };
  }
  if (path === '/api/v1/admin/settings/providers/key' && method === 'PUT') {
    return { updated_at: now };
  }
  if (path.startsWith('/api/v1/admin/settings/providers/key/') && method === 'DELETE') {
    return { ok: true, deleted: true };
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
  if (path === '/api/v1/pulse/app-connections/github/repositories') {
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
        {
          app_connection_id: 'app-github-1',
          full_name: 'MsysTechnologiesllc/coverage-service',
          clone_url: 'https://github.com/MsysTechnologiesllc/coverage-service.git',
          html_url: 'https://github.com/MsysTechnologiesllc/coverage-service',
          default_branch: 'main',
          private: false,
          language: 'Go',
          account_email: 'coverage@example.com',
        },
      ],
    };
  }

  if (path === '/api/v1/pulse/git-connections') {
    return {
      connections: [
        {
          id: 'conn-ui',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          repo_url: 'https://github.com/MsysTechnologiesllc/aziron-ui',
          default_branch: 'develop',
          review_enabled: true,
          fix_enabled: false,
          status: 'active',
        },
      ],
    };
  }
  if (path.includes('/api/v1/pulse/git-connections/from-app-connection')) {
    return {
      id: 'conn-imported',
      repo_full_name: body.repo_full_name || 'MsysTechnologiesllc/coverage-service',
      default_branch: body.default_branch || 'main',
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/git-connections\/[^/]+\/branches$/)) {
    return { branches: ['develop', 'main', 'release/coverage', 'codex/deep-coverage'] };
  }
  if (path.match(/^\/api\/v1\/pulse\/git-connections\/[^/]+\/backfill-inbox$/)) {
    return { inserted: 2, updated: 1, pull_requests: 1, issues: 2 };
  }
  if (path.match(/^\/api\/v1\/pulse\/git-connections\/[^/]+$/)) {
    return { ok: true, default_branch: body.default_branch || 'develop' };
  }

  if (path === '/api/v1/pulse/repo-intelligence') {
    return {
      repositories: [
        {
          id: 'intel-ui',
          git_connection_id: 'conn-ui',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          status: 'ready',
          file_count: 768,
          symbol_count: 1200,
          link_count: 44,
          package_dependency_count: 61,
          last_indexed_at: now,
          metadata: {
            index_mode: 'fresh',
            repo_path: '/tmp/should-hide',
            repo_url: 'https://hidden.example/repo',
            visible_hint: 'kept',
          },
        },
      ],
    };
  }
  if (path.includes('/api/v1/pulse/repo-intelligence/suggestions')) {
    if (method === 'POST') return { ok: true };
    return {
      suggestions: [
        {
          id: 'suggestion-1',
          source_repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          target_repo_full_name: 'MsysTechnologiesllc/coverage-service',
          manifest_path: 'package.json',
          confidence: 0.92,
        },
      ],
    };
  }
  if (path.includes('/api/v1/pulse/repo-intelligence/dependencies')) {
    return {
      dependencies: [
        {
          repo_snapshot_id: 'snap-ui',
          manifest_path: 'package.json',
          ecosystem: 'npm',
          package_name: '@playwright/test',
          scope: 'dev',
          version_spec: '^1.54.2',
        },
      ],
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/repo-intelligence\/[^/]+\/index$/)) {
    return { queued: true, job_id: 'job-coverage' };
  }

  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/app\/status$/)) {
    return {
      ready: true,
      state: 'ready',
      pod_name: 'coverage-pod',
      port: 5173,
      runner: {
        status: 'ready',
        cpu_limit: 2,
        mem_mb: 2048,
        image: 'aziron/fusionx:coverage',
        registered_at: '2026-06-18T08:30:00.000Z',
      },
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/changes$/)) {
    return {
      base: 'seed',
      head: 'canvas-main',
      files: [
        { path: 'src/App.jsx', status: 'modified', additions: 12, deletions: 2 },
        { path: 'src/routes/report.jsx', status: 'added', additions: 44, deletions: 0 },
        { path: 'src/old.jsx', status: 'removed', additions: 0, deletions: 8 },
        { path: 'src/chart.jsx', status: 'renamed', additions: 4, deletions: 4 },
      ],
      diffs: [
        { path: 'src/App.jsx', unified: '@@ -1 +1 @@\n-old\n+new' },
        { path: 'src/routes/report.jsx', unified: '@@ -0,0 +1 @@\n+export default Report' },
      ],
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/branches$/)) {
    return { branches: [{ name: 'develop' }, { name: 'canvas-main' }, { name: 'release/coverage' }] };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/events/)) {
    return { events: pulseEvents };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/steer$/)) {
    return { ok: true, accepted: true };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+$/)) {
    return pulseSession(path.split('/').pop() || 'session-canvas');
  }
  if (path === '/api/v1/pulse/flow-runs/flow-run-canvas') {
    return flowRun;
  }

  if (path === '/api/v1/canvas/projects/canvas-1') {
    if (method === 'PATCH') {
      return {
        data: {
          id: 'canvas-1',
          name: body.name || 'Coverage Canvas',
          status: 'ready',
          active_session_id: 'session-canvas',
          last_session_id: 'session-canvas',
          published_url: '/canvas/p/coverage-canvas',
        },
      };
    }
    return {
      data: {
        id: 'canvas-1',
        name: 'Coverage Canvas',
        status: 'ready',
        active_session_id: 'session-canvas',
        last_session_id: 'session-canvas',
        published_url: '/canvas/p/coverage-canvas',
      },
    };
  }
  if (path === '/api/v1/canvas/projects/canvas-1/flow-run') {
    return { data: { flow_run_id: 'flow-run-canvas', status: 'running', title: 'Coverage flow' } };
  }
  if (path === '/api/v1/canvas/projects/canvas-1/next-suggestions') {
    return { data: ['Add a filter chip', 'Publish the finished dashboard'] };
  }
  if (path === '/api/v1/canvas/connectors') {
    return {
      data: [
        {
          name: 'GitHub Issues',
          sub: 'Repository issue tracker',
          icon: 'github',
          kind: 'rest',
          state: 'ready',
        },
        {
          name: 'PostgreSQL',
          sub: 'Operational database',
          icon: 'database',
          kind: 'sql',
          state: 'ready',
        },
        {
          name: 'Knowledge Hub',
          sub: 'Curated company knowledge',
          icon: 'book-open',
          kind: 'kb',
          state: 'ready',
        },
        {
          name: 'Salesforce',
          sub: 'CRM records',
          icon: 'cloud',
          kind: 'rest',
          state: 'soon',
        },
      ],
    };
  }
  if (path === '/api/v1/canvas/projects/canvas-1/sessions') {
    return body?.resume
      ? { data: { id: 'session-canvas-resume', status: 'running' } }
      : { data: { kind: 'flow', flow_run_id: 'flow-run-canvas', status: 'queued' } };
  }
  if (path === '/api/v1/canvas/projects/canvas-1/versions') {
    return {
      data: {
        bound: true,
        repo_full_name: 'MsysTechnologiesllc/canvas-apps',
        branch: 'canvas-main',
        versions: [
          { name: 'v3', tag: 'canvas-1/v3', sha: 'abc1234' },
          { name: 'v2', tag: 'canvas-1/v2', sha: 'def5678' },
        ],
      },
    };
  }
  if (path === '/api/v1/canvas/projects/canvas-1/sources') {
    if (method === 'POST') {
      return {
        data: [
          { name: 'stripe_customers', provider: 'stripe', kind: 'api', connEnv: 'STRIPE_CONN' },
          body,
        ],
      };
    }
    return {
      data: [
        { name: 'stripe_customers', provider: 'stripe', kind: 'api', connEnv: 'STRIPE_CONN' },
        { name: 'warehouse_orders', provider: 'snowflake', kind: 'sql', connEnv: 'SNOWFLAKE_CONN' },
      ],
    };
  }
  if (path.startsWith('/api/v1/canvas/projects/canvas-1/sources/')) {
    return { data: [{ name: 'stripe_customers', provider: 'stripe', kind: 'api' }] };
  }
  if (path === '/api/v1/canvas/projects/canvas-1/connectors') {
    return {
      data: [
        { name: 'Stripe', provider: 'stripe', kind: 'api', state: 'connected', hint: 'Customers' },
      ],
    };
  }
  if (path === '/api/v1/canvas/projects/canvas-1/publish') {
    return { data: { published_url: '/canvas/p/coverage-canvas' } };
  }
  if (path === '/api/v1/canvas/projects/canvas-1/unpublish') {
    return { data: { ok: true } };
  }

  if (path === '/api/v1/ta/settings') return settingsPayload;
  if (path === '/api/v1/ta/ats/connectors') return { data: connectors, connectors };
  if (path === '/api/v1/ta/retention/purge') {
    return { dry_run: Boolean(body.dry_run), eligible: body.dry_run ? 12 : 3, purged: body.dry_run ? 0 : 3 };
  }
  if (path.match(/^\/api\/v1\/ta\/ats\/[^/]+\/validate$/)) {
    return {
      status: 'ok',
      checks: [
        { capability: 'requisitions', status: 'ok', records: 4 },
        { capability: 'candidates', status: 'warning', error: 'Synthetic warning' },
      ],
    };
  }
  if (path.match(/^\/api\/v1\/ta\/ats\/[^/]+\/sync$/)) {
    return {
      status: body.dry_run ? 'dry_run' : 'synced',
      dry_run: Boolean(body.dry_run),
      records_read: 16,
      requisitions_imported: 2,
      candidates_imported: 3,
      applications_imported: 4,
      skipped: 1,
    };
  }
  if (path.match(/^\/api\/v1\/ta\/ats\/connectors\/[^/]+$/)) {
    const provider = decodeURIComponent(path.split('/').pop() || 'greenhouse');
    return {
      ...(connectors.find((connector) => connector.provider === provider) || connectors[1]),
      ...body,
      provider,
      ready_for_sync: true,
      base_url_configured: true,
      auth_token_configured: true,
      webhook_secret_configured: true,
    };
  }

  if (path === '/api/v1/ta/applications/app-coverage') return application;
  if (path === '/api/v1/ta/candidates/cand-coverage') return candidate;
  if (path === '/api/v1/ta/requisitions/req-coverage') return requisition;
  if (path === '/api/v1/ta/evaluations') return paged(evaluations);
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/status$/)) return liveBot;
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/manifest$/)) return botManifest;
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/validate$/)) {
    return { status: 'ok', checks: liveBot.validation.checks };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/join$/)) {
    return { status: 'joined' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/leave$/)) {
    return { status: 'left' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/room-link$/)) {
    if (method === 'DELETE') return { revoked: true };
    if (!body.rotate) {
      return {
        status: 409,
        body: {
          message: 'Active room link exists',
          interview_room_link_active: true,
        },
      };
    }
    return {
      interview_room_url: 'https://interview.example/room/rotated',
      interview_room_expires_at: '2026-06-21T12:00:00.000Z',
      rotated: true,
    };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/send-invite$/)) {
    return {
      interview_room_url: 'https://interview.example/room/invite',
      interview_room_expires_at: '2026-06-21T12:00:00.000Z',
      email: { status: 'sent', recipient: 'qa-invites@example.com', redirected: true },
    };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/schedule-teams$/)) {
    return { status: 'graph_created', teams_status: 'graph_created', teams_join_url: 'https://teams.example/new' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/start$/)) {
    return { status: 'in_progress', teams_join_url: 'https://teams.example/start' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/complete$/)) return { status: 'completed' };
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/complete-interview$/)) {
    return { status: 'scorecard_ready', message: 'Ready for scorecard' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/consent$/)) return { consent_status: 'granted' };
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/transcript-fetch$/)) return { status: 'available' };
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/transcript-upload$/)) return { status: 'available' };
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/evaluations\/generate$/)) {
    return { id: 'eval-generated', session_id: path.split('/')[5], status: 'draft' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/reinterview$/)) {
    return { round: body.round || 'Round 3', round_index: 3 };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+$/)) {
    if (method === 'PUT') return { ...sessions['session-scheduled'], ...body };
    const id = path.split('/').pop() || '';
    return sessions[id] || null;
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
    const postData = request.postData() || '';

    if (
      url.toLowerCase().includes('/stream') ||
      url.toLowerCase().includes('/events') ||
      accept.includes('text/event-stream')
    ) {
      const body = responseBodyFor(url, method, postData) || {};
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: body.stream ? body.body : `data: ${JSON.stringify(body)}\n\ndata: [DONE]\n\n`,
      });
    }

    const response = responseBodyFor(url, method, postData) || {};
    if (typeof response.status === 'number') {
      return json(route, response.body, response.status);
    }
    return json(route, response);
  });
}

test.describe('Interview, pulse, studio, and settings deep browser coverage', () => {
  test('renders focused target UI branches with deterministic local mocks', async ({ page }) => {
    test.setTimeout(180000);
    await seedAuth(page);
    await installRoutes(page);
    await gotoCoverageHarness(page);
    await page.setContent(
      '<!doctype html><html><head><title>E2E coverage harness</title></head><body><div id="root"></div></body></html>',
      { waitUntil: 'domcontentloaded' }
    );

    const summary = await page.evaluate(async () => {
      const { exerciseInterviewPulseCanvasDeepCoverage } = await import(
        '/e2e/fixtures/interview-pulse-canvas-deep-coverage-exerciser.jsx'
      );
      return exerciseInterviewPulseCanvasDeepCoverage();
    });

    expect(summary.rendered, JSON.stringify(summary, null, 2)).toBeGreaterThan(10);
    expect(summary.interactions, JSON.stringify(summary, null, 2)).toBeGreaterThan(25);
    expect(summary.failures, JSON.stringify(summary, null, 2)).toHaveLength(0);
    expect(summary.coveredModules, JSON.stringify(summary, null, 2)).toContain(
      'src/pages/interview/SessionDetail.jsx'
    );
    expect(summary.coveredModules, JSON.stringify(summary, null, 2)).toContain(
      'src/components/studio/EnvironmentRail.jsx'
    );
  });
});
