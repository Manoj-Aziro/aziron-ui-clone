// @ts-check
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const pyContent = [
  'print("Coverage python cell one")',
  'raise RuntimeError("deep coverage failure")',
].join('\n');

const ipynbContent = JSON.stringify({
  cells: [
    { cell_type: 'markdown', source: '# Coverage ipynb heading\n\nMarkdown branch content.' },
    { cell_type: 'code', source: 'print("Coverage ipynb code")' },
  ],
  metadata: {
    kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
    language_info: { name: 'python' },
  },
  nbformat: 4,
  nbformat_minor: 5,
});

const notebookRows = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'coverage_py',
    size_bytes: 2048,
    created_at: '2026-06-01T08:00:00.000Z',
    updated_at: '2026-06-10T08:00:00.000Z',
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    name: 'coverage_ipynb',
    size_bytes: 4096,
    created_at: '2026-06-02T08:00:00.000Z',
    updated_at: '2026-06-11T08:00:00.000Z',
  },
];

const notebookRun = {
  id: 'run-review-1',
  run_name: 'coverage_py_run_success',
  notebook_id: '33333333-3333-4333-8333-333333333333',
  kind: 'run-all',
  status: 'success',
  started_at: '2026-06-12T09:00:00.000Z',
  finished_at: '2026-06-12T09:00:01.000Z',
  duration_seconds: 0.84,
  stdout: 'Coverage python cell one\n',
  metrics: { rows: 2, accuracy: 0.92 },
  panels: [{ type: 'text', title: 'Review notes', body: 'Panel rendered for notebook coverage.' }],
};

const activePolicy = {
  id: 'policy-deep',
  name: 'Deep Coverage GMI',
  policy_number: 'GMI-DEEP-2026',
  effective_date: '2026-08-01',
  expiry_date: '2027-07-31',
  is_active: true,
};

const sumInsured = [
  {
    id: 'si-1',
    amount: 100000,
    name: 'Base plan',
    description: 'Employee base coverage',
    is_default: true,
    is_active: true,
  },
  {
    id: 'si-2',
    amount: 200000,
    name: 'Family plan',
    description: 'Family floater coverage',
    is_default: false,
    is_active: true,
  },
];

const ageGroups = [
  { id: 'ag-1', name: '0-35', min_age: 0, max_age: 35, policy_id: 'policy-deep', is_active: true },
  { id: 'ag-2', name: '36-70', min_age: 36, max_age: 70, policy_id: 'policy-deep', is_active: true },
];

const premiums = [
  {
    id: 'premium-self',
    premium_amount: 4800,
    sum_insured_id: 'si-1',
    age_group_id: 'ag-1',
    dependent_type: 'self',
    company_share: 60,
    employee_share: 40,
    is_active: true,
    sum_insured: sumInsured[0],
    age_group: ageGroups[0],
  },
  {
    id: 'premium-wife',
    premium_amount: 9100,
    sum_insured_id: 'si-2',
    age_group_id: 'ag-1',
    dependent_type: 'wife',
    company_share: 50,
    employee_share: 50,
    is_active: true,
    sum_insured: sumInsured[1],
    age_group: ageGroups[0],
  },
  {
    id: 'premium-father',
    premium_amount: 12800,
    sum_insured_id: 'si-2',
    age_group_id: 'ag-2',
    dependent_type: 'father',
    company_share: 40,
    employee_share: 60,
    is_active: true,
    sum_insured: sumInsured[1],
    age_group: ageGroups[1],
  },
];

const enrollmentPrefill = {
  mobile: '9999999999',
  user_data: {
    first_name: 'Asha',
    last_name: 'Raman',
    date_of_birth: '1991-04-10',
    gender: 'Female',
    mobile: '9999999999',
    email: 'asha@example.com',
    employee_number: 'EMP-DEEP',
    designation: 'Engineering Manager',
    department: 'Platform',
    location: 'Bengaluru',
    date_of_joining: '2022-06-01',
  },
  self_coverage: {
    sum_insured_id: 'si-2',
    sum_insured_amount: 200000,
    premium_amount: 9100,
  },
  sum_insured_options: sumInsured,
  existing_dependents: [
    {
      id: 'dep-wife',
      name: 'Meera Raman',
      relationship: 'wife',
      dependent_type: 'wife',
      date_of_birth: '1993-08-12',
      gender: 'female',
      premium_amount: 9100,
    },
  ],
  enrollments: [
    {
      id: 'enroll-deep',
      status: 'draft',
      updated_at: '2026-06-10T08:00:00.000Z',
      created_at: '2026-06-01T08:00:00.000Z',
      enrollment_deadline: '2026-07-15T18:30:00.000Z',
      batch_name: 'batch_deep',
      batch_month: '2026-06-01',
      policy_start_date: '2026-08-01',
      policy_end_date: '2027-07-31',
      total_premium: 21900,
      policy: activePolicy,
      enrollment_dependents: [
        {
          premium_amount: 9100,
          dependent: {
            id: 'dep-wife',
            name: 'Meera Raman',
            relationship: 'wife',
            date_of_birth: '1993-08-12',
            gender: 'female',
          },
        },
      ],
    },
  ],
};

