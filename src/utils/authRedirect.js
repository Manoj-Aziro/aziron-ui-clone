export const DEFAULT_POST_AUTH_REDIRECT = '/dashboard';
export const POST_AUTH_REDIRECT_STORAGE_KEY = 'aziron-post-auth-redirect';

const BLOCKED_POST_AUTH_PATHS = ['/login', '/auth/callback', '/sso/handoff'];

const getLocationPath = (location) => {
  if (!location || typeof location !== 'object') {
    return '';
  }

  const pathname = typeof location.pathname === 'string' ? location.pathname : '';
  const search = typeof location.search === 'string' ? location.search : '';
  const hash = typeof location.hash === 'string' ? location.hash : '';

  return `${pathname}${search}${hash}`;
};

const getSessionStorage = () => {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return window.sessionStorage ?? null;
  } catch {
    return null;
  }
};

export const normalizePostAuthRedirect = (candidate, fallback = DEFAULT_POST_AUTH_REDIRECT) => {
  const raw = typeof candidate === 'object' ? getLocationPath(candidate) : candidate;

  if (typeof raw !== 'string') {
    return fallback;
  }

  const value = raw.trim();

  if (!value || !value.startsWith('/') || value.startsWith('//')) {
    return fallback;
  }

  try {
    const baseUrl = 'http://aziron.local';
    const url = new URL(value, baseUrl);

    if (url.origin !== baseUrl) {
      return fallback;
    }

    const isBlockedPath = BLOCKED_POST_AUTH_PATHS.some(
      (path) => url.pathname === path || url.pathname.startsWith(`${path}/`)
    );

    if (isBlockedPath) {
      return fallback;
    }

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
};

export const clearPostAuthRedirect = () => {
  const storage = getSessionStorage();

  if (!storage) {
    return;
  }

  try {
    storage.removeItem(POST_AUTH_REDIRECT_STORAGE_KEY);
  } catch {
    // Ignore storage access failures; callers still have the in-memory router state.
  }
};

export const rememberPostAuthRedirect = (candidate) => {
  const redirect = normalizePostAuthRedirect(candidate, '');
  const storage = getSessionStorage();

  if (!storage) {
    return redirect || DEFAULT_POST_AUTH_REDIRECT;
  }

  try {
    if (!redirect || redirect === DEFAULT_POST_AUTH_REDIRECT) {
      storage.removeItem(POST_AUTH_REDIRECT_STORAGE_KEY);
    } else {
      storage.setItem(POST_AUTH_REDIRECT_STORAGE_KEY, redirect);
    }
  } catch {
    // Ignore storage access failures; the current navigation can still use router state.
  }

  return redirect || DEFAULT_POST_AUTH_REDIRECT;
};

export const readStoredPostAuthRedirect = (fallback = DEFAULT_POST_AUTH_REDIRECT) => {
  const storage = getSessionStorage();

  if (!storage) {
    return fallback;
  }

  try {
    return normalizePostAuthRedirect(storage.getItem(POST_AUTH_REDIRECT_STORAGE_KEY), fallback);
  } catch {
    return fallback;
  }
};

export const consumeStoredPostAuthRedirect = (fallback = DEFAULT_POST_AUTH_REDIRECT) => {
  const redirect = readStoredPostAuthRedirect(fallback);
  clearPostAuthRedirect();
  return redirect;
};

export const getPostAuthRedirectFromLocation = (location, fallback = DEFAULT_POST_AUTH_REDIRECT) => {
  const routeStateRedirect = normalizePostAuthRedirect(location?.state?.from, '');

  if (routeStateRedirect) {
    return routeStateRedirect;
  }

  return readStoredPostAuthRedirect(fallback);
};
