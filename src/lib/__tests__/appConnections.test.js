import { describe, expect, it, beforeEach, vi } from 'vitest';

const { apiClientMock } = vi.hoisted(() => ({
  apiClientMock: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('@/lib/apiClient', () => ({ default: apiClientMock }));

import {
  fetchAppConnections,
  fetchAppConnectionProviders,
  fetchMicrosoftConnections,
  startAppConnection,
  startMicrosoftConnection,
  connectAppConnection,
  startGitHubConnection,
  fetchGitHubRepositories,
  fetchGitHubAppRepositories,
  refreshAppConnection,
  deleteAppConnection,
  requestAppConnection,
} from '../appConnections';

const BASE = '/api/v1/app-connections';

describe('appConnections', () => {
  beforeEach(() => vi.clearAllMocks());

  describe('fetchAppConnections', () => {
    it('returns connections array', async () => {
      apiClientMock.get.mockResolvedValue({ data: { connections: [{ id: 'a' }] } });
      const res = await fetchAppConnections();
      expect(apiClientMock.get).toHaveBeenCalledWith(BASE);
      expect(res).toEqual([{ id: 'a' }]);
    });
    it('returns [] when not an array', async () => {
      apiClientMock.get.mockResolvedValue({ data: { connections: null } });
      expect(await fetchAppConnections()).toEqual([]);
    });
    it('returns [] when data missing', async () => {
      apiClientMock.get.mockResolvedValue({});
      expect(await fetchAppConnections()).toEqual([]);
    });
  });

  describe('fetchAppConnectionProviders', () => {
    it('returns providers array', async () => {
      apiClientMock.get.mockResolvedValue({ data: { providers: [{ id: 'p' }] } });
      const res = await fetchAppConnectionProviders();
      expect(apiClientMock.get).toHaveBeenCalledWith(`${BASE}/providers`);
      expect(res).toEqual([{ id: 'p' }]);
    });
    it('returns [] when missing', async () => {
      apiClientMock.get.mockResolvedValue({ data: {} });
      expect(await fetchAppConnectionProviders()).toEqual([]);
    });
  });

  describe('fetchMicrosoftConnections', () => {
    it('filters to microsoft provider', async () => {
      apiClientMock.get.mockResolvedValue({
        data: {
          connections: [
            { id: 'a', provider: 'microsoft' },
            { id: 'b', provider: 'github' },
          ],
        },
      });
      const res = await fetchMicrosoftConnections();
      expect(res).toEqual([{ id: 'a', provider: 'microsoft' }]);
    });
  });

  describe('startAppConnection', () => {
    it('posts payload with returnPath + setup and returns auth_url', async () => {
      apiClientMock.post.mockResolvedValue({ data: { auth_url: 'https://auth' } });
      const url = await startAppConnection('microsoft', { returnPath: '/back', setup: true });
      expect(apiClientMock.post).toHaveBeenCalledWith(`${BASE}/microsoft/start`, {
        return_path: '/back',
        setup: true,
      });
      expect(url).toBe('https://auth');
    });

    it('omits optional fields when not provided', async () => {
      apiClientMock.post.mockResolvedValue({ data: { auth_url: 'u' } });
      await startAppConnection('github');
      expect(apiClientMock.post).toHaveBeenCalledWith(`${BASE}/github/start`, {});
    });

    it('throws when auth_url missing', async () => {
      apiClientMock.post.mockResolvedValue({ data: {} });
      await expect(startAppConnection('microsoft')).rejects.toThrow('Missing microsoft auth URL');
    });
  });

  describe('start helpers delegate to startAppConnection', () => {
    it('startMicrosoftConnection', async () => {
      apiClientMock.post.mockResolvedValue({ data: { auth_url: 'm' } });
      expect(await startMicrosoftConnection({ returnPath: '/x' })).toBe('m');
      expect(apiClientMock.post).toHaveBeenCalledWith(`${BASE}/microsoft/start`, {
        return_path: '/x',
      });
    });
    it('startGitHubConnection', async () => {
      apiClientMock.post.mockResolvedValue({ data: { auth_url: 'g' } });
      expect(await startGitHubConnection()).toBe('g');
      expect(apiClientMock.post).toHaveBeenCalledWith(`${BASE}/github/start`, {});
    });
  });

  describe('connectAppConnection', () => {
    it('returns connection', async () => {
      apiClientMock.post.mockResolvedValue({ data: { connection: { id: 'c' } } });
      const res = await connectAppConnection('github', { code: '1' });
      expect(apiClientMock.post).toHaveBeenCalledWith(`${BASE}/github/connect`, { code: '1' });
      expect(res).toEqual({ id: 'c' });
    });
    it('returns null when connection missing', async () => {
      apiClientMock.post.mockResolvedValue({ data: {} });
      expect(await connectAppConnection('github', {})).toBeNull();
    });
  });

  describe('fetchGitHubRepositories', () => {
    it('appends connection_id query when provided', async () => {
      apiClientMock.get.mockResolvedValue({ data: { repositories: [{ id: 'r' }] } });
      const res = await fetchGitHubRepositories('conn-1');
      expect(apiClientMock.get).toHaveBeenCalledWith(
        '/api/v1/pulse/app-connections/github/repositories?connection_id=conn-1'
      );
      expect(res).toEqual([{ id: 'r' }]);
    });
    it('omits query when no connectionId, returns [] on missing repos', async () => {
      apiClientMock.get.mockResolvedValue({ data: {} });
      const res = await fetchGitHubRepositories();
      expect(apiClientMock.get).toHaveBeenCalledWith(
        '/api/v1/pulse/app-connections/github/repositories'
      );
      expect(res).toEqual([]);
    });
  });

  describe('fetchGitHubAppRepositories', () => {
    it('returns { repositories, githubConnectionRequired } object (not a bare array)', async () => {
      apiClientMock.get.mockResolvedValue({
        data: { repositories: [{ full_name: 'org/web' }], github_connection_required: true },
      });
      const res = await fetchGitHubAppRepositories('app 1');
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/github-app/app%201/repositories');
      expect(res).toEqual({
        repositories: [{ full_name: 'org/web' }],
        githubConnectionRequired: true,
      });
    });
    it('defaults to empty repositories + false flag when data missing', async () => {
      apiClientMock.get.mockResolvedValue({ data: {} });
      const res = await fetchGitHubAppRepositories('a');
      expect(res).toEqual({ repositories: [], githubConnectionRequired: false });
    });
    it('coerces a non-array repositories field to []', async () => {
      apiClientMock.get.mockResolvedValue({ data: { repositories: null } });
      const res = await fetchGitHubAppRepositories('a');
      expect(res.repositories).toEqual([]);
    });
  });

  describe('refreshAppConnection', () => {
    it('posts to refresh, returns connection', async () => {
      apiClientMock.post.mockResolvedValue({ data: { connection: { id: 'c' } } });
      const res = await refreshAppConnection('conn id');
      expect(apiClientMock.post).toHaveBeenCalledWith(`${BASE}/conn%20id/refresh`);
      expect(res).toEqual({ id: 'c' });
    });
    it('returns null when no connection', async () => {
      apiClientMock.post.mockResolvedValue({ data: {} });
      expect(await refreshAppConnection('c')).toBeNull();
    });
  });

  describe('deleteAppConnection', () => {
    it('deletes by encoded id', async () => {
      apiClientMock.delete.mockResolvedValue({});
      await deleteAppConnection('c/1');
      expect(apiClientMock.delete).toHaveBeenCalledWith(`${BASE}/c%2F1`);
    });
  });

  describe('requestAppConnection', () => {
    it('posts payload and returns res.data', async () => {
      apiClientMock.post.mockResolvedValue({ data: { ok: true } });
      const res = await requestAppConnection('c1', { foo: 'bar' });
      expect(apiClientMock.post).toHaveBeenCalledWith(`${BASE}/c1/request`, { foo: 'bar' });
      expect(res).toEqual({ ok: true });
    });
  });
});
