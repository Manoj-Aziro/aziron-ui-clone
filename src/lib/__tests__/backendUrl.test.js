import { afterEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_LOCAL_PULSE_BASE_URL,
  DEFAULT_BACKEND_BASE_URL,
  PULSE_BACKEND_URL_STORAGE_KEY,
  resolveBackendBaseUrl,
  resolveCoreBackendBaseUrl,
  resolveHarnessBackendBaseUrl,
  resolvePulseBackendBaseUrl,
  resolveSignalBackendBaseUrl,
  getBackendBaseUrl,
  getPulseBackendBaseUrl,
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
      expect(resolveBackendBaseUrl({ envBaseUrl: '   ', browserOrigin: 'https://app.test/' })).toBe(
        'https://app.test'
      );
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

  describe('resolvePulseBackendBaseUrl', () => {
    it('prefers a normalized Pulse env base url', () => {
      expect(
        resolvePulseBackendBaseUrl({
          pulseEnvBaseUrl: 'http://localhost:8099/',
          genericBackendBaseUrl: DEFAULT_BACKEND_BASE_URL,
          browserOrigin: 'http://localhost:3000',
        })
      ).toBe('http://localhost:8099');
    });

    it('uses the local Pulse service when Vite is local and the backend is the default dev API', () => {
      expect(
        resolvePulseBackendBaseUrl({
          genericBackendBaseUrl: DEFAULT_BACKEND_BASE_URL,
          browserOrigin: 'http://localhost:3000',
        })
      ).toBe(DEFAULT_LOCAL_PULSE_BASE_URL);
    });

    it('keeps a custom generic backend for non-default local development', () => {
      expect(
        resolvePulseBackendBaseUrl({
          genericBackendBaseUrl: 'http://localhost:9080/',
          browserOrigin: 'http://localhost:3000',
        })
      ).toBe('http://localhost:9080');
    });

    it('keeps the generic backend outside local Vite development', () => {
      expect(
        resolvePulseBackendBaseUrl({
          genericBackendBaseUrl: 'https://api.test/',
          browserOrigin: 'https://app.test',
        })
      ).toBe('https://api.test');
    });
  });

  describe('getPulseBackendBaseUrl', () => {
    it('prefers a dedicated stored Pulse backend url', () => {
      localStorage.setItem(PULSE_BACKEND_URL_STORAGE_KEY, 'http://localhost:8090/');
      expect(getPulseBackendBaseUrl()).toBe('http://localhost:8090');
    });
  });

  describe('resolveSignalBackendBaseUrl', () => {
    it('routes the well-known local Pulse address through the core gateway', () => {
      expect(resolveSignalBackendBaseUrl({ genericBackendBaseUrl: 'http://localhost:8081/' })).toBe(
        DEFAULT_BACKEND_BASE_URL
      );
      expect(resolveSignalBackendBaseUrl({ genericBackendBaseUrl: 'http://127.0.0.1:8081' })).toBe(
        DEFAULT_BACKEND_BASE_URL
      );
    });

    it('preserves explicit Signal and custom core addresses', () => {
      expect(
        resolveSignalBackendBaseUrl({
          signalEnvBaseUrl: 'http://localhost:9086/',
          genericBackendBaseUrl: 'http://localhost:8081',
        })
      ).toBe('http://localhost:9086');
      expect(
        resolveSignalBackendBaseUrl({ genericBackendBaseUrl: 'https://core.stg.aziron.test/' })
      ).toBe('https://core.stg.aziron.test');
    });
  });

  describe('resolveCoreBackendBaseUrl', () => {
    it('routes only the well-known local Pulse address through the core API', () => {
      expect(resolveCoreBackendBaseUrl({ genericBackendBaseUrl: 'http://localhost:8081/' })).toBe(
        DEFAULT_BACKEND_BASE_URL
      );
      expect(resolveCoreBackendBaseUrl({ genericBackendBaseUrl: 'http://127.0.0.1:8081' })).toBe(
        DEFAULT_BACKEND_BASE_URL
      );
    });

    it('preserves custom local and remote backend addresses', () => {
      expect(resolveCoreBackendBaseUrl({ genericBackendBaseUrl: 'http://localhost:9081/' })).toBe(
        'http://localhost:9081'
      );
      expect(
        resolveCoreBackendBaseUrl({ genericBackendBaseUrl: 'https://api.stg.aziron.test/' })
      ).toBe('https://api.stg.aziron.test');
    });
  });

  describe('resolveHarnessBackendBaseUrl', () => {
    it('routes local Vite development through the frontend proxy', () => {
      expect(
        resolveHarnessBackendBaseUrl({
          genericBackendBaseUrl: DEFAULT_BACKEND_BASE_URL,
          browserOrigin: 'http://localhost:3000/',
        })
      ).toBe('http://localhost:3000');
      expect(
        resolveHarnessBackendBaseUrl({
          genericBackendBaseUrl: DEFAULT_BACKEND_BASE_URL,
          browserOrigin: 'http://127.0.0.1:5173',
        })
      ).toBe('http://127.0.0.1:5173');
    });

    it('routes deployed and custom backends through the core API', () => {
      expect(
        resolveHarnessBackendBaseUrl({
          genericBackendBaseUrl: 'https://api.stg.aziron.test/',
          browserOrigin: 'https://app.stg.aziron.test',
        })
      ).toBe('https://api.stg.aziron.test');
      expect(resolveHarnessBackendBaseUrl({ genericBackendBaseUrl: 'http://localhost:8081' })).toBe(
        DEFAULT_BACKEND_BASE_URL
      );
    });

    it('prefers an explicit Harness backend override', () => {
      expect(
        resolveHarnessBackendBaseUrl({
          harnessEnvBaseUrl: 'http://localhost:8099/',
          genericBackendBaseUrl: 'https://api.stg.aziron.test',
          browserOrigin: 'http://localhost:3000',
        })
      ).toBe('http://localhost:8099');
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
