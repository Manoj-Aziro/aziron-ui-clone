import { isAllowedExternalRedirect } from '@/utils/oauth';

const POST_AUTH_REDIRECT_STORAGE_KEY = 'aziron_post_auth_redirect';
const BLOCKED_POST_AUTH_PATHS = ['/login', '/auth/callback', '/sso/handoff'];

const getSessionStorage = () => {
  try {
    return globalThis.sessionStorage;
  } catch {
    return null;
  }
};

export function sanitizePostAuthTarget(target = '') {
  if (!target || typeof target !== 'string') return '';

  try {
    const url = new URL(target, globalThis.location?.origin || 'http://localhost');
    const path = `${url.pathname}${url.search}${url.hash}`;

    if (url.origin !== (globalThis.location?.origin || url.origin)) return '';
    if (!path.startsWith('/') || path.startsWith('//')) return '';

    const blocked = BLOCKED_POST_AUTH_PATHS.some(
      (blockedPath) => url.pathname === blockedPath || url.pathname.startsWith(`${blockedPath}/`)
    );
    if (!blocked) return path;

    if (url.pathname !== '/sso/handoff') return '';
    return isAllowedExternalRedirect(url.searchParams.get('redirect') || '') ? path : '';
  } catch {
    return '';
  }
}

export function storePendingPostAuthTarget(target) {
  const sanitizedTarget = sanitizePostAuthTarget(target);
  if (!sanitizedTarget) return;

  getSessionStorage()?.setItem(POST_AUTH_REDIRECT_STORAGE_KEY, sanitizedTarget);
}

export function clearPendingPostAuthTarget() {
  getSessionStorage()?.removeItem(POST_AUTH_REDIRECT_STORAGE_KEY);
}

export function consumePendingPostAuthTarget() {
  const sanitizedTarget = sanitizePostAuthTarget(
    getSessionStorage()?.getItem(POST_AUTH_REDIRECT_STORAGE_KEY)
  );

  clearPendingPostAuthTarget();
  return sanitizedTarget;
}

export function peekPendingPostAuthTarget() {
  return sanitizePostAuthTarget(getSessionStorage()?.getItem(POST_AUTH_REDIRECT_STORAGE_KEY));
}
