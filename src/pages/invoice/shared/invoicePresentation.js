import { findEntityNameById } from './entityLookup';

const MONTH_NAME_TO_NUMBER = {
  january: '01',
  february: '02',
  march: '03',
  april: '04',
  may: '05',
  june: '06',
  july: '07',
  august: '08',
  september: '09',
  october: '10',
  november: '11',
  december: '12',
};

const YEAR_MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const toTrimmedText = (value) => String(value ?? '').trim();

const toFiniteNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const getInvoiceCustomerName = (invoice, customers = [], fallback = 'Unknown') =>
  toTrimmedText(invoice?.customer?.name) ||
  findEntityNameById(customers, invoice?.customer_id, fallback);

export const getInvoiceProjectName = (invoice, projects = [], fallback = 'Unknown') =>
  toTrimmedText(invoice?.project?.name) ||
  findEntityNameById(projects, invoice?.project_id, fallback);

export const getInvoiceBillingBook = (invoice, customers = [], fallback = '-') => {
  const matchedCustomer = customers.find((customer) => customer?.id === invoice?.customer_id);

  return (
    toTrimmedText(invoice?.billing_book) ||
    toTrimmedText(invoice?.customer?.billing_book) ||
    toTrimmedText(matchedCustomer?.billing_book) ||
    fallback
  );
};

export const getInvoiceTeamName = (invoice, customers = [], fallback = '-') => {
  const matchedCustomer = customers.find((customer) => customer?.id === invoice?.customer_id);

  return (
    toTrimmedText(invoice?.team) ||
    toTrimmedText(invoice?.team_category) ||
    toTrimmedText(invoice?.customer?.team) ||
    toTrimmedText(invoice?.customer?.team_category) ||
    toTrimmedText(matchedCustomer?.team) ||
    toTrimmedText(matchedCustomer?.team_category) ||
    fallback
  );
};

export const getInvoiceNestedCustomerName = (invoice) => toTrimmedText(invoice?.customer?.name);

export const getInvoiceNestedProjectName = (invoice) => toTrimmedText(invoice?.project?.name);

export const getInvoiceMonthValue = (invoice) => {
  const directMonthValue = toTrimmedText(invoice?.invoice_month);
  if (YEAR_MONTH_PATTERN.test(directMonthValue)) {
    return directMonthValue;
  }

  const rawMonth = toTrimmedText(invoice?.month);
  if (YEAR_MONTH_PATTERN.test(rawMonth)) {
    return rawMonth;
  }

  const monthNumber = MONTH_NAME_TO_NUMBER[rawMonth.toLowerCase()];
  const year = Number(invoice?.year);
  if (monthNumber && Number.isInteger(year) && year > 0) {
    return `${year}-${monthNumber}`;
  }

  return '';
};

export const getInvoiceMonthLabel = (invoice) => {
  const rawMonth = toTrimmedText(invoice?.month);
  const year = Number(invoice?.year);
  const normalizedMonthValue = getInvoiceMonthValue(invoice);

  if (rawMonth && !YEAR_MONTH_PATTERN.test(rawMonth) && Number.isInteger(year) && year > 0) {
    return `${rawMonth} ${year}`;
  }

  if (!normalizedMonthValue) {
    return rawMonth || '-';
  }

  const [normalizedYear, normalizedMonth] = normalizedMonthValue.split('-');
  const parsedDate = new Date(Number(normalizedYear), Number(normalizedMonth) - 1, 1);

  return parsedDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
};

export const getInvoiceTotalAmount = (invoice) =>
  toFiniteNumber(invoice?.total_amount ?? invoice?.total_invoice_value);

export const getInvoiceOutstandingAmount = (invoice) =>
  toFiniteNumber(invoice?.outstanding_amount ?? invoice?.outstanding);

export const canEditInvoice = (invoice) => Boolean(invoice) && !invoice.is_locked;
