import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiClient, INVOICE } = vi.hoisted(() => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  INVOICE: new Proxy(
    {
      ADMIN_GROUPS: '/api/v1/ar/admin/groups',
      ADMIN_GROUP_MEMBERS: (groupName) =>
        `/api/v1/ar/admin/groups/${encodeURIComponent(groupName)}/members`,
      ADMIN_USERS: '/api/v1/ar/admin/users',
      ADMIN_USER_GROUPS: (userId) => `/api/v1/ar/admin/users/${encodeURIComponent(userId)}/groups`,
      ADMIN_USER_GROUP: (userId, groupName) =>
        `/api/v1/ar/admin/users/${encodeURIComponent(userId)}/groups/${encodeURIComponent(groupName)}`,
      ADMIN_ROLES: '/api/v1/ar/admin/roles',
      ADMIN_ROLE: (assignmentId) => `/api/v1/ar/admin/roles/${encodeURIComponent(assignmentId)}`,
      NOTIFICATION_RECIPIENTS: '/api/v1/ar/admin/notification-recipients',
      NOTIFICATION_RECIPIENT: (recipientId) =>
        `/api/v1/ar/admin/notification-recipients/${encodeURIComponent(recipientId)}`,
    },
    {
      get: (target, prop) =>
        target[prop] ?? ((...args) => `/invoice/${String(prop)}/${args.join('/')}`),
    }
  ),
}));

vi.mock('@/lib/apiClient', () => ({ default: apiClient }));
vi.mock('@/constants', () => ({
  API_ENDPOINTS: { INVOICE },
  CURRENCY_CONFIG: {
    USD: { locale: 'en-US', currency: 'USD', symbol: '$' },
    INR: { locale: 'en-IN', currency: 'INR', symbol: 'Rs' },
  },
}));

import * as svc from '../invoiceApiService';

