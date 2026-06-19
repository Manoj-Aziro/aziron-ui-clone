// @ts-check
/* global URL, window */
import { Buffer } from 'node:buffer';
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const now = '2026-06-18T09:00:00.000Z';

const adminGroups = [
  'admin',
  'az_pulse_admin',
  'az_pulse_user',
  'az_ta_admin',
  'az_ta_recruiter',
  'aziron_engineering',
  'ar_admin',
];

function fakeJwt(groups = adminGroups) {
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    exp,
    user_id: 'branch-sweep-user',
    groups,
  })}.e2e`;
}

const candidate = {
  id: 'cand-branch',
  name: 'Anika Branch Sweep',
  email: 'anika.branch@example.com',
  phone: '+91 90000 77777',
  skills: ['React', 'Istanbul', 'Pulse', 'Playwright', 'Redux'],
  external_source: 'mynexthire',
  external_id: 'MNH-CAND-BRANCH',
  resume_url: 'mnh://resume/cand-branch',
  cv_file_name: 'Anika-Branch-Sweep.pdf',
  cv_text: 'Built deterministic frontend coverage for interview workflows.',
  experience_claims: ['Led a coverage program', 'Improved branch coverage'],
  created_at: now,
};

const manualCandidate = {
  id: 'cand-manual',
  name: 'Manual Candidate',
  email: 'manual.candidate@example.com',
  phone: '',
  skills: 'Quality, Accessibility',
  resume_url: '',
  created_at: '2026-06-17T09:00:00.000Z',
};

const requisition = {
  id: 'req-branch',
  title: 'Frontend Coverage Engineer',
  department: 'Engineering',
  location: 'Remote',
  status: 'open',
  external_source: 'mynexthire',
  external_id: 'MNH-REQ-BRANCH',
  description: '# Coverage Engineer\nOwn branch coverage and UI verification.',
  jd_text: 'Own branch coverage and UI verification.',
  must_have_criteria: ['React testing', 'Mocked API design'],
  created_at: now,
};

const manualRequisition = {
  id: 'req-manual',
  title: 'QA Automation Lead',
  department: 'Quality',
  location: '',
  status: 'on_hold',
  description: '',
  created_at: '2026-06-16T09:00:00.000Z',
};

const application = {
  id: 'app-branch',
  candidate_id: candidate.id,
  requisition_id: requisition.id,
  status: 'scorecard_ready',
  stage: 'scorecard_ready',
  precheck_score: 88,
  precheck_summary: {
    strengths: ['Coverage architecture', 'Browser mocks'],
    gaps: ['Needs backend observability examples'],
    unclear_claims: ['Exact ownership of Pulse timelines'],
  },
  created_at: now,
};

const missingScoreApplication = {
  ...application,
  id: 'app-missing-score',
  precheck_score: null,
  precheck_summary: null,
  status: 'ready_for_interview',
  stage: 'ready_for_interview',
};

const sessions = [
  {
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
    interview_room_status: 'none',
    created_at: now,
  },
  {
    id: 'session-in-progress',
    application_id: application.id,
    interview_type: 'system_design',
    status: 'in_progress',
    consent_status: 'granted',
    transcript_status: 'available',
    scheduled_at: '2026-06-18T10:00:00.000Z',
    duration_minutes: 75,
    timezone: 'Asia/Kolkata',
    teams_join_url: 'https://teams.example/in-progress',
    interview_room_status: 'active',
    interview_room_link_active: true,
    interview_room_url: 'https://interview.example/room/session-in-progress?t=token',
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
    scheduled_at: '2026-06-17T10:00:00.000Z',
    completed_at: '2026-06-17T11:00:00.000Z',
    duration_minutes: 45,
    timezone: 'Asia/Kolkata',
    created_at: '2026-06-17T09:00:00.000Z',
  },
  {
    id: 'session-cancelled',
    application_id: missingScoreApplication.id,
    interview_type: 'managerial',
    status: 'cancelled',
    consent_status: 'pending',
    transcript_status: 'missing',
    scorecard_status: 'none',
    scheduled_at: '2026-06-16T10:00:00.000Z',
    duration_minutes: 30,
    timezone: 'Asia/Kolkata',
    created_at: '2026-06-16T09:00:00.000Z',
  },
];

const evaluations = [
  {
    id: 'eval-branch',
    session_id: 'session-completed',
    application_id: application.id,
    overall_score: 81,
    recommendation: 'advance',
    reviewer_status: 'pending',
    status: 'draft',
    created_at: '2026-06-17T12:00:00.000Z',
  },
  {
    id: 'eval-missing-score',
    session_id: 'session-in-progress',
    application_id: missingScoreApplication.id,
    overall_score: null,
    recommendation: '',
    reviewer_status: 'pending',
    status: 'draft',
    created_at: now,
  },
];

const plans = [
  {
    id: 'plan-branch',
    application_id: application.id,
    title: 'Branch sweep interview plan',
    question_plan: [
      { section: 'Coverage', prompt: 'How would you hit loading, empty, and error branches?' },
    ],
    rubric: { coverage: 'Names deterministic browser and API mocks.' },
    claim_coverage: ['React testing', 'Pulse timeline'],
    status: 'draft',
  },
  {
    id: 'plan-approved',
    application_id: application.id,
    title: 'Approved coverage plan',
    question_plan: [{ prompt: 'Explain missed branch diagnosis.' }],
    rubric: { evidence: 'Specific examples required.' },
    claim_coverage: [],
    status: 'approved',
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

function scenarioFlags(scenario) {
  const value = String(scenario || '').toLowerCase();
  return {
    empty: value.includes('empty'),
    loading: value.includes('loading'),
    error: value.includes('error'),
    restricted: value.includes('restricted'),
    missingScores: value.includes('missing-score') || value.includes('missing-scores'),
    noTimeline: value.includes('no-timeline'),
    denseTimeline: value.includes('dense') || value.includes('in-progress') || value.includes('running'),
    failed: value.includes('failed'),
    completed: value.includes('completed'),
    inProgress: value.includes('in-progress') || value.includes('running'),
  };
}

function listRows(rows, flags) {
  if (flags.empty) return [];
  return rows;
}

function branchApplication(flags) {
  return flags.missingScores ? missingScoreApplication : application;
}

function sessionById(id, flags) {
  if (id?.includes('completed')) return sessions[2];
  if (id?.includes('cancelled') || id?.includes('failed')) {
    return {
      ...sessions[3],
      id,
      status: flags.failed ? 'cancelled' : sessions[3].status,
      cancellation_reason: flags.failed ? 'Runner failed before interview completion' : '',
    };
  }
  if (id?.includes('scheduled')) return sessions[0];
  return sessions[1];
}

function pulseSession(id, flags = scenarioFlags('')) {
  const status = flags.failed
    ? 'failed'
    : flags.completed
      ? 'completed'
      : flags.inProgress
        ? 'running'
        : id?.includes('queued')
          ? 'queued'
          : 'completed';
  const type = id?.includes('pr') ? 'pr_review' : id?.includes('fix') ? 'fix' : 'rca';
  return {
    id,
    title: `Branch sweep ${id}`,
    session_type: type,
    status,
    repo_full_name: 'MsysTechnologiesllc/aziron-ui',
    repo_url: 'https://github.com/MsysTechnologiesllc/aziron-ui',
    branch_name: 'codex/e2e-interview-pulse-branch-sweep-coverage',
    pr_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/1101',
    trigger_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/issues/1100',
    inbox_item_id: 'inbox-branch',
    flow_run_id: id?.includes('flow-stage') ? 'run-branch-running' : undefined,
    flow_node_id: id?.includes('flow-stage') ? 'coder' : undefined,
    created_at: now,
    completed_at: status === 'completed' ? '2026-06-18T09:15:00.000Z' : undefined,
    error_message: status === 'failed' ? 'Synthetic Pulse failure for branch coverage' : '',
    metadata: {
      model: 'gpt-5-codex',
      ide: status === 'running' ? { runner_pod: 'branch-runner', port: 8080 } : undefined,
      workspace: {
        pulse_id: status === 'running' ? 'workspace-branch' : '',
        branch_name: 'codex/e2e-interview-pulse-branch-sweep-coverage',
        llm_model: 'gpt-5-codex',
      },
    },
  };
}

function denseEvents() {
  const base = [
    {
      id: 'evt-created',
      event_type: 'session.created',
      title: 'Session created',
      message: 'Branch sweep session created.',
      status: 'success',
      occurred_at: '2026-06-18T09:00:00.000Z',
    },
    {
      id: 'evt-queued',
      event_type: 'session.queued',
      title: 'Queued for runner',
      message: '',
      status: 'queued',
      occurred_at: '2026-06-18T09:00:10.000Z',
    },
    {
      id: 'evt-plan',
      event_type: 'agent.thought',
      title: 'Plan',
      message: JSON.stringify({
        tool: 'update_todo_list',
        todos: [
          { content: 'Render empty states', status: 'completed' },
          { content: 'Exercise missing score branches', status: 'in_progress' },
          { content: 'Validate dense timeline', status: 'pending' },
        ],
      }),
      status: 'success',
      occurred_at: '2026-06-18T09:01:00.000Z',
    },
    {
      id: 'evt-read',
      event_type: 'agent.thought',
      title: 'Read files',
      message: JSON.stringify({
        tool: 'read_file',
        batchFiles: [
          { path: 'src/pages/interview/ApplicationDetail.jsx' },
          { path: 'src/pages/Pulse/PulseSessionDetail.jsx' },
          { path: 'src/lib/pulseTimeline.js' },
        ],
      }),
      status: 'success',
      occurred_at: '2026-06-18T09:02:00.000Z',
    },
    {
      id: 'evt-search',
      event_type: 'agent.thought',
      title: 'Search',
      message: JSON.stringify({ tool: 'search_files', query: 'missing scores dense timeline' }),
      status: 'success',
      occurred_at: '2026-06-18T09:03:00.000Z',
    },
    {
      id: 'evt-edit',
      event_type: 'agent.thought',
      title: 'Edit',
      message: JSON.stringify({
        tool: 'apply_diff',
        path: 'e2e/fixtures/interview-pulse-branch-sweep-coverage-exerciser.jsx',
        diff:
          '<<<<<<< SEARCH\n:start_line:10\n-------\nold branch\n=======\nnew branch\n>>>>>>> REPLACE',
      }),
      status: 'success',
      occurred_at: '2026-06-18T09:04:00.000Z',
    },
    {
      id: 'evt-command',
      event_type: 'agent.thought',
      title: 'Command',
      message: JSON.stringify({
        tool: 'execute_command',
        command: 'npm run test:e2e -- e2e-interview-pulse-branch-sweep-coverage.spec.js',
      }),
      status: 'success',
      metadata: {
        tokens_in: 1800,
        tokens_out: 450,
        cost: 0.18,
        files: ['src/pages/interview/Sessions.jsx', { path: 'src/pages/Pulse/PulseDashboard.jsx' }],
        files_total: 2,
        details: ['status: pass', 'coverage: branch sweep'],
      },
      occurred_at: '2026-06-18T09:05:00.000Z',
    },
    {
      id: 'evt-mcp',
      event_type: 'agent.thought',
      title: 'MCP',
      message: JSON.stringify({
        type: 'use_mcp_tool',
        toolName: 'github_pr_view',
        arguments: { query: 'branch sweep' },
      }),
      status: 'success',
      occurred_at: '2026-06-18T09:06:00.000Z',
    },
    {
      id: 'evt-warning',
      event_type: 'runner.requeued',
      title: 'Runner went down and requeue timed out',
      message: 'The warm runner was recycled.',
      status: 'failed',
      occurred_at: '2026-06-18T09:07:00.000Z',
    },
    {
      id: 'evt-complete',
      event_type: 'session.completed',
      title: 'Pull request opened',
      message: 'Branch sweep PR opened.',
      status: 'completed',
      occurred_at: '2026-06-18T09:08:00.000Z',
    },
  ];

  return base.concat(
    Array.from({ length: 8 }, (_, index) => ({
      id: `evt-extra-${index}`,
      event_type: index % 2 ? 'agent.thought' : 'command.finished',
      title: index % 2 ? 'Agent reasoning' : 'Validation',
      message:
        index % 2
          ? `Reasoning step ${index} for dense timeline grouping.`
          : `Validation command ${index} completed.`,
      status: index === 5 ? 'error' : 'success',
      occurred_at: `2026-06-18T09:${String(10 + index).padStart(2, '0')}:00.000Z`,
    }))
  );
}

function timelineEvents(flags) {
  if (flags.noTimeline) return [];
  if (flags.failed) {
    return denseEvents().concat({
      id: 'evt-terminal-failed',
      event_type: 'session.failed',
      title: 'Session failed',
      message: 'Synthetic failed branch.',
      status: 'failed',
      occurred_at: '2026-06-18T09:20:00.000Z',
    });
  }
  if (flags.denseTimeline) return denseEvents();
  return denseEvents().slice(0, 4);
}

function flowRunPayload(runId, flags) {
  const status = flags.failed
    ? 'failed'
    : flags.completed || runId.includes('complete')
      ? 'completed'
      : 'running';
  return {
    run: {
      id: runId,
      flow_definition_id: 'flow-branch',
      title: status === 'failed' ? 'Failed branch sweep flow' : 'Branch sweep autonomous fix',
      status,
      current_node_id: status === 'running' ? 'coder' : 'reviewer',
      cycle_count: status === 'completed' ? 2 : 1,
      branch_name: 'codex/e2e-interview-pulse-branch-sweep-coverage',
      repo_full_name: 'MsysTechnologiesllc/aziron-ui',
      trigger_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/issues/1100',
      pr_url: status === 'completed' ? 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/1101' : '',
      summary:
        status === 'completed'
          ? 'Branch sweep coverage completed. QA PASS and reviewer APPROVE.'
          : '',
      error_message: status === 'failed' ? 'Flow runner failed after RCA stage' : '',
      created_at: now,
    },
    memory: [
      '# Architect',
      'Plan a focused branch sweep for interview and Pulse pages.',
      '# RCA',
      'Root cause: missing empty, failed, and dense timeline branches [src/lib/pulseTimeline.js:413].',
      '# QA',
      status === 'failed' ? 'Verdict: FAIL - synthetic failure branch.' : 'Verdict: PASS - mocked E2E branch sweep.',
      '# Reviewer',
      status === 'completed' ? 'Verdict: APPROVE - coverage is deterministic.' : 'Verdict: REQUEST CHANGES.',
    ].join('\n\n'),
    stages: [
      {
        id: 'stage-architect',
        node_id: 'architect',
        mode: 'architect',
        session_id: 'pulse-flow-stage-architect',
        status: 'completed',
        started_at: '2026-06-18T09:00:00.000Z',
        completed_at: '2026-06-18T09:01:00.000Z',
      },
      {
        id: 'stage-rca',
        node_id: 'rca',
        mode: 'rca',
        session_id: 'pulse-flow-stage-rca',
        status: status === 'failed' ? 'failed' : 'completed',
        started_at: '2026-06-18T09:01:00.000Z',
        completed_at: '2026-06-18T09:03:00.000Z',
      },
      {
        id: 'stage-coder',
        node_id: 'coder',
        mode: 'coder',
        session_id: 'pulse-flow-stage-coder',
        status: status === 'running' ? 'running' : status === 'completed' ? 'completed' : 'queued',
        started_at: '2026-06-18T09:04:00.000Z',
      },
      {
        id: 'stage-qa',
        node_id: 'qa',
        mode: 'qa',
        session_id: 'pulse-flow-stage-qa',
        status: status === 'completed' ? 'completed' : 'queued',
        started_at: '2026-06-18T09:06:00.000Z',
      },
      {
        id: 'stage-reviewer',
        node_id: 'reviewer',
        mode: 'reviewer',
        session_id: 'pulse-flow-stage-reviewer',
        status: status === 'completed' ? 'completed' : 'queued',
        started_at: '2026-06-18T09:08:00.000Z',
      },
    ],
  };
}

function maybeRestricted(flags, path) {
  if (!flags.restricted) return null;
  if (path.startsWith('/api/v1/pulse')) {
    return {
      status: 403,
      body: { message: "You don't have permission to perform this action." },
    };
  }
  return null;
}

function routeBodyFor(url, method = 'GET', scenario = 'default') {
  const flags = scenarioFlags(scenario);
  const lower = url.toLowerCase();
  const parsed = new URL(url);
  const path = parsed.pathname.toLowerCase();
  const restricted = maybeRestricted(flags, path);
  if (restricted) return restricted;

  if (flags.loading && method === 'GET' && !path.includes('/events/stream')) {
    return {
      delay: 900,
      body: routeBodyFor(url, method, scenario.replace(/loading/gi, 'default')),
    };
  }

  if (lower.includes('/events/stream') || lower.includes('/index/stream')) {
    const events = timelineEvents(flags);
    return {
      stream: true,
      body:
        `event: timeline\ndata: ${JSON.stringify({ events })}\n\n` +
        `event: index_log\ndata: ${JSON.stringify({
          id: 'index-branch',
          step: flags.failed ? 'failed' : 'complete',
          status: flags.failed ? 'failed' : 'success',
          message: flags.noTimeline ? 'No timeline events emitted' : 'Indexed branch sweep repo',
          occurred_at: now,
        })}\n\ndata: [DONE]\n\n`,
    };
  }

  if (flags.error && method === 'GET' && (path.includes('/ta/') || path.includes('/pulse/'))) {
    return { status: 500, body: { message: 'Synthetic branch sweep load failure' } };
  }

  if (path === '/api/v1/ta/requisitions') {
    if (method === 'POST') return { ...manualRequisition, id: 'req-created' };
    return paged(listRows([requisition, manualRequisition], flags));
  }
  if (path.match(/^\/api\/v1\/ta\/requisitions\/[^/]+$/)) {
    if (method === 'DELETE') return { deleted: true };
    if (method === 'PUT') return { ...manualRequisition, status: 'closed' };
    return path.includes('manual') ? manualRequisition : requisition;
  }
  if (path.includes('/ta/requisitions/') && path.includes('/extract')) {
    return { extracted: true, must_have_criteria: ['React testing'] };
  }

  if (path === '/api/v1/ta/candidates') {
    if (method === 'POST') return { ...manualCandidate, id: 'cand-created' };
    return paged(listRows([candidate, manualCandidate], flags));
  }
  if (path.match(/^\/api\/v1\/ta\/candidates\/[^/]+\/cv-upload$/)) return { uploaded: true };
  if (path.match(/^\/api\/v1\/ta\/candidates\/[^/]+\/cv-download$/)) {
    return { filename: 'candidate.pdf', content: 'branch sweep cv' };
  }
  if (path.match(/^\/api\/v1\/ta\/candidates\/[^/]+$/)) {
    if (method === 'DELETE') return { deleted: true };
    if (method === 'PUT') return { ...manualCandidate, name: 'Updated Candidate' };
    return path.includes('manual') ? manualCandidate : candidate;
  }

  if (path === '/api/v1/ta/applications') {
    if (method === 'POST') return { ...application, id: 'app-created' };
    return paged(listRows([branchApplication(flags), missingScoreApplication], flags));
  }
  if (path.match(/^\/api\/v1\/ta\/applications\/[^/]+\/focus-areas$/)) {
    if (method === 'POST') return { id: 'focus-created', title: 'Coverage branches' };
    return paged(
      flags.missingScores || flags.empty
        ? []
        : [
            {
              id: 'focus-branch',
              title: 'Missing score handling',
              competency: 'Quality',
              expected_evidence: 'Explains nullish precheck score and missing summary.',
              priority: 2,
            },
          ]
    );
  }
  if (path.match(/^\/api\/v1\/ta\/applications\/[^/]+\/precheck$/)) {
    return flags.missingScores ? { precheck_score: null } : { score: 92, precheck_score: 92 };
  }
  if (path.match(/^\/api\/v1\/ta\/applications\/[^/]+\/plans\/generate$/)) {
    return plans[0];
  }
  if (path.match(/^\/api\/v1\/ta\/applications\/[^/]+$/)) {
    if (method === 'PUT') return { ...branchApplication(flags), status: 'reviewed' };
    return path.includes('missing') ? missingScoreApplication : branchApplication(flags);
  }
  if (path === '/api/v1/ta/plans') return paged(flags.missingScores || flags.empty ? [] : plans);
  if (path.match(/^\/api\/v1\/ta\/plans\/[^/]+\/approve$/)) return { ...plans[0], status: 'approved' };
  if (path.match(/^\/api\/v1\/ta\/plans\/[^/]+$/)) return { ...plans[0], title: 'Saved plan' };

  if (path === '/api/v1/ta/sessions') {
    if (method === 'POST') return sessions[0];
    return paged(listRows(sessions, flags));
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/start$/)) {
    return { ...sessions[0], status: 'in_progress' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/complete-interview$/)) {
    return flags.missingScores
      ? { status: 'needs_review', message: 'Transcript needs manual review' }
      : { status: 'scorecard_ready', evaluation: evaluations[0], message: 'Ready' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/complete$/)) return { status: 'completed' };
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/cancel$/)) return { status: 'cancelled' };
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/schedule-teams$/)) {
    return flags.missingScores
      ? { teams_status: 'manual_setup_required', message: 'Manual Teams setup required' }
      : { teams_status: 'graph_created', teams_join_url: 'https://teams.example/branch' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/consent$/)) return { consent_status: 'granted' };
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/transcript-fetch$/)) {
    return flags.missingScores ? { status: 'missing' } : { transcript_status: 'available' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/transcript-upload$/)) {
    return { transcript_status: 'available' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/evaluations\/generate$/)) {
    return flags.missingScores ? evaluations[1] : evaluations[0];
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/status$/)) {
    return {
      enabled: !flags.restricted,
      status: flags.failed ? 'left' : 'joined',
      transcript_segments: flags.noTimeline ? 0 : 4,
      validation: {
        status: flags.failed ? 'failed' : 'ok',
        checks: [{ capability: 'livekit', status: flags.failed ? 'failed' : 'ok' }],
      },
      events: [
        { action: 'join', status: 'joined', graph_call_id: 'graph-branch', created_at: now },
        { action: 'leave', status: 'left', created_at: '2026-06-18T09:30:00.000Z' },
      ],
    };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/manifest$/)) {
    return flags.noTimeline
      ? { status: 'empty', questions: [] }
      : {
          status: 'ready',
          questions: [{ section: 'Coverage', text: 'Explain branch coverage.' }],
          candidate: { name: candidate.name },
          requisition: { title: requisition.title },
        };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/validate$/)) {
    return { status: flags.failed ? 'failed' : 'ok', checks: [{ capability: 'calendar', status: 'ok' }] };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/join$/)) return { status: 'joined' };
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/live-bot\/leave$/)) return { status: 'left' };
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/room-link$/)) {
    if (method === 'DELETE') return { revoked: true };
    return {
      interview_room_url: 'https://interview.example/room/session-in-progress?t=token',
      interview_room_expires_at: '2026-06-19T11:00:00.000Z',
      rotated: method === 'POST',
    };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/send-invite$/)) {
    return flags.missingScores
      ? { email: { status: 'not_configured' } }
      : { email: { status: 'sent', recipient: candidate.email, redirected: true } };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+\/reinterview$/)) {
    return { ...sessions[0], id: 'session-next-round' };
  }
  if (path.match(/^\/api\/v1\/ta\/sessions\/[^/]+$/)) {
    return sessionById(path.split('/').pop(), flags);
  }
  if (path === '/api/v1/ta/evaluations') return paged(flags.missingScores ? [evaluations[1]] : evaluations);

  if (path === '/api/v1/ta/settings') {
    return {
      retention_days: flags.missingScores ? null : 90,
      live_bot_enabled: !flags.restricted,
      consent_required: true,
      transcript_retention_days: 180,
      score_rubric: flags.missingScores ? null : { communication: 5, technical: 5 },
      teams: { graph_configured: !flags.missingScores, organizer_configured: true },
      model: { endpoint_configured: true, model_name: 'gpt-5-codex' },
      documents: { docling_configured: true, malware_scan_configured: !flags.missingScores },
    };
  }
  if (path === '/api/v1/ta/retention/policy') return { days: 90, mode: 'standard' };
  if (path.includes('/api/v1/ta/retention/purge')) return { purged: method === 'POST' ? 2 : 0 };
  if (path === '/api/v1/ta/ats/connectors') {
    return flags.empty
      ? []
      : [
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
              requisitions_path: '/core-apis/v1/requisitions',
              candidates_path: '/core-apis/v1/candidates',
              applications_path: '/core-apis/v1/applications',
            },
            last_sync: { status: 'success', records_read: 24, at: now },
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
      status: flags.failed ? 'failed' : 'ok',
      checks: [
        { capability: 'requisitions', status: 'ok', records: 3 },
        { capability: 'push_scorecard', status: flags.missingScores ? 'failed' : 'ok', error: 'no permission' },
      ],
    };
  }
  if (lower.includes('/api/v1/ta/ats/') && lower.includes('/sync')) {
    return {
      status: method === 'POST' ? 'dry_run' : 'success',
      dry_run: lower.includes('dry') || method === 'POST',
      records_read: 12,
      requisitions_imported: 1,
      candidates_imported: 1,
      applications_imported: 2,
      skipped: flags.missingScores ? 2 : 0,
    };
  }
  if (path.match(/^\/api\/v1\/ta\/ats\/connectors\/[^/]+$/)) {
    return { provider: path.split('/').pop(), status: 'active', ready_for_sync: true };
  }
  if (path === '/api/v1/files/extract') return { text: '# Extracted JD\nBranch coverage role.' };

  if (path === '/api/v1/pulse/dashboard') {
    return {
      inbox_open: flags.empty ? 0 : 4,
      pr_reviews: flags.empty ? 0 : 3,
      active_sessions: flags.empty ? 0 : 2,
      rcas_completed: flags.empty ? 0 : 6,
      completed_sessions: flags.empty ? 0 : 8,
      failed_sessions: flags.failed ? 3 : 1,
      fix_sessions: flags.empty ? 0 : 2,
      indexed_repos: flags.empty ? 0 : 1,
      repositories: flags.empty ? 0 : 2,
      repo_links: flags.empty ? 0 : 1,
      indexed_symbols: flags.empty ? 0 : 1240,
    };
  }
  if (path === '/api/v1/pulse/inbox') {
    return {
      items: listRows(
        [
          {
            id: 'inbox-branch',
            item_type: 'pull_request',
            title: 'Review branch sweep PR',
            status: 'new',
            severity: 'high',
            repo_full_name: 'MsysTechnologiesllc/aziron-ui',
            repo_url: 'https://github.com/MsysTechnologiesllc/aziron-ui',
            html_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/1101',
            git_connection_id: 'conn-branch',
            author_login: 'branch-user',
            created_at: now,
          },
          {
            id: 'inbox-incident',
            item_type: 'incident',
            title: 'Pulse timeline branch gap',
            status: 'queued',
            severity: 'medium',
            repo_full_name: 'MsysTechnologiesllc/aziron-ui',
            html_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/issues/1100',
            git_connection_id: 'conn-branch',
            created_at: '2026-06-18T08:00:00.000Z',
          },
        ],
        flags
      ),
    };
  }
  if (path === '/api/v1/pulse/sessions') {
    return {
      sessions: listRows(
        [
          pulseSession('pulse-pr-completed', { completed: true }),
          pulseSession('pulse-fix-in-progress', { inProgress: true }),
          pulseSession('pulse-rca-failed', { failed: true }),
          pulseSession('pulse-flow-stage-coder', { inProgress: true }),
        ],
        flags
      ),
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/events$/)) {
    return { events: timelineEvents(flags) };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/pr-review$/)) {
    return {
      summary: flags.noTimeline ? '' : 'Review found branch coverage gaps.',
      verdict: flags.failed ? 'changes_requested' : 'request_changes',
      review_status: flags.completed ? 'posted' : 'draft',
      posted_at: flags.completed ? '2026-06-18T09:20:00.000Z' : '',
      findings: {
        comment_mapping: {
          inline_comments_count: flags.noTimeline ? 0 : 2,
          suggested_changes_count: 1,
          fix_session_candidates: 1,
          skipped_count: flags.missingScores ? 1 : 0,
        },
        comments: flags.noTimeline
          ? []
          : [
              {
                finding_id: 'finding-branch',
                severity: 'medium',
                confidence: 'high',
                path: 'src/lib/pulseTimeline.js',
                line: 413,
                body: 'Exercise timeline parsing branches.',
                fix_mode: 'fix_session',
                fix_prompt: 'Add deterministic E2E coverage.',
              },
              {
                finding_id: 'finding-suggestion',
                severity: 'low',
                path: 'src/pages/interview/ApplicationDetail.jsx',
                line: 215,
                body: 'Cover missing precheck summary.',
                fix_mode: 'suggestion',
                suggested_change: 'Render a missing-score fallback.',
                suggestion_status: flags.failed ? 'downgraded' : 'ready',
                suggestion_skip_reason: flags.failed ? 'Unsafe synthetic patch' : '',
              },
            ],
      },
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/rca$/)) {
    return flags.noTimeline
      ? null
      : { root_cause: 'Uncovered Pulse timeline variants', confidence: flags.failed ? 'low' : 'high' };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/fix$/)) {
    return {
      branch_name: 'codex/e2e-interview-pulse-branch-sweep-coverage',
      summary: flags.failed ? '' : 'Fix branch is ready.',
      metadata: {
        workspace: {
          pulse_id: flags.inProgress ? 'workspace-branch' : '',
          branch_name: 'codex/e2e-interview-pulse-branch-sweep-coverage',
          llm_model: 'gpt-5-codex',
        },
      },
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/context$/)) {
    return {
      bundles: flags.noTimeline
        ? []
        : [
            {
              id: 'ctx-branch',
              bundle_type: 'rca',
              token_estimate: 1400,
              file_paths: ['src/pages/interview/Sessions.jsx', 'src/lib/pulseTimeline.js'],
            },
          ],
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/evidence$/)) {
    return {
      evidence: flags.noTimeline
        ? []
        : [{ id: 'ev-branch', kind: 'command', summary: 'Playwright branch sweep passed' }],
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/changes$/)) {
    return {
      base: 'develop',
      head: 'codex/e2e-interview-pulse-branch-sweep-coverage',
      files: flags.noTimeline
        ? []
        : [
            {
              path: 'e2e/e2e-interview-pulse-branch-sweep-coverage.spec.js',
              additions: 260,
              deletions: 0,
            },
            {
              path: 'e2e/fixtures/interview-pulse-branch-sweep-coverage-exerciser.jsx',
              additions: 360,
              deletions: 0,
            },
          ],
      diffs: [
        {
          path: 'e2e/e2e-interview-pulse-branch-sweep-coverage.spec.js',
          unified: '@@ -0,0 +1 @@\n+branch sweep spec',
        },
      ],
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/branches$/)) {
    return { branches: ['develop', 'main', 'release/branch-sweep'] };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/cancel$/)) return { status: 'cancelled' };
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/retrigger$/)) return { id: 'pulse-rerun-branch' };
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+\/findings\/[^/]+\/fix$/)) {
    return { id: 'pulse-finding-fix-branch' };
  }
  if (path.match(/^\/api\/v1\/pulse\/sessions\/[^/]+$/)) {
    return pulseSession(path.split('/').pop(), flags);
  }
  if (path === '/api/v1/pulse/sessions/pr-review') return pulseSession('pulse-pr-created', flags);
  if (path === '/api/v1/pulse/sessions/rca') return pulseSession('pulse-rca-created', flags);
  if (path === '/api/v1/pulse/sessions/fix') {
    return { id: 'pulse-fix-created', flow_definition_id: 'flow-branch', flow_run_id: 'run-branch-running' };
  }
  if (path === '/api/v1/pulse/sessions/cancel-all') return { stopped: flags.empty ? 0 : 2 };
  if (path === '/api/v1/pulse/autonomy') {
    return {
      auto_mode_enabled: !flags.restricted,
      review_enabled: true,
      rca_enabled: !flags.empty,
      fix_enabled: flags.denseTimeline,
    };
  }
  if (path === '/api/v1/pulse/git-connections') {
    return {
      connections: listRows(
        [
          {
            id: 'conn-branch',
            repo_full_name: 'MsysTechnologiesllc/aziron-ui',
            repo_url: 'https://github.com/MsysTechnologiesllc/aziron-ui',
            default_branch: 'develop',
            review_enabled: true,
            fix_enabled: true,
            status: 'active',
          },
        ],
        flags
      ),
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/git-connections\/[^/]+\/branches$/)) {
    return { branches: ['develop', 'main', 'release/branch-sweep'] };
  }
  if (path.match(/^\/api\/v1\/pulse\/git-connections\/[^/]+\/backfill-inbox$/)) {
    return { inserted: flags.empty ? 0 : 1, updated: 1, pull_requests: 1, issues: 0 };
  }
  if (path.match(/^\/api\/v1\/pulse\/git-connections\/[^/]+$/)) {
    return method === 'DELETE'
      ? { deleted: true }
      : { id: path.split('/').pop(), repo_full_name: 'MsysTechnologiesllc/aziron-ui' };
  }
  if (path === '/api/v1/pulse/repo-intelligence') {
    return {
      repositories: listRows(
        [
          {
            id: 'repo-branch',
            git_connection_id: 'conn-branch',
            repo_full_name: 'MsysTechnologiesllc/aziron-ui',
            status: flags.denseTimeline ? 'indexing' : 'ready',
            file_count: 768,
            symbol_count: 1240,
            edge_count: 510,
            last_indexed_at: now,
            metadata: { index_mode: 'incremental', total_s: 5.5 },
          },
        ],
        flags
      ),
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/repo-intelligence\/[^/]+\/index$/)) {
    return { queued: true, index_log_id: 'index-branch' };
  }
  if (path.includes('/pulse/repo-intelligence/suggestions')) {
    if (path.includes('/approve')) return { status: 'approved' };
    if (path.includes('/reject')) return { status: 'rejected' };
    return { suggestions: flags.empty ? [] : [{ id: 'suggestion-branch', confidence: 0.9 }] };
  }
  if (path.includes('/pulse/repo-intelligence/dependencies')) return { dependencies: [] };
  if (path.includes('/pulse/repo-intelligence/links')) return { links: [] };
  if (path === '/api/v1/pulse/flows/flow-branch') {
    return {
      id: 'flow-branch',
      name: 'Branch Sweep Flow',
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
    return {
      runs: listRows(
        [
          flowRunPayload('run-branch-running', { inProgress: true }).run,
          flowRunPayload('run-branch-complete', { completed: true }).run,
          flowRunPayload('run-branch-failed', { failed: true }).run,
        ],
        flags
      ),
    };
  }
  if (path.match(/^\/api\/v1\/pulse\/flow-runs\/[^/]+\/cancel$/)) return { status: 'cancelled' };
  if (path.match(/^\/api\/v1\/pulse\/flow-runs\/[^/]+$/)) {
    return flowRunPayload(path.split('/').pop(), flags);
  }

  return {
    ok: true,
    id: 'branch-sweep-id',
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
    refreshToken: 'branch-refresh',
    expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    user: {
      id: 'branch-sweep-user',
      email: 'branch.sweep@example.com',
      name: 'Branch Sweep User',
      role: 'admin',
      super_user: true,
      groups: adminGroups,
    },
  };

  await page.addInitScript((state) => {
    window.localStorage.setItem('aziron-auth', JSON.stringify(state));
    window.localStorage.setItem('aziron:left-sidebar-open', 'false');
  }, authState);
}

async function installRoutes(page) {
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const headers = request.headers();
    const accept = headers.accept || '';
    const url = request.url();
    const method = request.method();
    const scenario = headers['x-branch-sweep-scenario'] || 'default';
    const response = routeBodyFor(url, method, scenario);

    if (response.delay) {
      await new Promise((resolve) => globalThis.setTimeout(resolve, response.delay));
      const body = response.body;
      if (typeof body?.status === 'number') return json(route, body.body, body.status);
      return json(route, body);
    }

    if (url.toLowerCase().includes('/stream') || accept.includes('text/event-stream')) {
      return route.fulfill({
        status: typeof response.status === 'number' ? response.status : 200,
        contentType: 'text/event-stream',
        body: response.stream
          ? response.body
          : `data: ${JSON.stringify(response.body || response)}\n\ndata: [DONE]\n\n`,
      });
    }

    if (typeof response.status === 'number') return json(route, response.body, response.status);
    return json(route, response);
  });
}

test.describe('Interview and Pulse branch sweep coverage exerciser', () => {
  test('renders interview and Pulse branch variants with deterministic mocks', async ({ page }) => {
    test.setTimeout(180000);
    await seedAuth(page);
    await installRoutes(page);
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseInterviewPulseBranchSweepCoverage } = await import(
        '/e2e/fixtures/interview-pulse-branch-sweep-coverage-exerciser.jsx'
      );
      return exerciseInterviewPulseBranchSweepCoverage();
    });

    expect(summary.failures, JSON.stringify(summary, null, 2)).toEqual([]);
    expect(summary.rendered, JSON.stringify(summary, null, 2)).toBeGreaterThanOrEqual(22);
    expect(summary.interactions, JSON.stringify(summary, null, 2)).toBeGreaterThan(30);
    expect(summary.timelineSteps, JSON.stringify(summary, null, 2)).toBeGreaterThan(8);
    expect(summary.coveredModules, JSON.stringify(summary, null, 2)).toEqual(
      expect.arrayContaining([
        'src/pages/interview/SessionDetail.jsx',
        'src/pages/interview/Requisitions.jsx',
        'src/pages/interview/Candidates.jsx',
        'src/pages/interview/Applications.jsx',
        'src/pages/interview/Sessions.jsx',
        'src/pages/interview/ApplicationDetail.jsx',
        'src/pages/interview/InterviewSettings.jsx',
        'src/pages/Pulse/PulseDashboard.jsx',
        'src/pages/Pulse/PulseSessionDetail.jsx',
        'src/pages/Pulse/PulseFlowRunDetail.jsx',
        'src/lib/pulseTimeline.js',
      ])
    );
  });
});
