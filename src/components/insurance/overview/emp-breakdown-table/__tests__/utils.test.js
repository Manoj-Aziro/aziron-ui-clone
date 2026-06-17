import { describe, expect, it } from 'vitest';
import { getEmptyMessage, getSubtitle } from '../utils';

describe('getEmptyMessage', () => {
  it('returns search-specific message when search is non-empty', () => {
    const msg = getEmptyMessage({ search: 'john', employees: [{}], filterMode: 'batch' });
    expect(msg).toBe('No employees match "john".');
  });

  it('trims whitespace from search before matching', () => {
    const msg = getEmptyMessage({ search: '  alice  ', employees: [{}], filterMode: 'batch' });
    expect(msg).toBe('No employees match "alice".');
  });

  it('returns batch-specific empty message when employees array is empty in batch mode', () => {
    const msg = getEmptyMessage({ search: '', employees: [], filterMode: 'batch' });
    expect(msg).toBe('No employees match this batch.');
  });

  it('returns date-range empty message when employees array is empty in date mode', () => {
    const msg = getEmptyMessage({ search: '', employees: [], filterMode: 'date' });
    expect(msg).toBe('No employees match this date range.');
  });

  it('returns pending message when statusFilter is pending (batch mode)', () => {
    const msg = getEmptyMessage({
      search: '',
      employees: [{}],
      statusFilter: 'pending',
      filterMode: 'batch',
    });
    expect(msg).toBe('No pending employees in this batch.');
  });

  it('returns pending message with period when statusFilter is pending (date mode)', () => {
    const msg = getEmptyMessage({
      search: '',
      employees: [{}],
      statusFilter: 'pending',
      filterMode: 'date',
    });
    expect(msg).toBe('No pending employees in this period.');
  });

  it('returns completed message when statusFilter is completed (batch mode)', () => {
    const msg = getEmptyMessage({
      search: '',
      employees: [{}],
      statusFilter: 'completed',
      filterMode: 'batch',
    });
    expect(msg).toBe('No enrolled employees in this batch.');
  });

  it('returns missed message as fallback (batch mode)', () => {
    const msg = getEmptyMessage({
      search: '',
      employees: [{}],
      statusFilter: 'missed',
      filterMode: 'batch',
    });
    expect(msg).toBe('No employees who did not enroll in this batch.');
  });

  it('returns missed message as fallback (date mode)', () => {
    const msg = getEmptyMessage({
      search: '',
      employees: [{}],
      statusFilter: 'missed',
      filterMode: 'date',
    });
    expect(msg).toBe('No employees who did not enroll in this period.');
  });
});

describe('getSubtitle', () => {
  const batch = { label: 'Batch 4', dateRange: 'Apr 1 – May 18' };

  it('returns batch label and dateRange in batch mode', () => {
    const result = getSubtitle({ filterMode: 'batch', batch });
    expect(result).toBe('Batch 4 · Apr 1 – May 18');
  });

  it('returns date range in date mode', () => {
    const result = getSubtitle({
      filterMode: 'date',
      fromDate: '2026-04-01',
      toDate: '2026-05-18',
    });
    expect(result).toBe('2026-04-01 – 2026-05-18');
  });

  it('appends status filter label when provided', () => {
    const result = getSubtitle({ filterMode: 'batch', batch, statusFilterLabel: 'Enrolled' });
    expect(result).toBe('Batch 4 · Apr 1 – May 18 · Filter: Enrolled');
  });

  it('does not append filter label when statusFilterLabel is falsy', () => {
    const result = getSubtitle({ filterMode: 'batch', batch, statusFilterLabel: '' });
    expect(result).toBe('Batch 4 · Apr 1 – May 18');
  });

  it('uses "Batch" as fallback label when batch is not provided', () => {
    const result = getSubtitle({ filterMode: 'batch', batch: null });
    expect(result).toContain('Batch');
  });

  it('formats batchMonth into a short month-year label', () => {
    const result = getSubtitle({
      filterMode: 'batch',
      batch: { label: 'Batch 1', batchMonth: '2026-06-01' },
    });
    expect(result).toMatch(/Batch 1 · \w{3} 2026/);
  });

  it('returns the raw value when batchMonth is not a valid date', () => {
    const result = getSubtitle({
      filterMode: 'batch',
      batch: { label: 'Batch 1', batchMonth: 'not-a-date' },
    });
    expect(result).toBe('Batch 1 · not-a-date');
  });

  it('handles empty date strings in date mode', () => {
    const result = getSubtitle({ filterMode: 'date' });
    expect(result).toBe(' – ');
  });
});
