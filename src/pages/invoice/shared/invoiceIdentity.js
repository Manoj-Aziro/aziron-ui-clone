import { toTrimmedString } from './formValueTransforms';

export const normalizeEntityId = (value) => {
  if (value == null) return null;
  if (typeof value === 'object') return null;

  const normalized = toTrimmedString(value);
  if (!normalized || normalized === 'undefined' || normalized === 'null') {
    return null;
  }

  return normalized;
};

export const isValidInvoiceId = (value) => normalizeEntityId(value) !== null;

export const resolveInvoiceId = (payload) => {
  const invoice = payload?.data ?? payload ?? {};
  const candidates = [
    invoice?.id,
    invoice?.invoice_id,
    invoice?.invoice?.id,
    invoice?.invoice?.invoice_id,
    invoice?.invoice_id?.id,
    invoice?.invoice_id?.invoice_id,
    invoice,
  ];

  return candidates.map(normalizeEntityId).find(Boolean) || null;
};
