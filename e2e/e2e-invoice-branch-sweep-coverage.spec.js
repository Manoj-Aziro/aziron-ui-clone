// @ts-check
/* global URL, window */
import { test, expect } from './fixtures/index.js';

const customers = [
  {
    id: 'cust-branch-1',
    name: 'Branch Sweep Health',
    billing_book: 'Aziro India',
    billingBook: 'Aziro India',
    division: 'Aziro India',
    team: 'Enterprise',
    team_category: 'Enterprise',
    supported_currencies: ['INR', 'USD', 'AUD'],
    status: 'active',
    msa_start_date: '2026-01-01',
    msa_end_date: '2026-12-31',
    primary_contact_email: 'finance@branch.example',
  },
  {
    id: 'cust-branch-2',
    name: 'Branch Sweep Global',
    billingBook: 'Aziro US',
    division: 'Aziro US',
    team_category: 'Growth',
    supported_currencies: ['USD'],
    status: 'inactive',
    msa_start_date: '2025-01-01',
    msa_end_date: '2026-05-31',
  },
  {
    id: 'error-cust',
    name: 'Detail Error Customer',
    billing_book: 'Aziro India',
    status: 'active',
  },
];

const projects = [
  {
    id: 'proj-branch-1',
    project_id: 'proj-branch-1',
    customer_id: 'cust-branch-1',
    name: 'Aurora Finance Platform',
    project_code: 'BR-AUR-2026',
    billing_book: 'Aziro India',
    billing_type: 'time_and_material',
    status: 'active',
    credit_period_days: 45,
    customer: customers[0],
  },
  {
    id: 'proj-branch-2',
    customerId: 'cust-branch-2',
    projectName: 'Ledger Renewal',
    billingBook: 'Aziro US',
    billing_type: 'fixed_price',
    status: 'on_hold',
    credit_period_days: 30,
    customer: customers[1],
  },
  {
    id: 'error-proj',
    customer_id: 'error-cust',
    name: 'Detail Error Project',
    billing_book: 'Aziro India',
  },
];

const invoices = [
  {
    id: 'inv-branch-1',
    invoice_id: 'inv-branch-1',
    invoice_number: 'BR-2026-001',
    customer_id: 'cust-branch-1',
    project_id: 'proj-branch-1',
    invoice_date: '2026-06-15',
    invoice_month: '2026-06',
    due_date: '2026-06-20',
    month: 'June',
    year: 2026,
    status: 'finalized',
    currency: 'INR',
    gross_revenue: 150000,
    total_amount: 177000,
    total_invoice_value: 177000,
    outstanding_amount: 45000,
    outstanding: 45000,
    customer: customers[0],
    project: projects[0],
  },
  {
    id: 'inv-branch-2',
    invoice_id: 'inv-branch-2',
    invoice_number: 'BR-2026-002',
    customer_id: 'cust-branch-2',
    project_id: 'proj-branch-2',
    invoice_date: '2026-05-10',
    month: 'May',
    year: 2026,
    due_date: '2026-06-09',
    status: 'open',
    currency: 'USD',
    gross_revenue: 5000,
    total_amount: 5000,
    total_invoice_value: 5000,
    outstanding_amount: 5000,
    outstanding: 5000,
    customer: customers[1],
    project: projects[1],
  },
  {
    invoice_id: { invoice_id: 'inv-nested-3' },
    invoice_number: 'BR-2026-NESTED',
    customer_id: '',
    project_id: '',
    invoice_date: '',
    status: 'draft',
    currency: 'AUD',
    total_invoice_value: 2500,
    outstanding: 0,
  },
];

const payments = [
  {
    id: 'adv-branch-1',
    customer_id: 'cust-branch-1',
    payment_date: '2026-06-01',
    reference_number: 'ADV-BR-1',
    payment_method: 'bank_transfer',
    payment_amount: 120000,
    allocated_amount: 20000,
    currency: 'INR',
  },
  {
    id: 'adv-branch-2',
    customer_id: 'cust-branch-1',
    payment_date: '2026-06-05',
    reference_number: 'ADV-FULL',
    payment_method: 'wire',
    payment_amount: 50000,
    allocated_amount: 50000,
    currency: 'INR',
  },
];