const submittedEnrollment = {
  enrollments: [
    {
      id: 'submitted-deep',
      status: 'submitted',
      submitted_at: '2026-06-14T09:30:00.000Z',
      total_premium: 34700,
      sum_insured_amount: 200000,
      policy_start_date: '2026-08-01',
      policy_end_date: '2027-07-31',
      policy: activePolicy,
      enrollment_dependents: [
        {
          dependent: {
            id: 'dep-wife',
            name: 'Meera Raman',
            relationship: 'wife',
            date_of_birth: '1993-08-12',
            gender: 'female',
          },
        },
        {
          dependent: {
            id: 'dep-father',
            name: 'Suresh Raman',
            relationship: 'father',
            date_of_birth: '1962-05-20',
            gender: 'male',
          },
        },
      ],
    },
  ],
};

const json = (route, body, status = 200, headers = {}) =>
  route.fulfill({
    status,
    contentType: headers['content-type'] || 'application/json',
    headers,
    body: JSON.stringify(body),
  });

const text = (route, body, contentType = 'text/event-stream') =>
  route.fulfill({ status: 200, contentType, body });

function notebookKernelStream() {
  return [
    'event: run_started',
    'data: {"run_id":"cell-run-deep"}',
    '',
    'event: log',
    'data: Coverage python cell one',
    '',
    'event: done',
    'data: {"status":"error"}',
    '',
    '',
  ].join('\n');
}

function searchStream() {
  return [
    'data: {"id":"stream-thinking","type":"thinking","content":"thinking about coverage","metadata":{"tool_calls":[]}}',
    '',
    'data: {"id":"stream-answer","content":"Dashboard streamed coverage answer","model":"gpt-4.1-mini","conversation_id":"conv-deep"}',
    '',
    'data: {"type":"stream_complete","metadata":{"conversation_id":"conv-deep"}}',
    '',
    'data: [DONE]',
    '',
    '',
  ].join('\n');
}

function routeBodyFor(request) {
  const url = new URL(request.url());
  const path = url.pathname;
  const method = request.method();

  if (path === '/api/v1/search/discovery/models') {
    return {
      data: {
        openai: [{ provider: 'openai', models: ['gpt-4.1-mini', 'gpt-4.1'] }],
        anthropic: [{ provider: 'anthropic', models: ['claude-sonnet-4-6'] }],
      },
    };
  }

  if (path === '/api/v1/search/discovery/tools') {
    return {
      data: {
        research: [
          { name: 'coverage_lookup', description: 'Lookup coverage fixtures' },
          { name: 'policy_reader', description: 'Read policy data' },
        ],
      },
    };
  }

  if (path === '/api/v1/vectordb') {
    return {
      data: [
        { id: 'db-main', name: 'Main Vector DB', collections: ['docs', 'policies'] },
        { id: 'db-empty', name: 'Empty Vector DB', collections: [] },
      ],
    };
  }

  if (path === '/api/v1/vectordb/db-main/collections') {
    return { data: { collections: ['docs', 'policies', 'notebooks'] } };
  }

  if (path === '/api/v1/env-variables') {
    return {
      data: {
        env_variables: [
          { id: 'vault-1', key: 'SECRET_ONE', value: 'hidden' },
          { id: 'vault-2', key: 'POLICY_NOTE', value: 'hidden' },
        ],
      },
    };
  }

  if (path === '/api/v1/search') {
    return { ok: true };
  }

  if (path === '/api/v1/notebooks/list') {
    return { notebooks: notebookRows };
  }

  if (path === '/api/v1/notebooks/coverage_py/content') {
    return method === 'GET' ? { content: pyContent } : { data: { saved: true } };
  }

  if (path === '/api/v1/notebooks/coverage_ipynb/content') {
    return method === 'GET' ? { content: ipynbContent } : { data: { saved: true } };
  }

  if (path === '/api/v1/notebooks/my_notebook/content') {
    return { data: { saved: true } };
  }

  if (path === '/api/v1/notebooks/coverage_py/kernel') {
    return { data: { shutdown: true } };
  }

  if (path === '/api/v1/notebooks/runs' && method === 'POST') {
    return { id: 'run-parent-deep', run_name: 'coverage_py_parent', notebook_id: notebookRows[0].id };
  }

  if (path === '/api/v1/notebooks/runs') {
    return { runs: [notebookRun] };
  }

  if (path === '/api/v1/notebooks/runs/run-parent-deep/finalize') {
    return { data: { finalized: true } };
  }

  if (path === '/api/v1/notebooks/runs/run-review-1') {
    return {
      run: notebookRun,
      children: [
        {
          id: 'child-1',
          status: 'success',
          stdout: 'Coverage python cell one\n',
          duration_seconds: 0.2,
          created_at: '2026-06-12T09:00:00.500Z',
        },
      ],
    };
  }

  if (path === '/api/v1/gmi/policies/active/details') {
    return { policy: activePolicy, sum_insured: sumInsured, age_groups: ageGroups, premiums };
  }

  if (path === '/api/v1/gmi/enrollment/prefill') {
    return enrollmentPrefill;
  }

  if (path === '/api/v1/gmi/user/pending_enrollment') {
    return { pending_enrollment: true, enrollment_id: 'enroll-deep' };
  }

  if (path === '/api/v1/gmi/enrollment/draft') {
    return { data: { saved: true } };
  }

  if (path === '/api/v1/gmi/enrollment/submit') {
    return { data: { submitted: true, id: 'submitted-deep' } };
  }

  if (path === '/api/v1/gmi/enrollment/my') {
    return submittedEnrollment;
  }

  if (path === '/api/v1/gmi/premiums/calculate') {
    return { dependents: [{ premium: 12800 }] };
  }

  if (path === '/api/v1/gmi/agent-config') {
    return { agent_id: 'policy-agent-deep' };
  }

  if (path.includes('/api/v1/users/')) {
    return { data: { full_name: 'Asha Raman' } };
  }

  return { ok: true, data: [] };
}

