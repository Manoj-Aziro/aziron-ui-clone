// @ts-check
/* global window, File */
import { Buffer } from 'node:buffer';
import { test, expect } from './fixtures/index.js';

const CUSTOMERS = [
  {
    id: 'cust-1',
    name: 'Acme India',
    billing_book: 'Aziro India',
    team: 'Enterprise',
    team_category: 'Enterprise',
  },
  {
    id: 'cust-2',
    name: 'Globex US',
    billing_book: 'Aziro US',
    team_category: 'Growth',
  },
];

const PROJECTS = [
  {
    id: 'proj-1',
    customer_id: 'cust-1',
    name: 'Phoenix Platform',
    billing_book: 'Aziro India',
    created_at: '2026-01-02T10:00:00Z',
    created_by_name: 'Finance Admin',
  },
  {
    id: 'proj-2',
    customer_id: 'cust-2',
    name: 'Atlas Renewal',
    createdAt: '2026-02-02T10:00:00Z',
    createdByName: 'Revenue Ops',
  },
];

const INVOICES = [
  {
    id: 'inv-1',
    invoice_id: 'inv-1',
    invoice_number: 'AZ-2026-001',
    customer_id: 'cust-1',
    project_id: 'proj-1',
    customer: { name: 'Acme Nested', billing_book: 'Nested Book', team: 'Nested Team' },
    project: { name: 'Phoenix Nested' },
    invoice_month: '2026-06',
    month: 'June',
    year: 2026,
    status: 'finalized',
    currency: 'USD',
    total_amount: 12500,
    total_invoice_value: 12500,
    outstanding_amount: 2500,
    overdue_days: 10,
    is_locked: false,
  },
  {
    id: 'inv-2',
    invoice_id: 'inv-2',
    invoice_number: 'AZ-2026-002',
    customer_id: 'cust-2',
    project_id: 'proj-2',
    month: '2026-05',
    year: 2026,
    status: 'draft',
    currency: 'INR',
    total_invoice_value: 20000,
    outstanding: 0,
    overdue_days: 0,
    is_locked: true,
  },
];

const PAYMENTS = [
  {
    id: 'pay-1',
    invoice_id: 'inv-1',
    customer_id: 'cust-1',
    amount: 10000,
    method: 'bank_transfer',
  },
];

const CREDIT_NOTES = [
  {
    id: 'cn-1',
    invoice_id: 'inv-1',
    amount: 250,
    reason: 'Adjustment',
  },
];

const DOCUMENTS = [
  {
    id: 'doc-1',
    document_type: 'SOW',
    file_name: 'sow.pdf',
    created_at: '2026-03-04T10:00:00Z',
    created_by_name: 'Finance Admin',
    version: 2,
  },
  {
    id: 'doc-2',
    documentType: 'MSA',
    fileName: 'msa.pdf',
    updatedAt: '2026-03-05T10:00:00Z',
    uploadedByName: 'Legal Ops',
  },
];

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