const projectRevenueReport = {
  months: ['2026-04', 'June-2026', '2026-07', 'Mystery'],
  rows: [
    {
      customer_id: 'cust-branch-1',
      customer: customers[0].name,
      billing_book: 'Aziro India',
      project_id: 'proj-branch-1',
      project: projects[0].name,
      display_currency: 'INR',
      total_revenue: '190000',
      monthly_revenue: {
        '2026-04': 35000,
        '2026-06': 80000,
        'July-2026': 75000,
        Mystery: 'not-a-number',
      },
    },
    {
      customer_id: '',
      customer: '',
      billing_book: '',
      project_id: null,
      project: '',
      display_currency: 'USD',
      total_revenue: '',
      monthly_revenue: null,
    },
    {
      customer_id: 'error-cust',
      customer: 'Detail Error Customer',
      billing_book: 'Aziro India',
      project_id: 'error-proj',
      project: 'Detail Error Project',
      display_currency: 'USD',
      total_revenue: 1000,
      monthly_revenue: { '2026-04': 1000 },
    },
  ],
};

const pendingInvoicesReport = {
  currency: 'USD',
  months: ['2026-05', 'June-2026', '2026-07'],
  rows: [
    {
      customer_id: 'cust-branch-1',
      customer: customers[0].name,
      billing_book: 'Aziro India',
      project_id: 'proj-branch-1',
      project: projects[0].name,
      missing_months: ['2026-05', 'June-2026', '', null],
      monthly_outstanding: { '2026-05': 45000, '2026-06': 0, '2026-07': 12000 },
      total_missing: '',
    },
    {
      customer_id: 'cust-branch-2',
      customer: customers[1].name,
      billing_book: 'Aziro US',
      project_id: 'proj-branch-2',
      project: 'Ledger Renewal',
      missing_months: 'not-an-array',
      monthly_outstanding: null,
      total_missing: 0,
    },
  ],
};

const dashboardReport = {
  currency: 'USD',
  stats: {
    total_invoices: 3,
    total_invoice_value: 184500,
    total_outstanding: 50000,
    total_reimbursement: 1250,
    collection_rate: 72.5,
  },
  revenue_trend: [
    { month: 'Apr', revenue: 35000 },
    { month: 'May', revenue: 5000 },
    { month: 'Jun', revenue: 150000 },
  ],
  aging_summary: [
    { bucket: '0-30', amount: 15000 },
    { bucket: '90+', amount: 35000 },
  ],
};

const agingReport = {
  currency: 'USD',
  total_invoices: 3,
  total_outstanding: 50000,
  as_of_date: '2026-06-19',
  buckets: [
    { bucket: '0-30', count: 1, total_amount: 15000 },
    { bucket: '61-90', count: 1, total_amount: 10000 },
    { bucket: '90+', count: 1, total_amount: 25000 },
  ],
  invoices: [
    {
      invoice_number: 'BR-2026-001',
      customer_name: customers[0].name,
      invoice_date: '2026-06-15',
      due_date: '2026-06-20',
      total_amount: 177000,
      outstanding: 45000,
      overdue_days: 0,
      aging_bucket: '0-30',
    },
    {
      invoice_number: 'BR-2026-002',
      customer_name: customers[1].name,
      invoice_date: '2026-05-10',
      due_date: '2026-06-09',
      total_amount: 5000,
      outstanding: 5000,
      overdue_days: 10,
      aging_bucket: '31-60',
    },
  ],
};

const receivablesReport = [
  {
    customer_id: 'cust-branch-1',
    customer_name: customers[0].name,
    currency: 'INR',
    total_invoices: 2,
    total_revenue: 177000,
    total_outstanding_amount: 45000,
    invoices: [invoices[0], invoices[2]],
  },
  {
    customer_id: 'cust-branch-2',
    customer_name: customers[1].name,
    currency: 'USD',
    total_invoices: 1,
    total_revenue: 5000,
    total_outstanding: 5000,
    invoices: [invoices[1]],
  },
];

