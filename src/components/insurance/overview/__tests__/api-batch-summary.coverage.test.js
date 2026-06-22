import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock apiClient default export with a get method.
vi.mock('@/lib/apiClient', () => ({
  default: { get: vi.fn() },
}));

import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';
import { DEP_COLORS } from '../../common/data';
import {
  transformBatchSummary,
  normalizeBatchMonth,
  fetchBatchSummary,
} from '../api-batch-summary';

describe('transformBatchSummary', () => {
  it('transforms a fully-populated response (response.data shape) including dependent mapping', () => {
    const response = {
      data: {
        batch_name: 'BATCH-A',
        total_count: 10,
        submitted_count: 6,
        total_premium: 1234,
        enrollment_coverage: 87.4,
        dependent_statistics: {
          husband: 1,
          wife: 2,
          father: 3,
          mother: 4,
          son: 5,
          daughter: 6,
        },
        enrollments: [
          {
            employee_id: 'e1',
            employee_name: 'Alice',
            department: 'Engineering',
            designation: 'SDE',
            enrollment_status: 'submitted',
            total_premium: 500,
            submitted_at: '2026-06-01',
            total_dependents: 4,
            dependents: ['husband', 'son', 'daughter', 'father'],
            email: 'alice@example.com',
          },
        ],
      },
    };

    const result = transformBatchSummary(response);

    // employees mapping
    expect(result.employees).toHaveLength(1);
    const emp = result.employees[0];
    expect(emp).toMatchObject({
      id: 'e1',
      name: 'Alice',
      dept: 'Engineering',
      status: 'approved',
      cost: 500,
      location: '',
      deadline: '2026-06-01',
      batch: 'BATCH-A',
      totalDependents: 4,
      email: 'alice@example.com',
      designation: 'SDE',
    });
    expect(emp.dependents).toEqual(['husband', 'son', 'daughter', 'father']);

    // employeeDependents counts: husband->spouse, son+daughter->children, father->father
    expect(result.employeeDependents.e1).toEqual({
      spouse: 1,
      father: 1,
      mother: 0,
      children: 2,
    });

    // metrics
    expect(result.metrics).toEqual({
      total: 10,
      completed: 6,
      pending: 4,
      missed: 0,
    });

    // rangePremium / perfPct (rounded)
    expect(result.rangePremium).toBe(1234);
    expect(result.perfPct).toBe(87);

    // depChartData uses summed stats and DEP_COLORS
    expect(result.depChartData).toEqual([
      { name: 'Spouse', value: 3, color: DEP_COLORS.spouse },
      { name: 'Father', value: 3, color: DEP_COLORS.father },
      { name: 'Mother', value: 4, color: DEP_COLORS.mother },
      { name: 'Children', value: 11, color: DEP_COLORS.children },
    ]);

    // batchInfo null when no config given
    expect(result.batchInfo).toBeNull();
  });

  it('falls back to designation for dept and maps non-submitted status / wife & mother deps', () => {
    const response = {
      // top-level (no .data wrapper)
      enrollments: [
        {
          employee_id: 'e2',
          employee_name: 'Bob',
          designation: 'Manager', // no department -> dept uses designation
          enrollment_status: 'pending',
          dependents: ['wife', 'mother'],
        },
      ],
    };

    const result = transformBatchSummary(response);
    const emp = result.employees[0];
    expect(emp.dept).toBe('Manager');
    expect(emp.status).toBe('not_accessed');
    expect(emp.cost).toBe(0);
    expect(emp.totalDependents).toBe(0);
    expect(emp.deadline).toBe('');
    // batch is undefined (no batch_name)
    expect(emp.batch).toBeUndefined();

    expect(result.employeeDependents.e2).toEqual({
      spouse: 1, // wife
      father: 0,
      mother: 1, // mother
      children: 0,
    });
  });

  it('handles unknown dependent types without counting them', () => {
    const response = {
      data: {
        enrollments: [
          {
            employee_id: 'e3',
            employee_name: 'Carol',
            dependents: ['cousin', 'pet'],
          },
        ],
      },
    };
    const result = transformBatchSummary(response);
    expect(result.employeeDependents.e3).toEqual({
      spouse: 0,
      father: 0,
      mother: 0,
      children: 0,
    });
  });

  it('returns empty/zeroed structures when response is null/empty', () => {
    const result = transformBatchSummary(null);
    expect(result.employees).toEqual([]);
    expect(result.employeeDependents).toEqual({});
    expect(result.metrics).toEqual({ total: 0, completed: 0, pending: 0, missed: 0 });
    expect(result.rangePremium).toBe(0);
    expect(result.perfPct).toBe(0);
    expect(result.depChartData).toEqual([
      { name: 'Spouse', value: 0, color: DEP_COLORS.spouse },
      { name: 'Father', value: 0, color: DEP_COLORS.father },
      { name: 'Mother', value: 0, color: DEP_COLORS.mother },
      { name: 'Children', value: 0, color: DEP_COLORS.children },
    ]);
    expect(result.batchInfo).toBeNull();
  });

  it('coerces non-array enrollments and missing dependent_statistics to safe defaults', () => {
    const result = transformBatchSummary({ data: { enrollments: 'not-an-array' } });
    expect(result.employees).toEqual([]);
    expect(result.employeeDependents).toEqual({});
    expect(result.depChartData[0].value).toBe(0);
  });

  it('merges batchConfig into batchInfo and overrides totalPremium', () => {
    const response = { data: { total_premium: 999 } };
    const batchConfig = { batch_name: 'CFG', totalPremium: 1, extra: 'keep' };
    const result = transformBatchSummary(response, batchConfig);
    expect(result.batchInfo).toEqual({
      batch_name: 'CFG',
      extra: 'keep',
      totalPremium: 999, // overridden from data.total_premium
    });
  });

  it('defaults totalPremium to 0 in batchInfo when no premium present', () => {
    const result = transformBatchSummary({ data: {} }, { id: 7 });
    expect(result.batchInfo).toEqual({ id: 7, totalPremium: 0 });
  });
});

