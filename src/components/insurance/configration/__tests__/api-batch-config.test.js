import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  readJson: vi.fn(),
  writeJson: vi.fn(),
}));

vi.mock('@/utils/mockJsonApi', () => ({
  readJson: (...a) => mocks.readJson(...a),
  writeJson: (...a) => mocks.writeJson(...a),
}));

import { fetchBatchConfig, updateBatchConfig } from '../api-batch-config';

describe('api-batch-config', () => {
  beforeEach(() => {
    mocks.readJson.mockReset().mockResolvedValue({ ok: true });
    mocks.writeJson.mockReset().mockResolvedValue({ saved: true });
  });

  it('fetchBatchConfig reads the batch-config path', async () => {
    const res = await fetchBatchConfig();
    expect(mocks.readJson).toHaveBeenCalledWith('batch-config');
    expect(res).toEqual({ ok: true });
  });

  it('updateBatchConfig writes to the batch-config path', async () => {
    const payload = { duration: 30 };
    const res = await updateBatchConfig(payload);
    expect(mocks.writeJson).toHaveBeenCalledWith('batch-config', payload);
    expect(res).toEqual({ saved: true });
  });
});
