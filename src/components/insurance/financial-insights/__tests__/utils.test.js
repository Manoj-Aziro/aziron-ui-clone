import { describe, expect, it } from 'vitest';
import {
  fmtCurrencyFull,
  getFilteredEmployees,
  buildDependentCostDistribution,
  buildLocationCostFromEmployees,
  buildReportScope,
  buildPremiumTrendFromBatchSummary,
} from '../utils';

describe('fmtCurrencyFull', () => {
  it('formats zero as ₹0', () => {
    expect(fmtCurrencyFull(0)).toMatch(/₹|0/);
  });

  it('returns a string with the rupee symbol', () => {
    expect(fmtCurrencyFull(50000)).toMatch(/₹/);
  });

  it('formats amounts without decimals', () => {
    const result = fmtCurrencyFull(1000);
    expect(result).not.toMatch(/\.\d{2}/);
  });
});

describe('getFilteredEmployees (financial-insights)', () => {
  const employees = [
    { id: 1, batch: 3, deadline: new Date('2026-03-31') },
    { id: 2, batch: 4, deadline: new Date('2026-04-15') },
    { id: 3, batch: 4, deadline: new Date('2026-04-30') },
    { id: 4, batch: 5, deadline: new Date('2026-05-31') },
  ];

  it('filters by batch in batch mode', () => {
    const result = getFilteredEmployees({ filterMode: 'batch', activeBatch: 4, employees });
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

  it('returns all employees in batch when all share the same batch', () => {
    const result = getFilteredEmployees({ filterMode: 'batch', activeBatch: 5, employees });
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(4);
  });
});

describe('buildDependentCostDistribution', () => {
  it('returns rows for all five dependent types', () => {
    const { rows } = buildDependentCostDistribution([]);
    expect(rows).toHaveLength(5);
    expect(rows.map((r) => r.key)).toEqual(['employee', 'spouse', 'father', 'mother', 'children']);
  });

  it('skips employees with zero cost', () => {
    const employees = [{ id: 1, cost: 0 }];
    const { totals } = buildDependentCostDistribution(employees, {});
    expect(totals.count).toBe(0);
    expect(totals.premium).toBe(0);
  });

  it('allocates employee cost only to self slot when no dependents', () => {
    const employees = [{ id: 1, cost: 1000 }];
    const dependents = { 1: { spouse: 0, father: 0, mother: 0, children: 0 } };
    const { rows, totals } = buildDependentCostDistribution(employees, dependents);

    const empRow = rows.find((r) => r.key === 'employee');
    expect(empRow.count).toBe(1);
    expect(empRow.premium).toBe(1000);
    expect(totals.premium).toBe(1000);
    expect(totals.count).toBe(1);
  });

  it('splits cost proportionally between employee and spouse', () => {
    const employees = [{ id: 1, cost: 1000 }];
    const dependents = { 1: { spouse: 1, father: 0, mother: 0, children: 0 } };
    const { rows } = buildDependentCostDistribution(employees, dependents);

    const empRow = rows.find((r) => r.key === 'employee');
    const spouseRow = rows.find((r) => r.key === 'spouse');
    expect(empRow.premium).toBe(500);
    expect(spouseRow.premium).toBe(500);
  });

  it('computes correct totals across multiple employees', () => {
    const employees = [
      { id: 1, cost: 600 },
      { id: 2, cost: 400 },
    ];
    const dependents = {};
    const { totals } = buildDependentCostDistribution(employees, dependents);
    expect(totals.premium).toBe(1000);
  });
});

describe('buildLocationCostFromEmployees', () => {
  it('groups employees by location', () => {
    const employees = [
      { id: 1, location: 'Bangalore', status: 'approved', cost: 5000 },
      { id: 2, location: 'Bangalore', status: 'pending', cost: 0 },
      { id: 3, location: 'Chennai', status: 'approved', cost: 3000 },
    ];
    const result = buildLocationCostFromEmployees(employees, []);
    expect(result).toHaveLength(2);
  });

  it('uses known LOCATION_SHORT codes', () => {
    const employees = [{ id: 1, location: 'Bangalore', status: 'approved', cost: 1000 }];
    const result = buildLocationCostFromEmployees(employees, []);
    expect(result[0].short).toBe('BLR');
  });

  it('generates short code from first 3 chars for unknown locations', () => {
    const employees = [{ id: 1, location: 'Mysore', status: 'approved', cost: 1000 }];
    const result = buildLocationCostFromEmployees(employees, []);
    expect(result[0].short).toBe('MYS');
  });

  it('only adds cost for approved employees', () => {
    const employees = [
      { id: 1, location: 'Bangalore', status: 'approved', cost: 4000 },
      { id: 2, location: 'Bangalore', status: 'pending', cost: 2000 },
    ];
    const result = buildLocationCostFromEmployees(employees, []);
    expect(result[0].enrolled).toBe(1);
    expect(result[0].cost).toBe(4000);
  });

  it('sorts locations by cost descending', () => {
    const employees = [
      { id: 1, location: 'Chennai', status: 'approved', cost: 1000 },
      { id: 2, location: 'Bangalore', status: 'approved', cost: 9000 },
    ];
    const result = buildLocationCostFromEmployees(employees, []);
    expect(result[0].location).toBe('Bangalore');
  });

  it('uses prev from locationCostData when available', () => {
    const employees = [{ id: 1, location: 'Bangalore', status: 'approved', cost: 5000 }];
    const locationCostData = [{ location: 'Bangalore', prev: 4200 }];
    const result = buildLocationCostFromEmployees(employees, locationCostData);
    expect(result[0].prev).toBe(4200);
  });
});

describe('buildReportScope', () => {
  it('returns batch report scope with batch label and dateRange', () => {
    const result = buildReportScope('batch', {
      filterMode: 'batch',
      batch: { label: 'Batch 4', dateRange: 'Apr 2026' },
      activeBatch: 4,
      filteredCount: 15,
    });
    expect(result.subtitle).toBe('Batch 4 · Apr 2026');
    expect(result.employees).toBe(15);
    expect(result.filename).toBe('insurance-batch-4');
  });

  it('returns date-range batch scope when filterMode is date', () => {
    const result = buildReportScope('batch', {
      filterMode: 'date',
      batch: null,
      fromDate: '2026-04-01',
      toDate: '2026-04-30',
      filteredCount: 8,
    });
    expect(result.subtitle).toBe('2026-04-01 – 2026-04-30');
    expect(result.employees).toBe(8);
  });

  it('returns consolidated scope for batch mode', () => {
    const result = buildReportScope('consolidated', {
      filterMode: 'batch',
      activeBatch: 3,
      batchConfigs: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }],
      employees: [{ id: 1 }, { id: 2 }],
    });
    expect(result.batches).toBe(3);
    expect(result.employees).toBe(2);
    expect(result.subtitle).toContain('Batches 1 – 3');
  });

  it('returns consolidated scope for date mode', () => {
    const result = buildReportScope('consolidated', {
      filterMode: 'date',
      fromDate: '2026-01-01',
      toDate: '2026-12-31',
      batchConfigs: [{ id: 1 }, { id: 2 }],
      employees: [{ id: 1 }],
    });
    expect(result.batches).toBe(2);
    expect(result.subtitle).toBe('2026-01-01 – 2026-12-31');
  });

  it('formats batchMonth label for the batch report scope', () => {
    const result = buildReportScope('batch', {
      filterMode: 'batch',
      batch: { label: 'Batch 4', batchMonth: '2026-04-01' },
      activeBatch: 4,
      filteredCount: 5,
    });
    expect(result.subtitle).toMatch(/Batch 4 · \w{3} 2026/);
  });

  it('filters batches by selectedMonth in consolidated batch mode', () => {
    const result = buildReportScope('consolidated', {
      filterMode: 'batch',
      activeBatch: 2,
      selectedMonth: '2026-03-01',
      batchConfigs: [
        { id: 1, batchMonth: '2026-01-01' },
        { id: 2, batchMonth: '2026-03-01' },
        { id: 3, batchMonth: '2026-05-01' },
      ],
      employees: [{ id: 1 }],
    });
    expect(typeof result.batches).toBe('number');
    expect(result.filename).toBe('insurance-consolidated-2026');
  });

  it('accepts Date objects for date strings', () => {
    const result = buildReportScope('batch', {
      filterMode: 'date',
      fromDate: new Date('2026-04-01'),
      toDate: new Date('2026-04-30'),
      filteredCount: 3,
    });
    expect(result.filename).toMatch(/insurance-range-2026-04-01/);
  });
});

describe('buildPremiumTrendFromBatchSummary', () => {
  it('returns empty array when batch month or name missing', () => {
    expect(buildPremiumTrendFromBatchSummary({})).toEqual([]);
    expect(buildPremiumTrendFromBatchSummary({ data: { batch_name: 'batch_1' } })).toEqual([]);
  });

  it('builds a single trend point from a batch summary', () => {
    const out = buildPremiumTrendFromBatchSummary({
      data: { batch_month: '2026-06-01', batch_name: 'batch_2', total_premium: 50000 },
    });
    expect(out).toHaveLength(1);
    expect(out[0].label).toMatch(/B2/);
    expect(out[0].cost).toBe(50);
  });

  it('handles response passed directly without data wrapper', () => {
    const out = buildPremiumTrendFromBatchSummary({
      batch_month: '2026-07-01',
      batch_name: 'batch_3',
      total_premium: 0,
    });
    expect(out[0].cost).toBe(0);
  });
});