describe('invoiceApiService', () => {
  beforeEach(() => {
    apiClient.get.mockReset().mockResolvedValue({ data: { ok: 'get' } });
    apiClient.post.mockReset().mockResolvedValue({ data: { ok: 'post' } });
    apiClient.put.mockReset().mockResolvedValue({ data: { ok: 'put' } });
    apiClient.delete.mockReset().mockResolvedValue({ data: { ok: 'delete' } });
  });

  it('calls customer/project/currency wrappers', async () => {
    await svc.getCustomers({ a: 1 });
    await svc.getCustomer('c1');
    await svc.createCustomer({ name: 'A' });
    await svc.updateCustomer('c1', { name: 'B' });
    await svc.deleteCustomer('c1');

    await svc.getProjects({ a: 1 });
    await svc.getProject('p1');
    await svc.createProject({ name: 'P' });
    await svc.updateProject('p1', { name: 'Q' });
    await svc.deleteProject('p1');

    await svc.getCurrencyRates({ month: '2026-04' });
    await svc.getCurrencyRate('2026-04', 'USD');
    await svc.createCurrencyRate({});
    await svc.updateCurrencyRate('r1', {});

    expect(apiClient.get).toHaveBeenCalled();
    expect(apiClient.post).toHaveBeenCalled();
    expect(apiClient.put).toHaveBeenCalled();
    expect(apiClient.delete).toHaveBeenCalled();
  });

  it('sanitizes invoice/payment query params and validates ids', async () => {
    await svc.getInvoices({ status: 'open', customerId: '', x: null, y: undefined, z: 0 });
    await svc.getPayments({ status: 'open', customerId: ' ', x: null, y: undefined, z: 0 });

    const invoiceParams = apiClient.get.mock.calls[0][1].params;
    const paymentParams = apiClient.get.mock.calls[1][1].params;
    expect(invoiceParams).toEqual({ status: 'open', z: 0 });
    expect(paymentParams).toEqual({ status: 'open', z: 0 });

    await expect(svc.getInvoice('')).rejects.toThrow('Invalid invoice id');
    await expect(svc.getPaymentsByInvoice('undefined')).rejects.toThrow('Invalid invoice id');
    await expect(svc.createCreditNote(null, {})).rejects.toThrow('Invalid invoice id');
    await expect(svc.getCreditNotesByInvoice('null')).rejects.toThrow('Invalid invoice id');
  });

  it('covers workflow and bulk upload/payment/credit-note methods', async () => {
    await svc.createInvoice({});
    await svc.updateInvoice('i1', {});
    await svc.deleteInvoice('i1');
    await svc.submitInvoice('i1');
    await svc.approveInvoice('i1');
    await svc.finalizeInvoice('i1');
    await svc.voidInvoice('i1');
    await svc.markInvoicePaid('i1');
    await svc.lockInvoice('i1', { reason: 'x' });
    await svc.unlockInvoice('i1');

    const file = new File(['x'], 'x.csv', { type: 'text/csv' });
    await svc.bulkUploadInvoices(file);
    await svc.getBulkUploadStatus('job-1');
    await svc.getBulkUploadErrors('job-1');

    await svc.getPayment('p1');
    await svc.recordPayment({});
    await svc.updatePayment('p1', {});
    await svc.deletePayment('p1');
    await svc.allocatePayment('p1', [{ invoice_id: 'i1', amount: 10 }]);
    await svc.deallocatePayment('p1', { amount: 2 });
    await svc.reversePayment('p1', 'duplicate');
    await svc.getAdvancePayments('c1');
    await svc.getPaymentsByInvoice('i1');
    await svc.getPaymentsByCustomer('c1');
    await svc.getPaymentSummary('c1');
    await svc.getPaymentAllocations('p1');
    await svc.getInvoiceAllocations('i1');

    await svc.createCreditNote('i1', { amount: 10 });
    await svc.updateCreditNote('cn1', { amount: 1 });
    await svc.deleteCreditNote('cn1');
    await svc.getCreditNotesByInvoice('i1');

    expect(apiClient.post).toHaveBeenCalled();
    expect(apiClient.get).toHaveBeenCalled();
    expect(apiClient.put).toHaveBeenCalled();
    expect(apiClient.delete).toHaveBeenCalled();
    expect(apiClient.get.mock.calls.some(([, opts]) => opts?.responseType === 'blob')).toBe(true);
  });

  it('sanitizes global credit-note list query params', async () => {
    await svc.getCreditNotes({
      page: 1,
      limit: 20,
      status: 'submitted',
      credit_type: '',
      invoice_id: null,
    });
    expect(apiClient.get.mock.calls[0][1].params).toEqual({
      page: 1,
      limit: 20,
      status: 'submitted',
    });
  });

  it('preserves multiple invoice ids for global credit-note filtering', async () => {
    await svc.getCreditNotes({ invoice_id: ['inv-1', 'inv-2'], credit_type: 'partial' });
    const options = apiClient.get.mock.calls[0][1];

    expect(options.params).toEqual({
      invoice_id: ['inv-1', 'inv-2'],
      credit_type: 'partial',
    });
    expect(options.paramsSerializer(options.params)).toBe(
      'invoice_id=inv-1&invoice_id=inv-2&credit_type=partial',
    );
  });

  it('covers reporting payload defaults and pagination guards', async () => {
    await svc.getDashboardReport('INR');
    expect(apiClient.get.mock.calls[0][1].params).toEqual({ currency: 'INR' });

    await svc.getDashboardReport({ division: 'A', currency: 'USD' });
    await svc.getAgingReport({ from: '2026-01-01' });
    expect(apiClient.get.mock.calls[2][1].params.currency).toBe('USD');

    await svc.getReceivablesReport({ customers: ['c1'], as_of_date: '2026-01-01' });
    expect(apiClient.post.mock.calls[0][1]).toEqual(
      expect.objectContaining({ currency: 'USD', customers: ['c1'], billing_books: [] })
    );

    await svc.getReceivablesOverdueReport({ customers: ['c1'], page: '2', limit: 20 });
    const overduePayload = apiClient.post.mock.calls[1][1];
    expect(overduePayload.page).toBe(2);
    expect(overduePayload.limit).toBe(20);

    await svc.getReceivablesOverdueReport({ overdue_bucket: 'over_60' });
    const overdueBucketPayload = apiClient.post.mock.calls[2][1];
    expect(overdueBucketPayload.overdue_bucket).toBe('over_60');

    await svc.getReceivablesOverdueReport({ page: 'bad', limit: -2 });
    const overdueInvalid = apiClient.post.mock.calls[3][1];
    expect(overdueInvalid.page).toBeUndefined();
    expect(overdueInvalid.limit).toBeUndefined();

    await svc.getRevenueReport({});
    await svc.getProjectTotalRevenueReport({ project_id: ['p1'] });
    await svc.getOverdueReport({ as_on_date: '2026-03-31' });
    const overdueReportParams = apiClient.get.mock.calls.at(-1)[1].params;
    expect(overdueReportParams).toEqual(
      expect.objectContaining({ currency: 'USD', as_on_date: '2026-03-31' })
    );
    await svc.getPaymentTrendsReport({});
    expect(apiClient.get).toHaveBeenCalled();
  });

  it('calls invoice admin user and group endpoints', async () => {
    await svc.getInvoiceAdminGroups();
    expect(apiClient.get).toHaveBeenLastCalledWith('/api/v1/ar/admin/groups');

    await svc.getInvoiceAdminGroupMembers('ar_admin', {
      limit: 20,
      offset: 0,
      q: '',
      empty: null,
    });
    expect(apiClient.get).toHaveBeenLastCalledWith('/api/v1/ar/admin/groups/ar_admin/members', {
      params: { limit: 20, offset: 0 },
    });

    await svc.searchInvoiceAdminUsers({ q: 'john', limit: 20, offset: 0 });
    expect(apiClient.get).toHaveBeenLastCalledWith('/api/v1/ar/admin/users', {
      params: { q: 'john', limit: 20, offset: 0 },
    });

    await svc.assignInvoiceAdminUserToGroup('user/1', 'ar_admin');
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/v1/ar/admin/users/user%2F1/groups', {
      group: 'ar_admin',
    });

    await svc.removeInvoiceAdminUserFromGroup('user/1', 'ar_admin');
    expect(apiClient.delete).toHaveBeenLastCalledWith(
      '/api/v1/ar/admin/users/user%2F1/groups/ar_admin'
    );

    await expect(svc.getInvoiceAdminGroupMembers('', {})).rejects.toThrow('Invalid group name');
    await expect(svc.assignInvoiceAdminUserToGroup('', 'ar_user')).rejects.toThrow(
      'Invalid user id'
    );
    await expect(svc.assignInvoiceAdminUserToGroup('user-1', '')).rejects.toThrow(
      'Invalid group name'
    );
    await expect(svc.removeInvoiceAdminUserFromGroup('', 'ar_user')).rejects.toThrow(
      'Invalid user id'
    );
    await expect(svc.removeInvoiceAdminUserFromGroup('user-1', '')).rejects.toThrow(
      'Invalid group name'
    );
  });

  it('calls invoice admin role assignment endpoints', async () => {
    await svc.getInvoiceAdminRoleAssignments({
      entity_type: 'project',
      entity_id: 'project-1',
      empty: '',
    });
    expect(apiClient.get).toHaveBeenLastCalledWith('/api/v1/ar/admin/roles', {
      params: { entity_type: 'project', entity_id: 'project-1' },
    });

    await svc.assignInvoiceAdminRole({
      user_id: 'user-1',
      role_type: 'pm',
      entity_type: 'project',
      entity_id: 'project-1',
    });
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/v1/ar/admin/roles', {
      user_id: 'user-1',
      role_type: 'pm',
      entity_type: 'project',
      entity_id: 'project-1',
    });

    await svc.assignInvoiceAdminRole({
      user_id: 'user-2',
      role_type: 'bu_head',
      entity_type: 'team_category',
      team_category: 'Digital',
    });
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/v1/ar/admin/roles', {
      user_id: 'user-2',
      role_type: 'bu_head',
      entity_type: 'team_category',
      team_category: 'Digital',
    });

    await svc.removeInvoiceAdminRoleAssignment('role/1');
    expect(apiClient.delete).toHaveBeenLastCalledWith('/api/v1/ar/admin/roles/role%2F1');

    await expect(
      svc.assignInvoiceAdminRole({ role_type: 'pm', entity_type: 'project', entity_id: 'p1' })
    ).rejects.toThrow('Invalid user id');
    await expect(
      svc.assignInvoiceAdminRole({ user_id: 'u1', entity_type: 'project', entity_id: 'p1' })
    ).rejects.toThrow('Invalid role type');
    await expect(svc.removeInvoiceAdminRoleAssignment('')).rejects.toThrow(
      'Invalid role assignment id'
    );
  });

  it('calls notification recipient endpoints', async () => {
    await svc.getNotificationRecipients({
      entity_type: 'project',
      entity_id: 'project-1',
      empty: '',
    });
    expect(apiClient.get).toHaveBeenLastCalledWith('/api/v1/ar/admin/notification-recipients', {
      params: { entity_type: 'project', entity_id: 'project-1' },
    });

    await svc.assignNotificationRecipient({
      user_id: 'user-1',
      recipient_type: 'pm',
      entity_type: 'project',
      entity_id: 'project-1',
    });
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/v1/ar/admin/notification-recipients', {
      user_id: 'user-1',
      recipient_type: 'pm',
      entity_type: 'project',
      entity_id: 'project-1',
    });

    await svc.assignNotificationRecipient({
      user_id: 'user-2',
      recipient_type: 'bu_head',
      entity_type: 'team_category',
      team_category: 'Digital',
    });
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/v1/ar/admin/notification-recipients', {
      user_id: 'user-2',
      recipient_type: 'bu_head',
      entity_type: 'team_category',
      team_category: 'Digital',
    });

    await svc.removeNotificationRecipient('recipient/1');
    expect(apiClient.delete).toHaveBeenLastCalledWith(
      '/api/v1/ar/admin/notification-recipients/recipient%2F1'
    );

    await expect(
      svc.assignNotificationRecipient({
        recipient_type: 'pm',
        entity_type: 'project',
        entity_id: 'p1',
      })
    ).rejects.toThrow('Invalid user id');
    await expect(
      svc.assignNotificationRecipient({
        user_id: 'u1',
        entity_type: 'project',
        entity_id: 'p1',
      })
    ).rejects.toThrow('Invalid recipient type');
    await expect(svc.removeNotificationRecipient('')).rejects.toThrow(
      'Invalid notification recipient id'
    );
  });

  it('covers formatting and status utility helpers', () => {
    expect(svc.formatCurrency(null)).toBe('-');
    expect(svc.formatCurrency(1234.56, 'USD')).toContain('$');
    expect(svc.getCurrencySymbol('INR')).toBe('Rs');
    expect(svc.getCurrencySymbol('XXX')).toBe('$');
    expect(svc.formatDate(null)).toBe('-');
    expect(svc.formatDate('2026-04-20')).toContain('2026');

    expect(svc.getStatusColor('paid')).toBe('bg-green-600');
    expect(svc.getStatusColor('unknown')).toBe('bg-gray-400');

    expect(
      svc.calculateInvoiceStatus({
        status: 'voided',
        outstanding_amount: 10,
        total_invoice_value: 10,
        overdue_days: 0,
      })
    ).toBe('voided');
    expect(
      svc.calculateInvoiceStatus({
        status: 'open',
        outstanding_amount: 0,
        total_invoice_value: 10,
        overdue_days: 0,
      })
    ).toBe('paid');
    expect(
      svc.calculateInvoiceStatus({
        status: 'open',
        outstanding_amount: 5,
        total_invoice_value: 10,
        overdue_days: 0,
      })
    ).toBe('partially_paid');
    expect(
      svc.calculateInvoiceStatus({
        status: 'finalized',
        outstanding_amount: 10,
        total_invoice_value: 10,
        overdue_days: 2,
      })
    ).toBe('overdue');
    expect(
      svc.calculateInvoiceStatus({
        status: 'approved',
        outstanding_amount: 10,
        total_invoice_value: 10,
        overdue_days: 0,
      })
    ).toBe('approved');
  });
});
