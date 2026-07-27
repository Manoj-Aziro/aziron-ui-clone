import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS, CURRENCY_CONFIG } from '@/constants';

/**
 * Invoice API Service
 * Provides methods for all invoice-related API operations
 */

const ensureValidId = (value, label = 'id') => {
  const normalized = String(value ?? '').trim();
  if (!normalized || normalized === 'undefined' || normalized === 'null') {
    throw new Error(`Invalid ${label}`);
  }
  return normalized;
};

const sanitizeQueryParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => {
      if (value === null || value === undefined) return false;
      if (typeof value === 'string') return value.trim() !== '';
      return true;
    })
  );

// ============================================
// CUSTOMER APIs
// ============================================

export const getCustomers = async (params = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.CUSTOMERS, { params });
  return response.data;
};

export const getCustomer = async (id) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.CUSTOMER(id));
  return response.data;
};

export const createCustomer = async (data) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.CUSTOMERS, data);
  return response.data;
};

export const updateCustomer = async (id, data) => {
  const response = await apiClient.put(API_ENDPOINTS.INVOICE.CUSTOMER(id), data);
  return response.data;
};

export const deleteCustomer = async (id) => {
  const response = await apiClient.delete(API_ENDPOINTS.INVOICE.CUSTOMER(id));
  return response.data;
};

// ============================================
// PROJECT APIs
// ============================================

export const getProjects = async (params = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.PROJECTS, { params });
  return response.data;
};

export const getProject = async (id) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.PROJECT(id));
  return response.data;
};

export const createProject = async (data) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.PROJECTS, data);
  return response.data;
};

export const updateProject = async (id, data) => {
  const response = await apiClient.put(API_ENDPOINTS.INVOICE.PROJECT(id), data);
  return response.data;
};

export const deleteProject = async (id) => {
  const response = await apiClient.delete(API_ENDPOINTS.INVOICE.PROJECT(id));
  return response.data;
};

// ============================================
// CURRENCY RATE APIs
// ============================================

export const getCurrencyRates = async (params = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.CURRENCIES, { params });
  return response.data;
};

export const getCurrencyRate = async (month, currency) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.CURRENCY_RATE, {
    params: { month, currency_code: currency },
  });
  return response.data;
};

export const createCurrencyRate = async (data) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.CURRENCIES, data);
  return response.data;
};

export const updateCurrencyRate = async (id, data) => {
  const response = await apiClient.put(API_ENDPOINTS.INVOICE.CURRENCY(id), data);
  return response.data;
};

// ============================================
// INVOICE APIs
// ============================================

export const getInvoices = async (params = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.INVOICES, {
    params: sanitizeQueryParams(params),
  });
  return response.data;
};

export const getInvoice = async (id) => {
  const response = await apiClient.get(
    API_ENDPOINTS.INVOICE.INVOICE(ensureValidId(id, 'invoice id'))
  );
  return response.data;
};

export const getNextInvoiceNumber = async (division) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.INVOICE_NEXT_NUMBER, {
    params: { division },
  });
  return response.data;
};

export const createInvoice = async (data) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.INVOICES, data);
  return response.data;
};

export const updateInvoice = async (id, data) => {
  const response = await apiClient.put(API_ENDPOINTS.INVOICE.INVOICE(id), data);
  return response.data;
};

export const deleteInvoice = async (id) => {
  const response = await apiClient.delete(API_ENDPOINTS.INVOICE.INVOICE(id));
  return response.data;
};

// Invoice Workflow Actions
export const submitInvoice = async (id) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.INVOICE_SUBMIT(id));
  return response.data;
};

export const approveInvoice = async (id) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.INVOICE_APPROVE(id));
  return response.data;
};

export const finalizeInvoice = async (id) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.INVOICE_FINALIZE(id));
  return response.data;
};

export const voidInvoice = async (id) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.INVOICE_VOID(id));
  return response.data;
};

export const markInvoicePaid = async (id) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.INVOICE_MARK_PAID(id));
  return response.data;
};

export const lockInvoice = async (id, data = {}) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.INVOICE_LOCK(id), data);
  return response.data;
};

export const unlockInvoice = async (id, data = {}) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.INVOICE_UNLOCK(id), data);
  return response.data;
};

// Invoice Bulk Upload
export const bulkUploadInvoices = async (file) => {
  const formData = new FormData();
  formData.append('file', file);
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.INVOICE_BULK_UPLOAD, formData);
  return response.data;
};

