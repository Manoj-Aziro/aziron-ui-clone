import { describe, expect, it, beforeEach, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  authFetch: vi.fn(),
  getValidAccessToken: vi.fn(),
  getBackendBaseUrl: vi.fn(() => 'https://api.example.test/'),
}));

vi.mock('@/lib/apiClient', () => ({
  authFetch: (...args) => mocks.authFetch(...args),
  getValidAccessToken: (...args) => mocks.getValidAccessToken(...args),
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: (...args) => mocks.getBackendBaseUrl(...args),
}));

vi.mock('@/constants/canvas-constants', () => ({
  CANVAS_API_BASE: '/api/v1/pulse/canvas',
}));

import { canvasApi, canvasPreviewUrl, studioAppUrl, studioIdeUrl } from '../canvasApiService';

const makeResponse = ({ ok = true, status = 200, text = '', json } = {}) => ({
  ok,
  status,
  text: vi.fn().mockResolvedValue(text),
  json: vi.fn().mockResolvedValue(json),
});

describe('canvasApiService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBackendBaseUrl.mockReturnValue('https://api.example.test/');
  });

  describe('canvasApi.request based methods', () => {
    it('listModels GETs the models endpoint and parses JSON', async () => {
      mocks.authFetch.mockResolvedValue(
        makeResponse({ text: JSON.stringify({ models: ['a'] }) })
      );

      const result = await canvasApi.listModels();

      expect(result).toEqual({ models: ['a'] });
      const [url, options] = mocks.authFetch.mock.calls[0];
      // base url trailing slash stripped + path
      expect(url).toBe('https://api.example.test/api/v1/pulse/canvas/models');
      expect(options.headers['Content-Type']).toBe('application/json');
    });

    it('listProjects hits the projects endpoint', async () => {
      mocks.authFetch.mockResolvedValue(makeResponse({ text: '[]' }));
      const result = await canvasApi.listProjects();
      expect(result).toEqual([]);
      expect(mocks.authFetch.mock.calls[0][0]).toBe(
        'https://api.example.test/api/v1/pulse/canvas/projects'
      );
    });

    it('createProject POSTs prompt and model', async () => {
      mocks.authFetch.mockResolvedValue(makeResponse({ text: '{"id":"p1"}' }));
      const result = await canvasApi.createProject('build me', 'sonnet');
      expect(result).toEqual({ id: 'p1' });
      const [, options] = mocks.authFetch.mock.calls[0];
      expect(options.method).toBe('POST');
      expect(JSON.parse(options.body)).toEqual({ prompt: 'build me', model: 'sonnet' });
    });

    it('getProject / getMessages / getFiles build per-id urls', async () => {
      mocks.authFetch.mockResolvedValue(makeResponse({ text: '{}' }));
      await canvasApi.getProject('p9');
      expect(mocks.authFetch.mock.calls[0][0]).toContain('/projects/p9');

      mocks.authFetch.mockResolvedValue(makeResponse({ text: '{}' }));
      await canvasApi.getMessages('p9');
      expect(mocks.authFetch.mock.calls[1][0]).toContain('/projects/p9/messages');

      mocks.authFetch.mockResolvedValue(makeResponse({ text: '{}' }));
      await canvasApi.getFiles('p9');
      expect(mocks.authFetch.mock.calls[2][0]).toContain('/projects/p9/files');
    });

    it('sendMessage POSTs prompt and model to the messages endpoint', async () => {
      mocks.authFetch.mockResolvedValue(makeResponse({ text: '{}' }));
      await canvasApi.sendMessage('p1', 'hello', 'opus');
      const [url, options] = mocks.authFetch.mock.calls[0];
      expect(url).toContain('/projects/p1/messages');
      expect(options.method).toBe('POST');
      expect(JSON.parse(options.body)).toEqual({ prompt: 'hello', model: 'opus' });
    });

    it('getFileContent URL-encodes the path query param', async () => {
      mocks.authFetch.mockResolvedValue(makeResponse({ text: '{}' }));
      await canvasApi.getFileContent('p1', 'src/a b.js');
      expect(mocks.authFetch.mock.calls[0][0]).toContain(
        '/files/content?path=src%2Fa%20b.js'
      );
    });

    it('host / getHost / publish / deleteProject use correct methods', async () => {
      mocks.authFetch.mockResolvedValue(makeResponse({ text: '{}' }));
      await canvasApi.host('p1');
      expect(mocks.authFetch.mock.calls[0][1].method).toBe('POST');

      mocks.authFetch.mockResolvedValue(makeResponse({ text: '{}' }));
      await canvasApi.getHost('p1');
      // getHost has no method override (defaults to GET)
      expect(mocks.authFetch.mock.calls[1][1].method).toBeUndefined();

      mocks.authFetch.mockResolvedValue(makeResponse({ text: '{}' }));
      await canvasApi.publish('p1');
      expect(mocks.authFetch.mock.calls[2][1].method).toBe('POST');

      mocks.authFetch.mockResolvedValue(makeResponse({ text: '{}' }));
      await canvasApi.deleteProject('p1');
      expect(mocks.authFetch.mock.calls[3][1].method).toBe('DELETE');
    });

    it('startStudioSession includes model only when provided', async () => {
      mocks.authFetch.mockResolvedValue(makeResponse({ text: '{}' }));
      await canvasApi.startStudioSession('p1', { task: 'do it', model: 'm1' });
      expect(JSON.parse(mocks.authFetch.mock.calls[0][1].body)).toEqual({
        task: 'do it',
        model: 'm1',
      });

      mocks.authFetch.mockResolvedValue(makeResponse({ text: '{}' }));
      await canvasApi.startStudioSession('p1', { task: 'only task' });
      expect(JSON.parse(mocks.authFetch.mock.calls[1][1].body)).toEqual({ task: 'only task' });

      mocks.authFetch.mockResolvedValue(makeResponse({ text: '{}' }));
      await canvasApi.startStudioSession('p1');
      expect(JSON.parse(mocks.authFetch.mock.calls[2][1].body)).toEqual({ task: undefined });
    });

    it('getAppStatus hits the session app status path', async () => {
      mocks.authFetch.mockResolvedValue(makeResponse({ text: '{}' }));
      await canvasApi.getAppStatus('sess-1');
      expect(mocks.authFetch.mock.calls[0][0]).toContain(
        '/api/v1/pulse/sessions/sess-1/app/status'
      );
    });

    it('returns null payload when the response body is empty', async () => {
      mocks.authFetch.mockResolvedValue(makeResponse({ text: '' }));
      const result = await canvasApi.listModels();
      expect(result).toBeNull();
    });

    it('throws when an ok Canvas API response is not JSON', async () => {
      mocks.authFetch.mockResolvedValue(makeResponse({ text: 'not-json' }));
      await expect(canvasApi.listModels()).rejects.toThrow(
        'Canvas request returned a non-JSON response'
      );
    });

    it('throws using the payload error when response is not ok', async () => {
      mocks.authFetch.mockResolvedValue(
        makeResponse({ ok: false, status: 500, text: '{"error":"server boom"}' })
      );
      await expect(canvasApi.listModels()).rejects.toThrow('server boom');
    });

    it('throws a generic message when not ok and no payload error', async () => {
      mocks.authFetch.mockResolvedValue(makeResponse({ ok: false, status: 404, text: '' }));
      await expect(canvasApi.listModels()).rejects.toThrow('Canvas request failed (404)');
    });
  });

  describe('getPublished (publicRequest)', () => {
    let originalFetch;
    beforeEach(() => {
      originalFetch = global.fetch;
    });

    it('uses unauthenticated fetch and returns parsed json', async () => {
      global.fetch = vi.fn().mockResolvedValue(
        makeResponse({ ok: true, json: { slug: 'demo' } })
      );
      const result = await canvasApi.getPublished('demo dash');
      expect(result).toEqual({ slug: 'demo' });
      expect(global.fetch.mock.calls[0][0]).toContain('/by-slug/demo%20dash');
      global.fetch = originalFetch;
    });

    it('throws when the public response is not ok', async () => {
      global.fetch = vi.fn().mockResolvedValue(makeResponse({ ok: false, status: 503 }));
      await expect(canvasApi.getPublished('demo')).rejects.toThrow(
        'Canvas request failed (503)'
      );
      global.fetch = originalFetch;
    });
  });

  describe('canvasPreviewUrl', () => {
    it('returns null when previewPath is empty', async () => {
      expect(await canvasPreviewUrl('')).toBeNull();
      expect(await canvasPreviewUrl(null)).toBeNull();
    });

    it('appends a token query param using ? separator', async () => {
      mocks.getValidAccessToken.mockResolvedValue('tok 123');
      const result = await canvasPreviewUrl('/preview/path');
      expect(result).toBe('https://api.example.test/preview/path?token=tok%20123');
    });

    it('uses & separator when base already has a query string', async () => {
      mocks.getValidAccessToken.mockResolvedValue('tok');
      const result = await canvasPreviewUrl('/preview/path?x=1');
      expect(result).toBe('https://api.example.test/preview/path?x=1&token=tok');
    });

    it('falls back to bare url when token retrieval fails', async () => {
      mocks.getValidAccessToken.mockRejectedValue(new Error('logged out'));
      const result = await canvasPreviewUrl('/preview/path');
      expect(result).toBe('https://api.example.test/preview/path');
    });
  });

  describe('studioAppUrl / studioIdeUrl', () => {
    it('resolve to null without a sessionId', async () => {
      expect(await studioAppUrl(null)).toBeNull();
      expect(await studioIdeUrl(undefined)).toBeNull();
    });

    it('build authed app and ide urls from sessionId', async () => {
      mocks.getValidAccessToken.mockResolvedValue('tok');
      const appUrl = await studioAppUrl('sess-1');
      const ideUrl = await studioIdeUrl('sess-1');
      expect(appUrl).toContain('/api/v1/pulse/sessions/sess-1/app/?token=tok');
      expect(ideUrl).toContain('/api/v1/pulse/sessions/sess-1/ide/?token=tok');
    });
  });
});
