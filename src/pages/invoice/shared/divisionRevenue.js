import { normalizeEntityId } from './invoiceIdentity';
import {
  getInvoiceCustomerName,
  getInvoiceMonthValue,
  getInvoiceProjectName,
} from './invoicePresentation';

export const DIVISION_REVENUE_INCLUDED_STATUSES = new Set([
  'submitted',
  'approved',
  'finalized',
  'paid',
]);

const MONTH_VALUE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const toNormalizedText = (value) => String(value ?? '').trim();

const toNormalizedStatus = (value) => toNormalizedText(value).toLowerCase();

const toRevenueNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const buildEntityNameMap = (entities = []) =>
  new Map(
    entities
      .map((entity) => [normalizeEntityId(entity?.id), toNormalizedText(entity?.name)])
      .filter(([id, name]) => id && name)
  );

export const getDivisionRevenueInvoiceMonth = (invoice) => {
  const normalizedMonth = toNormalizedText(getInvoiceMonthValue(invoice));
  return MONTH_VALUE_PATTERN.test(normalizedMonth) ? normalizedMonth : '';
};

export const isDivisionRevenueInvoiceIncluded = (
  invoice,
  { invoice_month: invoiceMonth = '', division = '' } = {}
) => {
  if (!DIVISION_REVENUE_INCLUDED_STATUSES.has(toNormalizedStatus(invoice?.status))) {
    return false;
  }

  if (invoiceMonth && getDivisionRevenueInvoiceMonth(invoice) !== invoiceMonth) {
    return false;
  }

  if (division && toNormalizedText(invoice?.division) !== division) {
    return false;
  }

  return true;
};

export const aggregateDivisionRevenue = ({
  invoices = [],
  customers = [],
  projects = [],
  filters = {},
} = {}) => {
  const customerNameById = buildEntityNameMap(customers);
  const projectNameById = buildEntityNameMap(projects);
  const customerBuckets = new Map();

  invoices.forEach((invoice) => {
    if (!isDivisionRevenueInvoiceIncluded(invoice, filters)) {
      return;
    }

    const customerId = normalizeEntityId(invoice?.customer_id) || '__unknown_customer__';
    const projectId = normalizeEntityId(invoice?.project_id) || '__unknown_project__';
    const revenue = toRevenueNumber(invoice?.gross_revenue);
    const fallbackCustomerName = getInvoiceCustomerName(invoice, customers, 'Unknown Customer');
    const fallbackProjectName = getInvoiceProjectName(invoice, projects, 'Unknown Project');

    if (!customerBuckets.has(customerId)) {
      customerBuckets.set(customerId, {
        customerId,
        customerName: customerNameById.get(customerId) || fallbackCustomerName,
        totalRevenue: 0,
        invoiceCount: 0,
        projects: new Map(),
      });
    }

    const customerBucket = customerBuckets.get(customerId);
    customerBucket.totalRevenue += revenue;
    customerBucket.invoiceCount += 1;

    if (!customerBucket.projects.has(projectId)) {
      customerBucket.projects.set(projectId, {
        projectId,
        projectName: projectNameById.get(projectId) || fallbackProjectName,
        revenue: 0,
        invoiceCount: 0,
      });
    }

    const projectBucket = customerBucket.projects.get(projectId);
    projectBucket.revenue += revenue;
    projectBucket.invoiceCount += 1;
  });

  return Array.from(customerBuckets.values())
    .map((customerBucket) => {
      const customerProjects = Array.from(customerBucket.projects.values()).sort(
        (left, right) => right.revenue - left.revenue || right.invoiceCount - left.invoiceCount
      );

      return {
        customerId: customerBucket.customerId,
        customerName: customerBucket.customerName,
        totalRevenue: customerBucket.totalRevenue,
        invoiceCount: customerBucket.invoiceCount,
        projectCount: customerProjects.length,
        projects: customerProjects,
      };
    })
    .sort((left, right) => {
      if (right.totalRevenue !== left.totalRevenue) {
        return right.totalRevenue - left.totalRevenue;
      }

      if (right.invoiceCount !== left.invoiceCount) {
        return right.invoiceCount - left.invoiceCount;
      }

      return left.customerName.localeCompare(right.customerName);
    });
};