const overdueRows = [
  {
    id: 'inv-branch-1',
    invoice_id: 'inv-branch-1',
    invoice_no: 'BR-2026-001',
    invoice_number: 'BR-2026-001',
    customer: customers[0].name,
    customer_name: customers[0].name,
    project: projects[0].name,
    invoice_date: '2026-06-15',
    due_date: '2026-06-20',
    amount: 177000,
    total_amount: 177000,
    outstanding: 45000,
    outstanding_amount: 45000,
    currency: 'INR',
    credit_period: 45,
    overdue_by: 15,
    overdue_days: 15,
    sales_person: 'Finance Owner',
  },
  {
    id: 'inv-branch-2',
    invoice_id: 'inv-branch-2',
    invoice_no: 'BR-2026-002',
    invoice_number: 'BR-2026-002',
    customer: customers[1].name,
    customer_name: customers[1].name,
    project_name: 'Ledger Renewal',
    invoice_date: '2026-05-10',
    due_date: '2026-06-09',
    amount: 5000,
    total_amount: 5000,
    outstanding: 5000,
    outstanding_amount: 5000,
    currency: 'USD',
    credit_days: 30,
    days_overdue: 100,
    overdue_days: 100,
  },
];

const revenueReport = [
  { period: '2026-04', total_revenue: 35000, total_invoices: 2 },
  { period: '2026-05', total_revenue: 5000, total_invoices: 1 },
  { period: '2026-06', total_revenue: 150000, total_invoices: 3 },
];

const paymentTrendsReport = [
  { period: '2026-04', total_amount: 30000, total_payments: 2 },
  { period: '2026-05', total_amount: 20000, total_payments: 1 },
  { period: '2026-06', total_amount: 100000, total_payments: 4 },
];

const msaExpirationReport = [
  {
    customer_id: 'cust-branch-1',
    customer_name: customers[0].name,
    msa_start_date: '2026-01-01',
    msa_end_date: '2026-12-31',
    days_to_expiry: 60,
    status: 'active',
  },
  {
    customer_id: 'cust-branch-2',
    customer_name: customers[1].name,
    msa_start_date: '2025-01-01',
    msa_end_date: '2026-05-31',
    days_to_expiry: -19,
    status: 'expired',
  },
];

const sowExpirationReport = [
  {
    customer_id: 'cust-branch-1',
    customer_name: customers[0].name,
    project_id: 'proj-branch-1',
    project_name: projects[0].name,
    start_date: '2026-01-01',
    end_date: '2026-08-31',
    days_to_expiry: 30,
    status: 'expiring_soon',
  },
];

const json = (route, body, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });

function invoiceBranchSweepResponse(route) {
  const request = route.request();
  const url = new URL(request.url());
  const path = url.pathname;
  const method = request.method();

  if (path.endsWith('/customers')) {
    return json(route, {
      data: customers,
      pagination: { page: 1, limit: 50, total: customers.length, totalPages: 1 },
    });
  }

  if (path.endsWith('/projects')) {
    return json(route, {
      data: projects,
      pagination: { page: 1, limit: 50, total: projects.length, totalPages: 1 },
    });
  }

  if (path.endsWith('/reports/dashboard')) {
    return json(route, { data: dashboardReport });
  }

  if (path.endsWith('/reports/aging')) {
    return json(route, {
      data: agingReport,
      pagination: { page: 1, limit: 50, total: agingReport.invoices.length, totalPages: 1 },
    });
  }

  if (path.endsWith('/reports/receivables')) {
    return json(route, { data: receivablesReport });
  }

  if (path.endsWith('/invoice-reports/receivables-plain')) {
    return json(route, {
      data: { overdue_invoices: overdueRows },
      pagination: { page: 1, limit: 25, total: overdueRows.length, totalPages: 1 },
    });
  }

  if (path.endsWith('/reports/revenue')) {
    return json(route, { data: revenueReport });
  }

  if (path.endsWith('/reports/project_total_revenue')) {
    return json(route, { data: projectRevenueReport });
  }

  if (path.endsWith('/reports/pending_invoices')) {
    return json(route, { data: pendingInvoicesReport });
  }

  if (path.endsWith('/reports/overdue')) {
    return json(route, {
      data: { overdue_invoices: overdueRows },
      pagination: { page: 1, limit: 50, total: overdueRows.length, totalPages: 1 },
    });
  }

  if (path.endsWith('/reports/payment-trends')) {
    return json(route, { data: paymentTrendsReport });
  }

  if (path.endsWith('/reports/msa-expiration')) {
    return json(route, { data: msaExpirationReport });
  }

  if (path.endsWith('/reports/sow-expiration')) {
    return json(route, { data: sowExpirationReport });
  }

  if (path.endsWith('/payments/advance')) {
    return json(route, { data: payments });
  }

  if (path.includes('/payments/') && path.endsWith('/allocate') && method === 'POST') {
    return json(route, {
      data: { ...payments[0], allocated_amount: 65000, allocations: [{ invoice_id: 'inv-branch-1' }] },
    });
  }

  if (path.endsWith('/payments')) {
    return json(route, {
      data: payments,
      pagination: { page: 1, limit: 50, total: payments.length, totalPages: 1 },
    });
  }

  if (path.endsWith('/invoices')) {
    if (url.searchParams.get('customer_id') === 'error-cust') {
      return json(route, { message: 'Forced invoice detail failure' }, 500);
    }

    const filtered = url.searchParams.get('status') === 'finalized'
      ? invoices.filter((invoice) => invoice.status === 'finalized')
      : invoices;
    const page = Number(url.searchParams.get('page')) || 1;
    const limit = Number(url.searchParams.get('limit')) || 10;
    return json(route, {
      data: filtered,
      pagination: { page, limit, total: filtered.length, totalPages: Math.max(1, Math.ceil(filtered.length / limit)) },
    });
  }

  if (path.includes('/invoices/')) {
    const id = path.split('/').filter(Boolean).pop();
    return json(route, { data: invoices.find((invoice) => invoice.id === id) || invoices[0] });
  }

  return json(route, { data: {}, ok: true });
}

