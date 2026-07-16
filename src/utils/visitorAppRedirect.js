import { isVisitorManagementSession } from '@/utils/accessGroups';
import { getExternalRedirectAllowlist, isAllowedExternalRedirect } from '@/utils/oauth';

const VISITOR_APP_DEFAULT_PATH = '/dashboard';

const normalizeOrigin = (value = '') => {
  const trimmed = String(value || '')
    .trim()
    .replace(/\/+$/, '');
  if (!trimmed) return '';

  try {
    return new URL(trimmed).origin;
  } catch {
    return '';
  }
};

export function getVisitorAppOrigin() {
  const configured = normalizeOrigin(
    import.meta.env?.VITE_VISITOR_APP_URL || import.meta.env?.VITE_VISITOR_PUBLIC_URL
  );
  if (configured) return configured;

  const currentOrigin = globalThis.location?.origin || '';
  const candidates = getExternalRedirectAllowlist()
    .map(normalizeOrigin)
    .filter((origin) => origin && origin !== currentOrigin);

  return (
    candidates.find((origin) => {
      try {
        return new URL(origin).port === '8888';
      } catch {
        return false;
      }
    }) ||
    candidates[0] ||
    ''
  );
}

export function buildVisitorAppCallbackUrl({ user, token, next = VISITOR_APP_DEFAULT_PATH } = {}) {
  if (!token || !isVisitorManagementSession({ user, token })) return '';

  const origin = getVisitorAppOrigin();
  if (!origin) return '';

  const callback = `${origin}/auth/callback`;
  if (!isAllowedExternalRedirect(callback)) return '';

  const url = new URL(callback);
  url.searchParams.set(
    'next',
    next.startsWith('/') && !next.startsWith('//') ? next : VISITOR_APP_DEFAULT_PATH
  );
  url.searchParams.set('token', token);
  return url.toString();
}

export function buildVisitorAppLandingUrl({ user, token, path = '/' } = {}) {
  if (!isVisitorManagementSession({ user, token })) return '';

  const origin = getVisitorAppOrigin();
  if (!origin) return '';

  const safePath = path.startsWith('/') && !path.startsWith('//') ? path : '/';
  const url = new URL(safePath, origin);
  return url.toString();
}
