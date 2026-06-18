// @ts-check
/* global window, URL */
import { test, expect } from './fixtures/index.js';

// Self-seeded auth (no login dependency) + fully mocked TA APIs, mirroring the
// pattern in talent-assurance-auth.spec.js. Runs under the `ta-mock` project.

const seedAuthState = async (page, groups) => {
  const authState = {
    token: 'ta-e2e-access-token',
    refreshToken: 'ta-e2e-refresh-token',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    user: {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'ta-e2e@aziron.local',
      first_name: 'TA',
      last_name: 'Admin',
      role: 'user',
      groups,
    },
  };

  await page.addInitScript((state) => {
    window.localStorage.setItem('aziron-auth', JSON.stringify(state));
    window.localStorage.setItem('aziron:left-sidebar-open', 'true');
  }, authState);
};

// ─── fixtures ────────────────────────────────────────────────────────────────

const requisitions = [
  {
    id: 'req-mnh-1',
    title: 'Senior Backend Engineer (Go)',
    department: 'Engineering',
    location: 'Bengaluru',
    status: 'open',
    external_source: 'mynexthire',
    external_id: 'MNH-REQ-2231',
    required_skills: ['Go', 'PostgreSQL', 'Kubernetes'],
    preferred_skills: ['gRPC'],
    responsibilities: ['Own the ledger and payments platform services'],
    must_have_criteria: ['7+ years backend'],
    jd_text: 'Own the ledger and payments platform services. Design high-throughput Go services.',
    structured_jd: { seniority: 'senior' },
    created_at: '2026-05-20T09:00:00Z',
    updated_at: '2026-06-12T09:00:00Z',
  },
  {
    id: 'req-manual-1',
    title: 'Manual QA Lead',
    department: 'Quality',
    location: 'Remote',
    status: 'open',
    external_source: '',
    external_id: '',
    created_at: '2026-06-01T09:00:00Z',
    updated_at: '2026-06-01T09:00:00Z',
  },
];

const candidates = [
  {
    id: 'cand-1',
    name: 'Priya Sharma',
    email: 'priya.sharma@example.com',
    cv_file_name: 'priya-sharma-cv.pdf',
    cv_text: 'Go engineer, owns ledger service at 40k rps.',
  },
  {
    id: 'cand-2',
    name: 'Marcus Lee',
    email: 'marcus.lee@example.com',
    cv_file_name: 'marcus-lee.pdf',
    cv_text: 'Frontend engineer, design systems.',
  },
  {
    id: 'cand-3',
    name: 'Sofia Rossi',
    email: 'sofia.r@example.com',
    cv_file_name: 'sofia-rossi.pdf',
    cv_text: '', // parse gap → surfaces in needs-attention
  },
];

const applications = [
  {
    id: 'app-1',
    candidate_id: 'cand-1',
    requisition_id: 'req-mnh-1',
    status: 'scheduled',
    stage: 'scheduled',
    precheck_score: 87,
    external_source: 'mynexthire',
    external_id: 'MNH-APP-771',
    updated_at: '2026-06-12T09:02:00Z',
  },
  {
    id: 'app-2',
    candidate_id: 'cand-2',
    requisition_id: 'req-mnh-1',
    status: 'ready_for_interview',
    stage: 'ready_for_interview',
    precheck_score: 74,
    external_source: 'mynexthire',
    external_id: 'MNH-APP-794',
    updated_at: '2026-06-11T09:00:00Z',
  },
  {
    id: 'app-3',
    candidate_id: 'cand-3',
    requisition_id: 'req-mnh-1',
    status: 'scorecard_ready',
    stage: 'scorecard_ready',
    precheck_score: 69,
    external_source: 'mynexthire',
    external_id: 'MNH-APP-802',
    updated_at: '2026-06-09T09:00:00Z',
  },
  {
    id: 'app-4',
    candidate_id: 'cand-2',
    requisition_id: 'req-manual-1',
    status: 'draft',
    stage: 'draft',
    precheck_score: null,
    external_source: '',
    external_id: '',
    updated_at: '2026-06-08T09:00:00Z',
  },
];

