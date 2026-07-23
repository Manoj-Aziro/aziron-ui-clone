import { toTrimmedString } from './formValueTransforms';

export const toCodeToken = (value) =>
  toTrimmedString(value)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

export const createRandomCodeToken = (length = 4) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const charCount = chars.length;
  let result = '';

  if (
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    const randomValues = new Uint32Array(length);
    globalThis.crypto.getRandomValues(randomValues);
    for (let i = 0; i < length; i += 1) {
      result += chars[randomValues[i] % charCount];
    }
    return result;
  }

  throw new Error(
    'Web Crypto API is required to generate secure project code tokens. ' +
      'A cryptographically secure random source is unavailable in this runtime.'
  );
};

export const normalizeProjectCode = (value) =>
  toTrimmedString(value)
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 50);

export const generateProjectCode = ({ projectName, customerName, randomToken }) => {
  const customerToken = toCodeToken(customerName).slice(0, 3) || 'CUS';
  const projectToken = toCodeToken(projectName).slice(0, 5) || 'PROJ';
  const suffixToken = toCodeToken(randomToken).slice(0, 4) || createRandomCodeToken(4);

  return `${customerToken}-${projectToken}-${suffixToken}`;
};
