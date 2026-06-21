// @ts-check
/* global URL */
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const pretty = (value) => JSON.stringify(value, null, 2);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, content-type, cache-control, last-event-id, x-requested-with',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

const activePolicy = {
  id: 'policy-ui-sweep',
  name: 'UI Sweep Group Mediclaim',
  policy_number: 'UIS-2026',
  effective_date: '2026-08-01',
  expiry_date: '2027-07-31',
  is_active: true,
};

const sumInsured = [
  {
    id: 'si-basic',
    amount: 100000,
    name: 'Basic',
    description: 'Basic coverage',
    is_default: true,
    is_active: true,
  },
  {
    id: 'si-family',
    amount: 300000,
    name: 'Family',
    description: 'Family floater coverage',
    is_default: false,
    is_active: true,
  },
];

const ageGroups = [
  { id: 'age-young', name: '0-35', min_age: 0, max_age: 35, policy_id: activePolicy.id, is_active: true },
  { id: 'age-parent', name: '56-80', min_age: 56, max_age: 80, policy_id: activePolicy.id, is_active: true },
];

const premiumRows = [
  {
    id: 'premium-self',
    premium_amount: 4200,
    sum_insured_id: 'si-basic',
    age_group_id: 'age-young',
    dependent_type: 'self',
    company_share: 70,
    employee_share: 30,
    is_active: true,
  },
  {
    id: 'premium-wife',
    premium_amount: 8800,
    sum_insured_id: 'si-family',
    age_group_id: 'age-young',
    dependent_type: 'wife',
    company_share: 60,
    employee_share: 40,
    is_active: true,
  },
  {
    id: 'premium-father',
    premium_amount: 14400,
    sum_insured_id: 'si-family',
    age_group_id: 'age-parent',
    dependent_type: 'father',
    company_share: 50,
    employee_share: 50,
    is_active: true,
  },
];

const models = [
  {
    id: 'model-dev-v1',
    name: 'churn-model',
    version: 1,
    stage: 'dev',
    framework: 'sklearn',
    artifact_path: 'models/churn.pkl',
    created_by: 'ui-sweep',
    notebook_run: 'ui_branch_py',
    created_at: '2026-06-01T08:00:00.000Z',
  },
  {
    id: 'model-dev-v2',
    name: 'churn-model',
    version: 2,
    stage: 'staging',
    framework: 'sklearn',
    artifact_path: 'models/churn-v2.pkl',
    created_by: 'ui-sweep',
    notebook_run: 'ui_branch_py',
    updated_at: '2026-06-10T08:00:00.000Z',
  },
  {
    id: 'model-prod',
    name: 'fraud-model',
    version: 3,
    stage: 'production',
    framework: 'xgboost',
    artifact_path: '',
    created_by: '',
    notebook_run: '',
    promoted_at: '2026-06-11T08:00:00.000Z',
  },
];

const marketplacePayload = {
  agents: [
    {
      id: 'asset-vars',
      name: 'Coverage Variable Agent',
      description: 'Agent with variable precheck coverage',
      provider: 'openai',
      model: 'gpt-4.1-mini',
      visibility: 'public',
      can_fork: true,
      is_owned_by_me: true,
      fork_count: 4,
      execution_count: 12,
    },
  ],
  flows: [
    {
      id: 'flow-pass',
      name: 'Coverage Flow',
      description: 'Flow with execute precheck coverage',
      visibility: 'private',
      status: 'active',
      can_fork: true,
      is_owned_by_me: true,
      fork_count: 2,
      execution_count: 7,
      step_count: 5,
      latest_version: 3,
    },
  ],
  metadata: {
    returned: { combined: 2, agents: 1, flows: 1 },
    totals: { combined: 2, agents: 1, flows: 1 },
  },
};

const notebookContent = [
  '# UI branch sweep notebook',
  'print("ui branch sweep")',
  'raise RuntimeError("exercise failure output")',
].join('\n');

const streamBody = [
  'data: {"status":"running","stdout":"ui branch sweep\\n"}',
  '',
  'data: {"status":"success","stdout":"done\\n"}',
  '',
  'data: [DONE]',
  '',
].join('\n');