function fakeJwt() {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    exp,
    user_id: 'invoice-admin',
  })}.e2e`;
}

async function seedInvoiceAuth(page) {
  const authState = {
    token: fakeJwt(),
    refreshToken: null,
    expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    user: {
      id: 'invoice-admin',
      email: 'invoice.admin@example.com',
      name: 'Invoice Admin',
      role: 'user',
      groups: [{ name: 'ar_admin' }],
    },
  };

  await page.addInitScript((state) => {
    window.localStorage.setItem('aziron-auth', JSON.stringify(state));
    window.localStorage.setItem('aziron:left-sidebar-open', 'false');
  }, authState);
}

function shouldFailInvoiceRequest(route, url) {
  const postData = route.request().postData() || '';
  return (
    url.pathname.includes('/fail') ||
    url.searchParams.get('fail') === 'true' ||
    url.searchParams.get('division') === 'fail' ||
    postData.includes('"fail":true') ||
    postData.includes('fail.csv')
  );
}

function invoiceResponseFor(route) {
  const url = new URL(route.request().url());
  const path = url.pathname;
  const method = route.request().method();

  if (shouldFailInvoiceRequest(route, url)) {
    return json(route, { message: 'forced invoice failure' }, 500);
  }

  if (path.endsWith('/bulk-upload/job-1/errors')) {
    return route.fulfill({
      status: 200,
      contentType: 'text/csv',
      body: 'row,error\n1,Invalid amount\n',
    });
  }

  if (path.includes('/bulk-upload')) {
    if (path.endsWith('/bulk-upload')) {
      return json(route, { data: { job_id: 'job-1', status: 'queued' } });
    }
    return json(route, { data: { job_id: 'job-1', status: 'completed', processed: 2 } });
  }

  if (path.includes('/reports/') || path.includes('/invoice-reports/')) {
    return json(route, {
      data: {
        total: 12500,
        rows: INVOICES,
        buckets: [{ label: '0-30', amount: 2500 }],
        trends: [{ month: '2026-06', amount: 12500 }],
      },
      currency: url.searchParams.get('currency') || 'USD',
    });
  }

  if (path.endsWith('/customers')) {
    return json(route, {
      data: method === 'GET' ? CUSTOMERS : { ...CUSTOMERS[0], created: true },
      pagination: { page: 1, limit: 25, total: CUSTOMERS.length, totalPages: 1 },
    });
  }

  if (path.includes('/customers/')) {
    return json(route, {
      data:
        method === 'DELETE'
          ? { deleted: true, id: path.split('/').pop() }
          : { ...CUSTOMERS[0], updated: method === 'PUT' },
    });
  }

  if (path.endsWith('/projects')) {
    return json(route, {
      data: method === 'GET' ? PROJECTS : { ...PROJECTS[0], created: true },
      pagination: { page: 1, limit: 25, total: PROJECTS.length, totalPages: 1 },
    });
  }

  if (path.includes('/projects/')) {
    return json(route, {
      data:
        method === 'DELETE'
          ? { deleted: true, id: path.split('/').pop() }
          : { ...PROJECTS[0], updated: method === 'PUT' },
    });
  }

  if (path.endsWith('/currencies/rate')) {
    return json(route, { data: { month: '2026-06', currency_code: 'USD', rate: 1 } });
  }

  if (path.endsWith('/currencies')) {
    return json(route, {
      data: method === 'GET' ? [{ id: 'rate-1', currency_code: 'USD', rate: 1 }] : { id: 'rate-2' },
    });
  }

  if (path.includes('/currencies/')) {
    return json(route, { data: { id: path.split('/').pop(), rate: 82.5, updated: true } });
  }

  if (path.endsWith('/invoices/next-number')) {
    return json(route, { data: { invoice_number: 'AZ-2026-999' } });
  }

  if (path.endsWith('/invoices')) {
    const page = Number(url.searchParams.get('page')) || 1;
    const limit = Number(url.searchParams.get('limit')) || 25;
    return json(route, {
      data: method === 'GET' ? INVOICES : { ...INVOICES[0], created: true },
      pagination: { page, limit, total: INVOICES.length, totalPages: 1 },
    });
  }

  if (path.includes('/credit-notes')) {
    return json(route, {
      data:
        method === 'GET'
          ? CREDIT_NOTES
          : method === 'DELETE'
            ? { deleted: true }
            : { ...CREDIT_NOTES[0], updated: method === 'PUT' },
    });
  }

  if (path.includes('/allocations')) {
    return json(route, { data: [{ id: 'alloc-1', amount: 500 }] });
  }

  if (path.includes('/invoices/')) {
    const workflowStatus =
      ['submit', 'approve', 'finalize', 'void', 'mark-paid', 'lock', 'unlock'].find((part) =>
        path.endsWith(`/${part}`)
      ) || null;
    const statusByAction = {
      submit: 'open',
      approve: 'approved',
      finalize: 'finalized',
      void: 'voided',
      'mark-paid': 'paid',
      lock: 'finalized',
      unlock: 'draft',
    };

    return json(route, {
      data:
        method === 'DELETE'
          ? { deleted: true, id: path.split('/').pop() }
          : {
              ...INVOICES[0],
              id: path.split('/')[5] || 'inv-1',
              status: workflowStatus ? statusByAction[workflowStatus] : INVOICES[0].status,
              is_locked: workflowStatus === 'lock',
            },
    });
  }

  if (path.endsWith('/payments/advance')) {
    return json(route, { data: [{ id: 'adv-1', amount: 5000 }] });
  }

  if (path.endsWith('/payments')) {
    return json(route, {
      data: method === 'GET' ? PAYMENTS : { ...PAYMENTS[0], recorded: true },
      pagination: { page: 1, limit: 25, total: PAYMENTS.length, totalPages: 1 },
    });
  }

  if (path.includes('/payments/')) {
    if (path.includes('/summary/')) {
      return json(route, { data: { total_paid: 10000, advance_balance: 5000 } });
    }

    if (path.includes('/invoice/') || path.includes('/customer/')) {
      return json(route, { data: PAYMENTS });
    }

    return json(route, {
      data:
        method === 'DELETE'
          ? { deleted: true }
          : path.endsWith('/allocate')
            ? { allocations: [{ invoice_id: 'inv-1', amount: 100 }] }
            : path.endsWith('/deallocate')
              ? { deallocated: true }
              : path.endsWith('/reverse')
                ? { reversed: true }
                : { ...PAYMENTS[0], updated: method === 'PUT' },
    });
  }

  return json(route, { data: {} });
}

async function mockInvoiceApis(page) {
  await page.route('**/api/**', (route) => json(route, { data: {} }));
  await page.route('**/api/v1/ar/**', (route) => invoiceResponseFor(route));
}

test.describe('Invoice coverage', () => {
  test.beforeEach(async ({ page }) => {
    await seedInvoiceAuth(page);
    await mockInvoiceApis(page);
  });

  test('browser-side invoice services, slice, and helpers cover success and edge cases', async ({
    page,
  }) => {
    await page.goto('/dashboard');
    await page.waitForLoadState('domcontentloaded');

    const result = await page.evaluate(
      async ({ customers, projects, invoices, documents }) => {
        const api = await import('/src/services/invoiceApiService.js');
        const slice = await import('/src/redux/slices/invoiceSlice.js');
        const presentation = await import(
          '/src/pages/invoice/shared/invoicePresentation.js'
        );
        const transforms = await import('/src/pages/invoice/shared/formValueTransforms.js');
        const identity = await import('/src/pages/invoice/shared/invoiceIdentity.js');
        const entityLookup = await import('/src/pages/invoice/shared/entityLookup.js');
        const timeline = await import('/src/pages/invoice/projectTimelineEntries.js');
        const bundles = await import('/src/i18n/invoiceReportsBundle.js');

        const apiCalls = [];
        apiCalls.push(await api.getCustomers({ search: 'acme' }));
        apiCalls.push(await api.getCustomer('cust-1'));
        apiCalls.push(await api.createCustomer({ name: 'New Customer' }));
        apiCalls.push(await api.updateCustomer('cust-1', { name: 'Updated Customer' }));
        apiCalls.push(await api.deleteCustomer('cust-2'));
        apiCalls.push(await api.getProjects({ customer_id: 'cust-1' }));
        apiCalls.push(await api.getProject('proj-1'));
        apiCalls.push(await api.createProject({ name: 'New Project' }));
        apiCalls.push(await api.updateProject('proj-1', { name: 'Updated Project' }));
        apiCalls.push(await api.deleteProject('proj-2'));
        apiCalls.push(await api.getCurrencyRates({ month: '2026-06' }));
        apiCalls.push(await api.getCurrencyRate('2026-06', 'USD'));
        apiCalls.push(await api.createCurrencyRate({ currency_code: 'GBP', rate: 1.25 }));
        apiCalls.push(await api.updateCurrencyRate('rate-1', { rate: 83 }));
        apiCalls.push(await api.getInvoices({ status: 'open', empty: '', page: 2, limit: 5 }));
        apiCalls.push(await api.getInvoice('inv-1'));
        apiCalls.push(await api.getNextInvoiceNumber('Aziro India'));
        apiCalls.push(await api.createInvoice({ invoice_number: 'AZ-2026-003' }));
        apiCalls.push(await api.updateInvoice('inv-1', { status: 'draft' }));
        apiCalls.push(await api.deleteInvoice('inv-2'));
        apiCalls.push(await api.submitInvoice('inv-1'));
        apiCalls.push(await api.approveInvoice('inv-1'));
        apiCalls.push(await api.finalizeInvoice('inv-1'));
        apiCalls.push(await api.voidInvoice('inv-1'));
        apiCalls.push(await api.markInvoicePaid('inv-1'));
        apiCalls.push(await api.lockInvoice('inv-1', { reason: 'period close' }));
        apiCalls.push(await api.unlockInvoice('inv-1', { reason: 'correction' }));
        apiCalls.push(
          await api.bulkUploadInvoices(new File(['invoice_number,total\nA,100'], 'invoice.csv'))
        );
        apiCalls.push(await api.getBulkUploadStatus('job-1'));
        const uploadErrorBlob = await api.getBulkUploadErrors('job-1');
        apiCalls.push(await api.getPayments({ customer_id: 'cust-1', blank: '' }));
        apiCalls.push(await api.getPayment('pay-1'));
        apiCalls.push(await api.recordPayment({ invoice_id: 'inv-1', amount: 100 }));
        apiCalls.push(await api.updatePayment('pay-1', { amount: 200 }));
        apiCalls.push(await api.deletePayment('pay-1'));
        apiCalls.push(await api.allocatePayment('pay-1', [{ invoice_id: 'inv-1', amount: 100 }]));
        apiCalls.push(await api.deallocatePayment('pay-1', { invoice_id: 'inv-1' }));
        apiCalls.push(await api.reversePayment('pay-1', 'duplicate'));
        apiCalls.push(await api.getAdvancePayments('cust-1'));
        apiCalls.push(await api.getPaymentsByInvoice('inv-1'));
        apiCalls.push(await api.getPaymentsByCustomer('cust-1'));
        apiCalls.push(await api.getPaymentSummary('cust-1'));
        apiCalls.push(await api.getPaymentAllocations('pay-1'));
        apiCalls.push(await api.getInvoiceAllocations('inv-1'));
        apiCalls.push(await api.createCreditNote('inv-1', { amount: 50 }));
        apiCalls.push(await api.updateCreditNote('cn-1', { amount: 60 }));
        apiCalls.push(await api.deleteCreditNote('cn-1'));
        apiCalls.push(await api.getCreditNotesByInvoice('inv-1'));
        apiCalls.push(await api.getDashboardReport('INR'));
        apiCalls.push(await api.getDashboardReport({ currency: 'GBP', year: 2026 }));
        apiCalls.push(await api.getAgingReport({}));
        apiCalls.push(await api.getReceivablesReport({ as_of_date: '2026-06-30' }));
        apiCalls.push(
          await api.getReceivablesOverdueReport({
            as_of_date: '2026-06-30',
            page: '2',
            limit: '10',
          })
        );
        apiCalls.push(await api.getReceivablesOverdueReport({ page: 'bad', limit: 0 }));
        apiCalls.push(await api.getRevenueReport({}));
        apiCalls.push(await api.getProjectTotalRevenueReport({ project_id: ['proj-1'] }));
        apiCalls.push(await api.getPendingInvoicesReport({ billing_books: ['Aziro India'] }));
        apiCalls.push(await api.getOverdueReport({}));
        apiCalls.push(await api.getPaymentTrendsReport({}));
        apiCalls.push(await api.getMsaExpirationReport());
        apiCalls.push(await api.getSowExpirationReport());

        const invalidApiMessages = [];
        for (const call of [
          () => api.getInvoice('undefined'),
          () => api.getPaymentsByInvoice(null),
          () => api.createCreditNote('', { amount: 1 }),
          () => api.getCreditNotesByInvoice('null'),
        ]) {
          try {
            await call();
          } catch (error) {
            invalidApiMessages.push(error.message);
          }
        }

        let state = slice.default(undefined, { type: '@@init' });
        state = slice.default(state, slice.setFilters({ status: 'open', customerId: 'cust-1' }));
        state = slice.default(state, slice.setPagination({ page: 3, total: 99 }));
        state = slice.default(state, slice.setPage(2));
        state = slice.default(state, slice.setPageSize(10));
        state = slice.default(state, slice.setCurrentInvoice(invoices[0]));
        state = slice.default(state, slice.clearCurrentInvoice());
        state = slice.default(state, slice.clearFilters());

        const thunkTypes = [];
        const runThunk = async (thunkAction) => {
          const dispatch = (action) => {
            thunkTypes.push(action.type);
            state = slice.default(state, action);
            return action;
          };
          const action = await thunkAction(dispatch, () => ({ invoice: state }), undefined);
          return action.type;
        };

        const successThunkTypes = [];
        for (const thunkAction of [
          slice.fetchInvoices({ page: 2, limit: 2 }),
          slice.fetchInvoice('inv-1'),
          slice.createInvoice({ invoice_number: 'AZ-2026-004' }),
          slice.updateInvoice({ id: 'inv-1', data: { status: 'draft' } }),
          slice.deleteInvoice('inv-2'),
          slice.getNextInvoiceNumber('Aziro India'),
          slice.submitInvoice('inv-1'),
          slice.approveInvoice('inv-1'),
          slice.finalizeInvoice('inv-1'),
          slice.voidInvoice('inv-1'),
          slice.lockInvoice({ id: 'inv-1', data: { reason: 'close' } }),
          slice.unlockInvoice({ id: 'inv-1', data: { reason: 'fix' } }),
          slice.bulkUploadInvoices(new File(['ok'], 'invoice.csv')),
        ]) {
          successThunkTypes.push(await runThunk(thunkAction));
        }

        const failureThunkTypes = [];
        for (const thunkAction of [
          slice.fetchInvoices({ fail: true }),
          slice.fetchInvoice('fail'),
          slice.createInvoice({ fail: true }),
          slice.updateInvoice({ id: 'fail', data: {} }),
          slice.deleteInvoice('fail'),
          slice.getNextInvoiceNumber('fail'),
          slice.submitInvoice('fail'),
          slice.approveInvoice('fail'),
          slice.finalizeInvoice('fail'),
          slice.voidInvoice('fail'),
          slice.lockInvoice({ id: 'fail', data: {} }),
          slice.unlockInvoice({ id: 'fail', data: {} }),
          slice.bulkUploadInvoices(new File(['bad'], 'fail.csv')),
        ]) {
          failureThunkTypes.push(await runThunk(thunkAction));
        }

        const helperResults = {
          entityName: entityLookup.findEntityNameById(customers, 'cust-1'),
          missingEntityName: entityLookup.findEntityNameById(customers, 'missing', 'Fallback'),
          optionFallback: entityLookup.buildOptionList(
            [{ code: 'x' }],
            { valueKey: 'code', labelKey: 'missing', fallbackLabel: 'Fallback' }
          )[0],
          normalizedIds: [
            identity.normalizeEntityId(null),
            identity.normalizeEntityId({ id: 'inv-1' }),
            identity.normalizeEntityId(' undefined '),
            identity.normalizeEntityId(' inv-1 '),
          ],
          validIds: [identity.isValidInvoiceId('null'), identity.isValidInvoiceId('inv-1')],
          resolvedIds: [
            identity.resolveInvoiceId({ data: { id: 'inv-1' } }),
            identity.resolveInvoiceId({ invoice: { invoice_id: 'inv-nested' } }),
            identity.resolveInvoiceId({ invoice_id: { invoice_id: 'inv-object' } }),
            identity.resolveInvoiceId('inv-direct'),
            identity.resolveInvoiceId(null),
          ],
          trimmed: transforms.toTrimmedString('  abc  '),
          isoDates: [transforms.toIsoDateStart('2026-06-30'), transforms.toIsoDateStart('')],
          inputDates: [transforms.toInputDate('2026-06-30T00:00:00Z'), transforms.toInputDate(null)],
          optionalNumbers: [
            transforms.toOptionalNumber('12.5'),
            transforms.toOptionalNumber('bad'),
            transforms.toOptionalNumber(''),
          ],
          optionalDecimals: [
            transforms.toOptionalDecimal('1,234.50'),
            transforms.toOptionalDecimal('bad'),
            transforms.toOptionalDecimal(null),
          ],
          customerNames: [
            presentation.getInvoiceCustomerName(invoices[0], customers),
            presentation.getInvoiceCustomerName({ customer_id: 'cust-2' }, customers),
            presentation.getInvoiceCustomerName({ customer_id: 'missing' }, customers, 'Fallback'),
          ],
          projectNames: [
            presentation.getInvoiceProjectName(invoices[0], projects),
            presentation.getInvoiceProjectName({ project_id: 'proj-2' }, projects),
            presentation.getInvoiceProjectName({ project_id: 'missing' }, projects, 'Fallback'),
          ],
          billingBooks: [
            presentation.getInvoiceBillingBook({ billing_book: 'Direct' }, customers),
            presentation.getInvoiceBillingBook(invoices[0], customers),
            presentation.getInvoiceBillingBook({ customer_id: 'cust-2' }, customers),
            presentation.getInvoiceBillingBook({}, customers),
          ],
          teamNames: [
            presentation.getInvoiceTeamName({ team: 'Direct' }, customers),
            presentation.getInvoiceTeamName({ team_category: 'Direct Category' }, customers),
            presentation.getInvoiceTeamName(invoices[0], customers),
            presentation.getInvoiceTeamName({ customer_id: 'cust-2' }, customers),
            presentation.getInvoiceTeamName({}, customers),
          ],
          nestedNames: [
            presentation.getInvoiceNestedCustomerName(invoices[0]),
            presentation.getInvoiceNestedProjectName(invoices[0]),
          ],
          monthValues: [
            presentation.getInvoiceMonthValue(invoices[0]),
            presentation.getInvoiceMonthValue(invoices[1]),
            presentation.getInvoiceMonthValue({ month: 'March', year: 2026 }),
            presentation.getInvoiceMonthValue({ month: 'Mystery', year: 0 }),
          ],
          monthLabels: [
            presentation.getInvoiceMonthLabel({ month: 'March', year: 2026 }),
            presentation.getInvoiceMonthLabel({ invoice_month: '2026-06' }),
            presentation.getInvoiceMonthLabel({ month: '' }),
          ],
          amounts: [
            presentation.getInvoiceTotalAmount(invoices[0]),
            presentation.getInvoiceTotalAmount({ total_invoice_value: '45.5' }),
            presentation.getInvoiceOutstandingAmount(invoices[1]),
            presentation.getInvoiceOutstandingAmount({ outstanding: 'bad' }),
          ],
          editable: [
            presentation.canEditInvoice(invoices[0]),
            presentation.canEditInvoice(invoices[1]),
            presentation.canEditInvoice(null),
          ],
          createdTimestamp: timeline.getProjectCreatedTimestamp(projects[1]),
          timelineIds: timeline
            .buildProjectTimelineEntries({
              currentProject: projects[0],
              documents,
              authUserName: 'Fallback User',
              projectId: 'proj-1',
            })
            .map((entry) => entry.id),
          timelineWithoutProject: timeline.buildProjectTimelineEntries({
            currentProject: {},
            documents: [],
            authUserName: null,
            projectId: 'missing',
          }).length,
        };

        const utilityResults = {
          currency: [
            api.formatCurrency(null),
            api.formatCurrency(1234.5, 'USD'),
            api.formatCurrency(1234.5, 'INR'),
            api.formatCurrency(1234.5, 'UNKNOWN'),
          ],
          symbols: [api.getCurrencySymbol('USD'), api.getCurrencySymbol('UNKNOWN')],
          dates: [api.formatDate(null), api.formatDate('2026-06-30')],
          statusColors: [api.getStatusColor('open'), api.getStatusColor('missing')],
          calculatedStatuses: [
            api.calculateInvoiceStatus({ status: 'voided' }),
            api.calculateInvoiceStatus({ status: 'paid' }),
            api.calculateInvoiceStatus({ status: 'open', outstanding_amount: 0 }),
            api.calculateInvoiceStatus({
              status: 'open',
              outstanding_amount: 50,
              total_invoice_value: 100,
            }),
            api.calculateInvoiceStatus({
              status: 'finalized',
              outstanding_amount: 100,
              total_invoice_value: 100,
              overdue_days: 2,
            }),
            api.calculateInvoiceStatus({ status: 'draft', outstanding_amount: 100 }),
          ],
        };

        return {
          apiCallCount: apiCalls.length,
          uploadErrorSize: uploadErrorBlob.size,
          invalidApiMessages,
          stateSummary: {
            invoiceCount: state.invoices.length,
            currentInvoiceStatus: state.currentInvoice?.status ?? null,
            pagination: state.pagination,
            loading: state.loading,
            hasError: Boolean(state.error),
          },
          successThunkTypes,
          failureThunkTypes,
          thunkTypes,
          helperResults,
          utilityResults,
          bundleKeys: [
            Object.keys(bundles.enInvoiceReportsBundle).length,
            Object.keys(bundles.jaInvoiceReportsBundle).length,
            bundles.enInvoiceReportsBundle.viewReport,
            bundles.jaInvoiceReportsBundle.viewReport,
          ],
        };
      },
      {
        customers: CUSTOMERS,
        projects: PROJECTS,
        invoices: INVOICES,
        documents: DOCUMENTS,
      }
    );

    expect(result.apiCallCount).toBeGreaterThan(55);
    expect(result.uploadErrorSize).toBeGreaterThan(0);
    expect(result.invalidApiMessages).toHaveLength(4);
    expect(result.invalidApiMessages.every((message) => message.includes('Invalid invoice id'))).toBe(
      true
    );
    expect(result.successThunkTypes.every((type) => type.endsWith('/fulfilled'))).toBe(true);
    expect(result.failureThunkTypes.every((type) => type.endsWith('/rejected'))).toBe(true);
    expect(result.thunkTypes).toEqual(expect.arrayContaining(['invoice/fetchInvoices/pending']));
    expect(result.stateSummary.loading).toBe(false);
    expect(result.stateSummary.hasError).toBe(true);
    expect(result.helperResults.entityName).toBe('Acme India');
    expect(result.helperResults.missingEntityName).toBe('Fallback');
    expect(result.helperResults.optionFallback).toEqual({ value: 'x', label: 'Fallback' });
    expect(result.helperResults.normalizedIds).toEqual([null, null, null, 'inv-1']);
    expect(result.helperResults.validIds).toEqual([false, true]);
    expect(result.helperResults.resolvedIds).toEqual([
      'inv-1',
      'inv-nested',
      'inv-object',
      'inv-direct',
      null,
    ]);
    expect(result.helperResults.isoDates).toEqual(['2026-06-30T00:00:00Z', undefined]);
    expect(result.helperResults.inputDates).toEqual(['2026-06-30', '']);
    expect(result.helperResults.optionalNumbers).toEqual([12.5, undefined, undefined]);
    expect(result.helperResults.optionalDecimals[0]).toBe(1234.5);
    expect(result.helperResults.customerNames).toEqual([
      'Acme Nested',
      'Globex US',
      'Fallback',
    ]);
    expect(result.helperResults.projectNames).toEqual([
      'Phoenix Nested',
      'Atlas Renewal',
      'Fallback',
    ]);
    expect(result.helperResults.billingBooks).toEqual([
      'Direct',
      'Nested Book',
      'Aziro US',
      '-',
    ]);
    expect(result.helperResults.teamNames).toEqual([
      'Direct',
      'Direct Category',
      'Nested Team',
      'Growth',
      '-',
    ]);
    expect(result.helperResults.monthValues).toEqual(['2026-06', '2026-05', '2026-03', '']);
    expect(result.helperResults.monthLabels).toEqual(['March 2026', 'June 2026', '-']);
    expect(result.helperResults.amounts).toEqual([12500, 45.5, 0, 0]);
    expect(result.helperResults.editable).toEqual([true, false, false]);
    expect(result.helperResults.createdTimestamp).toBe('2026-02-02T10:00:00Z');
    expect(result.helperResults.timelineIds).toEqual(
      expect.arrayContaining(['project-created-proj-1', 'doc-doc-1', 'doc-doc-2'])
    );
    expect(result.helperResults.timelineWithoutProject).toBe(0);
    expect(result.utilityResults.currency[0]).toBe('-');
    expect(result.utilityResults.symbols).toEqual(['$', '$']);
    expect(result.utilityResults.dates[0]).toBe('-');
    expect(result.utilityResults.statusColors).toEqual(['bg-blue-500', 'bg-gray-400']);
    expect(result.utilityResults.calculatedStatuses).toEqual([
      'voided',
      'paid',
      'paid',
      'partially_paid',
      'overdue',
      'draft',
    ]);
    expect(result.bundleKeys[0]).toBeGreaterThan(5);
    expect(result.bundleKeys[1]).toBeGreaterThan(5);
  });
});