export const getBulkUploadStatus = async (jobId) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.INVOICE_BULK_UPLOAD_STATUS(jobId));
  return response.data;
};

export const getBulkUploadErrors = async (jobId) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.INVOICE_BULK_UPLOAD_ERRORS(jobId), {
    responseType: 'blob',
  });
  return response.data;
};

// ============================================
// PAYMENT APIs
// ============================================

export const getPayments = async (params = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.PAYMENTS, {
    params: sanitizeQueryParams(params),
  });
  return response.data;
};

export const getPayment = async (id) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.PAYMENT(id));
  return response.data;
};

export const recordPayment = async (data) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.PAYMENTS, data);
  return response.data;
};

export const updatePayment = async (id, data) => {
  const response = await apiClient.put(API_ENDPOINTS.INVOICE.PAYMENT(id), data);
  return response.data;
};

export const deletePayment = async (id) => {
  const response = await apiClient.delete(API_ENDPOINTS.INVOICE.PAYMENT(id));
  return response.data;
};

export const allocatePayment = async (id, allocations) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.PAYMENT_ALLOCATE(id), {
    allocations,
  });
  return response.data;
};

export const deallocatePayment = async (id, data) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.PAYMENT_DEALLOCATE(id), data);
  return response.data;
};

export const reversePayment = async (id, reason) => {
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.PAYMENT_REVERSE(id), { reason });
  return response.data;
};

export const getAdvancePayments = async (customerId) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.PAYMENT_ADVANCE, {
    params: { customer_id: customerId },
  });
  return response.data;
};

export const getPaymentsByInvoice = async (invoiceId) => {
  const response = await apiClient.get(
    API_ENDPOINTS.INVOICE.PAYMENT_BY_INVOICE(ensureValidId(invoiceId, 'invoice id'))
  );
  return response.data;
};

export const getPaymentsByCustomer = async (customerId) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.PAYMENT_BY_CUSTOMER(customerId));
  return response.data;
};

export const getPaymentSummary = async (customerId) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.PAYMENT_SUMMARY(customerId));
  return response.data;
};

export const getPaymentAllocations = async (paymentId) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.PAYMENT_ALLOCATIONS(paymentId));
  return response.data;
};

export const getInvoiceAllocations = async (invoiceId) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.INVOICE_ALLOCATIONS(invoiceId));
  return response.data;
};

// ============================================
// CREDIT NOTE APIs
// ============================================

export const getCreditNotes = async (params = {}) => {
  const sanitizedParams = sanitizeQueryParams(params);

  const response = await apiClient.get(API_ENDPOINTS.INVOICE.CREDIT_NOTES, {
    params: sanitizedParams,
    paramsSerializer: (queryParams) => {
      const searchParams = new URLSearchParams();

      Object.entries(queryParams).forEach(([key, value]) => {
        if (Array.isArray(value)) {
          value.forEach((item) => searchParams.append(key, item));
          return;
        }

        searchParams.append(key, value);
      });

      return searchParams.toString();
    },
  });
  return response.data;
};

export const createCreditNote = async (invoiceId, data) => {
  const response = await apiClient.post(
    API_ENDPOINTS.INVOICE.INVOICE_CREDIT_NOTES(ensureValidId(invoiceId, 'invoice id')),
    data
  );
  return response.data;
};

export const updateCreditNote = async (id, data) => {
  const response = await apiClient.put(API_ENDPOINTS.INVOICE.CREDIT_NOTE(id), data);
  return response.data;
};

export const deleteCreditNote = async (id) => {
  const response = await apiClient.delete(API_ENDPOINTS.INVOICE.CREDIT_NOTE(id));
  return response.data;
};

export const getCreditNotesByInvoice = async (invoiceId) => {
  const response = await apiClient.get(
    API_ENDPOINTS.INVOICE.INVOICE_CREDIT_NOTES(ensureValidId(invoiceId, 'invoice id'))
  );
  return response.data;
};

// ============================================
// REPORT APIs
// ============================================

export const getDashboardReport = async (params = {}) => {
  // Support both old (currency string) and new (params object) formats
  const queryParams =
    typeof params === 'string' ? { currency: params } : { currency: 'USD', ...params };
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.REPORTS_DASHBOARD, {
    params: queryParams,
  });
  return response.data;
};

export const getAgingReport = async (params = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.REPORTS_AGING, {
    params: { ...params, currency: params.currency || 'USD' },
  });
  return response.data;
};

