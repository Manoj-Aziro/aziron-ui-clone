import { jwtDecode } from 'jwt-decode';

export const normalizeAccessKey = (value) =>
  String(value || '')
    .trim()
    .toLowerCase();

export const getUserGroupAccessKeys = (user) => {
  const groups = Array.isArray(user?.groups) ? user.groups : [];
  return new Set(
    groups
      .map((group) => {
        if (typeof group === 'string') return normalizeAccessKey(group);
        if (typeof group?.name === 'string') return normalizeAccessKey(group.name);
        if (typeof group?.code === 'string') return normalizeAccessKey(group.code);
        if (typeof group?.slug === 'string') return normalizeAccessKey(group.slug);
        return '';
      })
      .filter(Boolean)
  );
};

const VISITOR_MANAGEMENT_ACCESS_KEYS = new Set([
  'az_visitor_admin',
  'az_visitor_reception',
  'az_visitor_security',
  'visitor_admin',
  'visitor_reception',
  'visitor_security',
]);

export function isVisitorManagementUser(user) {
  const groupAccessKeys = getUserGroupAccessKeys(user);
  return [...groupAccessKeys].some((accessKey) => VISITOR_MANAGEMENT_ACCESS_KEYS.has(accessKey));
}

export function getTokenClaims(token) {
  if (!token) return null;

  try {
    return jwtDecode(token);
  } catch {
    return null;
  }
}

export function isVisitorManagementSession({ user, token } = {}) {
  return isVisitorManagementUser(user) || isVisitorManagementUser(getTokenClaims(token));
}
