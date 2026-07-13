import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// Mock redux hooks: selector receives the state and runs the selector fn.
const mockDispatch = vi.fn();
let mockState;

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => mockDispatch,
  useAppSelector: (selector) => selector(mockState),
}));

// Mock the action creators so we can assert they are dispatched.
vi.mock('@/redux/slices/authSlice', () => ({
  login: vi.fn((payload) => ({ type: 'auth/login', payload })),
  logout: vi.fn(() => ({ type: 'auth/logout' })),
  logoutSession: vi.fn((payload) => ({ type: 'auth/logoutSession', payload })),
}));

// Mock the shared queryClient so clear() is observable.
const mockClear = vi.fn();
vi.mock('@/lib/queryUtils', () => ({
  queryClient: { clear: () => mockClear() },
}));

import {
  selectAuth,
  selectAuthUser,
  selectAuthToken,
  selectAuthRefreshToken,
  selectAuthExpiry,
  selectIsAuthenticated,
  isAdminUser,
  isArAdmin,
  isInterviewAdminUser,
  isStakeholdersUser,
  isFinanceUser,
  isPulseUser,
  useAuth,
  useAuthUser,
  useAuthToken,
  useIsAuthenticated,
  useAuthActions,
} from '../use-auth';
import { login, logout, logoutSession } from '@/redux/slices/authSlice';

beforeEach(() => {
  mockDispatch.mockClear();
  mockClear.mockClear();
  login.mockClear();
  logout.mockClear();
  logoutSession.mockClear();
  mockState = {
    auth: {
      user: { id: 'u1', role: 'member', groups: [] },
      token: 'tok-123',
      refreshToken: 'refresh-456',
      expiresAt: '2030-01-01T00:00:00Z',
      isAuthenticated: true,
    },
  };
});

describe('use-auth selectors', () => {
  it('select the corresponding auth sub-state', () => {
    expect(selectAuth(mockState)).toBe(mockState.auth);
    expect(selectAuthUser(mockState)).toBe(mockState.auth.user);
    expect(selectAuthToken(mockState)).toBe('tok-123');
    expect(selectAuthRefreshToken(mockState)).toBe('refresh-456');
    expect(selectAuthExpiry(mockState)).toBe('2030-01-01T00:00:00Z');
    expect(selectIsAuthenticated(mockState)).toBe(true);
  });
});

describe('isPulseUser', () => {
  it('returns true for admin users regardless of groups', () => {
    expect(isPulseUser({ role: 'admin' })).toBe(true);
    expect(isPulseUser({ super_user: true })).toBe(true);
  });

  it('returns true for users in any pulse access group', () => {
    expect(isPulseUser({ groups: ['az_pulse_admin'] })).toBe(true);
    expect(isPulseUser({ groups: ['az_pulse_user'] })).toBe(true);
    expect(isPulseUser({ groups: ['az_pulse_viewer'] })).toBe(true);
    expect(isPulseUser({ groups: ['aziron_pulse_admin'] })).toBe(true);
    expect(isPulseUser({ groups: ['aziron_pulse_user'] })).toBe(true);
    expect(isPulseUser({ groups: ['aziron_engineering'] })).toBe(true);
    expect(isPulseUser({ groups: ['aziron_devops'] })).toBe(true);
    expect(isPulseUser({ groups: [{ name: 'AZIRON_DEVOPS' }] })).toBe(true);
  });

  it('returns false for non-admin users without pulse groups', () => {
    expect(isPulseUser({ role: 'member', groups: ['engineering'] })).toBe(false);
    expect(isPulseUser({ groups: ['ar_user'] })).toBe(false);
    expect(isPulseUser(null)).toBe(false);
    expect(isPulseUser(undefined)).toBe(false);
  });
});

describe('access helper edge cases', () => {
  it('handles users with no groups property', () => {
    expect(isStakeholdersUser({})).toBe(false);
    expect(isFinanceUser({})).toBe(false);
    expect(isArAdmin({})).toBe(false);
    expect(isInterviewAdminUser({})).toBe(false);
  });

  it('handles a non-array groups value (defensive normalization)', () => {
    expect(isFinanceUser({ groups: 'ar_admin' })).toBe(false);
    expect(isStakeholdersUser({ groups: null })).toBe(false);
  });

  it('ignores group objects without recognizable string keys', () => {
    expect(isFinanceUser({ groups: [{ id: 5 }, {}, null, 42] })).toBe(false);
  });

  it('normalizes admin role casing and whitespace', () => {
    expect(isAdminUser({ role: ' ADMIN ' })).toBe(true);
    expect(isAdminUser({ role: 'Member' })).toBe(false);
    expect(isAdminUser(null)).toBe(false);
  });
});

describe('auth selector hooks', () => {
  it('useAuth returns the whole auth slice', () => {
    const { result } = renderHook(() => useAuth());
    expect(result.current).toBe(mockState.auth);
  });

  it('useAuthUser returns the user', () => {
    const { result } = renderHook(() => useAuthUser());
    expect(result.current).toBe(mockState.auth.user);
  });

  it('useAuthToken returns the token', () => {
    const { result } = renderHook(() => useAuthToken());
    expect(result.current).toBe('tok-123');
  });

  it('useIsAuthenticated returns the auth flag', () => {
    const { result } = renderHook(() => useIsAuthenticated());
    expect(result.current).toBe(true);
  });
});

describe('useAuthActions', () => {
  it('login dispatches the login action with provided data', () => {
    const { result } = renderHook(() => useAuthActions());
    const authData = { token: 'new', user: { id: 'x' } };

    act(() => {
      result.current.login(authData);
    });

    expect(login).toHaveBeenCalledWith(authData);
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'auth/login', payload: authData });
  });

  it('logout dispatches logout + logoutSession with a session snapshot and clears the query cache', () => {
    const { result } = renderHook(() => useAuthActions());

    act(() => {
      result.current.logout();
    });

    expect(logout).toHaveBeenCalledTimes(1);
    expect(logoutSession).toHaveBeenCalledWith({
      token: 'tok-123',
      refreshToken: 'refresh-456',
      expiresAt: '2030-01-01T00:00:00Z',
      userId: 'u1',
    });
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'auth/logout' });
    expect(mockClear).toHaveBeenCalledTimes(1);
  });

  it('logout builds a null/empty snapshot when auth fields are missing', () => {
    mockState = { auth: {} };
    const { result } = renderHook(() => useAuthActions());

    act(() => {
      result.current.logout();
    });

    expect(logoutSession).toHaveBeenCalledWith({
      token: null,
      refreshToken: null,
      expiresAt: null,
      userId: '',
    });
    expect(mockClear).toHaveBeenCalledTimes(1);
  });
});
