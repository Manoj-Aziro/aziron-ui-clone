const POST_AUTH_REDIRECT_STORAGE_KEY = 'aziron_post_auth_redirect';
const BLOCKED_POST_AUTH_PATHS = ['/login', '/auth/callback', '/sso/handoff'];

const getSessionStorage = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

const isBlockedPath = (pathname) =>
  BLOCKED_POST_AUTH_PATHS.some(
    (blockedPath) => pathname === blockedPath || pathname.startsWith(`${blockedPath}/`)
  );

export function sanitizePostAuthTarget(candidate) {
  if (typeof candidate !== 'string') return null;

  const trimmedCandidate = candidate.trim();
  if (!trimmedCandidate || !trimmedCandidate.startsWith('/') || trimmedCandidate.startsWith('//')) {
    return null;
  }

  if (trimmedCandidate.includes('\\')) {
    return null;
  }

  try {
    const normalizedUrl = new URL(trimmedCandidate, window.location.origin);
    if (normalizedUrl.origin !== window.location.origin) {
      return null;
    }

    const normalizedTarget = `${normalizedUrl.pathname}${normalizedUrl.search}${normalizedUrl.hash}`;
    if (isBlockedPath(normalizedUrl.pathname)) {
      return null;
    }

    return normalizedTarget;
  } catch {
    return null;
  }
}

export function clearPendingPostAuthTarget() {
  getSessionStorage()?.removeItem(POST_AUTH_REDIRECT_STORAGE_KEY);
}

export function storePendingPostAuthTarget(target) {
  const sanitizedTarget = sanitizePostAuthTarget(target);

  if (!sanitizedTarget) {
    clearPendingPostAuthTarget();
    return null;
  }

  getSessionStorage()?.setItem(POST_AUTH_REDIRECT_STORAGE_KEY, sanitizedTarget);
  return sanitizedTarget;
}

export function consumePendingPostAuthTarget() {
  const storedTarget = getSessionStorage()?.getItem(POST_AUTH_REDIRECT_STORAGE_KEY);
  const sanitizedTarget = sanitizePostAuthTarget(storedTarget);

  clearPendingPostAuthTarget();
  return sanitizedTarget;
}
