import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetChunkLoadRecoveryForTests,
  buildChunkRecoveryUrl,
  CHUNK_RELOAD_GUARD_KEY_PREFIX,
  CHUNK_RELOAD_SEARCH_PARAM,
  installChunkLoadRecoveryListeners,
  isDynamicImportChunkError,
  recoverFromChunkLoadError,
  stripChunkRecoverySearchParam,
} from '../chunkLoadRecovery';

const createSessionStorage = () => {
  const store = new Map();

  return {
    getItem: vi.fn((key) => store.get(key) ?? null),
    setItem: vi.fn((key, value) => {
      store.set(key, String(value));
    }),
  };
};

describe('chunkLoadRecovery', () => {
  beforeEach(() => {
    __resetChunkLoadRecoveryForTests();
  });

  it('detects dynamic import fetch failures', () => {
    expect(
      isDynamicImportChunkError(
        new TypeError('Failed to fetch dynamically imported module: /assets/EditAgent.js')
      )
    ).toBe(true);
  });

  it('detects module script MIME type failures', () => {
    expect(
      isDynamicImportChunkError({
        message:
          'Expected a JavaScript-or-Wasm module script but the server responded with a MIME type of "text/html".',
      })
    ).toBe(true);
  });

  it('ignores unrelated errors', () => {
    expect(isDynamicImportChunkError(new Error('Something else failed'))).toBe(false);
  });

  it('builds a cache-busting recovery url', () => {
    expect(
      buildChunkRecoveryUrl('https://stg01.aziro.com/agents/123/edit?foo=bar#details', 'v1+42', 99)
    ).toBe(
      'https://stg01.aziro.com/agents/123/edit?foo=bar&aziron_chunk_reload=v1%2B42%3A99#details'
    );
  });

  it('strips the recovery search param after a successful reload', () => {
    const replaceState = vi.fn();

    expect(
      stripChunkRecoverySearchParam({
        locationObject: {
          href: 'https://stg01.aziro.com/agents/123/edit?foo=bar&aziron_chunk_reload=v1%2B42%3A99#details',
        },
        historyObject: { replaceState, state: { keep: true } },
      })
    ).toBe(true);

    expect(replaceState).toHaveBeenCalledWith(
      { keep: true },
      '',
      '/agents/123/edit?foo=bar#details'
    );
  });

  it('clears service workers and caches before reloading once', async () => {
    const unregister = vi.fn().mockResolvedValue(true);
    const getRegistrations = vi.fn().mockResolvedValue([{ unregister }]);
    const cacheDelete = vi.fn().mockResolvedValue(true);
    const sessionStorageObject = createSessionStorage();
    const replace = vi.fn();

    const recovered = await recoverFromChunkLoadError(
      new TypeError('Failed to fetch dynamically imported module: /assets/EditAgent.js'),
      {
        release: 'v1+42',
        locationObject: {
          href: 'https://stg01.aziro.com/agents/123/edit',
          replace,
        },
        sessionStorageObject,
        navigatorObject: {
          serviceWorker: {
            getRegistrations,
          },
        },
        cacheStorage: {
          keys: vi.fn().mockResolvedValue(['workbox-precache-v1', 'runtime-v1']),
          delete: cacheDelete,
        },
        now: () => 12345,
      }
    );

    expect(recovered).toBe(true);
    expect(sessionStorageObject.setItem).toHaveBeenCalledWith(
      `${CHUNK_RELOAD_GUARD_KEY_PREFIX}:v1+42`,
      '1'
    );
    expect(getRegistrations).toHaveBeenCalledTimes(1);
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(cacheDelete).toHaveBeenCalledWith('workbox-precache-v1');
    expect(cacheDelete).toHaveBeenCalledWith('runtime-v1');
    expect(replace).toHaveBeenCalledWith(
      `https://stg01.aziro.com/agents/123/edit?${CHUNK_RELOAD_SEARCH_PARAM}=v1%2B42%3A12345`
    );
  });

  it('does not trigger a second reload for the same release', async () => {
    const sessionStorageObject = createSessionStorage();
    sessionStorageObject.setItem(`${CHUNK_RELOAD_GUARD_KEY_PREFIX}:v1+42`, '1');
    const replace = vi.fn();

    await recoverFromChunkLoadError(
      new TypeError('Failed to fetch dynamically imported module: /assets/EditAgent.js'),
      {
        release: 'v1+42',
        locationObject: {
          href: 'https://stg01.aziro.com/agents/123/edit',
          replace,
        },
        sessionStorageObject,
      }
    );

    expect(replace).not.toHaveBeenCalled();
  });

  it('falls back to window.name when sessionStorage access is blocked', async () => {
    const replace = vi.fn();
    const blockedStorage = {
      getItem: vi.fn(() => {
        throw new Error('sessionStorage blocked');
      }),
      setItem: vi.fn(() => {
        throw new Error('sessionStorage blocked');
      }),
    };
    const windowObject = { name: '' };

    const recovered = await recoverFromChunkLoadError(
      new TypeError('Failed to fetch dynamically imported module: /assets/EditAgent.js'),
      {
        release: 'v1+42',
        windowObject,
        locationObject: {
          href: 'https://stg01.aziro.com/agents/123/edit',
          replace,
        },
        sessionStorageObject: blockedStorage,
        now: () => 12345,
      }
    );

    expect(recovered).toBe(true);
    expect(windowObject.name).toContain(`${CHUNK_RELOAD_GUARD_KEY_PREFIX}:v1+42`);
    expect(replace).toHaveBeenCalledWith(
      `https://stg01.aziro.com/agents/123/edit?${CHUNK_RELOAD_SEARCH_PARAM}=v1%2B42%3A12345`
    );

    __resetChunkLoadRecoveryForTests();

    const secondReplace = vi.fn();
    const secondRecovered = await recoverFromChunkLoadError(
      new TypeError('Failed to fetch dynamically imported module: /assets/EditAgent.js'),
      {
        release: 'v1+42',
        windowObject,
        locationObject: {
          href: 'https://stg01.aziro.com/agents/123/edit',
          replace: secondReplace,
        },
        sessionStorageObject: blockedStorage,
      }
    );

    expect(secondRecovered).toBe(true);
    expect(secondReplace).not.toHaveBeenCalled();
  });

  it('detects chunk errors nested inside reason/payload candidate fields', () => {
    expect(
      isDynamicImportChunkError({ reason: { message: 'Loading chunk 5 failed' } })
    ).toBe(true);
    expect(isDynamicImportChunkError({ payload: { message: 'ChunkLoadError' } })).toBe(true);
    expect(isDynamicImportChunkError(null)).toBe(false);
  });

  it('returns false from recoverFromChunkLoadError for non-chunk errors', async () => {
    const replace = vi.fn();
    const recovered = await recoverFromChunkLoadError(new Error('unrelated'), {
      locationObject: { href: 'https://x.test/', replace },
    });
    expect(recovered).toBe(false);
    expect(replace).not.toHaveBeenCalled();
  });

  it('returns false when there is no usable location object', async () => {
    const recovered = await recoverFromChunkLoadError(
      new TypeError('Failed to fetch dynamically imported module: /a.js'),
      { locationObject: { href: 'https://x.test/' } } // no .replace
    );
    expect(recovered).toBe(false);
  });

  it('skips service worker and cache clearing when those APIs are absent', async () => {
    const replace = vi.fn();
    const recovered = await recoverFromChunkLoadError(
      new TypeError('Failed to fetch dynamically imported module: /a.js'),
      {
        release: 'v2',
        locationObject: { href: 'https://x.test/page', replace },
        sessionStorageObject: createSessionStorage(),
        navigatorObject: {},
        cacheStorage: undefined,
        now: () => 1,
      }
    );
    expect(recovered).toBe(true);
    expect(replace).toHaveBeenCalledWith(`https://x.test/page?${CHUNK_RELOAD_SEARCH_PARAM}=v2%3A1`);
  });

  it('stripChunkRecoverySearchParam returns false without location/history', () => {
    expect(stripChunkRecoverySearchParam({ locationObject: null, historyObject: null })).toBe(
      false
    );
  });

  it('stripChunkRecoverySearchParam returns false when the param is absent', () => {
    expect(
      stripChunkRecoverySearchParam({
        locationObject: { href: 'https://x.test/page?foo=bar' },
        historyObject: { replaceState: vi.fn() },
      })
    ).toBe(false);
  });

  describe('installChunkLoadRecoveryListeners', () => {
    it('returns a no-op cleanup when window has no addEventListener', () => {
      const cleanup = installChunkLoadRecoveryListeners({ windowObject: {} });
      expect(typeof cleanup).toBe('function');
      expect(() => cleanup()).not.toThrow();
    });

    it('registers and removes the three recovery listeners', () => {
      const handlers = {};
      const windowObject = {
        addEventListener: vi.fn((type, fn) => {
          handlers[type] = fn;
        }),
        removeEventListener: vi.fn(),
      };

      const cleanup = installChunkLoadRecoveryListeners({ windowObject });

      expect(windowObject.addEventListener).toHaveBeenCalledWith('error', expect.any(Function));
      expect(windowObject.addEventListener).toHaveBeenCalledWith(
        'unhandledrejection',
        expect.any(Function)
      );
      expect(windowObject.addEventListener).toHaveBeenCalledWith(
        'vite:preloadError',
        expect.any(Function)
      );

      // Exercise the handler bodies (non-chunk errors -> no throw).
      expect(() => handlers.error({ error: new Error('x') })).not.toThrow();
      expect(() => handlers.unhandledrejection({ reason: new Error('x') })).not.toThrow();
      const preventDefault = vi.fn();
      expect(() => handlers['vite:preloadError']({ preventDefault })).not.toThrow();
      expect(preventDefault).toHaveBeenCalled();

      cleanup();
      expect(windowObject.removeEventListener).toHaveBeenCalledTimes(3);
    });
  });
});
