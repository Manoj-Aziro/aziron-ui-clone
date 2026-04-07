import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetChunkLoadRecoveryForTests,
  buildChunkRecoveryUrl,
  CHUNK_RELOAD_GUARD_KEY_PREFIX,
  CHUNK_RELOAD_SEARCH_PARAM,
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
});