const sessions = [
  {
    id: 'sess-live',
    application_id: 'app-1',
    status: 'in_progress',
    session_type: 'technical',
    consent_status: 'granted',
    transcript_status: 'streaming',
    scheduled_at: '2026-06-12T09:00:00Z',
  },
  {
    id: 'sess-done',
    application_id: 'app-3',
    status: 'completed',
    session_type: 'technical',
    consent_status: 'granted',
    transcript_status: 'available',
    scheduled_at: '2026-06-09T04:30:00Z',
  },
  {
    id: 'sess-upcoming',
    application_id: 'app-2',
    status: 'scheduled',
    session_type: 'technical',
    consent_status: 'pending',
    transcript_status: 'pending',
    scheduled_at: '2026-06-13T08:30:00Z',
  },
];

const evaluations = [
  {
    // overall_score intentionally missing — reproduces the "undefined/100" bug
    id: 'eval-1',
    session_id: 'sess-done',
    application_id: 'app-3',
    recommendation: 'yes',
    confidence: 0.82,
    reviewer_status: 'pending',
    reviewer_notes: '',
    prompt_version: 'ta-scorecard-v1',
    model_provider: 'aziron-llm',
    model_version: 'claude-sonnet-4-6',
    created_at: '2026-06-10T10:00:00Z',
    scorecard: {
      dimensions: [
        {
          name: 'go_runtime_depth',
          score: 4,
          weight: 5,
          rationale: 'Strong pprof-driven triage of goroutine leaks.',
        },
        { name: 'communication', score: 3, weight: 5, rationale: 'Clear, structured answers.' },
      ],
    },
    evidence: [
      {
        dimension: 'go_runtime_depth',
        quote:
          'I would diff goroutine profiles an hour apart - if the count grows monotonically you have a leak.',
        sentiment: 'positive',
      },
      {
        dimension: 'compensation_signal',
        quote: 'Salary expectation is above the band for this role.',
        sentiment: 'neutral',
      },
    ],
    risk_flags: ['integrity_flag_review'],
  },
  {
    id: 'eval-2',
    session_id: 'sess-done',
    application_id: 'app-1',
    overall_score: 88,
    recommendation: 'strong_yes',
    confidence: 0.91,
    reviewer_status: 'finalized',
    reviewer_notes: 'Agree with AI draft; advancing.',
    prompt_version: 'ta-scorecard-v1',
    model_provider: 'aziron-llm',
    model_version: 'claude-sonnet-4-6',
    created_at: '2026-06-09T12:00:00Z',
    scorecard: {
      dimensions: [{ name: 'data_modelling', score: 5, weight: 5, rationale: 'Excellent.' }],
    },
    evidence: [],
    risk_flags: [],
  },
];

const auditEvents = [
  {
    id: 'audit-1',
    actor_user_id: '11111111-1111-4111-8111-111111111111',
    action: 'ats.scorecard_push',
    resource_type: 'evaluation',
    resource_id: 'eval-2',
    metadata: { provider: 'mynexthire', status: 'pushed' },
    created_at: '2026-06-12T08:45:00Z',
  },
  {
    id: 'audit-2',
    actor_user_id: null,
    action: 'session.start',
    resource_type: 'session',
    resource_id: 'sess-live',
    metadata: { consent: 'granted' },
    created_at: '2026-06-12T09:00:00Z',
  },
  {
    id: 'audit-3',
    actor_user_id: null,
    action: 'candidate_room.consent_capture',
    resource_type: 'session',
    resource_id: 'sess-live',
    metadata: {},
    created_at: '2026-06-12T08:59:00Z',
  },
  {
    id: 'audit-4',
    actor_user_id: '11111111-1111-4111-8111-111111111111',
    action: 'scorecard.finalize',
    resource_type: 'evaluation',
    resource_id: 'eval-2',
    metadata: { recommendation: 'strong_yes' },
    created_at: '2026-06-11T18:12:00Z',
  },
  {
    id: 'audit-5',
    actor_user_id: '11111111-1111-4111-8111-111111111111',
    action: 'requisition.extract',
    resource_type: 'requisition',
    resource_id: 'req-mnh-1',
    metadata: {},
    created_at: '2026-06-10T11:20:00Z',
  },
];

