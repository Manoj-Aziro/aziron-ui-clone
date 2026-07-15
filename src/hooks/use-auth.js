import { useCallback } from 'react';

import { login, logout, logoutSession } from '@/redux/slices/authSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { queryClient } from '@/lib/queryUtils';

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
const TALENT_ASSURANCE_ACCESS_KEYS = new Set([
  'az_ta_admin',
  'az_ta_recruiter',
  'az_ta_panelist',
  'az_ta_viewer',
]);
const PULSE_ACCESS_KEYS = new Set([
  'az_pulse_admin',
  'az_pulse_user',
  'az_pulse_viewer',
  'aziron_pulse_admin',
  'aziron_pulse_user',
  'aziron_engineering',
  'aziron_devops',
]);
const SIGNAL_ACCESS_KEYS = new Set(['az_signal_admin', 'az_signal_user', 'az_signal_viewer']);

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

// isSuperUser is the strict super-admin check (NOT satisfied by a plain org
// admin). Used to gate the LLM Providers area, whose backend requires super_user
// and exposes secret/key management.
export function isSuperUser(user) {
  return user?.super_user === true;
}

export function isArAdmin(user) {
  return getUserGroupAccessKeys(user).has('ar_admin');
}

export function isInterviewAdminUser(user) {
  const isAdmin = isAdminUser(user);
  const groupAccessKeys = getUserGroupAccessKeys(user);
  return (
    isAdmin || [...groupAccessKeys].some((accessKey) => TALENT_ASSURANCE_ACCESS_KEYS.has(accessKey))
  );
}

export function isStakeholdersUser(user) {
  const groupAccessKeys = getUserGroupAccessKeys(user);
  return [...groupAccessKeys].some((accessKey) => STAKEHOLDERS_ACCESS_KEYS.has(accessKey));
}

export function isFinanceUser(user) {
  const groupAccessKeys = getUserGroupAccessKeys(user);
  return [...groupAccessKeys].some((accessKey) => FINANCE_ACCESS_KEYS.has(accessKey));
}

export function isPulseUser(user) {
  const groupAccessKeys = getUserGroupAccessKeys(user);
  return (
    isAdminUser(user) || [...groupAccessKeys].some((accessKey) => PULSE_ACCESS_KEYS.has(accessKey))
  );
}

export function isSignalUser(user) {
  const groupAccessKeys = getUserGroupAccessKeys(user);
  return (
    isAdminUser(user) || [...groupAccessKeys].some((accessKey) => SIGNAL_ACCESS_KEYS.has(accessKey))
  );
}

// Signal has a deliberately small role model. Platform administrators are
// Signal admins; az_signal_user is the responder role; viewers are read-only.
// Keep this mapping in one place so routes and mutation controls cannot drift.
export function getSignalRole(user) {
  if (isAdminUser(user)) return 'admin';
  const groupAccessKeys = getUserGroupAccessKeys(user);
  if (groupAccessKeys.has('az_signal_admin')) return 'admin';
  if (groupAccessKeys.has('az_signal_user')) return 'responder';
  if (groupAccessKeys.has('az_signal_viewer')) return 'viewer';
  return null;
}

export function isSignalAdmin(user) {
  return getSignalRole(user) === 'admin';
}

export function isSignalResponder(user) {
  const role = getSignalRole(user);
  return role === 'admin' || role === 'responder';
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
    queryClient.clear();
  }, [auth, dispatch]);

  return { login: loginUser, logout: logoutUser };
}