function precheckFor(url) {
  if (url.includes('/asset-blocked/precheck')) {
    return {
      overall_status: 'blocked',
      can_fork: false,
      can_execute: false,
      summary: { passed: 1, failed: 1, blocked: 1 },
      checks: [
        {
          id: 'blocked-auth',
          status: 'blocked',
          code: 'missing_connection',
          title: 'Connection unavailable',
          message: 'Connect an account before running this asset.',
        },
        {
          id: 'warn-tool',
          status: 'failed',
          code: 'tool_capability_missing',
          title: 'Tool capability missing',
          message: 'The workspace cannot access one requested tool.',
        },
      ],
    };
  }

  if (url.includes('/asset-pass/precheck') || url.includes('/flow-pass/precheck')) {
    return {
      overall_status: 'passed',
      can_fork: true,
      can_execute: true,
      summary: { passed: 3, failed: 0, blocked: 0 },
      checks: [
        { id: 'ready-model', status: 'passed', code: 'model_ready', title: 'Model ready' },
      ],
    };
  }

  return {
    overall_status: 'failed',
    can_fork: true,
    can_execute: false,
    summary: { passed: 2, failed: 3, blocked: 0 },
    checks: [
      {
        id: 'secret-token',
        status: 'failed',
        code: 'missing_variable',
        title: 'SECRET_TOKEN is missing',
        message: 'Add a secret token to continue.',
        metadata: {
          variable_key: 'SECRET_TOKEN',
          description: 'Synthetic token for UI sweep',
          sensitive: true,
        },
      },
      {
        id: 'optional-region',
        status: 'failed',
        code: 'optional_variable',
        title: 'OPTIONAL_REGION can be set',
        message: 'Optional region may improve results.',
        metadata: {
          variable_key: 'OPTIONAL_REGION',
          description: 'Optional deployment region',
        },
      },
      {
        id: 'tool-capability',
        status: 'failed',
        code: 'tool_capability_missing',
        title: 'Tool capability missing',
        message: 'A tool capability is unavailable.',
      },
    ],
  };
}

function modelResponse(url) {
  const parsed = new URL(url);
  const stage = parsed.searchParams.get('stage');
  const rows = stage ? models.filter((model) => model.stage === stage) : models;
  return rows;
}