export const getReceivablesReport = async (params = {}) => {
  const payload = {
    currency: params.currency || 'USD',
    customers: Array.isArray(params.customers) ? params.customers : [],
    billing_books: Array.isArray(params.billing_books) ? params.billing_books : [],
    as_on_date: params.as_on_date ?? params.as_of_date,
  };
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.REPORTS_RECEIVABLES, payload);
  return response.data;
};

export const getReceivablesOverdueReport = async (params = {}) => {
  const payload = {
    customers: Array.isArray(params.customers) ? params.customers : [],
    billing_books: Array.isArray(params.billing_books) ? params.billing_books : [],
    as_on_date: params.as_on_date ?? params.as_of_date,
  };

  if (params.overdue_bucket) {
    payload.overdue_bucket = params.overdue_bucket;
  }

  if (params.page != null) {
    const normalizedPage = Number(params.page);
    if (Number.isFinite(normalizedPage) && normalizedPage > 0) {
      payload.page = normalizedPage;
    }
  }

  if (params.limit != null) {
    const normalizedLimit = Number(params.limit);
    if (Number.isFinite(normalizedLimit) && normalizedLimit > 0) {
      payload.limit = normalizedLimit;
    }
  }

  const response = await apiClient.post(API_ENDPOINTS.INVOICE.REPORTS_RECEIVABLES_OVERDUE, payload);
  return response.data;
};

export const getRevenueReport = async (params = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.REPORTS_REVENUE, {
    params: { ...params, currency: params.currency || 'USD' },
  });
  return response.data;
};

export const getProjectTotalRevenueReport = async (params = {}) => {
  const payload = {
    currency: params.currency || 'USD',
    customers: Array.isArray(params.customers) ? params.customers : [],
    project_id: Array.isArray(params.project_id) ? params.project_id : [],
    start_date: params.start_date,
    end_date: params.end_date,
  };
  const response = await apiClient.post(
    API_ENDPOINTS.INVOICE.REPORTS_PROJECT_TOTAL_REVENUE,
    payload
  );
  return response.data;
};

export const getPendingInvoicesReport = async (params = {}) => {
  const payload = {
    currency: params.currency || 'USD',
    customers: Array.isArray(params.customers) ? params.customers : [],
    project_id: Array.isArray(params.project_id) ? params.project_id : [],
    billing_books: Array.isArray(params.billing_books) ? params.billing_books : [],
    start_date: params.start_date,
    end_date: params.end_date,
  };
  const response = await apiClient.post(API_ENDPOINTS.INVOICE.REPORTS_PENDING_INVOICES, payload);
  return response.data;
};

export const getOverdueReport = async (params = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.REPORTS_OVERDUE, {
    params: { ...params, currency: params.currency || 'USD' },
  });
  return response.data;
};

export const getPaymentTrendsReport = async (params = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.REPORTS_PAYMENT_TRENDS, {
    params: { ...params, currency: params.currency || 'USD' },
  });
  return response.data;
};

export const getMsaExpirationReport = async () => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.REPORTS_MSA_EXPIRATION);
  return response.data;
};

export const getSowExpirationReport = async () => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.REPORTS_SOW_EXPIRATION);
  return response.data;
};

// ============================================
// NOTIFICATION RECIPIENT APIs
// ============================================

export const getNotificationRecipients = async (params = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.NOTIFICATION_RECIPIENTS, {
    params: sanitizeQueryParams(params),
  });
  return response.data;
};

export const assignNotificationRecipient = async (payload = {}) => {
  const normalizedPayload = {
    user_id: ensureValidId(payload.user_id, 'user id'),
    recipient_type: ensureValidId(payload.recipient_type, 'recipient type'),
    entity_type: ensureValidId(payload.entity_type, 'entity type'),
  };

  if (payload.entity_id != null && String(payload.entity_id).trim() !== '') {
    normalizedPayload.entity_id = ensureValidId(payload.entity_id, 'entity id');
  }

  if (payload.team_category != null && String(payload.team_category).trim() !== '') {
    normalizedPayload.team_category = ensureValidId(payload.team_category, 'team category');
  }

  const response = await apiClient.post(
    API_ENDPOINTS.INVOICE.NOTIFICATION_RECIPIENTS,
    normalizedPayload
  );
  return response.data;
};

export const removeNotificationRecipient = async (recipientId) => {
  const response = await apiClient.delete(
    API_ENDPOINTS.INVOICE.NOTIFICATION_RECIPIENT(
      ensureValidId(recipientId, 'notification recipient id')
    )
  );
  return response.data;
};

