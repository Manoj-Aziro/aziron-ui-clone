import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { authFetch, getValidAccessToken, getBackendBaseUrl } = vi.hoisted(() => ({
  authFetch: vi.fn(),
  getValidAccessToken: vi.fn(),
  getBackendBaseUrl: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  authFetch: (...a) => authFetch(...a),
  getValidAccessToken: (...a) => getValidAccessToken(...a),
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: (...a) => getBackendBaseUrl(...a),
}));

import { canvasApi, canvasPreviewUrl, studioAppUrl, studioIdeUrl } from '../canvasApiService';

const BASE = 'https://api.example.com';
const CANVAS = '/api/v1/pulse/canvas';
const PROJECTS = `${CANVAS}/projects`;

// Build a Response-like object for authFetch (uses .text(), .ok, .status).
function textResponse(body, { ok = true, status = 200 } = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return { ok, status, text: () => Promise.resolve(text) };
}

describe('canvasApiService', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    getBackendBaseUrl.mockReturnValue(`${BASE}/`); // trailing slash to exercise the strip regex
    getValidAccessToken.mockReset();
    authFetch.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const lastUrl = () => authFetch.mock.calls.at(-1)[0];
  const lastOpts = () => authFetch.mock.calls.at(-1)[1];

  describe('request (via canvasApi) — URL building + ok branch', () => {
    it('strips trailing slash from base and builds the models URL', async () => {
      authFetch.mockResolvedValue(textResponse({ models: ['sonnet'] }));
      const res = await canvasApi.listModels();
      expect(res).toEqual({ models: ['sonnet'] });
      expect(lastUrl()).toBe(`${BASE}${CANVAS}/models`);
      expect(lastOpts().headers['Content-Type']).toBe('application/json');
    });

    it('prefixes a leading slash when the path lacks one', async () => {
      authFetch.mockResolvedValue(textResponse({ ready: true }));
      await canvasApi.getAppStatus('sess-1');
      expect(lastUrl()).toBe(`${BASE}/api/v1/pulse/sessions/sess-1/app/status`);
    });

    it('returns null payload when response body is empty', async () => {
      authFetch.mockResolvedValue(textResponse('', { ok: true }));
      const res = await canvasApi.listProjects();
      expect(res).toBeNull();
      expect(lastUrl()).toBe(`${BASE}${PROJECTS}`);
    });

    it('wraps non-JSON body as { error: text } and throws it on non-ok', async () => {
      authFetch.mockResolvedValue(textResponse('boom plain text', { ok: false, status: 500 }));
      await expect(canvasApi.listProjects()).rejects.toThrow('boom plain text');
    });

    it('throws the JSON error field on non-ok', async () => {
      authFetch.mockResolvedValue(
        textResponse({ error: 'no access' }, { ok: false, status: 403 })
      );
      await expect(canvasApi.listProjects()).rejects.toThrow('no access');
    });

    it('throws a generic status message when non-ok body has no error field', async () => {
      authFetch.mockResolvedValue(textResponse({ detail: 'x' }, { ok: false, status: 404 }));
      await expect(canvasApi.listProjects()).rejects.toThrow('Canvas request failed (404)');
    });
  });

  describe('canvasApi methods', () => {
    beforeEach(() => {
      authFetch.mockResolvedValue(textResponse({ ok: true }));
    });

    it('createProject POSTs prompt + model', async () => {
      await canvasApi.createProject('make a site', 'opus');
      expect(lastUrl()).toBe(`${BASE}${PROJECTS}`);
      expect(lastOpts().method).toBe('POST');
      expect(JSON.parse(lastOpts().body)).toEqual({ prompt: 'make a site', model: 'opus' });
    });

    it('getProject builds the id URL', async () => {
      await canvasApi.getProject('p1');
      expect(lastUrl()).toBe(`${BASE}${PROJECTS}/p1`);
    });

    it('getMessages and sendMessage hit the messages endpoint', async () => {
      await canvasApi.getMessages('p1');
      expect(lastUrl()).toBe(`${BASE}${PROJECTS}/p1/messages`);

      await canvasApi.sendMessage('p1', 'hi', 'sonnet');
      expect(lastUrl()).toBe(`${BASE}${PROJECTS}/p1/messages`);
      expect(lastOpts().method).toBe('POST');
      expect(JSON.parse(lastOpts().body)).toEqual({ prompt: 'hi', model: 'sonnet' });
    });

    it('getFiles and getFileContent encode the path query', async () => {
      await canvasApi.getFiles('p1');
      expect(lastUrl()).toBe(`${BASE}${PROJECTS}/p1/files`);

      await canvasApi.getFileContent('p1', 'src/a b.js');
      expect(lastUrl()).toBe(
        `${BASE}${PROJECTS}/p1/files/content?path=${encodeURIComponent('src/a b.js')}`
      );
    });

    it('host POSTs and getHost GETs', async () => {
      await canvasApi.host('p1');
      expect(lastUrl()).toBe(`${BASE}${PROJECTS}/p1/host`);
      expect(lastOpts().method).toBe('POST');

      await canvasApi.getHost('p1');
      expect(lastUrl()).toBe(`${BASE}${PROJECTS}/p1/host`);
      expect(lastOpts().method).toBeUndefined();
    });

    it('publish POSTs and deleteProject DELETEs', async () => {
      await canvasApi.publish('p1');
      expect(lastOpts().method).toBe('POST');
      expect(lastUrl()).toBe(`${BASE}${PROJECTS}/p1/publish`);

      await canvasApi.deleteProject('p1');
      expect(lastOpts().method).toBe('DELETE');
      expect(lastUrl()).toBe(`${BASE}${PROJECTS}/p1`);
    });

    it('startStudioSession omits model when not provided', async () => {
      await canvasApi.startStudioSession('p1', { task: 'build' });
      expect(lastUrl()).toBe(`${BASE}${PROJECTS}/p1/sessions`);
      expect(lastOpts().method).toBe('POST');
      expect(JSON.parse(lastOpts().body)).toEqual({ task: 'build' });
    });

    it('startStudioSession includes model when provided and defaults options to {}', async () => {
      await canvasApi.startStudioSession('p1', { task: 'build', model: 'opus' });
      expect(JSON.parse(lastOpts().body)).toEqual({ task: 'build', model: 'opus' });

      // exercise the default `{}` destructure (no second arg)
      await canvasApi.startStudioSession('p2');
      expect(JSON.parse(lastOpts().body)).toEqual({ task: undefined });
    });
  });

  describe('publicRequest (getPublished)', () => {
    let fetchSpy;
    afterEach(() => {
      fetchSpy?.mockRestore();
    });

    it('uses plain fetch with Accept header and returns JSON on ok', async () => {
      fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue({ ok: true, json: () => Promise.resolve({ slug: 'my-app' }) });
      const res = await canvasApi.getPublished('my app');
      expect(res).toEqual({ slug: 'my-app' });
      const [url, opts] = fetchSpy.mock.calls[0];
      expect(url).toBe(`${BASE}${PROJECTS}/by-slug/${encodeURIComponent('my app')}`);
      expect(opts.headers.Accept).toBe('application/json');
    });

    it('throws a status message on non-ok', async () => {
      fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue({ ok: false, status: 410, json: () => Promise.resolve({}) });
      await expect(canvasApi.getPublished('gone')).rejects.toThrow('Canvas request failed (410)');
    });
  });

  describe('canvasPreviewUrl', () => {
    it('returns null when previewPath is falsy', async () => {
      expect(await canvasPreviewUrl('')).toBeNull();
      expect(await canvasPreviewUrl(undefined)).toBeNull();
    });

    it('appends ?token= when the URL has no query string', async () => {
      getValidAccessToken.mockResolvedValue('tok 123');
      const url = await canvasPreviewUrl('/api/v1/pulse/sessions/s1/app/');
      expect(url).toBe(
        `${BASE}/api/v1/pulse/sessions/s1/app/?token=${encodeURIComponent('tok 123')}`
      );
    });

    it('appends &token= when the URL already has a query string', async () => {
      getValidAccessToken.mockResolvedValue('abc');
      const url = await canvasPreviewUrl('/api/v1/pulse/x?foo=1');
      expect(url).toBe(`${BASE}/api/v1/pulse/x?foo=1&token=abc`);
    });

    it('returns the bare URL when token retrieval fails', async () => {
      getValidAccessToken.mockRejectedValue(new Error('logged out'));
      const url = await canvasPreviewUrl('/api/v1/pulse/x');
      expect(url).toBe(`${BASE}/api/v1/pulse/x`);
    });
  });

  describe('studioAppUrl / studioIdeUrl', () => {
    it('studioAppUrl resolves null without a sessionId', async () => {
      expect(await studioAppUrl()).toBeNull();
    });

    it('studioAppUrl builds the authed app URL', async () => {
      getValidAccessToken.mockResolvedValue('tok');
      const url = await studioAppUrl('s9');
      expect(url).toBe(`${BASE}/api/v1/pulse/sessions/s9/app/?token=tok`);
    });

    it('studioIdeUrl resolves null without a sessionId', async () => {
      expect(await studioIdeUrl('')).toBeNull();
    });

    it('studioIdeUrl builds the authed ide URL', async () => {
      getValidAccessToken.mockResolvedValue('tok');
      const url = await studioIdeUrl('s9');
      expect(url).toBe(`${BASE}/api/v1/pulse/sessions/s9/ide/?token=tok`);
    });
  });
});
