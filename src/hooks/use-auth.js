import { useCallback } from 'react';

import { login, logout, logoutSession } from '@/redux/slices/authSlice';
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

const STAKEHOLDERS_ACCESS_KEYS = new Set([
  'aziron_eng_stakeholders_infra_engg',
  'aziron_eng_stakeholders_infra_engg_gs',
  'aziron_eng_stakeholders_digital',
  'aziron_eng_stakeholders_digital_gs',
  'aziron_eng_stakeholders_gb_staffing',
]);
const FINANCE_ACCESS_KEYS = new Set(['ar_admin', 'ar_user']);

const getUserGroupAccessKeys = (user) => {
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

export function isAdminUser(user) {
  const normalizedRole = normalizeAccessKey(user?.role);

  return normalizedRole === 'admin' || user?.super_user === true;
}

export function isArAdmin(user) {
  return getUserGroupAccessKeys(user).has('ar_admin');
}

export function isInterviewAdminUser(user) {
  const isAdmin = isAdminUser(user);
  const groupAccessKeys = getUserGroupAccessKeys(user);
  return isAdmin || groupAccessKeys.has('az_ta_admin');
}

export function isStakeholdersUser(user) {
  const groupAccessKeys = getUserGroupAccessKeys(user);
  return [...groupAccessKeys].some((accessKey) => STAKEHOLDERS_ACCESS_KEYS.has(accessKey));
}

export function isFinanceUser(user) {
  const groupAccessKeys = getUserGroupAccessKeys(user);
  return [...groupAccessKeys].some((accessKey) => FINANCE_ACCESS_KEYS.has(accessKey));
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
  const auth = useAppSelector(selectAuth);

  const loginUser = useCallback(
    (authData) => {
      dispatch(login(authData));
    },
    [dispatch]
  );

  const logoutUser = useCallback(() => {
    const sessionSnapshot = {
      token: auth?.token ?? null,
      refreshToken: auth?.refreshToken ?? null,
      expiresAt: auth?.expiresAt ?? null,
      userId: auth?.user?.id ?? '',
    };

    dispatch(logout());
    dispatch(logoutSession(sessionSnapshot));
  }, [auth, dispatch]);

  return { login: loginUser, logout: logoutUser };
}
