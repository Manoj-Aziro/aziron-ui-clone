export const CHUNK_RELOAD_GUARD_KEY_PREFIX = 'aziron:chunk-reload-once';
export const CHUNK_RELOAD_SEARCH_PARAM = 'aziron_chunk_reload';

const DYNAMIC_IMPORT_CHUNK_ERROR_MARKERS = [
  'failed to fetch dynamically imported module',
  'chunkloaderror',
  'loading chunk',
  'expected a javascript-or-wasm module script',
  'strict mime type checking is enforced for module scripts',
  'mime type of "text/html"',
];

let reloadInFlight = false;

const normalizeMessage = (value) =>
  String(value || '')
    .trim()
    .toLowerCase();

const collectErrorMessages = (errorLike) => {
  const candidates = [
    errorLike,
    errorLike?.message,
    errorLike?.reason,
    errorLike?.reason?.message,
    errorLike?.error,
    errorLike?.error?.message,
    errorLike?.payload,
    errorLike?.payload?.message,
  ];

  return [...new Set(candidates.map(normalizeMessage).filter(Boolean))];
};

export const isDynamicImportChunkError = (errorLike) =>
  collectErrorMessages(errorLike).some((message) =>
    DYNAMIC_IMPORT_CHUNK_ERROR_MARKERS.some((marker) => message.includes(marker))
  );

export const buildChunkRecoveryUrl = (href, release, nonce = Date.now()) => {
  const url = new URL(href);
  url.searchParams.set(CHUNK_RELOAD_SEARCH_PARAM, `${release}:${nonce}`);
  return url.toString();
};

export const stripChunkRecoverySearchParam = ({
  locationObject = globalThis.window?.location,
  historyObject = globalThis.window?.history,
} = {}) => {
  if (!locationObject?.href || !historyObject?.replaceState) {
    return false;
  }

  const url = new URL(locationObject.href);

  if (!url.searchParams.has(CHUNK_RELOAD_SEARCH_PARAM)) {
    return false;
  }

  url.searchParams.delete(CHUNK_RELOAD_SEARCH_PARAM);
  historyObject.replaceState(
    historyObject.state ?? null,
    '',
    `${url.pathname}${url.search}${url.hash}`
  );

  return true;
};

const unregisterServiceWorkers = async (serviceWorkerContainer) => {
  if (!serviceWorkerContainer?.getRegistrations) {
    return;
  }

  const registrations = await serviceWorkerContainer.getRegistrations();
  await Promise.allSettled(registrations.map((registration) => registration.unregister?.()));
};

const clearBrowserCaches = async (cacheStorage) => {
  if (!cacheStorage?.keys || !cacheStorage?.delete) {
    return;
  }

  const cacheKeys = await cacheStorage.keys();
  await Promise.allSettled(cacheKeys.map((cacheKey) => cacheStorage.delete(cacheKey)));
};

export const recoverFromChunkLoadError = async (errorLike, options = {}) => {
  if (!isDynamicImportChunkError(errorLike)) {
    return false;
  }

  const windowObject = options.windowObject ?? globalThis.window;
  const navigatorObject = options.navigatorObject ?? globalThis.navigator;
  const locationObject = options.locationObject ?? windowObject?.location;
  const sessionStorageObject = options.sessionStorageObject ?? windowObject?.sessionStorage;
  const cacheStorage = options.cacheStorage ?? windowObject?.caches;
  const release = options.release ?? windowObject?.__AZIRON_RELEASE__?.release ?? 'unknown-release';

  if (!locationObject?.href || !locationObject?.replace) {
    return false;
  }

  const guardKey = `${CHUNK_RELOAD_GUARD_KEY_PREFIX}:${release}`;
  const hasReloaded = sessionStorageObject?.getItem?.(guardKey) === '1';

  if (hasReloaded || reloadInFlight) {
    return true;
  }

  reloadInFlight = true;
  sessionStorageObject?.setItem?.(guardKey, '1');

  await Promise.allSettled([
    unregisterServiceWorkers(navigatorObject?.serviceWorker),
    clearBrowserCaches(cacheStorage),
  ]);

  const nextUrl = buildChunkRecoveryUrl(
    locationObject.href,
    release,
    options.now?.() ?? Date.now()
  );

  locationObject.replace(nextUrl);
  return true;
};

export const installChunkLoadRecoveryListeners = (options = {}) => {
  const windowObject = options.windowObject ?? globalThis.window;

  if (!windowObject?.addEventListener) {
    return () => {};
  }

  const handleWindowError = (event) => {
    void recoverFromChunkLoadError(event?.error || event, options);
  };

  const handleUnhandledRejection = (event) => {
    void recoverFromChunkLoadError(event?.reason || event, options);
  };

  const handlePreloadError = (event) => {
    event?.preventDefault?.();
    void recoverFromChunkLoadError(event?.payload || event, options);
  };

  windowObject.addEventListener('error', handleWindowError);
  windowObject.addEventListener('unhandledrejection', handleUnhandledRejection);
  windowObject.addEventListener('vite:preloadError', handlePreloadError);

  return () => {
    windowObject.removeEventListener('error', handleWindowError);
    windowObject.removeEventListener('unhandledrejection', handleUnhandledRejection);
    windowObject.removeEventListener('vite:preloadError', handlePreloadError);
  };
};

export const __resetChunkLoadRecoveryForTests = () => {
  reloadInFlight = false;
};
