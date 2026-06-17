import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  readJson: vi.fn(),
  writeJson: vi.fn(),
}));

vi.mock('@/utils/mockJsonApi', () => ({
  readJson: (...a) => mocks.readJson(...a),
  writeJson: (...a) => mocks.writeJson(...a),
}));

import { fetchDocuments, updateDocuments } from '../api-documents';

describe('api-documents', () => {
  beforeEach(() => {
    mocks.readJson.mockReset().mockResolvedValue([{ id: 1 }]);
    mocks.writeJson.mockReset().mockResolvedValue({ saved: true });
  });

  it('fetchDocuments reads the documents path', async () => {
    const res = await fetchDocuments();
    expect(mocks.readJson).toHaveBeenCalledWith('documents');
    expect(res).toEqual([{ id: 1 }]);
  });

  it('updateDocuments writes to the documents path', async () => {
    const payload = [{ id: 2 }];
    const res = await updateDocuments(payload);
    expect(mocks.writeJson).toHaveBeenCalledWith('documents', payload);
    expect(res).toEqual({ saved: true });
  });
});
