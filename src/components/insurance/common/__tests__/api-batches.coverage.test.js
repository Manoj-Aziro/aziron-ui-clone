import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock the apiClient default export with a get() spy.
const mockGet = vi.fn();
vi.mock('@/lib/apiClient', () => ({
  default: {
    get: (...args) => mockGet(...args),
  },
}));

// Mock constants so we control the endpoint and avoid the heavy real module.
vi.mock('@/constants', () => ({
  API_ENDPOINTS: {
    GMI: {
      ADMIN_BATCHES: '/admin/batches',
    },
  },
}));

import {
  fetchBatchConfigs,
  getMonthConfig,
  buildBatchConfig,
  getActiveBatchConfig,
  getBatchList,
  updateBatchConfigs,
} from '@/components/insurance/common/api-batches';

beforeEach(() => {
  mockGet.mockReset();
});

describe('fetchBatchConfigs', () => {
  it('calls the ADMIN_BATCHES endpoint', async () => {
    mockGet.mockResolvedValue({ data: { batches: [] } });
    await fetchBatchConfigs();
    expect(mockGet).toHaveBeenCalledWith('/admin/batches');
  });

  it('returns empty data + null monthPickerData when there are no batches', async () => {
    mockGet.mockResolvedValue({ data: { batches: [] } });
    const res = await fetchBatchConfigs();
    expect(res.data).toEqual({});
    expect(res.monthPickerData).toEqual({
      minDate: null,
      maxDate: null,
      value: null,
      latestBatch: null,
    });
  });

  it('handles a non-array batches value as empty', async () => {
    mockGet.mockResolvedValue({ data: { batches: 'not-an-array' } });
    const res = await fetchBatchConfigs();
    expect(res.data).toEqual({});
  });

  it('falls back to response (no .data) when response.data is absent', async () => {
    // response.data is undefined => uses `response` itself, which has batches.
    mockGet.mockResolvedValue({ batches: [] });
    const res = await fetchBatchConfigs();
    expect(res.data).toEqual({});
  });

  it('falls back to {} when response is null', async () => {
    mockGet.mockResolvedValue(null);
    const res = await fetchBatchConfigs();
    expect(res.data).toEqual({});
    expect(res.monthPickerData.value).toBeNull();
  });

  it('initializes monthPickerData from the first batch and builds nested data', async () => {
    mockGet.mockResolvedValue({
      data: {
        batches: [
          { batch_name: 'batch_1', batch_month: '2024-01-15' },
        ],
      },
    });
    const res = await fetchBatchConfigs();

    expect(res.monthPickerData.value).toBe('2024-01-15');
    expect(res.monthPickerData.minDate).toBe('2024-01-15');
    expect(res.monthPickerData.maxDate).toBe('2024-01-15');
    expect(res.monthPickerData.latestBatch).toBe('batch_1');

    // Nested structure: { year: { month: { batch_month, batch_1 } } }
    const month = getMonthConfig(res, '2024-01-15');
    expect(month).toMatchObject({
      batch_month: '2024-01-15',
      batch_1: 'batch_1',
    });
  });

  it('updates minDate/maxDate across multiple batches', async () => {
    mockGet.mockResolvedValue({
      data: {
        batches: [
          { batch_name: 'batch_1', batch_month: '2024-06-15' },
          { batch_name: 'batch_1', batch_month: '2024-01-15' }, // earlier => updates minDate
          { batch_name: 'batch_2', batch_month: '2024-12-15' }, // later => updates maxDate
        ],
      },
    });
    const res = await fetchBatchConfigs();
    expect(res.monthPickerData.minDate).toBe('2024-01-15');
    expect(res.monthPickerData.maxDate).toBe('2024-12-15');

    // Three distinct months populated.
    expect(getMonthConfig(res, '2024-06-15')).toMatchObject({ batch_1: 'batch_1' });
    expect(getMonthConfig(res, '2024-01-15')).toMatchObject({ batch_1: 'batch_1' });
    expect(getMonthConfig(res, '2024-12-15')).toMatchObject({ batch_2: 'batch_2' });
  });

  it('advances value to past/now batches and sets latestBatch to batch_2 when applicable', async () => {
    // First batch is far in the past (initializer). Second batch is also past but
    // later than the current value AND <= now, so value advances; batch_2 => latestBatch updates.
    mockGet.mockResolvedValue({
      data: {
        batches: [
          { batch_name: 'batch_1', batch_month: '2000-01-15' },
          { batch_name: 'batch_2', batch_month: '2000-06-15' },
        ],
      },
    });
    const res = await fetchBatchConfigs();
    expect(res.monthPickerData.value).toBe('2000-06-15');
    expect(res.monthPickerData.latestBatch).toBe('batch_2');
  });

  it('keeps prior latestBatch when the advancing batch is not batch_2', async () => {
    mockGet.mockResolvedValue({
      data: {
        batches: [
          { batch_name: 'batch_1', batch_month: '2000-01-15' },
          { batch_name: 'batch_1', batch_month: '2000-06-15' }, // advances value but not batch_2
        ],
      },
    });
    const res = await fetchBatchConfigs();
    expect(res.monthPickerData.value).toBe('2000-06-15');
    // latestBatch stays as the original (batch_1 from the initializer)
    expect(res.monthPickerData.latestBatch).toBe('batch_1');
  });

  it('does not advance value for future batches (> now)', async () => {
    const futureYear = new Date().getFullYear() + 5;
    mockGet.mockResolvedValue({
      data: {
        batches: [
          { batch_name: 'batch_1', batch_month: '2000-01-15' },
          { batch_name: 'batch_2', batch_month: `${futureYear}-06-15` }, // future => value not advanced
        ],
      },
    });
    const res = await fetchBatchConfigs();
    expect(res.monthPickerData.value).toBe('2000-01-15');
    // maxDate still tracks the latest batch month even if value doesn't advance.
    expect(res.monthPickerData.maxDate).toBe(`${futureYear}-06-15`);
  });

  it('merges multiple batches within the same month into one config entry', async () => {
    mockGet.mockResolvedValue({
      data: {
        batches: [
          { batch_name: 'batch_1', batch_month: '2024-03-10' },
          { batch_name: 'batch_2', batch_month: '2024-03-20' },
        ],
      },
    });
    const res = await fetchBatchConfigs();
    const month = getMonthConfig(res, '2024-03-10');
    expect(month).toMatchObject({
      batch_1: 'batch_1',
      batch_2: 'batch_2',
    });
    // First-seen batch_month wins for the merged month config.
    expect(month.batch_month).toBe('2024-03-10');
  });
});

