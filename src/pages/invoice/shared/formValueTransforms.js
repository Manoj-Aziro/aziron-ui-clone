import { parseDecimalInput } from '@/lib/decimalInput';

export const toTrimmedString = (value) => String(value ?? '').trim();

export const toIsoDateStart = (value) => {
  const date = toTrimmedString(value);
  return date ? `${date}T00:00:00Z` : undefined;
};

export const toInputDate = (value) => {
  const normalized = toTrimmedString(value);
  return normalized ? normalized.slice(0, 10) : '';
};

export const toOptionalNumber = (value) => {
  if (value === '' || value === null || value === undefined) return undefined;

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

export const toOptionalDecimal = (value, options) => {
  if (value === '' || value === null || value === undefined) return undefined;

  const parsed = parseDecimalInput(value, options);
  return Number.isFinite(parsed) ? parsed : undefined;
};
