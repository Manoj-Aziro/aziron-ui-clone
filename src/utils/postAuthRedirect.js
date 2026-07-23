import { isAllowedExternalRedirect } from '@/utils/oauth';

const POST_AUTH_REDIRECT_STORAGE_KEY = 'aziron_post_auth_redirect';
const BLOCKED_POST_AUTH_PATHS = ['/login', '/auth/callback', '/sso/handoff'];

const SSO_HANDOFF_PATH = '/sso/handoff';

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

// The one exception to BLOCKED_POST_AUTH_PATHS.
//
// A cross-app sign-in starts at /sso/handoff?redirect=<app callback>. When the
// user is not yet signed in to Aziron, SsoHandoff sends them to /login — and
// without this, the pending handoff was dropped, so after authenticating they
// landed on the Aziron dashboard and the requesting app never got its token.
//
// Resuming the handoff is safe, and narrowly so:
//   * the path must be EXACTLY /sso/handoff (not a /sso/handoff/... subpath),
//   * it must carry a `redirect` that is already on the external allowlist —
//     the same check SsoHandoff itself applies before ever releasing a token.
// A bare /sso/handoff, or one pointing at a non-allowlisted origin, stays
// blocked. The allowlist remains the only thing that decides where a token may
// go; this just stops us forgetting where the user was headed.
const isResumableSsoHandoff = (url) => {
  if (url.pathname !== SSO_HANDOFF_PATH) return false;
  return isAllowedExternalRedirect(url.searchParams.get('redirect') || '');
};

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
    if (isBlockedPath(normalizedUrl.pathname) && !isResumableSsoHandoff(normalizedUrl)) {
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

export function peekPendingPostAuthTarget() {
  return sanitizePostAuthTarget(getSessionStorage()?.getItem(POST_AUTH_REDIRECT_STORAGE_KEY));
}
