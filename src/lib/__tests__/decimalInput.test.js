import { describe, expect, it } from 'vitest';

import { normalizeDecimalInput, parseDecimalInput, parseDecimalInputOrZero } from '../decimalInput';

describe('decimalInput', () => {
  describe('normalizeDecimalInput', () => {
    it('handles primitive and empty-like edge inputs', () => {
      expect(normalizeDecimalInput(123.45)).toBe('123.45');
      expect(normalizeDecimalInput(null)).toBeNull();
      expect(normalizeDecimalInput(undefined)).toBeNull();
      expect(normalizeDecimalInput('+')).toBeNull();
      expect(normalizeDecimalInput('.')).toBeNull();
      expect(normalizeDecimalInput('1234')).toBe('1234');
    });

    it('normalizes comma decimals', () => {
      expect(normalizeDecimalInput('12,50', { maxFractionDigits: 2 })).toBe('12.50');
      expect(normalizeDecimalInput(',5', { maxFractionDigits: 2 })).toBe('0.5');
    });

    it('normalizes grouped locale values', () => {
      expect(normalizeDecimalInput('1,234.56', { maxFractionDigits: 2 })).toBe('1234.56');
      expect(normalizeDecimalInput('1.234,56', { maxFractionDigits: 2 })).toBe('1234.56');
      expect(normalizeDecimalInput("1'234,56", { maxFractionDigits: 2 })).toBe('1234.56');
    });

    it('treats a single separator as grouping when fraction precision would be invalid', () => {
      expect(normalizeDecimalInput('1,234', { maxFractionDigits: 2 })).toBe('1234');
      expect(normalizeDecimalInput('1,234', { maxFractionDigits: '2' })).toBe('1.234');
      expect(normalizeDecimalInput('1.234.567', { maxFractionDigits: 2 })).toBe('1234567');
    });

    it('rejects malformed values', () => {
      expect(normalizeDecimalInput('1,,2', { maxFractionDigits: 2 })).toBeNull();
      expect(normalizeDecimalInput('abc', { maxFractionDigits: 2 })).toBeNull();
      expect(normalizeDecimalInput('', { maxFractionDigits: 2 })).toBeNull();
    });
  });

  describe('parseDecimalInput', () => {
    it('parses localized decimals into numbers', () => {
      expect(parseDecimalInput('83,5000', { maxFractionDigits: 4 })).toBe(83.5);
      expect(parseDecimalInput('1.234,56', { maxFractionDigits: 2 })).toBe(1234.56);
    });

    it('returns NaN for invalid values', () => {
      expect(Number.isNaN(parseDecimalInput('abc', { maxFractionDigits: 2 }))).toBe(true);
    });
  });

  describe('parseDecimalInputOrZero', () => {
    it('falls back to zero for invalid input', () => {
      expect(parseDecimalInputOrZero('bad', { maxFractionDigits: 2 })).toBe(0);
      expect(parseDecimalInputOrZero('12,5', { maxFractionDigits: 2 })).toBe(12.5);
    });
  });
});
