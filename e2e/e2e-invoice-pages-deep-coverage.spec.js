// @ts-check
/* global URL */
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const json = (route, body, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });

const customers = [
  {
    id: 'cust-1',
    name: 'Acme Health Systems',
    billing_book: 'Aziro India',
    billingBook: 'Aziro India',
    division: 'Aziro India',
    team: 'Enterprise',
    team_category: 'Enterprise',
    supported_currencies: ['INR', 'USD'],
    status: 'active',
    msa_start_date: '2026-01-01T00:00:00Z',
    msa_end_date: '2026-12-31T00:00:00Z',
    primary_contact_name: 'Asha Finance',
    primary_contact_email: 'asha.finance@acme.example',
    primary_contact_phone: '+91-555-0101',
    email: 'billing@acme.example',
    country: 'India',
    city: 'Bengaluru',
    state: 'KA',
    postal_code: '560001',
    website: 'https://acme.example',
    billing_address: '42 Revenue Street',
    notes: 'Strategic account for browser coverage',
  },
  {
    id: 'cust-2',
    name: 'Globex US',
    billing_book: 'Aziro US',
    billingBook: 'Aziro US',
    division: 'Aziro US',
    team: 'Growth',
    team_category: 'Growth',
    supported_currencies: ['USD'],
    status: 'inactive',
    msa_start_date: '2025-01-01T00:00:00Z',
    msa_end_date: '2026-07-15T00:00:00Z',
    primary_contact_email: 'finance@globex.example',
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
    fixed_price: 0,
    project_manager: 'Finance Lead',
    team_size: 12,
    priority: 'high',
    customer: customers[0],
  },
  {
    id: 'proj-2',
    customer_id: 'cust-2',
    name: 'Atlas Renewal',
    project_code: '',
    billing_book: 'Aziro US',
    billing_type: 'fixed_price',
    status: 'on_hold',
    credit_period_days: 30,
    gst_applicable: false,
    fixed_price: 9000,
    customer: customers[1],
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
    invoiced_until: '2026-06-30',
    month: 'June',
    year: 2026,
    due_date: '2026-07-30',
    credit_period_days: 45,
    status: 'finalized',
    currency: 'INR',
    gross_revenue: 100000,
    reimbursement_amount: 5000,
    gst_amount: 18900,
    total_amount: 123900,
    total_invoice_value: 123900,
    outstanding_amount: 45000,
    received_amount: 60000,
    po_number: 'PO-77',
    num_resources: 4,
    remarks: 'Coverage invoice detail notes',
    customer: customers[0],
    project: projects[0],
    payments: [
      {
        id: 'pay-1',
        invoice_id: 'inv-1',
        payment_date: '2026-06-25',
        payment_amount: 60000,
        amount: 60000,
        payment_method: 'bank_transfer',
        reference_number: 'UTR-123',
        recorded_by: 'Finance Admin',
        notes: 'partial receipt',
      },
    ],
    credit_notes: [
      {
        id: 'cn-1',
        credit_note_number: 'CN-001',
        invoice_id: 'inv-1',
        amount: 10000,
        status: 'approved',
        reason: 'Scope adjustment',
        created_at: '2026-06-28T10:00:00Z',
      },
      {
        id: 'cn-2',
        credit_note_number: 'CN-002',
        invoice_id: 'inv-1',
        amount: 2500,
        status: 'cancelled',
        reason: 'Cancelled draft',
        created_at: '2026-06-29T10:00:00Z',
      },
    ],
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
    gross_revenue: 6000,
    total_amount: 6000,
    total_invoice_value: 6000,
    outstanding_amount: 6000,
    customer: customers[0],
    project: projects[0],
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
      customer_name: customers[0].name,
      project_name: projects[0].name,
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

const projectRevenueReport = {
  currency: 'USD',
  months: ['2026-04', '2026-05', 'June-2026'],
  rows: [
    {
      customer_id: 'cust-1',
      customer: customers[0].name,
      billing_book: 'Aziro India',
      project_id: 'proj-1',
      project: projects[0].name,
      total_revenue: 45000,
      monthly_revenue: {
        '2026-04': 12000,
        '2026-05': 14500,
        'June-2026': 18500,
      },
    },
    {
      customer_id: 'cust-2',
      customer: customers[1].name,
      billing_book: 'Aziro US',
      project_id: 'proj-2',
      project: projects[1].name,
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
      customer: customers[0].name,
      billing_book: 'Aziro India',
      project_id: 'proj-1',
      project: projects[0].name,
      missing_months: ['2026-05', 'June-2026'],
      monthly_outstanding: { '2026-05': 2500, '2026-06': 6000 },
      total_missing: 2,
    },
  ],
};

const revenueReport = [
  { period: '2026-04', total_revenue: 12000, total_invoices: 3 },
  { period: '2026-05', total_revenue: 14500, total_invoices: 4 },
  { period: '2026-06', total_revenue: 18500, total_invoices: 5 },
];

const paymentTrendsReport = [
  { period: '2026-04', total_amount: 8000, total_payments: 2 },
  { period: '2026-05', total_amount: 12000, total_payments: 3 },
  { period: '2026-06', total_amount: 65000, total_payments: 4 },
];

const msaExpirationReport = [
  {
    customer_id: 'cust-1',
    customer_name: customers[0].name,
    msa_start_date: '2026-01-01',
    msa_end_date: '2026-12-31',
    days_to_expiry: 25,
    status: 'expiring_soon',
  },
  {
    customer_id: 'cust-2',
    customer_name: customers[1].name,
    msa_start_date: '2025-01-01',
    msa_end_date: '2026-04-30',
    days_to_expiry: -10,
    status: 'expired',
  },
];

const sowExpirationReport = [
  {
    customer_id: 'cust-1',
    customer_name: customers[0].name,
    project_id: 'proj-1',
    project_name: projects[0].name,
    start_date: '2026-01-01',
    end_date: '2026-10-31',
    days_to_expiry: 60,
    status: 'active',
  },
  {
    customer_id: 'cust-2',
    customer_name: customers[1].name,
    project_id: 'proj-2',
    project_name: projects[1].name,
    start_date: '2026-03-01',
    end_date: '2026-06-30',
    days_to_expiry: 7,
    status: 'expiring_soon',
  },
];

function extractBulkJobId(route) {
  const postData = route.request().postData() || '';
  if (postData.includes('bulk-errors.csv')) return 'job-errors';
  if (postData.includes('bulk-skipped.csv')) return 'job-skipped';
  return 'job-success';
}

function invoiceRouteResponse(route) {
  const request = route.request();
  const url = new URL(request.url());
  const path = url.pathname;
  const method = request.method();

  if (path.includes('/bulk-upload/')) {
    if (path.endsWith('/errors')) {
      if (path.includes('/job-skipped')) {
        return route.fulfill({
          status: 200,
          contentType: 'text/csv',
          body:
            'Row,Invoice Number,Customer,Project,Status,Errors\n' +
            '2,INV-SKIP,Acme Health Systems,Phoenix Platform,skipped,Already exists',
        });
      }

      return route.fulfill({
        status: 200,
        contentType: 'text/csv',
        body:
          'Row,Invoice Number,Customer,Project,Status,Errors\n' +
          '2,INV-ERR,Acme Health Systems,Phoenix Platform,failed,"Missing currency; Bad date"\n' +
          '3,INV-SKIP,Acme Health Systems,Phoenix Platform,skipped,Already exists',
      });
    }

    if (path.includes('/job-errors')) {
      return json(route, {
        status: 'completed',
        has_errors: true,
        created_invoice_count: 1,
        progress: { percent: 100, total: 3, succeeded: 1, failed: 1, skipped: 1 },
      });
    }

    if (path.includes('/job-skipped')) {
      return json(route, {
        status: 'completed',
        has_errors: false,
        created_invoice_count: 2,
        progress: { percent: 100, total: 3, succeeded: 2, failed: 0, skipped: 1 },
      });
    }

    return json(route, {
      status: 'completed',
      has_errors: false,
      created_invoice_count: 3,
      progress: { percent: 100, total: 3, succeeded: 3, failed: 0, skipped: 0 },
    });
  }

  if (path.endsWith('/bulk-upload')) {
    return json(route, { job_id: extractBulkJobId(route), status: 'queued' });
  }

  if (path.endsWith('/customers')) {
    return json(route, {
      data: method === 'GET' ? customers : { ...customers[0], id: 'cust-created', created: true },
      pagination: { page: 1, limit: 25, total: customers.length, totalPages: 1 },
    });
  }

  if (path.includes('/customers/')) {
    const id = path.split('/').pop();
    return json(route, {
      data: {
        ...(customers.find((customer) => customer.id === id) || customers[0]),
        updated: method === 'PUT',
      },
    });
  }

  if (path.endsWith('/projects/proj-1/documents')) {
    if (method === 'POST') {
      return json(route, {
        data: {
          ...documents[0],
          id: 'doc-uploaded',
          file_name: 'uploaded-po.pdf',
          extraction_status: 'pending',
          extracted_metadata: {},
        },
      });
    }

    return json(route, { data: documents, documents });
  }

  if (path.includes('/projects/proj-1/documents/')) {
    if (path.endsWith('/confirm')) return json(route, { data: { confirmed: true } });
    if (path.endsWith('/retry')) {
      return json(route, { data: { ...documents[1], extraction_status: 'processing' } });
    }
    if (method === 'DELETE') return json(route, { data: { deleted: true } });
    return json(route, { data: { ...documents[0], extraction_status: 'completed' } });
  }

  if (path.endsWith('/projects')) {
    return json(route, {
      data: method === 'GET' ? projects : { ...projects[0], id: 'proj-created', created: true },
      pagination: { page: 1, limit: 25, total: projects.length, totalPages: 1 },
    });
  }

  if (path.includes('/projects/')) {
    const id = path.split('/').pop();
    return json(route, {
      data:
        method === 'DELETE'
          ? { deleted: true, id }
          : { ...(projects.find((project) => project.id === id) || projects[0]), updated: method === 'PUT' },
    });
  }

  if (path.endsWith('/currencies/rate')) {
    return json(route, { data: { conversion_rate: 83.25 } });
  }

  if (path.endsWith('/currencies')) {
    if (method === 'POST') {
      return json(route, {
        data: {
          id: 'rate-created',
          month: '2026-07-01T00:00:00Z',
          currency_code: 'EUR',
          conversion_rate: 0.92,
          updated_by: 'Invoice Admin',
        },
      });
    }

    return json(route, {
      data: [
        {
          id: 'rate-1',
          month: '2026-06',
          currency_code: 'INR',
          conversion_rate: 83.25,
          updated_at: '2026-06-05T00:00:00Z',
          updated_by: 'Finance Admin',
        },
        {
          id: 'rate-2',
          month: '2026-06',
          currency_code: 'USD',
          conversion_rate: 1,
          created_at: '2026-06-01T00:00:00Z',
          updated_by: 'System',
        },
      ],
    });
  }

  if (path.includes('/currencies/')) {
    const id = path.split('/').pop();
    return json(route, {
      data: {
        id,
        month: '2026-06-01T00:00:00Z',
        currency_code: 'INR',
        conversion_rate: 84.1,
        updated_at: '2026-06-18T00:00:00Z',
        updated_by: 'Invoice Admin',
      },
    });
  }

  if (path.endsWith('/reports/project_total_revenue')) {
    return json(route, { data: projectRevenueReport });
  }

  if (path.endsWith('/reports/pending_invoices')) {
    return json(route, { data: pendingInvoicesReport });
  }

  if (path.endsWith('/reports/revenue')) {
    return json(route, { data: revenueReport });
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

  if (path.endsWith('/invoices')) {
    if (method === 'POST') {
      return json(route, { data: { ...invoices[0], id: 'inv-created', invoice_id: 'inv-created' } });
    }

    const page = Number(url.searchParams.get('page')) || 1;
    const limit = Number(url.searchParams.get('limit')) || 5;
    return json(route, {
      data: invoices,
      pagination: { page, limit, total: invoices.length, totalPages: 1 },
    });
  }

  if (path.includes('/invoices/') && path.includes('/credit-notes')) {
    return json(route, {
      data: invoices[0].credit_notes,
      pagination: { page: 1, limit: 50, total: 2, totalPages: 1 },
    });
  }

  if (path.includes('/credit-notes/')) {
    return json(route, { data: { id: path.split('/').pop(), status: 'cancelled' } });
  }

  if (path.includes('/invoices/')) {
    if (path.endsWith('/lock')) {
      return json(route, { data: { ...invoices[0], is_locked: true, status: 'finalized' } });
    }
    if (path.endsWith('/unlock')) {
      return json(route, { data: { ...invoices[0], is_locked: false, status: 'draft' } });
    }
    return json(route, { data: invoices[0] });
  }

  if (path.endsWith('/payments')) {
    return json(route, {
      data: invoices[0].payments,
      pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
    });
  }

  if (path.includes('/payments/')) {
    return json(route, { data: invoices[0].payments });
  }

  return json(route, { data: {} });
}

async function installInvoiceRoutes(page) {
  await page.route('**/api/**', (route) => json(route, { data: {} }));
  await page.route('**/api/v1/ar/**', (route) => invoiceRouteResponse(route));
}

test.describe('Invoice pages deep browser coverage', () => {
  test('exercises invoice pages and components with deterministic browser data', async ({ page }) => {
    test.setTimeout(240000);
    await installInvoiceRoutes(page);
    await gotoCoverageHarness(page);
    await page.waitForLoadState('domcontentloaded');

    const summary = await page.evaluate(async () => {
      const { exerciseInvoicePagesDeepCoverage } = await import(
        '/e2e/fixtures/invoice-pages-deep-coverage-exerciser.jsx'
      );
      return exerciseInvoicePagesDeepCoverage();
    });

    expect(summary.rendered, JSON.stringify(summary, null, 2)).toBeGreaterThanOrEqual(7);
    expect(summary.interactions, JSON.stringify(summary, null, 2)).toBeGreaterThanOrEqual(12);
    expect(summary.checks, JSON.stringify(summary, null, 2)).toContain(
      'invoice detail rendered payments and credit notes'
    );
    expect(summary.errors, JSON.stringify(summary, null, 2)).toEqual([]);
  });
});