describe('getMonthConfig', () => {
  const configs = {
    data: {
      2024: {
        Jan: { batch_month: '2024-01-15', batch_1: 'batch_1' },
      },
    },
  };

  it('returns null when batchConfigs has no data', () => {
    expect(getMonthConfig(null, '2024-01-15')).toBeNull();
    expect(getMonthConfig({}, '2024-01-15')).toBeNull();
  });

  it('returns null when no date provided', () => {
    expect(getMonthConfig(configs, null)).toBeNull();
  });

  it('returns null for an invalid date', () => {
    expect(getMonthConfig(configs, 'not-a-date')).toBeNull();
  });

  it('returns the matching month config', () => {
    expect(getMonthConfig(configs, '2024-01-15')).toMatchObject({ batch_1: 'batch_1' });
  });

  it('returns null when year/month is not present', () => {
    expect(getMonthConfig(configs, '2025-08-15')).toBeNull();
  });
});

describe('buildBatchConfig', () => {
  it('returns null when monthConfig is missing', () => {
    expect(buildBatchConfig(null, 'batch_1')).toBeNull();
  });

  it('returns null when batchName is missing', () => {
    expect(buildBatchConfig({ batch_1: 'batch_1' }, undefined)).toBeNull();
  });

  it('returns null when the named batch is absent from the month config', () => {
    expect(buildBatchConfig({ batch_2: 'batch_2' }, 'batch_1')).toBeNull();
  });

  it('builds a full config with formatted label, date range and status', () => {
    const monthConfig = { batch_1: 'batch_1', batch_month: '2024-01-15' };
    const built = buildBatchConfig(monthConfig, 'batch_1');
    expect(built).toMatchObject({
      id: 'batch_1',
      label: 'Batch 1', // underscores -> spaces, title-cased
      batchName: 'batch_1',
      batchMonth: '2024-01-15',
    });
    // date range is the end-of-month "Mon Year" formatting
    expect(built.dateRange).toMatch(/Jan 2024/);
    expect(['upcoming', 'active', 'completed', 'unknown']).toContain(built.status);
  });

  it('marks past batch months as completed', () => {
    const built = buildBatchConfig({ batch_1: 'batch_1', batch_month: '2000-01-15' }, 'batch_1');
    expect(built.status).toBe('completed');
  });

  it('marks far-future batch months as upcoming', () => {
    const futureYear = new Date().getFullYear() + 5;
    const built = buildBatchConfig(
      { batch_1: 'batch_1', batch_month: `${futureYear}-01-15` },
      'batch_1'
    );
    expect(built.status).toBe('upcoming');
  });

  it('marks the current month as active', () => {
    const now = new Date();
    const monthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-15`;
    const built = buildBatchConfig({ batch_1: 'batch_1', batch_month: monthStr }, 'batch_1');
    expect(built.status).toBe('active');
  });

  it('formats a missing batch_month date range as "-"', () => {
    const built = buildBatchConfig({ batch_1: 'batch_1', batch_month: '' }, 'batch_1');
    // empty batch_month => formatBatchDateRange returns '-', getBatchStatus returns 'unknown'
    expect(built.dateRange).toBe('-');
    expect(built.status).toBe('unknown');
  });

  it('returns the raw value when batch_month is an unparseable date string', () => {
    const built = buildBatchConfig(
      { batch_1: 'batch_1', batch_month: 'garbage-date' },
      'batch_1'
    );
    expect(built.dateRange).toBe('garbage-date');
  });
});

describe('getActiveBatchConfig', () => {
  const configs = {
    data: {
      2024: {
        Jan: { batch_month: '2024-01-15', batch_1: 'batch_1' },
      },
    },
  };

  it('returns the built config for an existing batch + date', () => {
    const built = getActiveBatchConfig(configs, 'batch_1', '2024-01-15');
    expect(built).toMatchObject({ id: 'batch_1', batchName: 'batch_1' });
  });

  it('returns null when the month config cannot be found', () => {
    expect(getActiveBatchConfig(configs, 'batch_1', '2030-05-15')).toBeNull();
  });

  it('returns null when batch is not in the found month', () => {
    expect(getActiveBatchConfig(configs, 'batch_2', '2024-01-15')).toBeNull();
  });
});

describe('getBatchList', () => {
  it('returns the array as-is when given an array', () => {
    const arr = [{ id: 'batch_1' }];
    expect(getBatchList(arr)).toBe(arr);
  });

  it('returns an empty array when there is no data', () => {
    expect(getBatchList(null)).toEqual([]);
    expect(getBatchList({})).toEqual([]);
  });

  it('flattens nested data into a sorted batch list', () => {
    const configs = {
      data: {
        2024: {
          Dec: { batch_month: '2024-12-15', batch_2: 'batch_2' },
          Jan: { batch_month: '2024-01-15', batch_1: 'batch_1', batch_2: 'batch_2' },
        },
      },
    };
    const list = getBatchList(configs);
    // Jan has batch_1 + batch_2 (2 entries), Dec has batch_2 (1 entry) => 3 total
    expect(list).toHaveLength(3);
    // sorted ascending by batchMonth
    expect(list[0].batchMonth).toBe('2024-01-15');
    expect(list[list.length - 1].batchMonth).toBe('2024-12-15');
    // every entry is a fully built config
    list.forEach((b) => {
      expect(b).toHaveProperty('id');
      expect(b).toHaveProperty('label');
      expect(b).toHaveProperty('status');
    });
  });

  it('skips batch keys that are not present in a month config', () => {
    const configs = {
      data: {
        2024: {
          Feb: { batch_month: '2024-02-15' }, // no batch_1/batch_2 keys
        },
      },
    };
    expect(getBatchList(configs)).toEqual([]);
  });
});

describe('updateBatchConfigs', () => {
  it('echoes back the provided data (placeholder implementation)', async () => {
    const payload = { foo: 'bar' };
    await expect(updateBatchConfigs(payload)).resolves.toBe(payload);
  });
});
