import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  readJson: vi.fn(),
  writeJson: vi.fn(),
}));

vi.mock('@/utils/mockJsonApi', () => ({
  readJson: (...a) => mocks.readJson(...a),
  writeJson: (...a) => mocks.writeJson(...a),
}));

import { fetchInsurerDetails, updateInsurerDetails } from '../api';

describe('configration api (insurer-default)', () => {
  beforeEach(() => {
    mocks.readJson.mockReset().mockResolvedValue({ name: 'Acme' });
    mocks.writeJson.mockReset().mockResolvedValue({ saved: true });
  });

  it('fetchInsurerDetails reads the insurer-default path', async () => {
    const res = await fetchInsurerDetails();
    expect(mocks.readJson).toHaveBeenCalledWith('insurer-default');
    expect(res).toEqual({ name: 'Acme' });
  });

  it('updateInsurerDetails writes to the insurer-default path', async () => {
    const payload = { name: 'Beta' };
    const res = await updateInsurerDetails(payload);
    expect(mocks.writeJson).toHaveBeenCalledWith('insurer-default', payload);
    expect(res).toEqual({ saved: true });
  });
});
