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
    user_id: 'routes-coverage-user',
    groups,
  })}.e2e`;
}

const candidate = {
  id: 'cand-routes',
  name: 'Priya Route Coverage',
  email: 'priya.routes@example.com',
  phone: '+91 90000 12345',
  skills: ['React', 'Playwright', 'Accessibility'],
  external_source: 'mynexthire',
  external_id: 'MNH-CAND-9',
  resume_url: 'mnh://resume/cand-routes',
  cv_file_name: 'Priya-Route-Coverage.pdf',
  cv_text: '',
  created_at: now,
};

const requisition = {
  id: 'req-routes',
  title: 'Senior Frontend Engineer',
  department: 'Engineering',
  location: 'Remote',
  status: 'open',
  external_source: 'mynexthire',
  external_id: 'MNH-REQ-9',
  description: 'Build reliable product UI with deterministic E2E coverage.',
  created_at: now,
};

const staleRequisition = {
  id: 'req-stale',
  title: 'Open Role Without Applications',
  department: 'Product',
  location: 'Bengaluru',
  status: 'open',
  created_at: now,
};

const application = {
  id: 'app-routes',
  candidate_id: candidate.id,
  requisition_id: requisition.id,
  status: 'screening',
  stage: 'ready_for_interview',
  precheck_score: 91,
  precheck_summary: {
    strengths: ['UI systems', 'Testing depth'],
    gaps: ['Needs platform breadth examples'],
    unclear_claims: ['Design system ownership'],
  },
  created_at: now,
};

const sessions = [
  {
    id: 'session-scheduled',
    application_id: application.id,
    interview_type: 'technical',
    status: 'scheduled',
    consent_status: 'pending',
    transcript_status: 'missing',
    scheduled_at: '2026-06-18T10:00:00.000Z',
    duration_minutes: 60,
    timezone: 'Asia/Kolkata',
    teams_join_url: 'https://teams.example/scheduled',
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
    id: 'session-completed',
    application_id: application.id,
    interview_type: 'behavioral',
    status: 'completed',
    consent_status: 'granted',
    transcript_status: 'available',
    scorecard_status: 'draft',
    scheduled_at: '2026-06-17T11:00:00.000Z',
    completed_at: '2026-06-17T12:00:00.000Z',
    duration_minutes: 45,
    timezone: 'Asia/Kolkata',
    created_at: '2026-06-17T09:00:00.000Z',
  },
];

const evaluations = [
  {
    id: 'eval-routes',
    session_id: 'session-live',
    application_id: application.id,
    overall_score: 82,
    recommendation: 'advance',
    reviewer_status: 'pending',
    status: 'draft',
    created_at: '2026-06-15T09:00:00.000Z',
  },
  {
    id: 'eval-reviewed',
    session_id: 'session-completed',
    application_id: application.id,
    overall_score: 74,
    recommendation: 'hold',
    reviewer_status: 'reviewed',
    status: 'reviewed',
    created_at: '2026-06-16T09:00:00.000Z',
  },
];

const plans = [
  {
    id: 'plan-routes',
    application_id: application.id,
    title: 'Frontend route coverage plan',
    question_plan: [{ prompt: 'Explain deterministic UI branch coverage.' }],
    rubric: { testing: 'Strong examples required' },
    status: 'approved',
  },
];

const pulseEvents = [
  {
    id: 'evt-created',
    event_type: 'session.created',
    title: 'Session created',
    message: 'Routes coverage session created.',
    status: 'success',
    occurred_at: now,
  },
  {
    id: 'evt-plan',
    event_type: 'agent.thought',
    title: 'Plan update',
    message: JSON.stringify({
      tool: 'update_todo_list',
      todos: [
        { content: 'Inspect PulseFlowRunDetail', status: 'completed' },
        { content: 'Exercise interview route branches', status: 'in_progress' },
        { content: 'Return coverage summary', status: 'pending' },
      ],
    }),
    status: 'success',
    occurred_at: '2026-06-18T09:01:00.000Z',
  },
  {
    id: 'evt-read',
    event_type: 'agent.thought',
    title: 'Read source',
    message: JSON.stringify({
      tool: 'read_file',
      batchFiles: [
        { path: 'src/pages/interview/CandidateRoom.jsx' },
        { path: 'src/pages/Pulse/PulseFlowRunDetail.jsx' },
      ],
    }),
    status: 'success',
    occurred_at: '2026-06-18T09:02:00.000Z',
  },
  {
    id: 'evt-test',
    event_type: 'command.finished',
    title: 'Validation',
    message: 'npm run test:e2e -- interview pulse routes coverage',
    status: 'success',
    metadata: { tokens_in: 1200, tokens_out: 340, cost: 0.12 },
    occurred_at: '2026-06-18T09:03:00.000Z',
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
  rows,
  count: rows.length,
  total: rows.length,
  totalPages: 1,
  pagination: { page: 1, limit: 25, total: rows.length, totalPages: 1 },
  ...extra,
});

function pulseSession(id) {
  const common = {
    id,
    title: `Routes coverage ${id}`,
    repo_full_name: 'MsysTechnologiesllc/aziron-ui',
    repo_url: 'https://github.com/MsysTechnologiesllc/aziron-ui',
    branch_name: 'codex/e2e-interview-pulse-routes-coverage',
    pr_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/1001',
    trigger_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/issues/1000',
    inbox_item_id: 'inbox-pr',
    created_at: now,
    metadata: {
      model: 'gpt-5-codex',
      ide: { runner_pod: 'routes-runner', port: 8080 },
      workspace: {
        pulse_id: 'workspace-routes',
        branch_name: 'codex/e2e-interview-pulse-routes-coverage',
        model: 'gpt-5-codex',
      },
    },
  };
  if (id.includes('fix')) {
    return { ...common, session_type: 'fix', status: 'running', flow_run_id: 'run-routes' };
  }
  if (id.includes('pr')) {
    return { ...common, session_type: 'pr_review', status: 'completed' };
  }
  if (id.includes('agent')) {
    return { ...common, session_type: 'agent', status: 'queued' };
  }
  return { ...common, session_type: 'rca', status: id.includes('failed') ? 'failed' : 'completed' };
}

function flowRunPayload(runId) {
  return {
    run: {
      id: runId,
      flow_definition_id: 'flow-routes',
      title: 'Routes coverage autonomous fix',
      status: runId.includes('complete') ? 'completed' : 'running',
      current_node_id: 'coder',
      cycle_count: 1,
      branch_name: 'codex/e2e-interview-pulse-routes-coverage',
      repo_full_name: 'MsysTechnologiesllc/aziron-ui',
      trigger_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/issues/1000',
      pr_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/1001',
      summary:
        'Routes coverage added deterministic browser branches. QA PASS after mocked Playwright validation.',
      created_at: now,
    },
    memory: [
      '# Architect',
      'Plan route coverage for interview and pulse gaps.',
      '# RCA',
      'Root cause: uncovered route branches in CandidateRoom.jsx and PulseFlowRunDetail.jsx [src/pages/interview/CandidateRoom.jsx:340].',
      '# QA',
      'PASS - mocked browser validation completed.',
      '# Reviewer',
      'APPROVE - coverage routes are deterministic.',
    ].join('\n\n'),
    stages: [
      {
        id: 'stage-architect',
        node_id: 'architect',
        mode: 'architect',
        session_id: 'pulse-session-architect',
        status: 'completed',
        started_at: '2026-06-18T09:00:00.000Z',
        completed_at: '2026-06-18T09:02:00.000Z',
      },
      {
        id: 'stage-rca',
        node_id: 'rca',
        mode: 'rca',
        session_id: 'pulse-session-rca',
        status: 'completed',
        started_at: '2026-06-18T09:02:00.000Z',
        completed_at: '2026-06-18T09:04:00.000Z',
      },
      {
        id: 'stage-coder',
        node_id: 'coder',
        mode: 'coder',
        session_id: 'pulse-session-fix',
        status: runId.includes('complete') ? 'completed' : 'running',
        started_at: '2026-06-18T09:04:00.000Z',
      },
      {
        id: 'stage-qa',
        node_id: 'qa',
        mode: 'qa',
        session_id: 'pulse-session-qa',
        status: runId.includes('complete') ? 'completed' : 'queued',
        started_at: '2026-06-18T09:08:00.000Z',
      },
      {
        id: 'stage-reviewer',
        node_id: 'reviewer',
        mode: 'reviewer',
        session_id: 'pulse-session-reviewer',
        status: runId.includes('complete') ? 'completed' : 'queued',
        started_at: '2026-06-18T09:10:00.000Z',
      },
    ],
  };
}

function routeBodyFor(url, method = 'GET') {
  const lower = url.toLowerCase();
  const path = new URL(url).pathname.toLowerCase();

  if (lower.includes('/events/stream') || lower.includes('/index/stream')) {
    return {
      stream: true,
      body:
        `event: timeline\ndata: ${JSON.stringify({ events: pulseEvents })}\n\n` +
        `event: index_log\ndata: ${JSON.stringify({
          id: 'index-routes',
          step: 'complete',
          status: 'success',
          message: 'Indexed routes coverage repo',
          occurred_at: now,
        })}\n\ndata: [DONE]\n\n`,
    };
  }

  if (path.includes('/live-bot/room-bootstrap')) {
    return {
      session_id: path.split('/')[5],
      candidate_name: candidate.name,
      requisition_title: requisition.title,
      consent_status: path.includes('room-granted') ? 'granted' : 'pending',
      question_count: 3,
      resumed: true,
      transcript: [
        {
          speaker_role: 'interviewer',
          text: 'Welcome back to the deterministic coverage interview.',
          created_at: now,
        },
      ],
    };
  }
  if (path.includes('/live-bot/room-consent')) return { consent_status: 'granted' };
  if (path.includes('/live-bot/livekit-session')) {
    return { enabled: true, url: 'wss://livekit.example/routes', token: 'livekit-routes-token' };
  }
  if (path.includes('/live-bot/proctor-frame')) {
    return {
      analysis: {
        status: 'ok',
        attention_pct: 57,
        summary: 'Candidate looked away during synthetic frame sampling.',
      },
      flags: ['looking_away'],
    };
  }
  if (path.includes('/live-bot/room-integrity-event')) return { ok: true, recorded: 1 };
  if (path.includes('/live-bot/complete')) return { status: 'completed' };
  if (path.includes('/live-bot/turn')) {
    return { reply: 'Please describe how you would cover route-level branches.', done: false };
  }
  if (path.includes('/live-bot/transcript-append')) return { appended: true };

  if (path.match(/^\/api\/v1\/ta\/sessions\/monitor-error\/live-monitor$/)) {
    return { status: 500, body: { message: 'Synthetic live monitor load failure' } };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-monitor$/)) {
    const terminal = path.includes('session-completed');
    return {
      now: '2026-06-18T09:04:00.000Z',
      session: {
        ...sessions.find((s) => path.includes(s.id)),
        id: path.split('/')[5],
        status: terminal ? 'completed' : 'in_progress',
        candidate_name: candidate.name,
        requisition_title: requisition.title,
      },
      progress: {
        live: !terminal,
        question_index: terminal ? 2 : 1,
        attention: { attention_pct: terminal ? 88 : 63, glances: 2, pauses: 1 },
      },
      manifest: {
        candidate,
        requisition,
        question_count: 3,
        questions: [
          { section: 'Frontend', text: 'Explain route coverage.' },
          { competency: 'Testing', prompt: 'How would you test browser-only media branches?' },
          'Describe how to keep mocks deterministic.',
        ],
      },
      transcript: [
        {
          speaker_role: 'interviewer',
          text: 'Tell me how you would cover CandidateRoom.',
          created_at: '2026-06-18T09:01:00.000Z',
        },
        {
          speaker_role: 'candidate',
          text: 'I would fake media devices and route all room service calls.',
          created_at: '2026-06-18T09:02:00.000Z',
        },
      ],
      integrity: [
        {
          kind: 'gaze',
          type: 'looking_away',
          analysis: { detail: 'Looked away for deterministic coverage.' },
          created_at: '2026-06-18T09:03:00.000Z',
        },
        {
          kind: 'screen',
          flags: ['not_full_screen'],
          created_at: '2026-06-18T09:03:30.000Z',
        },
      ],
    };
  }

  if (path === '/api/v1/ta/dashboard') {
    return {
      requisitions: 2,
      candidates: 1,
      applications: 2,
      sessions: 3,
      pending_scorecards: 1,
      finalized: 1,
      dimensions: {
        source_mix: {
          requisitions: { mynexthire: 1, manual: 1 },
          candidates: { mynexthire: 1 },
          applications: { mynexthire: 2 },
        },
        applications_by_stage: {
          ready_for_interview: 1,
          scorecard_ready: 1,
          reviewed: 1,
        },
        sessions_by_status: { scheduled: 1, in_progress: 1, completed: 1 },
        sessions_by_consent: { pending: 1, granted: 2 },
        recent_mynexthire_applications: [
          {
            id: application.id,
            candidate_name: candidate.name,
            requisition_title: requisition.title,
            imported_at: now,
          },
        ],
        mynexthire: {
          configured: true,
          connector: {
            auth_type: 'bearer_token',
            settings: { config_source: 'app_connect' },
          },
          current_counts: { requisitions: 1, candidates: 1, applications: 2 },
          latest_sync: { status: 'success', records_read: 24, at: now },
        },
      },
    };
  }
  if (path === '/api/v1/ta/requisitions') return paged([requisition, staleRequisition]);
  if (path.match(/^\/api\/v1\/ta\/requisitions\/[^/]+$/)) {
    return path.includes(staleRequisition.id) ? staleRequisition : requisition;
  }
  if (path === '/api/v1/ta/candidates') return paged([candidate]);
  if (path.match(/^\/api\/v1\/ta\/candidates\/[^/]+$/)) return candidate;
  if (path === '/api/v1/ta/applications') return paged([application]);
  if (path.match(/^\/api\/v1\/ta\/applications\/[^/]+\/focus-areas$/)) {
    return paged([
      {
        id: 'focus-routes',
        title: 'Browser-only coverage',
        competency: 'Quality',
        expected_evidence: 'Explains media and EventSource branches.',
        priority: 1,
      },
    ]);
  }
  if (path.match(/^\/api\/v1\/ta\/applications\/[^/]+$/)) return application;
  if (path.includes('/precheck')) return { ...application, precheck_score: 94 };
  if (path.includes('/plans/generate')) return plans[0];
  if (path === '/api/v1/ta/plans') return paged(plans);
  if (path.match(/^\/api\/v1\/ta\/plans\/[^/]+/)) return plans[0];
  if (path === '/api/v1/ta/sessions') {
    return paged(sessions, { totalPages: 1 });
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/start$/)) {
    return { ...sessions[0], status: 'in_progress', consent_status: 'pending' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/schedule-teams$/)) {
    return { teams_join_url: 'https://teams.example/updated', status: 'scheduled' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/consent$/)) {
    return { consent_status: 'granted', consent_recorded_at: now };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/transcript-fetch$/)) {
    return { transcript_status: 'available', transcript_segments: 5 };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/transcript-upload$/)) {
    return { transcript_status: 'available' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/evaluations\/generate$/)) {
    return evaluations[0];
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/complete-interview$/)) {
    return { status: 'scorecard_ready', evaluation: evaluations[0], message: 'Ready' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/complete$/)) {
    return { status: 'completed' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/cancel$/)) {
    return { status: 'cancelled' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/status$/)) {
    return {
      enabled: true,
      status: 'joined',
      transcript_segments: 3,
      validation: {
        status: 'ok',
        checks: [{ capability: 'calendar', status: 'ok', records: 1 }],
      },
      events: [{ action: 'join', status: 'joined', graph_call_id: 'call-routes', created_at: now }],
    };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/manifest$/)) {
    return {
      questions: [{ section: 'Frontend', text: 'Explain route-level browser coverage.' }],
      candidate: { name: candidate.name },
      requisition: { title: requisition.title },
    };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/validate$/)) {
    return { status: 'ok', checks: [{ capability: 'livekit', status: 'ok' }] };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/join$/)) {
    return { status: 'joined' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/leave$/)) {
    return { status: 'left' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/room-link$/)) {
    if (method === 'DELETE') return { revoked: true };
    return {
      interview_room_url: 'https://interview.example/room/session-live?t=room-token',
      interview_room_expires_at: '2026-06-19T10:00:00.000Z',
      rotated: method === 'POST',
    };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/send-invite$/)) {
    return {
      interview_room_url: 'https://interview.example/room/session-live?t=room-token',
      interview_room_expires_at: '2026-06-19T10:00:00.000Z',
      email: { status: 'sent', recipient: candidate.email, redirected: true },
    };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/reinterview$/)) {
    return { ...sessions[0], id: 'session-next-round', status: 'scheduled' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+$/)) {
    const id = path.split('/').pop();
    return sessions.find((session) => session.id === id) || sessions[1];
  }
  if (path === '/api/v1/ta/evaluations') return paged(evaluations);
  if (path === '/api/v1/ta/settings') {
    return {
      retention_days: 90,
      live_bot_enabled: true,
      consent_required: true,
      transcript_retention_days: 180,
    };
  }
  if (path === '/api/v1/ta/retention/policy') return { days: 90, mode: 'standard' };
  if (path.includes('/api/v1/ta/retention/purge')) return { purged: method === 'POST' ? 1 : 0 };
  if (path === '/api/v1/ta/ats/connectors') {
    return [
      {
        provider: 'mynexthire',
        name: 'MyNextHire',
        status: 'active',
        base_url_configured: true,
        auth_type: 'bearer_token',
        auth_token_configured: true,
        ready_for_sync: true,
        settings: {
          config_source: 'app_connect',
          applications_path: '/core-apis/v1/tracker/offer-accepted-plus/list',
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
    ];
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
      dry_run: lower.includes('dry') || method === 'POST',
      records_read: 12,
      requisitions_imported: 1,
      candidates_imported: 1,
      applications_imported: 2,
      skipped: 0,
    };
  }
  if (path.match(/^\/api\/v1\/ta\/ats\/connectors\/[^/]+$/)) {
    return { provider: path.split('/').pop(), status: 'active', ready_for_sync: true };
  }
  if (path === '/api/v1/ta/audit') {
    return paged([
      {
        id: 'audit-routes',
        action: 'ats.scorecard_push',
        resource_type: 'evaluation',
        resource_id: 'eval-reviewed',
        actor_user_id: 'routes-coverage-user',
        metadata: { status: 'success' },
        created_at: now,
      },
    ]);
  }

  if (path === '/api/v1/app-connections') {
    return {
      connections: [
        {
          id: 'app-gh-routes',
          provider: 'github',
          status: 'active',
          account_email: 'routes@example.com',
          provider_user_id: 'routes-user',
          metadata: { login: 'routes-user' },
        },
      ],
    };
  }
  if (lower.includes('/pulse/app-connections/github/repositories')) {
    return {
      repositories: [
        {
          app_connection_id: 'app-gh-routes',
          full_name: 'MsysTechnologiesllc/aziron-ui',
          clone_url: 'https://github.com/MsysTechnologiesllc/aziron-ui.git',
          html_url: 'https://github.com/MsysTechnologiesllc/aziron-ui',
          default_branch: 'develop',
          private: true,
          language: 'JavaScript',
          account_email: 'routes@example.com',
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
          title: 'Review route coverage PR',
          status: 'new',
          severity: 'high',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          repo_url: 'https://github.com/MsysTechnologiesllc/aziron-ui',
          html_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/1001',
          git_connection_id: 'conn-routes',
          author_login: 'routes-user',
          created_at: now,
        },
        {
          id: 'inbox-issue',
          item_type: 'issue',
          title: 'Investigate route coverage gap',
          status: 'queued',
          severity: 'medium',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          repo_url: 'https://github.com/MsysTechnologiesllc/aziron-ui',
          html_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/issues/1000',
          git_connection_id: 'conn-routes',
          author_login: 'routes-user',
          created_at: now,
        },
      ],
    };
  }
  if (path === '/api/v1/pulse/sessions') {
    return {
      sessions: [
        pulseSession('pulse-session-pr'),
        pulseSession('pulse-session-fix'),
        pulseSession('pulse-session-rca'),
        pulseSession('pulse-session-failed'),
      ],
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/events$/)) {
    return { events: pulseEvents };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/pr-review$/)) {
    return {
      summary: 'Review completed with actionable route findings.',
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
            finding_id: 'finding-routes',
            severity: 'medium',
            path: 'src/pages/interview/CandidateRoom.jsx',
            line: 340,
            body: 'Exercise candidate room route branches.',
            fix_mode: 'fix_session',
            fix_prompt: 'Add deterministic E2E coverage.',
          },
        ],
      },
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/rca$/)) {
    return { root_cause: 'Synthetic deterministic RCA', confidence: 'high' };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/fix$/)) {
    return {
      branch_name: 'codex/e2e-interview-pulse-routes-coverage',
      metadata: {
        workspace: {
          pulse_id: 'workspace-routes',
          branch_name: 'codex/e2e-interview-pulse-routes-coverage',
          llm_model: 'gpt-5-codex',
        },
      },
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/context$/)) {
    return { bundles: [{ id: 'ctx-routes', bundle_type: 'rca', token_estimate: 1200 }] };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/evidence$/)) {
    return { evidence: [{ id: 'ev-routes', kind: 'command', summary: 'Playwright passed' }] };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/changes$/)) {
    return {
      base: 'develop',
      head: 'codex/e2e-interview-pulse-routes-coverage',
      files: [
        { path: 'e2e/e2e-interview-pulse-routes-coverage.spec.js', additions: 180, deletions: 0 },
        {
          path: 'e2e/fixtures/interview-pulse-routes-coverage-exerciser.jsx',
          additions: 260,
          deletions: 0,
        },
      ],
      diffs: [
        {
          path: 'e2e/e2e-interview-pulse-routes-coverage.spec.js',
          unified: '@@ -0,0 +1 @@\n+routes coverage spec',
        },
      ],
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/branches$/)) {
    return {
      branches: [
        { name: 'develop', sha: 'abcdef1', committed_at: now, is_default: true },
        { name: 'release/routes', sha: 'fedcba1', committed_at: now },
      ],
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/cancel$/)) {
    return { status: 'cancelled' };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/findings\/[^/]+\/fix$/)) {
    return { id: 'pulse-session-fix-from-finding' };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/retrigger$/)) {
    return { id: 'pulse-session-rerun' };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+$/)) {
    return pulseSession(path.split('/').pop());
  }
  if (path === '/api/v1/pulse/sessions/pr-review') return pulseSession('pulse-session-pr-new');
  if (path === '/api/v1/pulse/sessions/rca') return pulseSession('pulse-session-rca-new');
  if (path === '/api/v1/pulse/sessions/fix') {
    return {
      id: 'pulse-session-fix-new',
      flow_definition_id: 'flow-routes',
      flow_run_id: 'run-routes',
    };
  }
  if (path === '/api/v1/pulse/sessions/cancel-all') return { stopped: 2 };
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
          id: 'conn-routes',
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
  if (path.match(/^\/api\/v1\/pulse\/git-connections\/[^/]+\/branches$/)) {
    return { branches: ['develop', 'main', 'release/routes'] };
  }
  if (path.match(/^\/api\/v1\/pulse\/git-connections\/[^/]+\/backfill-inbox$/)) {
    return { inserted: 1, updated: 1, pull_requests: 1, issues: 1 };
  }
  if (path.includes('/pulse/git-connections/from-app-connection')) {
    return {
      id: 'conn-routes-2',
      repo_full_name: 'MsysTechnologiesllc/aziron-ui',
      default_branch: 'develop',
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/git-connections\/[^/]+$/)) {
    return method === 'DELETE'
      ? { deleted: true }
      : { id: path.split('/').pop(), repo_full_name: 'MsysTechnologiesllc/aziron-ui' };
  }
  if (path === '/api/v1/pulse/repo-intelligence') {
    return {
      repositories: [
        {
          id: 'repo-routes',
          git_connection_id: 'conn-routes',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          status: 'ready',
          file_count: 768,
          symbol_count: 1200,
          edge_count: 480,
          last_indexed_at: now,
          metadata: { index_mode: 'fresh', total_s: 7.2, repo_path: '/tmp/hidden' },
        },
      ],
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/repo-intelligence\/[^/]+\/index$/)) {
    return { queued: true, index_log_id: 'index-routes' };
  }
  if (path.includes('/pulse/repo-intelligence/suggestions')) {
    if (path.includes('/approve')) return { status: 'approved' };
    if (path.includes('/reject')) return { status: 'rejected' };
    return {
      suggestions: [
        {
          id: 'suggestion-routes',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          source: 'github_activity',
          confidence: 0.91,
        },
      ],
    };
  }
  if (path.includes('/pulse/repo-intelligence/dependencies')) {
    return {
      dependencies: [
        {
          id: 'dep-routes',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          package_name: 'react',
          current_version: '19.1.1',
        },
      ],
    };
  }
  if (path.includes('/pulse/repo-intelligence/links')) {
    return { links: [], id: 'link-routes' };
  }
  if (path === '/api/v1/pulse/flows/flow-routes') {
    return {
      id: 'flow-routes',
      name: 'Routes Coverage Flow',
      graph: {
        nodes: [
          { id: 'architect', mode: 'architect', label: 'Architect' },
          { id: 'rca', mode: 'rca', label: 'RCA' },
          { id: 'coder', mode: 'coder', label: 'Coder' },
          { id: 'qa', mode: 'qa', label: 'QA' },
          { id: 'reviewer', mode: 'reviewer', label: 'Reviewer' },
        ],
        edges: [
          { source: 'architect', target: 'rca' },
          { source: 'rca', target: 'coder' },
          { source: 'coder', target: 'qa' },
          { source: 'qa', target: 'reviewer' },
        ],
      },
    };
  }
  if (path === '/api/v1/pulse/flow-runs') {
    return { runs: [flowRunPayload('run-routes').run, flowRunPayload('run-complete').run] };
  }
  if (path.match(/^\/api\/v1\/pulse\/flow-runs\/[^/]+\/cancel$/)) {
    return { status: 'cancelled' };
  }
  if (path.match(/^\/api\/v1\/pulse\/flow-runs\/[^/]+$/)) {
    return flowRunPayload(path.split('/').pop());
  }

  if (path === '/api/v1/files/extract') {
    return { text: '# Extracted JD\nBuild deterministic route coverage.' };
  }

  return {
    ok: true,
    id: 'routes-coverage-id',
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
    refreshToken: 'routes-refresh',
    expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    user: {
      id: 'routes-coverage-user',
      email: 'routes.coverage@example.com',
      name: 'Routes Coverage User',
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
      accept.includes('text/event-stream')
    ) {
      const response = routeBodyFor(url, method);
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: response.stream ? response.body : `data: ${JSON.stringify(response)}\n\ndata: [DONE]\n\n`,
      });
    }

    const response = routeBodyFor(url, method);
    if (typeof response.status === 'number') return json(route, response.body, response.status);
    return json(route, response);
  });
}

test.describe('Interview and Pulse route coverage exerciser', () => {
  test('renders targeted interview and pulse routes with deterministic mocks', async ({ page }) => {
    test.setTimeout(180000);
    await seedAuth(page);
    await installRoutes(page);
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseInterviewPulseRoutesCoverage } = await import(
        '/e2e/fixtures/interview-pulse-routes-coverage-exerciser.jsx'
      );
      return exerciseInterviewPulseRoutesCoverage();
    });

    expect(summary.failures, JSON.stringify(summary, null, 2)).toEqual([]);
    expect(summary.rendered, JSON.stringify(summary, null, 2)).toBeGreaterThanOrEqual(10);
    expect(summary.interactions, JSON.stringify(summary, null, 2)).toBeGreaterThan(20);
    expect(summary.coveredModules, JSON.stringify(summary, null, 2)).toEqual(
      expect.arrayContaining([
        'src/pages/interview/SessionDetail.jsx',
        'src/pages/interview/CandidateRoom.jsx',
        'src/pages/interview/InterviewSettings.jsx',
        'src/pages/interview/InterviewDashboard.jsx',
        'src/pages/interview/Sessions.jsx',
        'src/pages/interview/SessionLiveMonitor.jsx',
        'src/components/pulse/PulseRepoManager.jsx',
        'src/pages/Pulse/PulseSessionDetail.jsx',
        'src/pages/Pulse/PulseDashboard.jsx',
        'src/pages/Pulse/PulseFlowRunDetail.jsx',
      ])
    );
  });
});