describe('normalizeBatchMonth', () => {
  it('returns empty string for falsy input', () => {
    expect(normalizeBatchMonth('')).toBe('');
    expect(normalizeBatchMonth(null)).toBe('');
    expect(normalizeBatchMonth(undefined)).toBe('');
  });

  it('returns YYYY-MM unchanged when already in that format', () => {
    expect(normalizeBatchMonth('2026-06')).toBe('2026-06');
  });

  it('extracts YYYY-MM from ISO date strings', () => {
    expect(normalizeBatchMonth('2026-06-01T00:00:00Z')).toBe('2026-06');
    expect(normalizeBatchMonth('2026-12-31')).toBe('2026-12');
  });

  it('falls back to slice(0,7) for non-matching strings', () => {
    expect(normalizeBatchMonth('June2026xyz')).toBe('June202');
  });

  it('handles numeric input via String coercion fallback', () => {
    // 20260601 -> regex YYYY-MM fails, slice(0,7) -> '2026060'
    expect(normalizeBatchMonth(20260601)).toBe('2026060');
  });
});

describe('fetchBatchSummary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('throws when batchName is missing', async () => {
    await expect(fetchBatchSummary(undefined, '2026-06')).rejects.toThrow(
      'batch_name and batch_month are required'
    );
    expect(apiClient.get).not.toHaveBeenCalled();
  });

  it('throws when batchMonth is missing', async () => {
    await expect(fetchBatchSummary('BATCH-A', '')).rejects.toThrow(
      'batch_name and batch_month are required'
    );
    expect(apiClient.get).not.toHaveBeenCalled();
  });

  it('normalizes the month, builds the endpoint url and returns the response', async () => {
    const fakeResponse = { data: { batch_name: 'BATCH-A' } };
    apiClient.get.mockResolvedValueOnce(fakeResponse);

    const result = await fetchBatchSummary('BATCH-A', '2026-06-01T00:00:00Z');

    const expectedUrl = API_ENDPOINTS.GMI.ADMIN_BATCH_SUMMARY('BATCH-A', '2026-06');
    expect(apiClient.get).toHaveBeenCalledWith(expectedUrl);
    expect(result).toBe(fakeResponse);
  });

  it('propagates apiClient errors', async () => {
    apiClient.get.mockRejectedValueOnce(new Error('network down'));
    await expect(fetchBatchSummary('B', '2026-06')).rejects.toThrow('network down');
  });
});
