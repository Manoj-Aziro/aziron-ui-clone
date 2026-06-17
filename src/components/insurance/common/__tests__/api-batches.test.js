import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/lib/apiClient', () => ({
  default: { get: (...a) => apiMocks.get(...a) },
}));

import {
  fetchBatchConfigs,
  getMonthConfig,
  buildBatchConfig,
  getActiveBatchConfig,
  getBatchList,
  updateBatchConfigs,
} from '../api-batches';

const BATCHES_RESPONSE = {
  data: {
    batches: [
      { batch_name: 'batch_1', batch_month: '2026-04-01' },
      { batch_name: 'batch_2', batch_month: '2026-04-01' },
      { batch_name: 'batch_1', batch_month: '2026-05-01' },
      { batch_name: 'batch_2', batch_month: '2026-01-01' },
    ],
  },
};

describe('api-batches', () => {
  beforeEach(() => {
    apiMocks.get.mockReset();
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetchBatchConfigs builds nested structure + monthPickerData', async () => {
    apiMocks.get.mockResolvedValue(BATCHES_RESPONSE);
    const res = await fetchBatchConfigs();
    expect(res.data).toBeTruthy();
    expect(res.monthPickerData.minDate).toBeTruthy();
    expect(res.monthPickerData.maxDate).toBeTruthy();
    // year keys exist
    expect(Object.keys(res.data)).toContain('2026');
  });

  it('fetchBatchConfigs handles raw without data wrapper', async () => {
    apiMocks.get.mockResolvedValue({
      batches: [{ batch_name: 'batch_1', batch_month: '2026-06-01' }],
    });
    const res = await fetchBatchConfigs();
    expect(res.data['2026']).toBeTruthy();
  });

  it('fetchBatchConfigs handles empty batches', async () => {
    apiMocks.get.mockResolvedValue({ data: {} });
    const res = await fetchBatchConfigs();
    expect(res.data).toEqual({});
  });

  it('getMonthConfig returns config for matching date', async () => {
    apiMocks.get.mockResolvedValue(BATCHES_RESPONSE);
    const configs = await fetchBatchConfigs();
    const monthConfig = getMonthConfig(configs, '2026-04-15');
    expect(monthConfig).toBeTruthy();
    expect(monthConfig.batch_month).toBeTruthy();
  });

  it('getMonthConfig returns null for missing inputs', () => {
    expect(getMonthConfig(null, '2026-04-01')).toBeNull();
    expect(getMonthConfig({ data: {} }, null)).toBeNull();
    expect(getMonthConfig({ data: {} }, 'not-a-date')).toBeNull();
    expect(getMonthConfig({ data: {} }, '2026-04-01')).toBeNull();
  });

  it('buildBatchConfig builds a batch object', () => {
    const monthConfig = { batch_month: '2026-04-01', batch_1: 'batch_1' };
    const cfg = buildBatchConfig(monthConfig, 'batch_1');
    expect(cfg.id).toBe('batch_1');
    expect(cfg.label).toBe('Batch 1');
    expect(cfg.dateRange).toBeTruthy();
    expect(['upcoming', 'completed', 'active', 'unknown']).toContain(cfg.status);
  });

  it('buildBatchConfig returns null for invalid input', () => {
    expect(buildBatchConfig(null, 'batch_1')).toBeNull();
    expect(buildBatchConfig({ batch_month: '2026-04-01' }, null)).toBeNull();
    expect(buildBatchConfig({ batch_month: '2026-04-01' }, 'batch_9')).toBeNull();
  });

  it('buildBatchConfig handles missing batch_month (dateRange "-")', () => {
    const cfg = buildBatchConfig({ batch_1: 'batch_1' }, 'batch_1');
    expect(cfg.dateRange).toBe('-');
    expect(cfg.status).toBe('unknown');
  });

  it('getActiveBatchConfig combines getMonthConfig + buildBatchConfig', async () => {
    apiMocks.get.mockResolvedValue(BATCHES_RESPONSE);
    const configs = await fetchBatchConfigs();
    const active = getActiveBatchConfig(configs, 'batch_1', '2026-04-15');
    expect(active).toBeTruthy();
    expect(active.batchName).toBe('batch_1');
  });

  it('getActiveBatchConfig returns null with no config', () => {
    expect(getActiveBatchConfig(null, 'batch_1', '2026-04-01')).toBeNull();
  });

  it('getBatchList returns array passthrough', () => {
    const arr = [{ id: 'batch_1' }];
    expect(getBatchList(arr)).toBe(arr);
  });

  it('getBatchList returns [] for null', () => {
    expect(getBatchList(null)).toEqual([]);
    expect(getBatchList({})).toEqual([]);
  });

  it('getBatchList flattens and sorts configs', async () => {
    apiMocks.get.mockResolvedValue(BATCHES_RESPONSE);
    const configs = await fetchBatchConfigs();
    const list = getBatchList(configs);
    expect(Array.isArray(list)).toBe(true);
    expect(list.length).toBeGreaterThan(0);
    // sorted ascending by month
    for (let i = 1; i < list.length; i++) {
      expect(new Date(list[i].batchMonth).getTime()).toBeGreaterThanOrEqual(
        new Date(list[i - 1].batchMonth).getTime()
      );
    }
  });

  it('updateBatchConfigs echoes its argument', async () => {
    const data = { a: 1 };
    await expect(updateBatchConfigs(data)).resolves.toBe(data);
  });

  it('getBatchStatus branches via buildBatchConfig (upcoming/completed/active)', () => {
    const future = new Date(Date.now() + 1000 * 60 * 60 * 24 * 400).toISOString();
    const past = new Date(Date.now() - 1000 * 60 * 60 * 24 * 400).toISOString();
    const now = new Date().toISOString();
    expect(buildBatchConfig({ batch_month: future, batch_1: 'batch_1' }, 'batch_1').status).toBe(
      'upcoming'
    );
    expect(buildBatchConfig({ batch_month: past, batch_1: 'batch_1' }, 'batch_1').status).toBe(
      'completed'
    );
    expect(buildBatchConfig({ batch_month: now, batch_1: 'batch_1' }, 'batch_1').status).toBe(
      'active'
    );
  });
});