const dashboardPayload = {
  requisitions: 2,
  candidates: 3,
  applications: 4,
  sessions: 3,
  pending_scorecards: 1,
  finalized: 1,
  scope: 'organization',
  dimensions: {
    source_mix: {
      requisitions: { mynexthire: 1, manual: 1 },
      candidates: { mynexthire: 3 },
      applications: { mynexthire: 3, manual: 1 },
    },
    applications_by_stage: { scheduled: 1, ready_for_interview: 1, scorecard_ready: 1, draft: 1 },
    sessions_by_status: { in_progress: 1, completed: 1, scheduled: 1 },
    sessions_by_consent: { granted: 2, pending: 1 },
    mynexthire: {
      configured: true,
      connector: { auth_type: 'client_headers', settings: { config_source: 'app_connect' } },
      current_counts: { requisitions: 1, candidates: 3, applications: 3 },
      latest_sync: {
        status: 'success',
        started_at: '2026-06-12T03:30:00Z',
        applications_imported: 1,
      },
    },
    recent_mynexthire_applications: [
      {
        id: 'app-1',
        candidate_name: 'Priya Sharma',
        candidate_email: 'priya.sharma@example.com',
        requisition_title: 'Senior Backend Engineer (Go)',
        stage: 'scheduled',
        external_id: 'MNH-APP-771',
        updated_at: '2026-06-12T09:02:00Z',
      },
    ],
  },
};

// ─── mocks ───────────────────────────────────────────────────────────────────

const json = (body, status = 200) => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(body),
});

const paged = (rows, limit = 250) => ({ data: rows, total: rows.length, page: 1, limit });

const idFromUrl = (route) => new URL(route.request().url()).pathname.split('/').pop();

const detailRoute = (rows) => async (route) => {
  const id = idFromUrl(route);
  const row = rows.find((item) => item.id === id);
  await route.fulfill(row ? json(row) : json({ error: 'not found' }, 404));
};

const mockTaApis = async (page) => {
  await page.route('**/api/v1/apps', async (route) => {
    await route.fulfill(
      json({
        data: [
          {
            name: 'Talent Assurance',
            slug: 'talent-assurance-service',
            route_prefix: '/ta',
            access_mode: 'groups_only',
            status: 'active',
          },
        ],
      })
    );
  });

  await page.route('**/api/v1/ta/dashboard**', async (route) => {
    await route.fulfill(json(dashboardPayload));
  });
  await page.route('**/api/v1/ta/audit**', async (route) => {
    await route.fulfill(json({ data: auditEvents, total: auditEvents.length, page: 1, limit: 200 }));
  });

  // List endpoints first; detail endpoints are registered afterwards so they
  // take precedence (Playwright matches routes in reverse registration order).
  await page.route('**/api/v1/ta/requisitions**', async (route) => {
    await route.fulfill(json(paged(requisitions)));
  });
  await page.route('**/api/v1/ta/candidates**', async (route) => {
    await route.fulfill(json(paged(candidates)));
  });
  await page.route('**/api/v1/ta/applications**', async (route) => {
    await route.fulfill(json(paged(applications)));
  });
  await page.route('**/api/v1/ta/sessions**', async (route) => {
    await route.fulfill(json(paged(sessions)));
  });
  await page.route('**/api/v1/ta/evaluations**', async (route) => {
    await route.fulfill(json(paged(evaluations)));
  });

  await page.route('**/api/v1/ta/requisitions/*', detailRoute(requisitions));
  await page.route('**/api/v1/ta/candidates/*', detailRoute(candidates));
  await page.route('**/api/v1/ta/applications/*', detailRoute(applications));
  await page.route('**/api/v1/ta/sessions/*', detailRoute(sessions));
  await page.route('**/api/v1/ta/evaluations/*', detailRoute(evaluations));
};

