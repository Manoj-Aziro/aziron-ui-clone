import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  readJson: vi.fn(),
  writeJson: vi.fn(),
}));

vi.mock('@/utils/mockJsonApi', () => ({
  readJson: (...a) => mocks.readJson(...a),
  writeJson: (...a) => mocks.writeJson(...a),
}));

import { fetchDefaultCoverage, updateDefaultCoverage } from '../api-default-coverage';

describe('api-default-coverage', () => {
  beforeEach(() => {
    mocks.readJson.mockReset().mockResolvedValue({ ok: true });
    mocks.writeJson.mockReset().mockResolvedValue({ saved: true });
  });

  it('fetchDefaultCoverage reads the default-coverage path', async () => {
    const res = await fetchDefaultCoverage();
    expect(mocks.readJson).toHaveBeenCalledWith('default-coverage');
    expect(res).toEqual({ ok: true });
  });

  it('updateDefaultCoverage writes to the default-coverage path', async () => {
    const payload = { amount: 500000 };
    const res = await updateDefaultCoverage(payload);
    expect(mocks.writeJson).toHaveBeenCalledWith('default-coverage', payload);
    expect(res).toEqual({ saved: true });
  });
});
