import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  getBatchTriplet,
  getFilteredEmployees,
  buildLocationOverviewData,
  isPastEnrollmentDeadline,
  isEnrollmentClosed,
  getOverviewStatus,
  fmtCurrency,
} from '../utils';

describe('getBatchTriplet', () => {
  const batches = [
    { id: 1, label: 'Batch 1' },
    { id: 2, label: 'Batch 2' },
    { id: 3, label: 'Batch 3' },
  ];

  it('returns correct index and neighbours for a middle element', () => {
    const result = getBatchTriplet(2, batches);
    expect(result.index).toBe(1);
    expect(result.previous).toEqual({ id: 1, label: 'Batch 1' });
    expect(result.current).toEqual({ id: 2, label: 'Batch 2' });
    expect(result.next).toEqual({ id: 3, label: 'Batch 3' });
  });

  it('returns null previous for the first batch', () => {
    const result = getBatchTriplet(1, batches);
    expect(result.previous).toBeNull();
    expect(result.current).toEqual({ id: 1, label: 'Batch 1' });
    expect(result.next).toEqual({ id: 2, label: 'Batch 2' });
  });

  it('returns null next for the last batch', () => {
    const result = getBatchTriplet(3, batches);
    expect(result.next).toBeNull();
    expect(result.previous).toEqual({ id: 2, label: 'Batch 2' });
    expect(result.current).toEqual({ id: 3, label: 'Batch 3' });
  });

  it('falls back to the last element when activeBatchId is not found', () => {
    const result = getBatchTriplet(99, batches);
    expect(result.index).toBe(2);
    expect(result.current).toEqual({ id: 3, label: 'Batch 3' });
  });

  it('returns all nulls for an empty batches array', () => {
    const result = getBatchTriplet(1, []);
    expect(result.current).toBeNull();
    expect(result.previous).toBeNull();
    expect(result.next).toBeNull();
  });
});

describe('getFilteredEmployees', () => {
  const employees = [
    { id: 1, batch: 3, deadline: '2026-03-31' },
    { id: 2, batch: 4, deadline: '2026-04-30' },
    { id: 3, batch: 4, deadline: '2026-04-15' },
    { id: 4, batch: 5, deadline: '2026-05-31' },
  ];

  it('filters by batch number in batch mode', () => {
    const result = getFilteredEmployees({
      filterMode: 'batch',
      activeBatch: 4,
      employees,
    });
    expect(result).toHaveLength(2);
    expect(result.map((e) => e.id)).toEqual([2, 3]);
  });

  it('filters by date range in date mode', () => {
    const result = getFilteredEmployees({
      filterMode: 'date',
      fromDate: new Date('2026-04-01'),
      toDate: new Date('2026-04-30'),
      employees,
    });
    expect(result.map((e) => e.id)).toEqual([2, 3]);
  });

  it('returns empty array when no employees match the batch', () => {
    const result = getFilteredEmployees({ filterMode: 'batch', activeBatch: 99, employees });
    expect(result).toHaveLength(0);
  });
});

describe('isPastEnrollmentDeadline', () => {
  it('returns false for a future date', () => {
    expect(isPastEnrollmentDeadline('2099-12-31')).toBe(false);
  });

  it('returns true for a past date', () => {
    expect(isPastEnrollmentDeadline('2000-01-01')).toBe(true);
  });

  it('returns false when dateStr is falsy', () => {
    expect(isPastEnrollmentDeadline(null)).toBe(false);
    expect(isPastEnrollmentDeadline('')).toBe(false);
    expect(isPastEnrollmentDeadline(undefined)).toBe(false);
  });
});

