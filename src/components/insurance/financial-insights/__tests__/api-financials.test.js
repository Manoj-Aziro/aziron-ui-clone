import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  readJson: vi.fn(),
}));

vi.mock('@/utils/mockJsonApi', () => ({
  readJson: (...a) => mocks.readJson(...a),
}));

import { fetchBatchTrend, fetchLocationCost } from '../api-financials';

describe('api-financials', () => {
  beforeEach(() => {
    mocks.readJson.mockReset().mockResolvedValue([{ label: 'B1' }]);
  });

  it('fetchBatchTrend reads the batch-trend path', async () => {
    const res = await fetchBatchTrend();
    expect(mocks.readJson).toHaveBeenCalledWith('batch-trend');
    expect(res).toEqual([{ label: 'B1' }]);
  });

  it('fetchLocationCost reads the location-cost path', async () => {
    await fetchLocationCost();
    expect(mocks.readJson).toHaveBeenCalledWith('location-cost');
  });
});
