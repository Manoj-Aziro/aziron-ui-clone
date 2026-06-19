// @ts-check
/* global URL */
import { test, expect } from './fixtures/index.js';

const project = {
  id: 'proj-1',
  name: 'Phoenix Platform',
  project_code: 'ACM-PHOE-2026',
  customer_id: 'cust-1',
  billing_book: 'Aziro India',
  billing_type: 'time_and_material',
  status: 'active',
  credit_period_days: 45,
  customer: { id: 'cust-1', name: 'Acme Health Systems' },
};

const invoice = {
  id: 'inv-1',
  invoice_id: 'inv-1',
  invoice_number: 'AZ-2026-001',
  customer_id: 'cust-1',
  project_id: 'proj-1',
  invoice_date: '2026-01-15',
  due_date: '2026-07-30',
  status: 'finalized',
  currency: 'INR',
  gross_revenue: 100000,
  reimbursement_amount: 5000,
  gst_amount: 18900,
  total_amount: 123900,
  total_invoice_value: 123900,
  outstanding_amount: 10000000,
};

const completedDocument = {
  id: 'doc-page-upload-1',
  document_type: 'PO',
  file_name: 'coverage-po.pdf',
  file_size: 204800,
  mime_type: 'application/pdf',
  version: 2,
  extraction_status: 'completed',
  aziron_collection_id: 'collection-coverage-123456',
  aziron_file_metadata_id: 'filemeta-coverage-123456',
  created_at: '2026-06-18T10:30:00Z',
  extracted_metadata: {
    identity: {
      document_number: 'PO-2026-77',
      document_title: 'Coverage Purchase Order',
      signed_date: '2026-06-01',
      active: true,
    },
    financials: {
      total_value: 125000,
      gst_rate_percent: 18,
      payment_terms: 'Net 45',
      line_items: [
        { description: 'Engineering services', amount: 75000 },
        { description: 'Support services', amount: 50000 },
      ],
    },
    engagement: {
      project_name: 'Phoenix Platform',
      deliverables: ['Platform build', 'Support handoff'],
      mixed_values: ['onsite', { phase: 'remote' }],
      nested_empty: { optional: '' },
    },
  },
};

const json = (route, body, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });

const csv = (route, body) =>
  route.fulfill({
    status: 200,
    contentType: 'text/csv',
    body,
  });

