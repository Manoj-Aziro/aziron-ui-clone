import { describe, it, expect } from 'vitest';
import {
  SELF_FIELDS,
  FAMILY_MEMBER_TYPES,
  MAX_FAMILY_MEMBERS,
  MAX_CHILDREN,
  SELF_SUMMARY_ROWS,
  SELF_MEMBER,
  formatCurrency,
  formatSubmissionDate,
  getInitials,
  createReferenceId,
} from '../constants';

describe('insurance-enrollment constants', () => {
  describe('exported constant values', () => {
    it('SELF_FIELDS has the expected labels with placeholder values', () => {
      expect(SELF_FIELDS).toEqual([
        { label: 'Date of Birth', value: '-' },
        { label: 'Age', value: '-' },
        { label: 'Premium', value: '-' },
      ]);
    });

    it('FAMILY_MEMBER_TYPES defines label/gender/relationship for each member', () => {
      expect(FAMILY_MEMBER_TYPES).toHaveLength(6);
      expect(FAMILY_MEMBER_TYPES).toEqual([
        { label: 'Father', gender: 'Male', relationship: 'father' },
        { label: 'Mother', gender: 'Female', relationship: 'mother' },
        { label: 'Husband', gender: 'Male', relationship: 'husband' },
        { label: 'Wife', gender: 'Female', relationship: 'wife' },
        { label: 'Son', gender: 'Male', relationship: 'son' },
        { label: 'Daughter', gender: 'Female', relationship: 'daughter' },
      ]);
      // every entry uses a consistent shape
      FAMILY_MEMBER_TYPES.forEach((entry) => {
        expect(Object.keys(entry).sort()).toEqual(['gender', 'label', 'relationship']);
        expect(['Male', 'Female']).toContain(entry.gender);
        expect(entry.relationship).toBe(entry.label.toLowerCase());
      });
    });

    it('exposes numeric maximums', () => {
      expect(MAX_FAMILY_MEMBERS).toBe(5);
      expect(MAX_CHILDREN).toBe(2);
    });

    it('SELF_SUMMARY_ROWS contains label/value tuples with placeholders', () => {
      expect(SELF_SUMMARY_ROWS).toEqual([
        ['Name (Gov. ID)', '-'],
        ['DOB', '-'],
        ['Age', '-'],
        ['Mobile', '-'],
        ['Premium', '-'],
      ]);
      SELF_SUMMARY_ROWS.forEach((row) => {
        expect(row).toHaveLength(2);
        expect(row[1]).toBe('-');
      });
    });

    it('SELF_MEMBER describes the default self member', () => {
      expect(SELF_MEMBER).toEqual({
        id: 'self-member',
        name: '-',
        dob: '-',
        gender: '-',
        relation: 'Employee (Self)',
      });
    });
  });

  describe('formatCurrency', () => {
    it('prefixes a rupee sign and groups using Indian locale', () => {
      const result = formatCurrency(1234567);
      expect(result.startsWith('₹')).toBe(true);
      expect(result).toBe('₹12,34,567');
    });

    it('formats zero', () => {
      expect(formatCurrency(0)).toBe('₹0');
    });

    it('formats small numbers without grouping separators', () => {
      expect(formatCurrency(500)).toBe('₹500');
    });

    it('handles negative amounts', () => {
      expect(formatCurrency(-2500)).toBe('₹-2,500');
    });
  });

  describe('formatSubmissionDate', () => {
    it('formats a date as day month year in en-GB', () => {
      const date = new Date('2026-06-17T10:00:00Z');
      expect(formatSubmissionDate(date)).toBe('17 June 2026');
    });

    it('formats a January date', () => {
      const date = new Date('2024-01-05T12:00:00Z');
      expect(formatSubmissionDate(date)).toBe('5 January 2024');
    });
  });

  describe('getInitials', () => {
    it('returns up to two uppercase initials from a full name', () => {
      expect(getInitials('John Doe')).toBe('JD');
    });

    it('uses only the first two words for longer names', () => {
      expect(getInitials('John Quincy Adams')).toBe('JQ');
    });

    it('uppercases lowercase input', () => {
      expect(getInitials('jane smith')).toBe('JS');
    });

    it('collapses repeated spaces via Boolean filter', () => {
      expect(getInitials('  alice   bob  ')).toBe('AB');
    });

    it('returns a single initial for a single-word name', () => {
      expect(getInitials('Madonna')).toBe('M');
    });

    it('returns empty string for empty input', () => {
      expect(getInitials('')).toBe('');
    });

    it('returns empty string for non-string input (null/undefined/number)', () => {
      expect(getInitials(null)).toBe('');
      expect(getInitials(undefined)).toBe('');
      expect(getInitials(42)).toBe('');
    });

    it('returns empty string for whitespace-only input', () => {
      expect(getInitials('   ')).toBe('');
    });
  });

  describe('createReferenceId', () => {
    it('builds an INS reference using the year and last 5 digits of the timestamp', () => {
      const date = new Date('2026-06-17T10:00:00Z');
      const expectedTail = String(date.getTime()).slice(-5);
      expect(createReferenceId(date)).toBe(`INS-2026-${expectedTail}`);
    });

    it('reflects a different year', () => {
      const date = new Date('2030-01-01T00:00:00Z');
      const expectedTail = String(date.getTime()).slice(-5);
      expect(createReferenceId(date)).toBe(`INS-2030-${expectedTail}`);
    });

    it('produces a string of the expected shape', () => {
      const date = new Date();
      expect(createReferenceId(date)).toMatch(/^INS-\d{4}-\d{5}$/);
    });
  });
});
