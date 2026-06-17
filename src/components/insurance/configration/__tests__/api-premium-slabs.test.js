import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  readJson: vi.fn(),
  writeJson: vi.fn(),
}));

vi.mock('@/utils/mockJsonApi', () => ({
  readJson: (...a) => mocks.readJson(...a),
  writeJson: (...a) => mocks.writeJson(...a),
}));

import { fetchPremiumSlabs, updatePremiumSlabs } from '../api-premium-slabs';

describe('api-premium-slabs', () => {
  beforeEach(() => {
    mocks.readJson.mockReset().mockResolvedValue([{ slab: 1 }]);
    mocks.writeJson.mockReset().mockResolvedValue({ saved: true });
  });

  it('fetchPremiumSlabs reads the premium-slabs path', async () => {
    const res = await fetchPremiumSlabs();
    expect(mocks.readJson).toHaveBeenCalledWith('premium-slabs');
    expect(res).toEqual([{ slab: 1 }]);
  });

  it('updatePremiumSlabs writes to the premium-slabs path', async () => {
    const payload = [{ slab: 2 }];
    const res = await updatePremiumSlabs(payload);
    expect(mocks.writeJson).toHaveBeenCalledWith('premium-slabs', payload);
    expect(res).toEqual({ saved: true });
  });
});
