import { useCallback } from 'react';

import { login, logout } from '@/redux/slices/authSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';

export const selectAuth = (state) => state.auth;
export const selectAuthUser = (state) => state.auth.user;
export const selectAuthToken = (state) => state.auth.token;
export const selectAuthRefreshToken = (state) => state.auth.refreshToken;
export const selectAuthExpiry = (state) => state.auth.expiresAt;
export const selectIsAuthenticated = (state) => state.auth.isAuthenticated;

const normalizeAccessKey = (value) =>
  String(value || '')
    .trim()
    .toLowerCase();

const FINANCE_ACCESS_KEYS = new Set([
  'ar_admin',
  'ar_user',
  'aziron_eng_stakeholders_infra_engg',
  'aziron_eng_stakeholders_infra_engg_gs',
  'aziron_eng_stakeholders_digital',
  'aziron_eng_stakeholders_digital_gs',
  'aziron_eng_stakeholders_gb_staffing',
]);

const getUserAccessKeys = (user) => {
  const groups = Array.isArray(user?.groups) ? user.groups : [];
  const groupKeys = groups
    .map((group) => {
      if (typeof group === 'string') return normalizeAccessKey(group);
      if (typeof group?.name === 'string') return normalizeAccessKey(group.name);
      if (typeof group?.code === 'string') return normalizeAccessKey(group.code);
      if (typeof group?.slug === 'string') return normalizeAccessKey(group.slug);
      return '';
    })
    .filter(Boolean);

  return new Set([normalizeAccessKey(user?.role), ...groupKeys].filter(Boolean));
};

export function isAdminUser(user) {
  const normalizedRole = normalizeAccessKey(user?.role);

  return normalizedRole === 'admin' || user?.super_user === true;
}

export function isArAdmin(user) {
  return isAdminUser(user) || getUserAccessKeys(user).has('ar_admin');
}

export function isFinanceUser(user) {
  if (isAdminUser(user)) return true;
  const accessKeys = getUserAccessKeys(user);
  return [...accessKeys].some((accessKey) => FINANCE_ACCESS_KEYS.has(accessKey));
}

export function useAuth() {
  return useAppSelector(selectAuth);
}

export function useAuthUser() {
  return useAppSelector(selectAuthUser);
}

export function useAuthToken() {
  return useAppSelector(selectAuthToken);
}

export function useIsAuthenticated() {
  return useAppSelector(selectIsAuthenticated);
}

export function useAuthActions() {
  const dispatch = useAppDispatch();

  const loginUser = useCallback(
    (authData) => {
      dispatch(login(authData));
    },
    [dispatch]
  );

  const logoutUser = useCallback(() => {
    dispatch(logout());
  }, [dispatch]);

  return { login: loginUser, logout: logoutUser };
}
