// @ts-check
/* global window */
import { Buffer } from 'node:buffer';
import { test, expect } from './fixtures/index.js';

const USER_GROUPS = [
  'admin',
  'ar_admin',
  'ar_user',
  'finance',
  'stakeholders',
  'az_pulse_admin',
  'az_ta_admin',
  'az_ta_recruiter',
  'aziron_engineering',
];

const customers = [
  { id: 'customer-1', name: 'Acme India', billing_book: 'Aziro India', team: 'Enterprise' },
  { id: 'customer-2', name: 'Globex US', billing_book: 'Aziro US', team: 'Growth' },
];

const projects = [
  {
    id: 'project-1',
    customer_id: 'customer-1',
    name: 'Phoenix Platform',
    billing_book: 'Aziro India',
    status: 'active',
    created_at: '2026-06-01T00:00:00Z',
  },
  {
    id: 'project-2',
    customer_id: 'customer-2',
    name: 'Atlas Renewal',
    billing_book: 'Aziro US',
    status: 'active',
    created_at: '2026-06-02T00:00:00Z',
  },
];

const invoices = [
  {
    id: 'invoice-1',
    invoice_id: 'invoice-1',
    invoice_number: 'AZ-2026-001',
    customer_id: 'customer-1',
    project_id: 'project-1',
    customer: customers[0],
    project: projects[0],
    status: 'draft',
    currency: 'USD',
    total_amount: 12500,
    total_invoice_value: 12500,
    outstanding_amount: 2500,
    invoice_month: '2026-06',
    month: 'June',
    year: 2026,
    is_locked: false,
    line_items: [{ description: 'Engineering services', quantity: 10, rate: 1250 }],
  },
];

const payments = [
  {
    id: 'payment-1',
    invoice_id: 'invoice-1',
    customer_id: 'customer-1',
    amount: 10000,
    payment_date: '2026-06-10',
    method: 'bank_transfer',
  },
];

const agents = [
  {
    id: 'agent-1',
    name: 'Coverage Agent',
    description: 'Agent used by deterministic E2E coverage.',
    provider: 'OpenAI',
    model: 'gpt-4o',
    visibility: 'private',
    status: 'active',
    can_fork: true,
    is_owned_by_me: true,
  },
];

const flows = [
  {
    id: 'flow-1',
    name: 'Coverage Flow',
    description: 'Flow used by deterministic E2E coverage.',
    status: 'active',
    visibility: 'private',
    nodes: [],
    edges: [],
    can_fork: true,
    is_owned_by_me: true,
  },
];

const taRows = {
  requisitions: [
    { id: 'req-1', title: 'Senior Engineer', department: 'Engineering', status: 'open' },
  ],
  candidates: [{ id: 'cand-1', name: 'Priya Shah', email: 'priya@example.com', status: 'active' }],
  applications: [
    { id: 'app-1', candidate_id: 'cand-1', requisition_id: 'req-1', status: 'screening' },
  ],
  sessions: [
    {
      id: 'session-1',
      candidate_id: 'cand-1',
      requisition_id: 'req-1',
      status: 'scheduled',
      scheduled_at: '2026-06-18T10:00:00Z',
    },
  ],
  evaluations: [
    { id: 'score-1', session_id: 'session-1', overall_score: 82, recommendation: 'advance' },
  ],
};

const pulseTicket = {
  id: 'ticket-1',
  title: 'Coverage ticket',
  workflow_status: 'todo',
  source: 'manual',
  repo_full_name: 'aziro/aziron-ui',
  created_at: '2026-06-18T00:00:00Z',
};

