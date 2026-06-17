import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import apiClient from '@/lib/apiClient';
import {
  fetchAppConnections,
  fetchAppConnectionProviders,
  fetchMicrosoftConnections,
  startAppConnection,
  startMicrosoftConnection,
  startGitHubConnection,
  connectAppConnection,
  fetchGitHubRepositories,
  refreshAppConnection,
  deleteAppConnection,
  requestAppConnection,
} from '@/lib/appConnections';

vi.mock('@/lib/apiClient', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

const BASE = '/api/v1/app-connections';

describe('appConnections', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  describe('fetchAppConnections', () => {
    it('returns connections array from response', async () => {
      const connections = [{ id: '1' }, { id: '2' }];
      apiClient.get.mockResolvedValue({ data: { connections } });

      const result = await fetchAppConnections();

      expect(apiClient.get).toHaveBeenCalledWith(BASE);
      expect(result).toEqual(connections);
    });

    it('returns empty array when connections is not an array', async () => {
      apiClient.get.mockResolvedValue({ data: { connections: 'nope' } });
      expect(await fetchAppConnections()).toEqual([]);
    });

    it('returns empty array when data is missing', async () => {
      apiClient.get.mockResolvedValue({});
      expect(await fetchAppConnections()).toEqual([]);
    });
  });

  describe('fetchAppConnectionProviders', () => {
    it('returns providers array from response', async () => {
      const providers = [{ name: 'github' }];
      apiClient.get.mockResolvedValue({ data: { providers } });

      const result = await fetchAppConnectionProviders();

      expect(apiClient.get).toHaveBeenCalledWith(`${BASE}/providers`);
      expect(result).toEqual(providers);
    });

    it('returns empty array when providers missing', async () => {
      apiClient.get.mockResolvedValue({ data: {} });
      expect(await fetchAppConnectionProviders()).toEqual([]);
    });
  });

  describe('fetchMicrosoftConnections', () => {
    it('filters connections to microsoft provider only', async () => {
      apiClient.get.mockResolvedValue({
        data: {
          connections: [
            { id: 'a', provider: 'microsoft' },
            { id: 'b', provider: 'github' },
            { id: 'c', provider: 'microsoft' },
          ],
        },
      });

      const result = await fetchMicrosoftConnections();

      expect(apiClient.get).toHaveBeenCalledWith(BASE);
      expect(result).toEqual([
        { id: 'a', provider: 'microsoft' },
        { id: 'c', provider: 'microsoft' },
      ]);
    });

    it('returns empty array when no microsoft connections', async () => {
      apiClient.get.mockResolvedValue({
        data: { connections: [{ id: 'b', provider: 'github' }] },
      });
      expect(await fetchMicrosoftConnections()).toEqual([]);
    });
  });

  describe('startAppConnection', () => {
    it('posts with empty payload by default and returns auth_url', async () => {
      apiClient.post.mockResolvedValue({ data: { auth_url: 'https://auth' } });

      const result = await startAppConnection('github');

      expect(apiClient.post).toHaveBeenCalledWith(`${BASE}/github/start`, {});
      expect(result).toBe('https://auth');
    });

    it('includes return_path and setup in payload when provided', async () => {
      apiClient.post.mockResolvedValue({ data: { auth_url: 'https://auth2' } });

      const result = await startAppConnection('microsoft', {
        returnPath: '/back',
        setup: 'wizard',
      });

      expect(apiClient.post).toHaveBeenCalledWith(`${BASE}/microsoft/start`, {
        return_path: '/back',
        setup: 'wizard',
      });
      expect(result).toBe('https://auth2');
    });

    it('throws when auth_url is missing', async () => {
      apiClient.post.mockResolvedValue({ data: {} });

      await expect(startAppConnection('github')).rejects.toThrow(
        'Missing github auth URL'
      );
    });
  });

  describe('startMicrosoftConnection', () => {
    it('delegates to startAppConnection with microsoft provider', async () => {
      apiClient.post.mockResolvedValue({ data: { auth_url: 'ms-url' } });

      const result = await startMicrosoftConnection({ returnPath: '/x' });

      expect(apiClient.post).toHaveBeenCalledWith(`${BASE}/microsoft/start`, {
        return_path: '/x',
      });
      expect(result).toBe('ms-url');
    });

    it('works with no options', async () => {
      apiClient.post.mockResolvedValue({ data: { auth_url: 'ms-url2' } });
      expect(await startMicrosoftConnection()).toBe('ms-url2');
      expect(apiClient.post).toHaveBeenCalledWith(`${BASE}/microsoft/start`, {});
    });
  });

  describe('startGitHubConnection', () => {
    it('delegates to startAppConnection with github provider', async () => {
      apiClient.post.mockResolvedValue({ data: { auth_url: 'gh-url' } });

      const result = await startGitHubConnection({ setup: 'cfg' });

      expect(apiClient.post).toHaveBeenCalledWith(`${BASE}/github/start`, {
        setup: 'cfg',
      });
      expect(result).toBe('gh-url');
    });

    it('works with no options', async () => {
      apiClient.post.mockResolvedValue({ data: { auth_url: 'gh-url2' } });
      expect(await startGitHubConnection()).toBe('gh-url2');
      expect(apiClient.post).toHaveBeenCalledWith(`${BASE}/github/start`, {});
    });
  });

  describe('connectAppConnection', () => {
    it('posts payload and returns connection', async () => {
      const connection = { id: 'conn-1' };
      apiClient.post.mockResolvedValue({ data: { connection } });

      const payload = { code: 'abc' };
      const result = await connectAppConnection('github', payload);

      expect(apiClient.post).toHaveBeenCalledWith(`${BASE}/github/connect`, payload);
      expect(result).toEqual(connection);
    });

    it('returns null when connection missing', async () => {
      apiClient.post.mockResolvedValue({ data: {} });
      expect(await connectAppConnection('github', {})).toBeNull();
    });
  });

  describe('fetchGitHubRepositories', () => {
    it('fetches without query when no connectionId', async () => {
      const repositories = [{ name: 'repo' }];
      apiClient.get.mockResolvedValue({ data: { repositories } });

      const result = await fetchGitHubRepositories();

      expect(apiClient.get).toHaveBeenCalledWith(
        '/api/v1/pulse/app-connections/github/repositories'
      );
      expect(result).toEqual(repositories);
    });

    it('appends connection_id query param when connectionId provided', async () => {
      apiClient.get.mockResolvedValue({ data: { repositories: [] } });

      await fetchGitHubRepositories('conn 42');

      expect(apiClient.get).toHaveBeenCalledWith(
        '/api/v1/pulse/app-connections/github/repositories?connection_id=conn+42'
      );
    });

    it('returns empty array when repositories not an array', async () => {
      apiClient.get.mockResolvedValue({ data: { repositories: null } });
      expect(await fetchGitHubRepositories('c1')).toEqual([]);
    });
  });

  describe('refreshAppConnection', () => {
    it('posts to refresh endpoint with encoded id and returns connection', async () => {
      const connection = { id: 'r1' };
      apiClient.post.mockResolvedValue({ data: { connection } });

      const result = await refreshAppConnection('a/b c');

      expect(apiClient.post).toHaveBeenCalledWith(`${BASE}/a%2Fb%20c/refresh`);
      expect(result).toEqual(connection);
    });

    it('returns null when connection missing', async () => {
      apiClient.post.mockResolvedValue({ data: {} });
      expect(await refreshAppConnection('id1')).toBeNull();
    });
  });

  describe('deleteAppConnection', () => {
    it('deletes with encoded connection id', async () => {
      apiClient.delete.mockResolvedValue({});

      const result = await deleteAppConnection('id/with space');

      expect(apiClient.delete).toHaveBeenCalledWith(`${BASE}/id%2Fwith%20space`);
      expect(result).toBeUndefined();
    });
  });

  describe('requestAppConnection', () => {
    it('posts payload to request endpoint and returns full data', async () => {
      const data = { status: 'ok', detail: 'x' };
      apiClient.post.mockResolvedValue({ data });

      const payload = { action: 'do' };
      const result = await requestAppConnection('id 1', payload);

      expect(apiClient.post).toHaveBeenCalledWith(
        `${BASE}/id%201/request`,
        payload
      );
      expect(result).toEqual(data);
    });
  });
});