async function installDeepCoverageRoutes(page) {
  await page.route('**/api/**', (route) => json(route, routeBodyFor(route.request())));

  await page.route('**/api/v1/search', (route) => {
    if (route.request().method() === 'POST') {
      return text(route, searchStream());
    }
    return json(route, routeBodyFor(route.request()));
  });

  await page.route('**/api/v1/notebooks/*/kernel/execute/stream', (route) =>
    text(route, notebookKernelStream())
  );
}

async function runFixture(page, exportName) {
  await gotoCoverageHarness(page);
  await page.setContent(
    '<!doctype html><html><head><title>E2E notebook dashboard profile coverage harness</title></head><body><div id="root"></div></body></html>',
    { waitUntil: 'domcontentloaded' }
  );
  return page.evaluate(async (name) => {
    const module = await import('/e2e/fixtures/notebook-dashboard-profile-deep-coverage-exerciser.jsx');
    return module[name]();
  }, exportName);
}

test.describe('E2E notebook/dashboard/profile deep coverage', () => {
  test.beforeEach(async ({ page }) => {
    await installDeepCoverageRoutes(page);
    await page.addInitScript(() => {
      window.localStorage.setItem('aziron:left-sidebar-open', 'false');
    });
  });

  test('exercises NotebookEditor load, history, run-all, save, and reset branches', async ({
    page,
  }) => {
    test.setTimeout(180000);
    const result = await runFixture(page, 'exerciseNotebookEditorDeepCoverage');
    const summary = JSON.stringify(result, null, 2);

    expect(result.errors, summary).toEqual([]);
    expect(result.rendered, summary).toBeGreaterThanOrEqual(1);
    expect(result.interactions, summary).toBeGreaterThanOrEqual(8);
    expect(result.checks.length, summary).toBeGreaterThanOrEqual(4);
  });

  test('exercises Dashboard hydration, chat controls, persistence recovery, and missing route redirect', async ({
    page,
  }) => {
    test.setTimeout(180000);
    const result = await runFixture(page, 'exerciseDashboardDeepCoverage');
    const summary = JSON.stringify(result, null, 2);

    expect(result.errors, summary).toEqual([]);
    expect(result.rendered, summary).toBeGreaterThanOrEqual(3);
    expect(result.interactions, summary).toBeGreaterThanOrEqual(2);
    expect(result.lastPath, summary).toBe('/dashboard');
    expect(result.checks.length, summary).toBeGreaterThanOrEqual(4);
  });

  test('exercises profile InsuranceEnrollment and EnrollmentFormSections branches', async ({
    page,
  }) => {
    test.setTimeout(180000);
    const result = await runFixture(page, 'exerciseProfileInsuranceDeepCoverage');
    const summary = JSON.stringify(result, null, 2);

    expect(result.errors, summary).toEqual([]);
    expect(result.rendered, summary).toBeGreaterThanOrEqual(4);
    expect(result.interactions, summary).toBeGreaterThanOrEqual(14);
    expect(['', '/profile/insurance/submitted'], summary).toContain(result.lastPath);
    expect(result.checks.length, summary).toBeGreaterThanOrEqual(6);
  });
});
