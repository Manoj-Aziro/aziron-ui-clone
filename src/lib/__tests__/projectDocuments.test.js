import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getValidAccessToken: vi.fn(),
  getBackendBaseUrl: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  getValidAccessToken: (...a) => mocks.getValidAccessToken(...a),
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: (...a) => mocks.getBackendBaseUrl(...a),
}));

import { deleteProjectDocument } from '../projectDocuments';

describe('deleteProjectDocument', () => {
  beforeEach(() => {
    mocks.getValidAccessToken.mockReset().mockResolvedValue('tok-1');
    mocks.getBackendBaseUrl.mockReset().mockReturnValue('https://api.test');
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('issues an authenticated DELETE to the document endpoint', async () => {
    globalThis.fetch.mockResolvedValue({ ok: true, status: 200 });

    await expect(deleteProjectDocument('p1', 'd1')).resolves.toBeUndefined();

    expect(globalThis.fetch).toHaveBeenCalledWith(
      'https://api.test/api/v1/ar/projects/p1/documents/d1',
      {
        method: 'DELETE',
        headers: { Authorization: 'Bearer tok-1' },
      }
    );
  });

  it('treats a 204 No Content response as success', async () => {
    globalThis.fetch.mockResolvedValue({ ok: false, status: 204 });
    await expect(deleteProjectDocument('p1', 'd1')).resolves.toBeUndefined();
  });

  it('throws the server-provided error message on failure', async () => {
    globalThis.fetch.mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ error: 'boom on server' }),
    });
    await expect(deleteProjectDocument('p1', 'd1')).rejects.toThrow('boom on server');
  });

  it('throws a status-based message when the body has no error field', async () => {
    globalThis.fetch.mockResolvedValue({
      ok: false,
      status: 404,
      json: () => Promise.resolve({}),
    });
    await expect(deleteProjectDocument('p1', 'd1')).rejects.toThrow('Delete failed (404)');
  });

  it('falls back to a status message when the error body is not JSON', async () => {
    globalThis.fetch.mockResolvedValue({
      ok: false,
      status: 502,
      json: () => Promise.reject(new Error('not json')),
    });
    await expect(deleteProjectDocument('p1', 'd1')).rejects.toThrow('Delete failed (502)');
  });
});