// ─── tests ───────────────────────────────────────────────────────────────────

test.describe('TA console screens', () => {
  test.beforeEach(async ({ page }) => {
    await seedAuthState(page, ['az_ta_admin']);
    await mockTaApis(page);
  });

  test('dashboard renders screening funnel, live-now strip and review queue', async ({ page }) => {
    await page.goto('/interview/dashboard');

    await expect(page).toHaveURL(/\/interview\/dashboard/, { timeout: 10000 });
    await expect(page.getByRole('heading', { name: /talent assurance/i })).toBeVisible();

    // Screening funnel
    await expect(page.getByText('Screening Funnel')).toBeVisible();
    await expect(page.getByText('Applications (MNH)')).toBeVisible();
    await expect(page.getByText('Precheck passed')).toBeVisible();
    await expect(page.getByText('Scorecards finalized')).toBeVisible();
    await expect(page.getByText('Pushed to MNH')).toBeVisible();
    await expect(page.getByRole('link', { name: /view requisitions/i })).toBeVisible();

    // Live-now strip for the in_progress session
    await expect(page.getByText('1 interview live now')).toBeVisible();
    await expect(page.getByText('Priya Sharma').first()).toBeVisible();
    await expect(page.getByRole('link', { name: /monitor live/i })).toHaveAttribute(
      'href',
      '/interview/sessions/sess-live/monitor'
    );

    // Review queue card
    await expect(page.getByRole('heading', { name: 'Review Queue' })).toBeVisible();
    await expect(page.getByText('awaiting human review')).toBeVisible();
    await expect(page.getByRole('link', { name: /open review queue/i })).toHaveAttribute(
      'href',
      '/interview/scorecards'
    );

    // Needs-attention card (consent pending + CV parse gap fixtures)
    await expect(page.getByText('Needs Attention')).toBeVisible();
    await expect(page.getByText(/consent pending on 1 upcoming session/i)).toBeVisible();
    await expect(page.getByText(/cv text missing for 1 candidate/i)).toBeVisible();
  });

  test('requisitions list shows MNH badge and pipeline chips, hides edit for MNH rows', async ({
    page,
  }) => {
    await page.goto('/interview/requisitions');

    await expect(page.getByRole('heading', { name: /requisitions/i })).toBeVisible();

    const mnhRow = page.getByRole('row').filter({ hasText: 'Senior Backend Engineer (Go)' });
    await expect(mnhRow.getByText('Synced from MyNextHire')).toBeVisible();
    await expect(mnhRow.getByText('3 apps')).toBeVisible();
    await expect(mnhRow.getByText('1 interviewed')).toBeVisible();
    await expect(mnhRow.getByText('1 scorecard-ready')).toBeVisible();
    await expect(mnhRow.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    await expect(mnhRow.getByRole('button', { name: 'Delete' })).toHaveCount(0);
    await expect(mnhRow.getByText('Read-only')).toBeVisible();

    const manualRow = page.getByRole('row').filter({ hasText: 'Manual QA Lead' });
    await expect(manualRow.getByText('Synced from MyNextHire')).toHaveCount(0);
    await expect(manualRow.getByRole('button', { name: 'Edit' })).toBeVisible();
    await expect(manualRow.getByRole('button', { name: 'Delete' })).toBeVisible();

    // Title remains a link to the detail page
    await expect(
      mnhRow.getByRole('link', { name: 'Senior Backend Engineer (Go)' })
    ).toHaveAttribute('href', '/interview/requisitions/req-mnh-1');
  });

  test('requisition detail renders the screening cockpit with KPIs and leaderboard', async ({
    page,
  }) => {
    await page.goto('/interview/requisitions/req-mnh-1');

    await expect(
      page.getByRole('heading', { name: 'Senior Backend Engineer (Go)' })
    ).toBeVisible();
    await expect(page.getByText('Synced from MyNextHire · read-only')).toBeVisible();
    await expect(page.getByText('MNH-REQ-2231').first()).toBeVisible();

    // KPI row computed from the 3 applications on this requisition
    await expect(page.getByText('Avg precheck score')).toBeVisible();
    await expect(page.getByText('77', { exact: true })).toBeVisible(); // (87+74+69)/3
    await expect(page.getByText(/100% of applications/)).toBeVisible(); // all 3 past precheck

    // Per-requisition funnel + leaderboard
    await expect(page.getByText('Screening Funnel')).toBeVisible();
    await expect(page.getByText('Candidate Leaderboard')).toBeVisible();
    const topRow = page.getByRole('row').filter({ hasText: 'Priya Sharma' });
    await expect(topRow.getByText('87')).toBeVisible();
    await expect(topRow.getByRole('link', { name: /open application/i })).toHaveAttribute(
      'href',
      '/interview/applications/app-1'
    );

    // Read-only MyNextHire record card with the write-back note
    await expect(page.getByText('MyNextHire Record')).toBeVisible();
    await expect(page.getByText(/only finalized scorecards are pushed back/i)).toBeVisible();

    // JD/skills sections preserved
    await expect(page.getByText('Required Skills')).toBeVisible();
    await expect(page.getByText('JD Text')).toBeVisible();
  });

  test('scorecard detail handles a missing overall score and shows evidence quotes', async ({
    page,
  }) => {
    await page.goto('/interview/scorecards/eval-1');

    await expect(page.getByText('Score Dimensions')).toBeVisible();

    // The overall score is missing from the evaluation: no "undefined" anywhere,
    // fallback dash plus a value derived from dimensions ((4+3)/(5+5) → 70).
    await expect(page.getByText(/undefined/)).toHaveCount(0);
    await expect(page.getByText(/70\/100 from dimensions/)).toBeVisible();

    // Evidence quote rendered under its dimension with sentiment
    await expect(page.getByText(/diff goroutine profiles an hour apart/)).toBeVisible();
    await expect(page.getByText('Positive').first()).toBeVisible();

    // Reviewer flow stays intact
    await expect(page.getByRole('button', { name: /mark reviewed/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /finalize/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /push to ats/i })).toBeVisible();
  });

  test('audit log renders events and filters by text and action prefix', async ({ page }) => {
    await page.goto('/interview/audit');

    await expect(page.getByRole('heading', { name: /audit log/i })).toBeVisible();
    await expect(page.getByText('Every AI action and human decision, org-scoped')).toBeVisible();

    await expect(page.getByText('ats.scorecard_push')).toBeVisible();
    await expect(page.getByText('session.start')).toBeVisible();
    await expect(page.getByText('candidate_room.consent_capture')).toBeVisible();

    // Action-prefix chip filter
    await page.getByRole('button', { name: 'session.', exact: true }).click();
    await expect(page.getByText('session.start')).toBeVisible();
    await expect(page.getByText('ats.scorecard_push')).toHaveCount(0);
    await expect(page.getByText('scorecard.finalize')).toHaveCount(0);

    // Text filter
    await page.getByRole('button', { name: 'All', exact: true }).click();
    await page
      .getByPlaceholder('Filter by action, actor, resource, metadata...')
      .fill('scorecard_push');
    await expect(page.getByText('ats.scorecard_push')).toBeVisible();
    await expect(page.getByText('session.start')).toHaveCount(0);

    // Metadata is expandable
    await page.getByPlaceholder('Filter by action, actor, resource, metadata...').fill('');
    await page
      .locator('details', { hasText: 'View metadata' })
      .first()
      .locator('summary')
      .click();
    await expect(page.getByText(/"provider": "mynexthire"/)).toBeVisible();
  });
});