// ============================================
// ADMIN USER/GROUP MANAGEMENT APIs
// ============================================

export const getInvoiceAdminGroups = async () => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.ADMIN_GROUPS);
  return response.data;
};

export const getInvoiceAdminGroupMembers = async (groupName, params = {}) => {
  const response = await apiClient.get(
    API_ENDPOINTS.INVOICE.ADMIN_GROUP_MEMBERS(ensureValidId(groupName, 'group name')),
    { params: sanitizeQueryParams(params) }
  );
  return response.data;
};

export const searchInvoiceAdminUsers = async (params = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.ADMIN_USERS, {
    params: sanitizeQueryParams(params),
  });
  return response.data;
};

export const assignInvoiceAdminUserToGroup = async (userId, groupName) => {
  const response = await apiClient.post(
    API_ENDPOINTS.INVOICE.ADMIN_USER_GROUPS(ensureValidId(userId, 'user id')),
    {
      group: ensureValidId(groupName, 'group name'),
    }
  );
  return response.data;
};

export const removeInvoiceAdminUserFromGroup = async (userId, groupName) => {
  const response = await apiClient.delete(
    API_ENDPOINTS.INVOICE.ADMIN_USER_GROUP(
      ensureValidId(userId, 'user id'),
      ensureValidId(groupName, 'group name')
    )
  );
  return response.data;
};

export const getInvoiceAdminRoleAssignments = async (params = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.INVOICE.ADMIN_ROLES, {
    params: sanitizeQueryParams(params),
  });
  return response.data;
};

export const assignInvoiceAdminRole = async (payload = {}) => {
  const normalizedPayload = {
    user_id: ensureValidId(payload.user_id, 'user id'),
    role_type: ensureValidId(payload.role_type, 'role type'),
    entity_type: ensureValidId(payload.entity_type, 'entity type'),
  };

  if (payload.entity_id != null && String(payload.entity_id).trim() !== '') {
    normalizedPayload.entity_id = ensureValidId(payload.entity_id, 'entity id');
  }

  if (payload.team_category != null && String(payload.team_category).trim() !== '') {
    normalizedPayload.team_category = ensureValidId(payload.team_category, 'team category');
  }

  const response = await apiClient.post(API_ENDPOINTS.INVOICE.ADMIN_ROLES, normalizedPayload);
  return response.data;
};

export const removeInvoiceAdminRoleAssignment = async (assignmentId) => {
  const response = await apiClient.delete(
    API_ENDPOINTS.INVOICE.ADMIN_ROLE(ensureValidId(assignmentId, 'role assignment id'))
  );
  return response.data;
};

// ============================================
// UTILITY FUNCTIONS
// ============================================

/**
 * Format currency for display
 */
export const formatCurrency = (amount, currency = 'USD') => {
  if (amount == null) return '-';

  const config = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.USD;

  const formatter = new Intl.NumberFormat(config.locale, {
    style: 'currency',
    currency: config.currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return formatter.format(amount);
};

/**
 * Get currency symbol
 */
export const getCurrencySymbol = (currency = 'USD') => {
  return CURRENCY_CONFIG[currency]?.symbol || '$';
};

/**
 * Format date for display
 */
export const formatDate = (date) => {
  if (!date) return '-';
  return new Date(date).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

/**
 * Get status color for badges
 */
export const getStatusColor = (status) => {
  const colors = {
    draft: 'bg-gray-500',
    open: 'bg-blue-500',
    approved: 'bg-green-500',
    finalized: 'bg-purple-500',
    paid: 'bg-green-600',
    voided: 'bg-red-500',
    partially_paid: 'bg-yellow-500',
    overdue: 'bg-orange-500',
  };

  return colors[status] || 'bg-gray-400';
};

/**
 * Calculate invoice status based on outstanding and overdue days
 */
export const calculateInvoiceStatus = (invoice) => {
  if (invoice.status === 'voided') return 'voided';
  if (invoice.status === 'paid') return 'paid';
  if (invoice.outstanding_amount === 0) return 'paid';
  if (invoice.outstanding_amount > 0 && invoice.outstanding_amount < invoice.total_invoice_value) {
    return 'partially_paid';
  }
  if (invoice.overdue_days > 0 && invoice.status === 'finalized') {
    return 'overdue';
  }
  return invoice.status;
};