function fakeJwt() {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    exp,
    user_id: 'coverage-admin',
    groups: USER_GROUPS,
  })}.e2e`;
}

async function seedAuth(page) {
  const authState = {
    token: fakeJwt(),
    refreshToken: null,
    expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    user: {
      id: 'coverage-admin',
      email: 'coverage.admin@example.com',
      name: 'Coverage Admin',
      role: 'admin',
      super_user: true,
      groups: USER_GROUPS,
    },
  };

  await page.addInitScript((state) => {
    window.localStorage.setItem('aziron-auth', JSON.stringify(state));
    window.localStorage.setItem('aziron:left-sidebar-open', 'false');
  }, authState);
}

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

function paged(data) {
  return {
    data,
    items: data,
    results: data,
    count: data.length,
    total: data.length,
    totalPages: 1,
    pagination: { page: 1, limit: 25, total: data.length, totalPages: 1 },
  };
}

function reportBody() {
  return {
    data: {
      total: 12500,
      rows: invoices,
      invoices,
      customers,
      projects,
      buckets: [{ label: '0-30', amount: 2500 }],
      trends: [{ month: '2026-06', amount: 12500 }],
      matrix: [{ customer: 'Acme India', month: '2026-06', revenue: 12500 }],
    },
    rows: invoices,
    total: 12500,
  };
}

function responseFor(route) {
  const request = route.request();
  const method = request.method();
  const url = new URL(request.url());
  const path = url.pathname.toLowerCase();

  if (path.includes('/events/stream') || path.includes('/stream')) {
    return route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: 'data: {"event_type":"agent.taskCompleted","status":"completed"}\n\ndata: [DONE]\n\n',
    });
  }

  if (path.includes('/apps')) {
    return json(route, {
      data: [
        { id: 'pulse', name: 'Pulse', enabled: true },
        { id: 'talent-assurance', name: 'Talent Assurance', enabled: true },
      ],
    });
  }

  if (path.includes('/search/discovery/models') || path.includes('/models')) {
    return json(route, { data: { openai: [{ models: ['gpt-4o'] }] }, models: ['gpt-4o'] });
  }

  if (path.includes('/agents')) {
    const id = path.split('/').filter(Boolean).pop();
    return json(route, method === 'GET' && id !== 'agents' ? { data: agents[0] } : paged(agents));
  }

  if (path.includes('/flows')) {
    const id = path.split('/').filter(Boolean).pop();
    return json(route, method === 'GET' && id !== 'flows' ? { data: flows[0] } : paged(flows));
  }

  if (path.includes('/marketplace')) {
    return json(route, { agents, flows, metadata: { returned: { agents: 1, flows: 1 } } });
  }

  if (path.includes('/vectordb') || path.includes('/knowledge')) {
    return json(route, paged([{ id: 'hub-1', name: 'Coverage Hub', status: 'ready' }]));
  }

  if (path.includes('/notebooks')) {
    return json(route, {
      notebooks: [{ id: 'notebook-1', name: 'coverage.py', type: 'python' }],
      runs: [{ id: 'run-1', status: 'success' }],
      content: 'print("coverage")',
      data: [{ id: 'notebook-1', name: 'coverage.py' }],
    });
  }

  if (path.includes('/pulse/tickets')) {
    return json(route, { tickets: [pulseTicket], data: [pulseTicket], count: 1 });
  }

  if (path.includes('/pulse/sessions') || path.includes('/pulse/dashboard') || path.includes('/pulse')) {
    return json(route, {
      data: [{ id: 'session-1', title: 'Coverage session', status: 'completed' }],
      sessions: [{ id: 'session-1', title: 'Coverage session', status: 'completed' }],
      events: [{ id: 'event-1', event_type: 'agent.taskCompleted' }],
      autonomy: { enabled: true },
      inbox: [pulseTicket],
    });
  }

  if (path.includes('/canvas/projects')) {
    const project = {
      id: 'project-1',
      name: 'Coverage Canvas',
      prompt: 'Build a coverage dashboard',
      status: 'ready',
      host_status: 'none',
      active_session_id: 'session-1',
      git_branch: 'canvas/coverage/project-1',
    };
    return json(route, path.endsWith('/projects') ? { data: [project], projects: [project] } : { data: project });
  }

  if (path.includes('/ta/dashboard')) {
    return json(route, {
      open_requisitions: 1,
      active_candidates: 1,
      upcoming_sessions: 1,
      review_queue: taRows.evaluations,
    });
  }
  if (path.includes('/ta/requisitions')) return json(route, paged(taRows.requisitions));
  if (path.includes('/ta/candidates')) return json(route, paged(taRows.candidates));
  if (path.includes('/ta/applications')) return json(route, paged(taRows.applications));
  if (path.includes('/ta/sessions')) return json(route, paged(taRows.sessions));
  if (path.includes('/ta/evaluations')) return json(route, paged(taRows.evaluations));
  if (path.includes('/ta/audit')) {
    return json(route, paged([{ id: 'audit-1', action: 'session.created', actor: 'Coverage' }]));
  }

  if (path.includes('/gmi/admin/enrollments/batches')) {
    return json(route, {
      batches: [{ id: 'batch-1', batch_name: 'batch_1', batch_month: '2026-06-01T00:00:00Z' }],
    });
  }
  if (path.includes('/gmi/admin/enrollments/batch-summary')) {
    return json(route, {
      batch_name: 'batch_1',
      batch_month: '2026-06-01T00:00:00Z',
      total_count: 1,
      submitted_count: 1,
      total_premium: 96000,
      enrollment_coverage: 100,
      dependent_statistics: { husband: 1 },
      enrollments: [
        {
          employee_id: 'emp-1',
          employee_name: 'Coverage Employee',
          department: 'Engineering',
          enrollment_status: 'submitted',
          total_premium: 96000,
          dependents: ['husband'],
        },
      ],
    });
  }

  if (path.includes('/ar/') || path.includes('/invoice') || path.includes('/payment')) {
    if (path.includes('/reports') || path.includes('/invoice-reports')) return json(route, reportBody());
    if (path.includes('/customers')) return json(route, path.match(/customers\/[^/]+$/) ? { data: customers[0] } : paged(customers));
    if (path.includes('/projects')) return json(route, path.match(/projects\/[^/]+$/) ? { data: projects[0], documents: [] } : paged(projects));
    if (path.includes('/payments')) return json(route, paged(payments));
    if (path.includes('/currency')) {
      return json(route, paged([{ id: 'rate-1', from_currency: 'USD', to_currency: 'INR', rate: 83 }]));
    }
    return json(route, path.match(/invoices\/[^/]+$/) ? { data: invoices[0] } : paged(invoices));
  }

  if (path.includes('/admin/settings/providers')) {
    return json(route, {
      data: [{ id: 'key-1', key_name: 'Coverage Key', provider: 'openai', status: 'active' }],
      providers: [{ id: 'openai', name: 'OpenAI' }],
    });
  }

  if (path.includes('/app-connections')) {
    return json(route, {
      connections: [{ id: 'conn-1', provider: 'github', status: 'active', account_email: 'dev@example.com' }],
      data: [{ id: 'conn-1', provider: 'github', status: 'active' }],
    });
  }

  if (path.includes('/env-variables')) {
    return json(route, paged([{ key: 'COVERAGE_SECRET', value: 'set', is_secret: true }]));
  }

  return json(route, {
    ok: true,
    id: 'coverage-id',
    data: [{ id: 'coverage-id', name: 'Coverage Row' }],
    items: [{ id: 'coverage-id', name: 'Coverage Row' }],
    results: [{ id: 'coverage-id', name: 'Coverage Row' }],
    total: 1,
    totalPages: 1,
  });
}

async function installCoverageMocks(page) {
  await page.route('**/api/**', responseFor);
  await page.route('**/login/oauth/**', (route) => json(route, { ok: true }));
}

async function visitRoutes(page, routes) {
  for (const route of routes) {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(250);
    await expect(page.locator('body')).toBeVisible();
    await expect(page).not.toHaveURL(/\/login$/);
  }
}

test.describe('E2E route coverage crawler', () => {
  test.beforeEach(async ({ page }) => {
    await seedAuth(page);
    await installCoverageMocks(page);
  });

  test('mounts authenticated core, settings, and knowledge routes', async ({ page }) => {
    test.setTimeout(120000);
    await visitRoutes(page, [
      '/dashboard',
      '/agents',
      '/create-agent',
      '/agents/agent-1/edit',
      '/flows',
      '/create-flow',
      '/flows/flow-1',
      '/vaults',
      '/connectors',
      '/templates',
      '/usage',
      '/resources',
      '/marketplace',
      '/knowledge-hub',
      '/settings/account',
      '/settings/api-keys',
      '/settings/api-keys/create',
      '/settings/profile',
      '/notebooks',
      '/notebooks/notebook-1',
      '/models',
      '/profile',
      '/profile/insurance',
      '/profile/insurance/enrollment',
    ]);
  });

  test('mounts finance and invoice report routes', async ({ page }) => {
    test.setTimeout(120000);
    await visitRoutes(page, [
      '/invoice-reports',
      '/invoice-reports/receivables',
      '/invoice-reports/customer-revenue',
      '/invoice-reports/project-revenue',
      '/invoice-reports/pending-invoices',
      '/invoice-reports/customer-msa',
      '/invoice-reports/project-sow',
      '/invoices/list',
      '/invoices/create',
      '/invoices/invoice-1',
      '/invoices/invoice-1/edit',
      '/invoice-customers',
      '/invoice-customers/customer-1',
      '/invoice-projects',
      '/invoice-projects/project-1',
      '/invoice-projects/project-1/upload',
      '/currency-rates',
      '/payments',
      '/payments/advance',
    ]);
  });

  test('mounts pulse, canvas, insurance, and interview routes', async ({ page }) => {
    test.setTimeout(120000);
    await visitRoutes(page, [
      '/pulse',
      '/pulse/tickets',
      '/pulse/tickets/ticket-1',
      '/pulse/agent/session-1',
      '/pulse/flows',
      '/pulse/flows/flow-1/runs/run-1',
      '/pulse/sessions/session-1',
      '/canvas',
      '/canvas/project-1',
      '/insurance/overview',
      '/insurance/financial-insights',
      '/insurance/configuration',
      '/interview/dashboard',
      '/interview/requisitions',
      '/interview/requisitions/req-1',
      '/interview/candidates',
      '/interview/candidates/cand-1',
      '/interview/applications',
      '/interview/applications/app-1',
      '/interview/sessions',
      '/interview/sessions/session-1',
      '/interview/sessions/session-1/monitor',
      '/interview/scorecards',
      '/interview/scorecards/score-1',
      '/interview/audit',
      '/interview/settings',
    ]);
  });
});
