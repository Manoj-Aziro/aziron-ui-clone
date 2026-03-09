import { useCallback } from 'react';

import { login, logout } from '@/redux/slices/authSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';

export const selectAuth = (state) => state.auth;
export const selectAuthUser = (state) => state.auth.user;
export const selectAuthToken = (state) => state.auth.token;
export const selectAuthRefreshToken = (state) => state.auth.refreshToken;
export const selectAuthExpiry = (state) => state.auth.expiresAt;
export const selectIsAuthenticated = (state) => state.auth.isAuthenticated;

export function isAdminUser(user) {
  const normalizedRole = String(user?.role || '')
    .trim()
    .toLowerCase();

  return normalizedRole === 'admin' || user?.super_user === true;
}

export function isArAdmin(user) {
  const normalizedRole = String(user?.role || '')
    .trim()
    .toLowerCase();

  return normalizedRole === 'ar_admin' || isAdminUser(user);
}

export function isFinanceUser(user) {
  if (isAdminUser(user)) return true;
  const groups = Array.isArray(user?.groups) ? user.groups : [];
  return groups.some((g) => g === 'ar_admin' || g === 'ar_user');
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
