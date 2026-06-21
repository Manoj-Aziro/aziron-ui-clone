// @ts-check
/* global URL, window */
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const json = (route, body, status = 200, headers = {}) =>
  route.fulfill({
    status,
    contentType: headers['content-type'] || 'application/json',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const customers = [
  {
    id: 'cust-1',
    name: 'Acme Health Systems',
    billing_book: 'Aziro India',
    team: 'Enterprise',
    team_category: 'Enterprise',
  },
  {
    id: 'cust-2',
    name: 'Globex US',
    billing_book: 'Aziro US',
    team: 'Growth',
    team_category: 'Growth',
  },
];

const projects = [
  {
    id: 'proj-1',
    customer_id: 'cust-1',
    name: 'Phoenix Platform',
    project_code: 'ACM-PHOE-2026',
    billing_book: 'Aziro India',
    billing_type: 'time_and_material',
    status: 'active',
    credit_period_days: 45,
    gst_applicable: true,
    gst_percentage: 18,
    start_date: '2026-01-01T00:00:00Z',
    end_date: '2026-12-31T00:00:00Z',
    estimated_hours: 1800,
    hourly_rate: 85,
    project_manager: 'Finance Lead',
    team_size: 12,
    priority: 'high',
    customer: customers[0],
  },
  {
    id: 'proj-2',
    customer_id: 'cust-2',
    name: 'Atlas Renewal',
    billing_book: 'Aziro US',
    status: 'active',
    customer: customers[1],
  },
];

const documents = [
  {
    id: 'doc-1',
    document_type: 'SOW',
    file_name: 'sow-completed.pdf',
    file_size: 204800,
    mime_type: 'application/pdf',
    version: 3,
    is_current: true,
    extraction_status: 'completed',
    created_at: '2026-06-02T10:00:00Z',
    extracted_metadata: {
      sow_number: 'SOW-2026-001',
      customer_name: 'Acme Health Systems',
      project_name: 'Phoenix Platform',
      total_value: 240000,
      currency: 'USD',
      extraction_confidence: '0.97',
    },
  },
  {
    id: 'doc-2',
    document_type: 'MSA',
    file_name: 'msa-failed.pdf',
    file_size: 102400,
    mime_type: 'application/pdf',
    version: 1,
    is_current: false,
    extraction_status: 'failed',
    created_at: '2026-05-12T10:00:00Z',
    extracted_metadata: {},
  },
];

const invoices = [
  {
    id: 'inv-1',
    invoice_id: 'inv-1',
    invoice_number: 'AZ-2026-001',
    customer_id: 'cust-1',
    project_id: 'proj-1',
    invoice_date: '2026-06-15',
    invoice_month: '2026-06',
    month: 'June',
    year: 2026,
    status: 'finalized',
    currency: 'USD',
    total_amount: 12500,
    total_invoice_value: 12500,
    outstanding_amount: 2500,
    customer: { name: 'Acme Health Systems', billing_book: 'Aziro India' },
    project: { name: 'Phoenix Platform' },
  },
  {
    id: 'inv-2',
    invoice_id: 'inv-2',
    invoice_number: 'AZ-2026-002',
    customer_id: 'cust-1',
    project_id: 'proj-1',
    invoice_date: '2026-05-15',
    invoice_month: '2026-05',
    status: 'open',
    currency: 'USD',
    total_amount: 6000,
    total_invoice_value: 6000,
    outstanding_amount: 6000,
  },
];

const projectRevenueReport = {
  currency: 'USD',
  months: ['2026-04', '2026-05', '2026-06'],
  rows: [
    {
      customer_id: 'cust-1',
      customer: 'Acme Health Systems',
      billing_book: 'Aziro India',
      project_id: 'proj-1',
      project: 'Phoenix Platform',
      total_revenue: 45000,
      monthly_revenue: {
        '2026-04': 12000,
        '2026-05': 14500,
        'June-2026': 18500,
      },
    },
    {
      customer_id: 'cust-2',
      customer: 'Globex US',
      billing_book: 'Aziro US',
      project_id: 'proj-2',
      project: 'Atlas Renewal',
      total_revenue: 9000,
      monthly_revenue: {
        '2026-04': 3000,
        '2026-05': 3000,
        '2026-06': 3000,
      },
    },
  ],
};

const pendingInvoicesReport = {
  currency: 'USD',
  months: ['2026-04', '2026-05', '2026-06'],
  rows: [
    {
      customer_id: 'cust-1',
      customer: 'Acme Health Systems',
      billing_book: 'Aziro India',
      project_id: 'proj-1',
      project: 'Phoenix Platform',
      missing_months: ['2026-05', 'June-2026'],
      monthly_outstanding: { '2026-05': 2500, '2026-06': 6000 },
      total_missing: 2,
    },
  ],
};

const activePolicy = {
  id: 'policy-1',
  name: 'HealthFirst Plus',
  policy_number: 'GMI-2026',
  contact_person: 'Riya Nair',
  contact_email: 'riya@example.com',
  effective_date: '2026-01-01',
  expiry_date: '2026-12-31',
  is_active: true,
};

const sumInsured = [
  {
    id: 'si-1',
    amount: 100000,
    name: '1 Lakh',
    description: 'Employee default coverage',
    is_default: true,
    is_active: true,
  },
  {
    id: 'si-2',
    amount: 200000,
    name: '2 Lakhs',
    description: 'Family floater coverage',
    is_default: false,
    is_active: true,
  },
  {
    id: 'si-3',
    amount: 300000,
    name: '3 Lakhs',
    description: 'Enhanced family coverage',
    is_default: false,
    is_active: true,
  },
];

const ageGroups = [
  { id: 'ag-1', name: '0-35', min_age: 0, max_age: 35, policy_id: 'policy-1', is_active: true },
  { id: 'ag-2', name: '36-45', min_age: 36, max_age: 45, policy_id: 'policy-1', is_active: true },
];

const premiums = [
  {
    id: 'premium-1',
    premium_amount: 4852,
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
    id: 'premium-2',
    premium_amount: 9145,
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
    id: 'premium-3',
    premium_amount: 12758,
    sum_insured_id: 'si-3',
    age_group_id: 'ag-2',
    dependent_type: 'father',
    company_share: 40,
    employee_share: 60,
    is_active: true,
    sum_insured: sumInsured[2],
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
    employee_number: 'EMP-2048',
    designation: 'Engineering Manager',
    department: 'Platform',
    location: 'Bengaluru',
    date_of_joining: '2022-06-01',
  },
  policy: {
    id: 'policy-1',
    name: 'HealthFirst Plus',
    network_hospitals: '10,000+',
  },
  self_coverage: {
    sum_insured_id: 'si-2',
    sum_insured_amount: 200000,
    premium_amount: 9145,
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
      premium_amount: 9145,
    },
  ],
  enrollments: [
    {
      id: 'enroll-1',
      status: 'draft',
      updated_at: '2026-06-01T08:00:00Z',
      created_at: '2026-05-28T08:00:00Z',
      enrollment_deadline: '2026-07-15T18:30:00Z',
      batch_name: 'batch_1',
      batch_month: '2026-06-01',
      policy_start_date: '2026-08-01',
      policy_end_date: '2027-07-31',
      total_premium: 18290,
      policy: activePolicy,
      enrollment_dependents: [
        {
          premium_amount: 9145,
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
      id: 'submitted-1',
      status: 'submitted',
      submitted_at: '2026-06-14T09:30:00Z',
      total_premium: 23435,
      self_sum_insured_id: 'si-2',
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

const batchSummary = {
  batch_name: 'batch_1',
  total_count: 4,
  submitted_count: 3,
  total_premium: 75240,
  enrollment_coverage: 75,
  dependent_statistics: { husband: 1, wife: 1, father: 1, mother: 1, son: 1, daughter: 1 },
  enrollments: [
    {
      employee_id: 'emp-1',
      employee_name: 'Asha Raman',
      department: 'Platform',
      designation: 'Engineering Manager',
      enrollment_status: 'submitted',
      total_premium: 23435,
      submitted_at: '2026-06-12T12:00:00Z',
      total_dependents: 2,
      dependents: ['wife', 'father'],
      email: 'asha@example.com',
    },
    {
      employee_id: 'emp-2',
      employee_name: 'Dev Patel',
      department: 'Finance',
      designation: 'Analyst',
      enrollment_status: 'pending',
      total_premium: 0,
      submitted_at: '',
      total_dependents: 0,
      dependents: [],
      email: 'dev@example.com',
    },
    {
      employee_id: 'emp-3',
      employee_name: 'Ira Shah',
      department: 'People',
      designation: 'Partner',
      enrollment_status: 'submitted',
      total_premium: 18290,
      submitted_at: '2026-06-13T12:00:00Z',
      total_dependents: 1,
      dependents: ['mother'],
      email: 'ira@example.com',
    },
  ],
};

function routeBodyFor(request) {
  const url = new URL(request.url());
  const path = url.pathname;
  const method = request.method();

  if (path.endsWith('/api/v1/ar/customers')) {
    return { data: customers, pagination: { page: 1, limit: 25, total: customers.length, totalPages: 1 } };
  }

  if (path.endsWith('/api/v1/ar/projects')) {
    return { data: projects, pagination: { page: 1, limit: 25, total: projects.length, totalPages: 1 } };
  }

  if (path.endsWith('/api/v1/ar/projects/proj-1')) {
    return { data: { ...projects[0], updated: method === 'PUT' } };
  }

  if (path.endsWith('/api/v1/ar/projects/proj-1/documents')) {
    if (method === 'POST') {
      return {
        data: {
          ...documents[0],
          id: 'doc-uploaded',
          extraction_status: 'pending',
          extracted_metadata: {},
        },
      };
    }
    return { data: documents, documents };
  }

  if (path.includes('/api/v1/ar/projects/proj-1/documents/')) {
    if (path.endsWith('/confirm')) return { data: { confirmed: true } };
    if (path.endsWith('/retry')) {
      return { data: { ...documents[1], extraction_status: 'processing' } };
    }
    if (method === 'DELETE') return { data: { deleted: true } };
    return { data: documents[0] };
  }

  if (path.endsWith('/api/v1/ar/reports/project_total_revenue')) {
    return { data: projectRevenueReport };
  }

  if (path.endsWith('/api/v1/ar/reports/pending_invoices')) {
    return { data: pendingInvoicesReport };
  }

  if (path.endsWith('/api/v1/ar/invoices')) {
    return {
      data: invoices,
      pagination: { page: Number(url.searchParams.get('page')) || 1, limit: 5, total: invoices.length, totalPages: 1 },
    };
  }

  if (path.endsWith('/api/v1/gmi/admin/policies')) {
    return { policies: [activePolicy] };
  }

  if (path.includes('/api/v1/gmi/admin/policies/')) {
    return { ...activePolicy, updated: true };
  }

  if (path.endsWith('/api/v1/gmi/admin/sum-insured')) {
    if (method === 'POST') return { id: 'si-new', sum_insured_id: 'si-new' };
    return sumInsured;
  }

  if (path.includes('/api/v1/gmi/admin/sum-insured/')) {
    return method === 'DELETE' ? { deleted: true } : { ...sumInsured[0], updated: true };
  }

  if (path.endsWith('/api/v1/gmi/admin/age-groups')) {
    if (method === 'POST') return { id: 'ag-new', age_group_id: 'ag-new' };
    return { age_groups: ageGroups, data: ageGroups };
  }

  if (path.includes('/api/v1/gmi/admin/age-groups/')) {
    return method === 'DELETE' ? { deleted: true } : { ...ageGroups[0], updated: true };
  }

  if (path.endsWith('/api/v1/gmi/admin/premiums')) {
    if (method === 'POST') return { id: 'premium-new' };
    return { premiums, data: { premiums } };
  }

  if (path.includes('/api/v1/gmi/admin/premiums/')) {
    return method === 'DELETE' ? { deleted: true } : { ...premiums[0], updated: true };
  }

  if (path.endsWith('/api/v1/gmi/policies/active/details')) {
    return { policy: activePolicy, sum_insured: sumInsured, age_groups: ageGroups, premiums };
  }

  if (path.endsWith('/api/v1/gmi/enrollment/prefill')) {
    return enrollmentPrefill;
  }

  if (path.endsWith('/api/v1/gmi/user/pending_enrollment')) {
    return { pending_enrollment: true, enrollment_id: 'enroll-1' };
  }

  if (path.endsWith('/api/v1/gmi/enrollment/draft')) {
    return { data: { saved: true } };
  }

  if (path.endsWith('/api/v1/gmi/enrollment/submit')) {
    return { data: { submitted: true, id: 'submitted-1' } };
  }

  if (path.endsWith('/api/v1/gmi/enrollment/my')) {
    return submittedEnrollment;
  }

  if (path.endsWith('/api/v1/gmi/premiums/calculate')) {
    return { dependents: [{ premium: 12758 }] };
  }

  if (path.endsWith('/api/v1/gmi/agent-config')) {
    return { agent_id: 'policy-agent-1' };
  }

  if (path.endsWith('/api/v1/gmi/admin/enrollments/batches')) {
    return {
      batches: [
        { id: 'batch-1', batch_name: 'batch_1', batch_month: '2026-06-01' },
        { id: 'batch-2', batch_name: 'batch_2', batch_month: '2026-06-01' },
      ],
    };
  }

  if (path.endsWith('/api/v1/gmi/admin/enrollments/batch-summary')) {
    return batchSummary;
  }

  if (path.endsWith('/api/v1/gmi/admin/reports/coverage')) {
    return 'employee,status\nAsha Raman,submitted\n';
  }

  if (path.endsWith('/api/v1/gmi/user/details')) {
    return {
      first_name: 'Asha',
      last_name: 'Raman',
      email: 'asha@example.com',
      phone_number: '9999999999',
      department: 'Platform',
      designation: 'Engineering Manager',
      location: 'Bengaluru',
      joining_date: '2022-06-01',
    };
  }

  if (path.includes('/api/v1/users/')) {
    return { data: { full_name: 'Asha Raman' }, results: [] };
  }

  return { ok: true, data: [] };
}

async function installFinanceInsuranceRoutes(page) {
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (path.endsWith('/api/v1/gmi/admin/reports/coverage')) {
      return json(route, routeBodyFor(request), 200, {
        'content-type': 'text/csv',
        'content-disposition': 'attachment; filename="coverage-report.csv"',
      });
    }

    return json(route, routeBodyFor(request));
  });
}

test.describe('E2E finance invoice insurance profile coverage', () => {
  test.beforeEach(async ({ page }) => {
    await installFinanceInsuranceRoutes(page);
    await page.addInitScript(() => {
      window.localStorage.setItem('aziron:left-sidebar-open', 'false');
    });
  });

  test('exercises invoice project upload/detail and monthly revenue matrices', async ({ page }) => {
    test.setTimeout(180000);
    await gotoCoverageHarness(page);

    const result = await page.evaluate(async () => {
      const { exerciseInvoiceFinanceCoverage } = await import(
        '/e2e/fixtures/finance-insurance-coverage-exerciser.jsx'
      );
      return exerciseInvoiceFinanceCoverage();
    });

    const summary = JSON.stringify(result, null, 2);
    expect(result.rendered, summary).toBeGreaterThanOrEqual(4);
    expect(result.interactions, summary).toBeGreaterThanOrEqual(8);
    expect(result.checks.length, summary).toBeGreaterThanOrEqual(4);
  });

  test('exercises insurance configuration, premium matrix, overview, and financial insights', async ({
    page,
  }) => {
    test.setTimeout(180000);
    await gotoCoverageHarness(page);

    const result = await page.evaluate(async () => {
      const { exerciseInsuranceAdminCoverage } = await import(
        '/e2e/fixtures/finance-insurance-coverage-exerciser.jsx'
      );
      return exerciseInsuranceAdminCoverage();
    });

    const summary = JSON.stringify(result, null, 2);
    expect(result.rendered, summary).toBeGreaterThanOrEqual(3);
    expect(result.interactions, summary).toBeGreaterThanOrEqual(2);
    expect(result.checks.length, summary).toBeGreaterThanOrEqual(4);
  });

  test('exercises profile insurance enrollment and submitted enrollment surfaces', async ({
    page,
  }) => {
    test.setTimeout(180000);
    await gotoCoverageHarness(page);

    const result = await page.evaluate(async () => {
      const { exerciseProfileInsuranceCoverage } = await import(
        '/e2e/fixtures/finance-insurance-coverage-exerciser.jsx'
      );
      return exerciseProfileInsuranceCoverage();
    });

    const summary = JSON.stringify(result, null, 2);
    expect(result.rendered, summary).toBeGreaterThanOrEqual(3);
    expect(result.interactions, summary).toBeGreaterThanOrEqual(8);
    expect(result.checks.length, summary).toBeGreaterThanOrEqual(4);
  });
});
