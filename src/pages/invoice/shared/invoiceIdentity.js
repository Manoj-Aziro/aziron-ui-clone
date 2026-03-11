import { toTrimmedString } from './formValueTransforms';

export const normalizeEntityId = (value) => {
  if (value == null) return null;

  const normalized = toTrimmedString(value);
  if (!normalized || normalized === 'undefined' || normalized === 'null') {
    return null;
  }

  return normalized;
};

export const isValidInvoiceId = (value) => normalizeEntityId(value) !== null;

export const resolveInvoiceId = (payload) => {
  const invoice = payload?.data ?? payload ?? {};
  return normalizeEntityId(invoice?.id ?? invoice?.invoice_id ?? invoice);
};
