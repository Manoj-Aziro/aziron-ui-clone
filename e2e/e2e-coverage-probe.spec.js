// @ts-check
/* global window */
import { test, expect } from './fixtures/index.js';

test.describe('E2E coverage probe', () => {
  test('executes deterministic browser-side helpers through Vite instrumentation', async ({
    page,
  }) => {
    await page.goto('/src/lib/getErrorMessage.js');

    const result = await page.evaluate(async () => {
      const errors = await import('/src/lib/getErrorMessage.js');
      const decimal = await import('/src/lib/decimalInput.js');
      const backend = await import('/src/lib/backendUrl.js');
      const transforms = await import('/src/pages/invoice/shared/formValueTransforms.js');
      const identity = await import('/src/pages/invoice/shared/invoiceIdentity.js');
      const entities = await import('/src/pages/invoice/shared/entityLookup.js');
      const presentation = await import('/src/pages/invoice/shared/invoicePresentation.js');
      const timeline = await import('/src/pages/invoice/projectTimelineEntries.js');

      const circular = {};
      circular.self = circular;

      const errorMessages = [
        errors.getErrorMessage(null, 'fallback'),
        errors.getErrorMessage('plain'),
        errors.getErrorMessage(new Error('boom')),
        errors.getErrorMessage([{ message: 'nested' }, { error: 'problem' }]),
        errors.getErrorMessage({ title: 'Title' }),
        errors.getErrorMessage({ errors: [{ detail: 'deep' }] }),
        errors.getErrorMessage(circular, 'circular'),
        errors.getErrorMessage(42),
      ];

      const decimalValues = [
        decimal.normalizeDecimalInput(12.3),
        decimal.normalizeDecimalInput(null),
        decimal.normalizeDecimalInput(' 1 234,56 '),
        decimal.normalizeDecimalInput('1,234', { maxFractionDigits: 2 }),
        decimal.normalizeDecimalInput('1,234', { maxFractionDigits: 4 }),
        decimal.normalizeDecimalInput('1.234.567', { maxFractionDigits: 2 }),
        decimal.normalizeDecimalInput('-1.234,56'),
        decimal.normalizeDecimalInput('.5'),
        decimal.normalizeDecimalInput('5.'),
        decimal.normalizeDecimalInput('+'),
        decimal.normalizeDecimalInput(''),
        decimal.normalizeDecimalInput('1,,2'),
        decimal.parseDecimalInput('2.5'),
        decimal.parseDecimalInput('abc'),
        decimal.parseDecimalInput('Infinity'),
        decimal.parseDecimalInputOrZero('abc'),
        decimal.parseDecimalInputOrZero('3.5'),
      ];

      window.localStorage.removeItem(backend.BACKEND_URL_STORAGE_KEY);
      const backendValues = [
        backend.resolveBackendBaseUrl({ envBaseUrl: ' https://api.example.test/ ' }),
        backend.resolveBackendBaseUrl({ browserOrigin: 'http://browser.test/' }),
        backend.resolveBackendBaseUrl({ fallback: '' }),
        backend.resolveBackendBaseUrl(),
        backend.joinBackendUrl('/api/v1/health', 'http://localhost:8080/'),
        backend.joinBackendUrl('', 'http://localhost:8080/'),
        backend.joinBackendUrl('relative/path', ''),
      ];
      backend.setUserBackendUrl('');
      backend.setUserBackendUrl(' https://custom.example.test// ');
      backendValues.push(backend.getBackendBaseUrl());
      window.electronAPI = { backendUrl: 'https://electron.example.test/' };
      backendValues.push(backend.getBackendBaseUrl());
      delete window.electronAPI;
      window.localStorage.removeItem(backend.BACKEND_URL_STORAGE_KEY);
      backendValues.push(backend.getBackendBaseUrl());

      const invoice = {
        id: 'inv-1',
        customer_id: 'cust-1',
        project_id: 'proj-1',
        customer: { name: 'Nested Customer', billing_book: 'Nested Book', team: 'Nested Team' },
        project: { name: 'Nested Project' },
        month: 'June',
        year: 2026,
        total_invoice_value: '1250.50',
        outstanding: '25',
        is_locked: false,
      };
      const customers = [
        { id: 'cust-1', name: 'Acme', billing_book: 'Book', team_category: 'Enterprise' },
      ];
      const projects = [{ id: 'proj-1', name: 'Phoenix' }];

      const invoiceValues = [
        transforms.toTrimmedString(' value '),
        transforms.toIsoDateStart('2026-06-18'),
        transforms.toIsoDateStart(''),
        transforms.toInputDate('2026-06-18T10:00:00Z'),
        transforms.toOptionalNumber('10'),
        transforms.toOptionalNumber('nope'),
        transforms.toOptionalNumber(null),
        transforms.toOptionalDecimal('1,250.25'),
        transforms.toOptionalDecimal('nope'),
        transforms.toOptionalDecimal(''),
        identity.normalizeEntityId(' inv-1 '),
        identity.normalizeEntityId({ id: 'bad' }),
        identity.normalizeEntityId('undefined'),
        identity.normalizeEntityId('null'),
        identity.isValidInvoiceId('inv-1'),
        identity.isValidInvoiceId({ id: 'bad' }),
        identity.resolveInvoiceId({ data: { id: 'data-id' } }),
        identity.resolveInvoiceId({ invoice_id: { id: 'object-id' } }),
        identity.resolveInvoiceId({ data: { invoice: { invoice_id: 'nested-inv' } } }),
        identity.resolveInvoiceId('direct-inv'),
        identity.resolveInvoiceId({ data: {} }),
        entities.findEntityNameById(customers, 'cust-1'),
        entities.findEntityNameById(customers, 'missing', 'Fallback'),
        entities.buildOptionList(customers),
        entities.buildOptionList([{ code: 'x' }], {
          valueKey: 'code',
          labelKey: 'label',
          fallbackLabel: 'Untitled',
        }),
        presentation.getInvoiceCustomerName(invoice, customers),
        presentation.getInvoiceCustomerName({ customer_id: 'missing' }, customers, 'Unknown'),
        presentation.getInvoiceCustomerName({ customer_id: 'cust-1' }, customers),
        presentation.getInvoiceProjectName(invoice, projects),
        presentation.getInvoiceProjectName({ project_id: 'proj-1' }, projects),
        presentation.getInvoiceBillingBook(invoice, customers),
        presentation.getInvoiceBillingBook({ billing_book: 'Direct Book' }, customers),
        presentation.getInvoiceBillingBook({ customer_id: 'cust-1' }, customers),
        presentation.getInvoiceBillingBook({}, [], 'No Book'),
        presentation.getInvoiceTeamName(invoice, customers),
        presentation.getInvoiceTeamName({ team: 'Direct Team' }, customers),
        presentation.getInvoiceTeamName({ team_category: 'Direct Category' }, customers),
        presentation.getInvoiceTeamName(
          { customer: { team_category: 'Nested Category' } },
          customers
        ),
        presentation.getInvoiceTeamName({ customer_id: 'cust-1' }, customers),
        presentation.getInvoiceTeamName({}, [], 'No Team'),
        presentation.getInvoiceNestedCustomerName(invoice),
        presentation.getInvoiceNestedProjectName(invoice),
        presentation.getInvoiceMonthValue(invoice),
        presentation.getInvoiceMonthValue({ invoice_month: '2026-07' }),
        presentation.getInvoiceMonthValue({ month: '2026-08' }),
        presentation.getInvoiceMonthValue({ month: 'bad', year: 0 }),
        presentation.getInvoiceMonthLabel(invoice),
        presentation.getInvoiceMonthLabel({ month: '2026-08' }),
        presentation.getInvoiceMonthLabel({ month: '', year: null }),
        presentation.getInvoiceMonthLabel({ month: 'bad', year: 0 }),
        presentation.getInvoiceTotalAmount(invoice),
        presentation.getInvoiceTotalAmount({ total_amount: '500' }),
        presentation.getInvoiceTotalAmount({}),
        presentation.getInvoiceOutstandingAmount(invoice),
        presentation.getInvoiceOutstandingAmount({ outstanding_amount: '45' }),
        presentation.getInvoiceOutstandingAmount({}),
        presentation.canEditInvoice(invoice),
        presentation.canEditInvoice({ is_locked: true }),
        presentation.canEditInvoice(null),
      ];

      const createdAtFallback = timeline.getProjectCreatedTimestamp({
        createdAt: '2026-01-02T00:00:00Z',
      });
      const missingCreatedAt = timeline.getProjectCreatedTimestamp({});
      const timelineEntries = timeline.buildProjectTimelineEntries({
        currentProject: {
          created_at: '2026-01-01T00:00:00Z',
          created_by_name: 'Creator',
        },
        documents: [
          {
            id: 'doc-1',
            document_type: 'SOW',
            file_name: 'sow.pdf',
            created_at: '2026-02-01T00:00:00Z',
            created_by_name: 'Uploader',
            version: 2,
          },
          { id: 'doc-2', documentType: 'MSA', fileName: 'msa.pdf' },
        ],
        authUserName: 'Fallback User',
        projectId: 'proj-1',
      });
      const fallbackTimelineEntries = timeline.buildProjectTimelineEntries({
        currentProject: { createdBy: 'Creator Fallback' },
        documents: [
          { id: 'doc-3', createdAt: '2026-03-01T00:00:00Z', uploadedByName: 'Uploader 2' },
          { id: 'doc-4', updatedAt: '2026-04-01T00:00:00Z', createdBy: 'Creator 2' },
        ],
        authUserName: 'Fallback User',
        projectId: 'proj-2',
      });

      return {
        errorMessages,
        decimalValues,
        backendValues,
        invoiceValues,
        createdAtFallback,
        missingCreatedAt,
        timelineCount: timelineEntries.length,
        fallbackTimelineCount: fallbackTimelineEntries.length,
      };
    });

    expect(result.errorMessages).toContain('fallback');
    expect(result.errorMessages).toContain('boom');
    expect(result.decimalValues).toContain('1234.56');
    expect(result.backendValues).toContain('https://custom.example.test');
    expect(result.invoiceValues).toContain('June 2026');
    expect(result.invoiceValues).toContain(true);
    expect(result.createdAtFallback).toBe('2026-01-02T00:00:00Z');
    expect(result.missingCreatedAt).toBeNull();
    expect(result.timelineCount).toBe(3);
    expect(result.fallbackTimelineCount).toBe(2);
  });
});
