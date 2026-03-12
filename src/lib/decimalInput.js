const GROUPING_SEPARATOR_REGEX = /[\s\u00A0\u202F'’]/g;
const ALLOWED_DECIMAL_INPUT_REGEX = /^[+-]?[\d.,]+$/;

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

const countOccurrences = (value, target) =>
  Array.from(value).reduce((count, char) => count + (char === target ? 1 : 0), 0);

const hasInvalidSeparatorPlacement = (segments, occurrenceCount) => {
  if (segments.length === 0) return true;

  return segments.some((segment, index) => {
    if (segment !== '') return false;
    if (occurrenceCount === 1 && (index === 0 || index === segments.length - 1)) {
      return false;
    }
    return true;
  });
};

const shouldTreatSeparatorAsGrouping = (value, separator, maxFractionDigits) => {
  if (!Number.isInteger(maxFractionDigits) || maxFractionDigits < 0) {
    return false;
  }

  const segments = value.split(separator);

  if (segments.length === 2) {
    return segments[1].length > maxFractionDigits;
  }

  if (segments.length > 2) {
    return segments.slice(1).every((segment) => segment.length === 3);
  }

  return false;
};

export function normalizeDecimalInput(value, options = {}) {
  if (isFiniteNumber(value)) {
    return String(value);
  }

  if (value == null) {
    return null;
  }

  const { maxFractionDigits } = options;
  const compactValue = String(value).trim().replace(GROUPING_SEPARATOR_REGEX, '');

  if (
    !compactValue ||
    !ALLOWED_DECIMAL_INPUT_REGEX.test(compactValue) ||
    !/\d/.test(compactValue)
  ) {
    return null;
  }

  const sign = compactValue.startsWith('-') ? '-' : '';
  const unsignedValue = compactValue.replace(/^[+-]/, '');

  if (!unsignedValue || !/\d/.test(unsignedValue)) {
    return null;
  }

  const lastDotIndex = unsignedValue.lastIndexOf('.');
  const lastCommaIndex = unsignedValue.lastIndexOf(',');
  const decimalSeparatorIndex = Math.max(lastDotIndex, lastCommaIndex);

  if (decimalSeparatorIndex === -1) {
    return `${sign}${unsignedValue}`;
  }

  const decimalSeparator = unsignedValue[decimalSeparatorIndex];
  const separatorCount = countOccurrences(unsignedValue, decimalSeparator);
  const segments = unsignedValue.split(decimalSeparator);

  if (hasInvalidSeparatorPlacement(segments, separatorCount)) {
    return null;
  }

  if (
    lastDotIndex === -1 || lastCommaIndex === -1
      ? shouldTreatSeparatorAsGrouping(unsignedValue, decimalSeparator, maxFractionDigits)
      : false
  ) {
    return `${sign}${unsignedValue.replace(/[.,]/g, '')}`;
  }

  const integerPart = unsignedValue.slice(0, decimalSeparatorIndex).replace(/[.,]/g, '');
  const fractionPart = unsignedValue.slice(decimalSeparatorIndex + 1).replace(/[.,]/g, '');

  if (!integerPart && !fractionPart) {
    return null;
  }

  const normalizedIntegerPart = integerPart || '0';
  return fractionPart
    ? `${sign}${normalizedIntegerPart}.${fractionPart}`
    : `${sign}${normalizedIntegerPart}`;
}

export function parseDecimalInput(value, options = {}) {
  const normalizedValue = normalizeDecimalInput(value, options);

  if (normalizedValue == null) {
    return Number.NaN;
  }

  const parsedValue = Number(normalizedValue);
  return Number.isFinite(parsedValue) ? parsedValue : Number.NaN;
}

export function parseDecimalInputOrZero(value, options = {}) {
  const parsedValue = parseDecimalInput(value, options);
  return Number.isFinite(parsedValue) ? parsedValue : 0;
}
