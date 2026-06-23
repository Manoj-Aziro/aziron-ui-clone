export const DEFAULT_POST_AUTH_REDIRECT = '/dashboard';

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

export const getPostAuthRedirectFromLocation = (location, fallback = DEFAULT_POST_AUTH_REDIRECT) =>
  normalizePostAuthRedirect(location?.state?.from, fallback);