function responseBodyFor(request) {
  const url = request.url();
  const lower = url.toLowerCase();
  const method = request.method();

  if (lower.includes('/api/v1/app-connections/providers')) {
    return { status: 503, body: { message: 'Provider catalog unavailable for coverage' } };
  }

  if (lower.endsWith('/api/v1/app-connections') && method === 'GET') {
    return {
      connections: [
        {
          id: 'conn-ms-active',
          provider: 'microsoft',
          account_email: 'connected.user@example.com',
          status: 'active',
          created_at: '2026-06-01T08:00:00.000Z',
          updated_at: '2026-06-10T08:00:00.000Z',
          token_expiry: '2026-07-01T08:00:00.000Z',
        },
        {
          id: 'conn-github-expired',
          provider: 'github',
          account_email: 'octo@example.com',
          status: 'expired',
          created_at: 'bad-date',
          updated_at: '',
          token_expiry: 'bad-date',
        },
      ],
    };
  }

  if (lower.includes('/api/v1/app-connections/') && lower.includes('/connect')) {
    return {
      connection: {
        id: 'conn-direct-created',
        provider: 'servicenow',
        account_email: 'svc@example.com',
        status: 'active',
      },
    };
  }

  if (lower.includes('/api/v1/app-connections/') && lower.includes('/start')) {
    return { auth_url: '/settings/integration?app_connect_auth=success&app=outlook' };
  }

  if (lower.includes('/api/v1/app-connections/') && lower.includes('/refresh')) {
    return {
      connection: {
        id: 'conn-ms-active',
        provider: 'microsoft',
        account_email: 'connected.user@example.com',
        status: 'active',
      },
    };
  }

  if (lower.includes('/api/v1/app-connections/') && method === 'DELETE') {
    return { ok: true };
  }

  if (lower.includes('/api/v1/marketplace') && lower.includes('/precheck')) {
    return precheckFor(url);
  }

  if (lower.includes('/api/v1/marketplace') && lower.includes('/fork')) {
    return { id: lower.includes('type=flow') ? 'forked-flow-ui-sweep' : 'forked-agent-ui-sweep' };
  }

  if (lower.endsWith('/api/v1/marketplace') || lower.includes('/api/v1/marketplace?')) {
    return marketplacePayload;
  }

  if (lower.includes('/api/v1/models/workspace-models')) {
    return {
      files: [
        { name: 'notebook-churn', artifact_path: 'model/churn.pkl' },
        { name: 'notebook-risk', artifact_path: 'model/risk.onnx' },
      ],
      scanned_paths: ['/workspace/ui_branch_py/model', '/workspace/fallback/model'],
      selected_path: '/workspace/ui_branch_py/model',
    };
  }

  if (lower.includes('/api/v1/models/') && lower.includes('/versions')) {
    return [
      {
        id: 'version-1',
        version: 1,
        stage: 'dev',
        framework: 'sklearn',
        created_by: 'ui-sweep',
        created_at: '2026-06-01T08:00:00.000Z',
      },
      {
        id: 'version-2',
        version: 2,
        stage: 'staging',
        framework: 'sklearn',
        created_by: '',
        created_at: '',
      },
    ];
  }

  if (lower.includes('/api/v1/models/') && lower.includes('/promote')) {
    return { ok: true, model: { name: 'churn-model', stage: 'staging' } };
  }

  if (lower.includes('/api/v1/models/') && lower.includes('/predict')) {
    return {
      predictions: ['approve'],
      confidence: 0.91,
      model_name: 'fraud-model',
      version: 3,
      stage: 'production',
      framework: 'xgboost',
      run_id: 'predict-ui-sweep',
    };
  }

  if (lower.includes('/api/v1/models/') && method === 'DELETE') {
    return { ok: true };
  }

  if ((lower.endsWith('/api/v1/models') || lower.includes('/api/v1/models?')) && method === 'GET') {
    return modelResponse(url);
  }

  if (lower.endsWith('/api/v1/models') && method === 'POST') {
    return { id: 'registered-ui-sweep', name: 'registered-ui-sweep', stage: 'dev' };
  }

  if (lower.includes('/api/v1/notebooks/list')) {
    return {
      notebooks: [
        {
          id: 'notebook-ui-sweep',
          name: 'ui_branch_py',
          created_at: '2026-06-01T08:00:00.000Z',
          updated_at: '2026-06-10T08:00:00.000Z',
        },
      ],
    };
  }

  if (lower.includes('/api/v1/notebooks/') && lower.includes('/content')) {
    return method === 'GET' ? { content: notebookContent } : { ok: true };
  }

  if (lower.includes('/api/v1/notebooks/runs/') && lower.includes('/finalize')) {
    return { id: 'run-ui-sweep', status: 'success' };
  }

  if (lower.includes('/api/v1/notebooks/runs/') && method === 'GET') {
    return {
      run: {
        id: 'run-ui-sweep',
        run_name: 'ui_branch_py_success',
        status: 'success',
        stdout: 'ui branch sweep\n',
        metrics: { rows: 2 },
      },
      children: [],
    };
  }

  if (lower.includes('/api/v1/notebooks/runs')) {
    return method === 'POST'
      ? { id: 'run-ui-sweep', run_name: 'ui_branch_py_run_all' }
      : {
          runs: [
            {
              id: 'run-ui-sweep',
              run_name: 'ui_branch_py_success',
              status: 'success',
              started_at: '2026-06-10T08:00:00.000Z',
              duration_seconds: 0.5,
            },
          ],
        };
  }

  if (lower.includes('/api/v1/search/discovery/models')) {
    return { data: { openai: [{ provider: 'openai', models: ['gpt-4.1-mini'] }] } };
  }

  if (lower.includes('/api/v1/search/discovery/tools')) {
    return { data: { research: [{ name: 'coverage_lookup', description: 'Coverage lookup' }] } };
  }

  if (lower.includes('/api/v1/vectordb')) {
    return { data: [{ id: 'db-ui-sweep', name: 'UI Sweep DB', collections: ['coverage'] }] };
  }

  if (lower.includes('/api/v1/gmi/policies/active/details')) {
    return { policy: activePolicy, sum_insured: sumInsured, age_groups: ageGroups, premiums: premiumRows };
  }

  if (lower.includes('/api/v1/gmi/enrollment/prefill')) {
    return {
      mobile: '9999999999',
      user_data: {
        first_name: 'Usha',
        last_name: 'Sweep',
        date_of_birth: '1991-04-10',
        gender: 'Female',
        mobile: '9999999999',
        email: 'usha.sweep@example.com',
        employee_number: 'EMP-UI',
        designation: 'Engineer',
        department: 'Platform',
        date_of_joining: '2022-06-01',
      },
      self_coverage: {
        sum_insured_id: 'si-family',
        sum_insured_amount: 300000,
        premium_amount: 8800,
      },
      sum_insured_options: sumInsured,
      existing_dependents: [
        {
          id: 'dep-wife',
          name: 'Meera Sweep',
          relationship: 'wife',
          dependent_type: 'wife',
          date_of_birth: '1994-08-12',
          gender: 'female',
          premium_amount: 8800,
        },
      ],
      enrollments: [
        {
          id: 'enroll-ui-sweep',
          status: 'draft',
          updated_at: '2026-06-10T08:00:00.000Z',
          created_at: '2026-06-01T08:00:00.000Z',
          enrollment_deadline: '2026-07-15T18:30:00.000Z',
          batch_name: 'batch_ui',
          batch_month: '2026-06-01',
          policy_start_date: '2026-08-01',
          policy_end_date: '2027-07-31',
          total_premium: 17600,
          policy: activePolicy,
          enrollment_dependents: [],
        },
      ],
    };
  }

  if (lower.includes('/api/v1/gmi/user/pending_enrollment')) {
    return { pending_enrollment: true, enrollment_id: 'enroll-ui-sweep' };
  }

  if (lower.includes('/api/v1/gmi/enrollment/my')) {
    return {
      enrollments: [
        {
          id: 'submitted-ui-sweep',
          status: 'submitted',
          submitted_at: '2026-06-14T09:30:00.000Z',
          total_premium: 32000,
          sum_insured_amount: 300000,
          policy_end_date: '2027-07-31',
          policy: activePolicy,
          enrollment_dependents: [
            {
              dependent: {
                id: 'dep-wife',
                name: 'Meera Sweep',
                relationship: 'wife',
                date_of_birth: '1994-08-12',
                gender: 'female',
              },
            },
          ],
        },
      ],
    };
  }

  if (lower.includes('/api/v1/gmi/premiums/calculate')) {
    return { premium_amount: 14400, amount: 14400, data: { premium_amount: 14400 } };
  }

  if (lower.includes('/api/v1/gmi/enrollment/draft') || lower.includes('/api/v1/gmi/enrollment/submit')) {
    return { ok: true };
  }

  if (lower.includes('/api/v1/env-variables') && method === 'POST') {
    const parsed = JSON.parse(request.postData() || '{}');
    return {
      data: {
        key: parsed.key || 'SECRET_TOKEN',
        value: parsed.value || 'saved',
        category: parsed.category || 'agent',
      },
    };
  }

  if (lower.includes('/api/v1/env-variables')) {
    return {
      data: {
        env_variables: [
          { id: 'env-secret', key: 'SECRET_TOKEN', value: 'saved', category: 'agent' },
          { id: 'env-account', key: 'ACCOUNT_ID', value: 'acct-ui-sweep', category: 'workspace' },
        ],
      },
    };
  }

  if (lower.includes('/api/v1/users')) {
    const rows = Array.from({ length: 32 }, (_, index) => ({
      id: `user-${index + 1}`,
      name: index === 0 ? 'Ada Sweep' : `Sweep User ${index + 1}`,
      first_name: index === 0 ? 'Ada' : 'Sweep',
      last_name: index === 0 ? 'Sweep' : `User ${index + 1}`,
      email: index === 0 ? 'ada.sweep@example.com' : `sweep.user.${index + 1}@example.com`,
    }));
    return { users: rows, items: rows, data: rows };
  }

  if (lower.includes('/api/v1/search')) {
    return { content: 'UI branch sweep answer', model: 'gpt-4.1-mini' };
  }

  return {
    ok: true,
    id: 'ui-sweep-default',
    data: [{ id: 'ui-sweep-default', name: 'UI Sweep Row', status: 'active' }],
    items: [{ id: 'ui-sweep-default', name: 'UI Sweep Row', status: 'active' }],
    results: [{ id: 'ui-sweep-default', name: 'UI Sweep Row', status: 'active' }],
  };
}