describe('isEnrollmentClosed', () => {
  it('returns true when batch status is completed', () => {
    const emp = { deadline: '2099-12-31' };
    const batch = { status: 'completed', endDate: '2099-12-31' };
    expect(isEnrollmentClosed(emp, batch)).toBe(true);
  });

  it('returns true when batch endDate is past', () => {
    const emp = { deadline: '2099-12-31' };
    const batch = { status: 'active', endDate: '2000-01-01' };
    expect(isEnrollmentClosed(emp, batch)).toBe(true);
  });

  it('returns false when batch endDate is future', () => {
    const emp = { deadline: '2099-12-31' };
    const batch = { status: 'active', endDate: '2099-12-31' };
    expect(isEnrollmentClosed(emp, batch)).toBe(false);
  });

  it('uses employee deadline when no batch is provided', () => {
    const emp = { deadline: '2000-01-01' };
    expect(isEnrollmentClosed(emp, null)).toBe(true);
  });

  it('returns false when employee deadline is in the future and no batch', () => {
    const emp = { deadline: '2099-12-31' };
    expect(isEnrollmentClosed(emp, null)).toBe(false);
  });
});

describe('getOverviewStatus', () => {
  it('returns completed when status is approved', () => {
    expect(getOverviewStatus('approved', false)).toBe('completed');
    expect(getOverviewStatus('approved', true)).toBe('completed');
  });

  it('returns missed when enrollment is closed and status is not_accessed', () => {
    expect(getOverviewStatus('not_accessed', true)).toBe('missed');
  });

  it('returns missed when enrollment is closed and status is closed', () => {
    expect(getOverviewStatus('closed', true)).toBe('missed');
  });

  it('returns pending when enrollment is open', () => {
    expect(getOverviewStatus('not_accessed', false)).toBe('pending');
    expect(getOverviewStatus('closed', false)).toBe('pending');
  });

  it('returns pending for any unknown status', () => {
    expect(getOverviewStatus('unknown', true)).toBe('pending');
  });
});

describe('fmtCurrency', () => {
  it('formats values below 1000 as plain rupee', () => {
    expect(fmtCurrency(500)).toBe('₹500');
  });

  it('formats thousands as k', () => {
    expect(fmtCurrency(5000)).toBe('₹5k');
  });

  it('formats lakhs as L', () => {
    expect(fmtCurrency(200000)).toBe('₹2.00L');
  });

  it('formats crores as Cr', () => {
    expect(fmtCurrency(20000000)).toBe('₹2.00Cr');
  });
});

describe('buildLocationOverviewData', () => {
  it('groups employees by location and counts statuses', () => {
    const employees = [
      { id: 1, location: 'Bangalore', status: 'approved', cost: 5000, deadline: '2099-12-31' },
      { id: 2, location: 'Bangalore', status: 'not_accessed', cost: 0, deadline: '2099-12-31' },
    ];
    const batch = { status: 'active', endDate: '2099-12-31' };
    const result = buildLocationOverviewData(employees, { batch, filterMode: 'batch' });

    expect(result).toHaveLength(1);
    const blr = result[0];
    expect(blr.location).toBe('Bangalore');
    expect(blr.short).toBe('BLR');
    expect(blr.completed).toBe(1);
    expect(blr.pending).toBe(1);
    expect(blr.total).toBe(2);
    expect(blr.cost).toBe(5000);
  });

  it('sorts locations by total employees descending', () => {
    const employees = [
      { id: 1, location: 'Chennai', status: 'approved', cost: 1000, deadline: '2099-12-31' },
      { id: 2, location: 'Bangalore', status: 'approved', cost: 1000, deadline: '2099-12-31' },
      { id: 3, location: 'Bangalore', status: 'approved', cost: 1000, deadline: '2099-12-31' },
    ];
    const result = buildLocationOverviewData(employees, { batch: null, filterMode: 'date' });
    expect(result[0].location).toBe('Bangalore');
    expect(result[1].location).toBe('Chennai');
  });

  it('uses Unknown for employees without a location', () => {
    const employees = [{ id: 1, status: 'approved', cost: 0, deadline: '2099-12-31' }];
    const result = buildLocationOverviewData(employees, { batch: null, filterMode: 'date' });
    expect(result[0].location).toBe('Unknown');
  });
});
