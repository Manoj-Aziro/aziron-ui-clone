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
  it('exposes static config arrays/objects', () => {
    expect(Array.isArray(SELF_FIELDS)).toBe(true);
    expect(FAMILY_MEMBER_TYPES).toHaveLength(6);
    expect(FAMILY_MEMBER_TYPES[0]).toMatchObject({
      label: 'Father',
      gender: 'Male',
      relationship: 'father',
    });
    expect(MAX_FAMILY_MEMBERS).toBe(5);
    expect(MAX_CHILDREN).toBe(2);
    expect(SELF_SUMMARY_ROWS[0]).toEqual(['Name (Gov. ID)', '-']);
    expect(SELF_MEMBER.relation).toBe('Employee (Self)');
  });

  it('formatCurrency formats with rupee symbol and grouping', () => {
    expect(formatCurrency(1000)).toContain('1,000');
    expect(formatCurrency(0)).toContain('0');
    expect(formatCurrency(1234567)).toContain('12,34,567');
  });

  it('formatSubmissionDate formats a date in en-GB long form', () => {
    const result = formatSubmissionDate(new Date('2026-01-15T00:00:00Z'));
    expect(result).toMatch(/January/);
    expect(result).toMatch(/2026/);
  });

  it('getInitials returns up to two uppercase initials', () => {
    expect(getInitials('John Doe')).toBe('JD');
    expect(getInitials('alice bob carol')).toBe('AB');
    expect(getInitials('madonna')).toBe('M');
    expect(getInitials('')).toBe('');
    expect(getInitials(null)).toBe('');
    expect(getInitials(123)).toBe('');
  });

  it('getInitials ignores extra whitespace between and around words', () => {
    // Multiple/leading/trailing spaces are filtered out via filter(Boolean)
    expect(getInitials('  jane   mary  ')).toBe('JM');
    expect(getInitials('   ')).toBe('');
    expect(getInitials(undefined)).toBe('');
  });

  it('createReferenceId builds an INS- prefixed id with year', () => {
    const date = new Date('2026-06-15T12:00:00Z');
    const id = createReferenceId(date);
    expect(id.startsWith('INS-2026-')).toBe(true);
  });
});