async function installRoutes(page) {
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = request.url().toLowerCase();
    const method = request.method();

    if (method === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: corsHeaders, body: '' });
    }

    if (url.includes('/api/v1/notebooks/') && url.includes('/kernel/execute/stream')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        contentType: 'text/event-stream',
        body: streamBody,
      });
    }

    const response = responseBodyFor(request);
    const status = response?.status || 200;
    const body = response?.body ?? response;

    return route.fulfill({
      status,
      headers: corsHeaders,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
  });
}

test.describe('UI branch sweep E2E coverage exerciser', () => {
  test('renders high-gap UI modules with deterministic variants', async ({ page }) => {
    test.setTimeout(180000);
    await installRoutes(page);
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseUiBranchSweepCoverage } = await import(
        '/e2e/fixtures/ui-branch-sweep-coverage-exerciser.jsx'
      );
      return exerciseUiBranchSweepCoverage();
    });

    expect(summary.modules, pretty(summary)).toBeGreaterThanOrEqual(10);
    expect(summary.rendered, pretty(summary)).toBeGreaterThanOrEqual(9);
    expect(summary.interactions, pretty(summary)).toBeGreaterThanOrEqual(20);
    expect(summary.checks.length, pretty(summary)).toBeGreaterThanOrEqual(10);
    expect(summary.failed, pretty(summary)).toHaveLength(0);
  });
});