async function installInvoiceBranchSweepRoutes(page) {
  await page.route('**/__invoice-branch-sweep-coverage.html', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: `<!doctype html>
<html>
  <head>
    <title>Invoice Branch Sweep Coverage</title>
    <script type="module">
      import RefreshRuntime from "/@react-refresh";
      RefreshRuntime.injectIntoGlobalHook(window);
      window.$RefreshReg$ = () => {};
      window.$RefreshSig$ = () => (type) => type;
      window.__vite_plugin_react_preamble_installed__ = true;
    </script>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`,
    })
  );
  await page.route('**/api/**', (route) => json(route, { data: {} }));
  await page.route('**/api/v1/ar/**', (route) => invoiceBranchSweepResponse(route));
}

test.describe('Invoice branch sweep coverage', () => {
  test('exercises invoice report, metadata, permission and shared helper branches', async ({
    page,
  }) => {
    test.setTimeout(240000);

    await page.addInitScript(() => {
      const realSetTimeout = window.setTimeout.bind(window);
      const realSetInterval = window.setInterval.bind(window);
      window.setTimeout = (handler, timeout, ...args) =>
        realSetTimeout(handler, Math.min(Number(timeout) || 0, 35), ...args);
      window.setInterval = (handler, timeout, ...args) =>
        realSetInterval(handler, Math.min(Number(timeout) || 0, 45), ...args);
      window.localStorage.removeItem('aziron_backend_url');
    });

    await installInvoiceBranchSweepRoutes(page);
    await page.goto('/__invoice-branch-sweep-coverage.html');
    await page.waitForLoadState('domcontentloaded');

    const summary = await page.evaluate(async () => {
      const { exerciseInvoiceBranchSweepCoverage } = await import(
        '/e2e/fixtures/invoice-branch-sweep-coverage-exerciser.jsx'
      );
      return exerciseInvoiceBranchSweepCoverage();
    });

    expect(summary.errors, JSON.stringify(summary, null, 2)).toEqual([]);
    expect(summary.rendered, JSON.stringify(summary, null, 2)).toBeGreaterThanOrEqual(14);
    expect(summary.interactions, JSON.stringify(summary, null, 2)).toBeGreaterThanOrEqual(14);
    expect(summary.checks, JSON.stringify(summary, null, 2)).toContain(
      'invoice shared helpers handled fallback and invalid data branches'
    );
    expect(summary.checks, JSON.stringify(summary, null, 2)).toContain(
      'monthly revenue matrix covered loading empty error missing relation and non-admin branches'
    );
    expect(summary.checks, JSON.stringify(summary, null, 2)).toContain(
      'metadata viewers and extracted metadata form covered loading empty long editable and readonly states'
    );
  });
});
