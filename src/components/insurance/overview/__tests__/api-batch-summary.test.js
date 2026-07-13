import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  default: { get: (...a) => mocks.get(...a) },
}));

vi.mock('@/constants', () => ({
  API_ENDPOINTS: {
    GMI: {
      ADMIN_BATCH_SUMMARY: (name, month) => `/gmi/summary?name=${name}&month=${month}`,
    },
  },
}));

vi.mock('../../common/data', () => ({
  DEP_COLORS: { spouse: '#s', father: '#f', mother: '#m', children: '#c' },
}));

import {
  transformBatchSummary,
  normalizeBatchMonth,
  fetchBatchSummary,
} from '../api-batch-summary';

describe('normalizeBatchMonth', () => {
  it('returns empty string for falsy input', () => {
    expect(normalizeBatchMonth('')).toBe('');
    expect(normalizeBatchMonth(null)).toBe('');
  });

  it('passes through YYYY-MM format', () => {
    expect(normalizeBatchMonth('2026-06')).toBe('2026-06');
  });

  it('extracts YYYY-MM from ISO strings', () => {
    expect(normalizeBatchMonth('2026-06-01T00:00:00Z')).toBe('2026-06');
  });

  it('slices the first 7 chars when no match', () => {
    expect(normalizeBatchMonth('20260601')).toBe('2026060');
  });
});

describe('transformBatchSummary', () => {
  const response = {
    data: {
      batch_name: 'batch_1',
      batch_month: '2026-06',
      total_count: 10,
      submitted_count: 6,
      total_premium: 50000,
      enrollment_coverage: 60.4,
      dependent_statistics: {
        husband: 2,
        wife: 1,
        father: 3,
        mother: 4,
        son: 2,
        daughter: 1,
      },
      enrollments: [
        {
          employee_id: 'e1',
          employee_name: 'Alice',
          department: 'Eng',
          enrollment_status: 'submitted',
          total_premium: 1000,
          submitted_at: '2026-06-02',
          total_dependents: 3,
          dependents: ['husband', 'son', 'father'],
          email: 'a@x.com',
          designation: 'Dev',
        },
        {
          employee_id: 'e2',
          employee_name: 'Bob',
          designation: 'QA',
          enrollment_status: 'pending',
          dependents: ['wife', 'daughter', 'mother'],
        },
      ],
    },
  };

  it('maps employees and statuses', () => {
    const out = transformBatchSummary(response);
    expect(out.employees).toHaveLength(2);
    expect(out.employees[0].status).toBe('approved');
    expect(out.employees[1].status).toBe('not_accessed');
    expect(out.employees[1].dept).toBe('QA');
  });

  it('counts dependents per employee', () => {
    const out = transformBatchSummary(response);
    expect(out.employeeDependents.e1).toEqual({
      spouse: 1,
      father: 1,
      mother: 0,
      children: 1,
    });
    expect(out.employeeDependents.e2.spouse).toBe(1);
    expect(out.employeeDependents.e2.children).toBe(1);
    expect(out.employeeDependents.e2.mother).toBe(1);
  });

  it('computes metrics and chart data', () => {
    const out = transformBatchSummary(response);
    expect(out.metrics).toEqual({ total: 10, completed: 6, pending: 4, missed: 0 });
    expect(out.perfPct).toBe(60);
    expect(out.depChartData[0].value).toBe(3);
    expect(out.depChartData[3].value).toBe(3);
  });

  it('builds batchInfo when a config is provided', () => {
    const out = transformBatchSummary(response, { label: 'B1' });
    expect(out.batchInfo).toEqual({ label: 'B1', totalPremium: 50000 });
  });

  it('returns null batchInfo without a config', () => {
    const out = transformBatchSummary(response);
    expect(out.batchInfo).toBeNull();
  });

  it('handles empty/undefined response shapes', () => {
    const out = transformBatchSummary(undefined);
    expect(out.employees).toEqual([]);
    expect(out.metrics.total).toBe(0);
    const out2 = transformBatchSummary({ enrollments: [{ employee_id: 'x' }] });
    expect(out2.employees[0].status).toBe('not_accessed');
  });
});

describe('fetchBatchSummary', () => {
  beforeEach(() => {
    mocks.get.mockReset().mockResolvedValue({ data: { ok: true } });
  });

  it('throws when params missing', async () => {
    await expect(fetchBatchSummary()).rejects.toThrow();
    await expect(fetchBatchSummary('b1')).rejects.toThrow();
  });

  it('calls apiClient.get with the built url', async () => {
    const res = await fetchBatchSummary('batch_1', '2026-06-01T00:00:00Z');
    expect(mocks.get).toHaveBeenCalledWith('/gmi/summary?name=batch_1&month=2026-06');
    expect(res).toEqual({ data: { ok: true } });
  });
});
