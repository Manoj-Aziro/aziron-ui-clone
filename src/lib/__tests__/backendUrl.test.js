import { afterEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_BACKEND_BASE_URL,
  resolveBackendBaseUrl,
  getBackendBaseUrl,
  joinBackendUrl,
} from '../backendUrl';

describe('backendUrl', () => {
  afterEach(() => {
    localStorage.clear();
  });

  describe('resolveBackendBaseUrl', () => {
    it('prefers a normalized env base url and trims trailing slashes', () => {
      expect(resolveBackendBaseUrl({ envBaseUrl: 'https://api.test//' })).toBe('https://api.test');
    });

    it('falls back to browser origin when env is empty', () => {
      expect(
        resolveBackendBaseUrl({ envBaseUrl: '   ', browserOrigin: 'https://app.test/' })
      ).toBe('https://app.test');
    });

    it('uses the backend fallback for local Vite dev origins', () => {
      expect(resolveBackendBaseUrl({ browserOrigin: 'http://localhost:3000' })).toBe(
        DEFAULT_BACKEND_BASE_URL
      );
      expect(
        resolveBackendBaseUrl({
          browserOrigin: 'http://127.0.0.1:5173',
          fallback: 'http://localhost:8088',
        })
      ).toBe('http://localhost:8088');
    });

    it('uses provided fallback when env and origin are missing', () => {
      expect(resolveBackendBaseUrl({ fallback: 'https://fb.test/' })).toBe('https://fb.test');
    });

    it('uses default fallback when fallback normalizes to empty', () => {
      expect(resolveBackendBaseUrl({ fallback: '   ' })).toBe(DEFAULT_BACKEND_BASE_URL);
    });

    it('returns default base url when called with no arguments', () => {
      expect(resolveBackendBaseUrl()).toBe(DEFAULT_BACKEND_BASE_URL);
    });

    it('ignores non-string env values', () => {
      expect(resolveBackendBaseUrl({ envBaseUrl: 1234, browserOrigin: 'https://x.test' })).toBe(
        'https://x.test'
      );
    });
  });

  describe('getBackendBaseUrl', () => {
    it('returns a non-empty base url in the jsdom environment', () => {
      const url = getBackendBaseUrl();
      expect(typeof url).toBe('string');
      expect(url.length).toBeGreaterThan(0);
      // No trailing slash after normalization.
      expect(url.endsWith('/')).toBe(false);
    });

    it('ignores a persisted local frontend origin', () => {
      localStorage.setItem('aziron_backend_url', 'http://localhost:3000');
      expect(getBackendBaseUrl()).toBe(DEFAULT_BACKEND_BASE_URL);
    });
  });

  describe('joinBackendUrl', () => {
    it('returns the normalized base url when path is empty', () => {
      expect(joinBackendUrl('', 'https://api.test/')).toBe('https://api.test');
    });

    it('joins a path onto the base url', () => {
      expect(joinBackendUrl('/api/v1/x', 'https://api.test')).toBe('https://api.test/api/v1/x');
    });

    it('falls back to default base url when base normalizes to empty', () => {
      expect(joinBackendUrl('api/v1/y', '   ')).toBe(`${DEFAULT_BACKEND_BASE_URL}/api/v1/y`);
    });

    it('uses getBackendBaseUrl when no base url passed', () => {
      const result = joinBackendUrl('/health');
      expect(result.endsWith('/health')).toBe(true);
    });
  });
});