function createInvoiceUploadCoverageResponder() {
  let bulkUploadAttempt = 0;
  let projectDocumentAttempt = 0;

  return async function invoiceUploadCoverageResponse(route) {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();

    if (path.endsWith('/invoices/bulk-upload') && method === 'POST') {
      bulkUploadAttempt += 1;
      const jobId =
        ['job-active', 'job-errors', 'job-system-fail', 'job-skipped'][bulkUploadAttempt - 1] ||
        'job-success';
      if (jobId === 'job-active') {
        return json(
          route,
          { message: 'A bulk upload is already running', active_job_id: 'job-open-42' },
          409
        );
      }
      return json(route, { job_id: jobId, status: 'queued' });
    }

    if (path.includes('/invoices/bulk-upload/')) {
      if (path.endsWith('/errors')) {
        if (path.includes('/job-skipped')) {
          return csv(
            route,
            'Row,Invoice Number,Customer,Project,Status,Errors\n' +
              '2,INV-SKIP,Acme Health Systems,Phoenix Platform,skipped,Already exists'
          );
        }
        if (path.includes('/job-system-fail')) {
          return csv(route, JSON.stringify({ message: 'Worker crashed before parsing rows' }));
        }
        return csv(
          route,
          'Row,Invoice Number,Customer,Project,Status,Errors\n' +
            '2,INV-ERR,Acme Health Systems,Phoenix Platform,failed,"Missing currency; Bad date"\n' +
            '3,INV-SKIP,Acme Health Systems,Phoenix Platform,skipped,Already exists'
        );
      }

      if (path.includes('/job-errors')) {
        return json(route, {
          status: 'completed',
          has_errors: true,
          created_invoice_count: 1,
          progress: { percent: 100, total: 3, succeeded: 1, failed: 1, skipped: 1 },
        });
      }

      if (path.includes('/job-system-fail')) {
        return json(route, {
          status: 'failed',
          has_errors: false,
          error_message: 'Parser worker crashed',
          created_invoice_count: 0,
          progress: { percent: 100, total: 1, succeeded: 0, failed: 1, skipped: 0 },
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

    if (path.endsWith('/projects/proj-1/documents') && method === 'POST') {
      projectDocumentAttempt += 1;
      const failed = projectDocumentAttempt === 2;
      const processing = projectDocumentAttempt === 3;
      return json(route, {
        data: {
          id: failed ? 'doc-page-failed' : processing ? 'doc-page-processing' : 'doc-page-upload-1',
          document_type: failed ? 'MSA' : processing ? 'SOW' : 'PO',
          file_name: failed
            ? 'failed-extraction.pdf'
            : processing
              ? 'processing-doc.pdf'
              : 'coverage-po.pdf',
          extraction_status: 'pending',
        },
      });
    }

    if (path.endsWith('/projects/proj-1/documents/doc-page-upload-1/confirm')) {
      return json(route, { data: { confirmed: true } });
    }

    if (path.endsWith('/projects/proj-1/documents/doc-page-failed/retry')) {
      return json(route, {
        data: { id: 'doc-page-failed', extraction_status: 'processing', extracted_metadata: {} },
      });
    }

    if (path.includes('/projects/proj-1/documents/') && method === 'DELETE') {
      return json(route, { data: { deleted: true } });
    }

    if (path.endsWith('/projects/proj-1/documents/doc-page-failed')) {
      return json(route, {
        data: {
          id: 'doc-page-failed',
          document_type: 'MSA',
          file_name: 'failed-extraction.pdf',
          extraction_status: 'failed',
          extracted_metadata: {},
        },
      });
    }

    if (path.endsWith('/projects/proj-1/documents/doc-page-processing')) {
      return json(route, {
        data: {
          id: 'doc-page-processing',
          document_type: 'SOW',
          file_name: 'processing-doc.pdf',
          extraction_status: 'processing',
          extracted_metadata: {},
        },
      });
    }

    if (path.endsWith('/projects/proj-1/documents/doc-page-upload-1')) {
      return json(route, { data: completedDocument });
    }

    if (path.endsWith('/projects/proj-1/documents')) {
      return json(route, { data: [completedDocument], documents: [completedDocument] });
    }

    if (path.endsWith('/projects/proj-1')) {
      return json(route, { data: project });
    }

    if (path.endsWith('/projects')) {
      return json(route, {
        data: [project],
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
      });
    }

    if (path.endsWith('/payments') && method === 'POST') {
      return json(route, {
        data: {
          id: 'pay-created',
          payment_amount: 500,
          payment_date: '2026-06-18',
          payment_method: 'Wire Transfer',
        },
      });
    }

    if (path.includes('/payments/pay-1') && method === 'PUT') {
      return json(route, { data: { id: 'pay-1', payment_amount: 1500, updated: true } });
    }

    if (path.endsWith('/invoices/inv-1/credit-notes') && method === 'POST') {
      return json(route, {
        data: {
          id: 'cn-created',
          credit_note_number: 'CN-E2E-001',
          amount: 1000,
          reason: 'Coverage adjustment',
        },
      });
    }

    if (path.endsWith('/invoices/inv-1/credit-notes')) {
      return json(route, {
        data: [
          {
            id: 'cn-1',
            credit_note_number: 'CN-001',
            amount: 500,
            reason: 'Existing adjustment',
          },
        ],
        pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
      });
    }

    if (path.includes('/credit-notes/cn-1') && method === 'PUT') {
      return json(route, { data: { id: 'cn-1', amount: 500, updated: true } });
    }

    if (path.endsWith('/invoices/inv-1')) {
      return json(route, { data: invoice });
    }

    if (path.endsWith('/invoices')) {
      return json(route, {
        data: [invoice],
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
      });
    }

    return json(route, { data: {}, ok: true });
  };
}

async function installInvoiceUploadCoverageRoutes(page) {
  await page.route('**/__invoice-project-upload-deep-coverage.html', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: `<!doctype html>
<html>
  <head>
    <title>Invoice Project Upload Coverage</title>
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
  await page.route('**/api/**', createInvoiceUploadCoverageResponder());
}

test.describe('Invoice project upload deep coverage', () => {
  test('exercises upload, metadata, payment, credit note and bulk invoice branches', async ({
    page,
  }) => {
    test.setTimeout(240000);

    await page.addInitScript(() => {
      const realSetTimeout = window.setTimeout.bind(window);
      const realSetInterval = window.setInterval.bind(window);
      window.setTimeout = (handler, timeout, ...args) =>
        realSetTimeout(handler, Math.min(Number(timeout) || 0, 30), ...args);
      window.setInterval = (handler, timeout, ...args) =>
        realSetInterval(handler, Math.min(Number(timeout) || 0, 40), ...args);
      window.localStorage.removeItem('aziron_backend_url');
    });

    await installInvoiceUploadCoverageRoutes(page);
    await page.goto('/__invoice-project-upload-deep-coverage.html');
    await page.waitForLoadState('domcontentloaded');

    const summary = await page.evaluate(async () => {
      const { exerciseInvoiceProjectUploadDeepCoverage } =
        await import('/e2e/fixtures/invoice-project-upload-deep-coverage-exerciser.jsx');
      return exerciseInvoiceProjectUploadDeepCoverage();
    });

    expect(summary.errors, JSON.stringify(summary, null, 2)).toEqual([]);
    expect(summary.rendered, JSON.stringify(summary, null, 2)).toBeGreaterThanOrEqual(9);
    expect(summary.interactions, JSON.stringify(summary, null, 2)).toBeGreaterThanOrEqual(28);
    expect(summary.checks, JSON.stringify(summary, null, 2)).toContain(
      'project upload completed and metadata editor saved'
    );
    expect(summary.checks, JSON.stringify(summary, null, 2)).toContain(
      'bulk invoice upload showed errors, failure and skipped success'
    );
    expect(summary.checks, JSON.stringify(summary, null, 2)).toContain(
      'payment and credit note dialogs submitted create and edit flows'
    );
  });
});
