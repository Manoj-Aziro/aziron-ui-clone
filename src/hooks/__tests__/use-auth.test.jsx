import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const {
  useAppDispatchMock,
  useAppSelectorMock,
  loginAction,
  logoutAction,
  logoutSessionAction,
  queryClientMock,
} = vi.hoisted(() => ({
  useAppDispatchMock: vi.fn(),
  useAppSelectorMock: vi.fn(),
  loginAction: vi.fn((p) => ({ type: 'auth/login', payload: p })),
  logoutAction: vi.fn(() => ({ type: 'auth/logout' })),
  logoutSessionAction: vi.fn((p) => ({ type: 'auth/logoutSession', payload: p })),
  queryClientMock: { clear: vi.fn() },
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: useAppDispatchMock,
  useAppSelector: useAppSelectorMock,
}));

vi.mock('@/redux/slices/authSlice', () => ({
  login: loginAction,
  logout: logoutAction,
  logoutSession: logoutSessionAction,
}));

vi.mock('@/lib/queryUtils', () => ({ queryClient: queryClientMock }));

import {
  selectAuth,
  selectAuthUser,
  selectAuthToken,
  selectAuthRefreshToken,
  selectAuthExpiry,
  selectIsAuthenticated,
  isAdminUser,
  isSuperUser,
  isArAdmin,
  isInterviewAdminUser,
  isStakeholdersUser,
  isFinanceUser,
  isPulseUser,
  isVisitorManagementUser,
  useAuth,
  useAuthUser,
  useAuthToken,
  useIsAuthenticated,
  useAuthActions,
} from '../use-auth';

describe('use-auth selectors', () => {
  const state = {
    auth: {
      user: { id: 'u1' },
      token: 'tok',
      refreshToken: 'rtok',
      expiresAt: 123,
      isAuthenticated: true,
    },
  };

  it('select the right slices of auth state', () => {
    expect(selectAuth(state)).toBe(state.auth);
    expect(selectAuthUser(state)).toEqual({ id: 'u1' });
    expect(selectAuthToken(state)).toBe('tok');
    expect(selectAuthRefreshToken(state)).toBe('rtok');
    expect(selectAuthExpiry(state)).toBe(123);
    expect(selectIsAuthenticated(state)).toBe(true);
  });
});

describe('use-auth role predicates', () => {
  it('isAdminUser: role admin or super_user', () => {
    expect(isAdminUser({ role: 'ADMIN' })).toBe(true);
    expect(isAdminUser({ super_user: true })).toBe(true);
    expect(isAdminUser({ role: 'user' })).toBe(false);
    expect(isAdminUser(null)).toBe(false);
    expect(isAdminUser(undefined)).toBe(false);
  });

  it('isSuperUser: only super_user (NOT a plain org admin)', () => {
    expect(isSuperUser({ super_user: true })).toBe(true);
    expect(isSuperUser({ role: 'admin' })).toBe(false);
    expect(isSuperUser({ role: 'user' })).toBe(false);
    expect(isSuperUser(null)).toBe(false);
    expect(isSuperUser(undefined)).toBe(false);
  });

  it('isArAdmin: checks group access keys (string groups)', () => {
    expect(isArAdmin({ groups: ['ar_admin'] })).toBe(true);
    expect(isArAdmin({ groups: ['something_else'] })).toBe(false);
    expect(isArAdmin({})).toBe(false);
  });

  it('group access keys support name/code/slug object shapes', () => {
    expect(isArAdmin({ groups: [{ name: 'AR_ADMIN' }] })).toBe(true);
    expect(isArAdmin({ groups: [{ code: 'ar_admin' }] })).toBe(true);
    expect(isArAdmin({ groups: [{ slug: 'ar_admin' }] })).toBe(true);
    // object with no recognized key -> filtered out
    expect(isArAdmin({ groups: [{ foo: 'ar_admin' }] })).toBe(false);
    // non-array groups -> empty set
    expect(isArAdmin({ groups: 'ar_admin' })).toBe(false);
  });

  it('isInterviewAdminUser: admin OR talent-assurance group', () => {
    expect(isInterviewAdminUser({ role: 'admin' })).toBe(true);
    expect(isInterviewAdminUser({ groups: ['az_ta_recruiter'] })).toBe(true);
    expect(isInterviewAdminUser({ groups: ['random'] })).toBe(false);
  });

  it('isStakeholdersUser: stakeholder group keys only', () => {
    expect(isStakeholdersUser({ groups: ['aziron_eng_stakeholders_digital'] })).toBe(true);
    expect(isStakeholdersUser({ groups: ['random'] })).toBe(false);
    // admin alone is not a stakeholder
    expect(isStakeholdersUser({ role: 'admin' })).toBe(false);
  });

  it('isFinanceUser: finance group keys', () => {
    expect(isFinanceUser({ groups: ['ar_user'] })).toBe(true);
    expect(isFinanceUser({ groups: ['ar_admin'] })).toBe(true);
    expect(isFinanceUser({ groups: [] })).toBe(false);
  });

  it('isPulseUser: admin OR pulse group keys', () => {
    expect(isPulseUser({ role: 'admin' })).toBe(true);
    expect(isPulseUser({ groups: ['az_pulse_viewer'] })).toBe(true);
    expect(isPulseUser({ groups: ['aziron_devops'] })).toBe(true);
    expect(isPulseUser({ groups: ['random'] })).toBe(false);
  });

  it('isVisitorManagementUser: visitor staff group keys', () => {
    expect(isVisitorManagementUser({ groups: ['az_visitor_admin'] })).toBe(true);
    expect(isVisitorManagementUser({ groups: ['az_visitor_security'] })).toBe(true);
    expect(isVisitorManagementUser({ groups: [{ name: ' VISITOR_ADMIN ' }] })).toBe(true);
    expect(isVisitorManagementUser({ groups: [{ slug: 'visitor_security' }] })).toBe(true);
    expect(isVisitorManagementUser({ groups: ['ar_admin'] })).toBe(false);
  });
});

describe('use-auth hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('useAuth/useAuthUser/useAuthToken/useIsAuthenticated read via selectors', () => {
    useAppSelectorMock.mockImplementation((sel) =>
      sel({ auth: { user: { id: 'u' }, token: 't', isAuthenticated: true } })
    );

    expect(renderHook(() => useAuth()).result.current).toEqual({
      user: { id: 'u' },
      token: 't',
      isAuthenticated: true,
    });
    expect(renderHook(() => useAuthUser()).result.current).toEqual({ id: 'u' });
    expect(renderHook(() => useAuthToken()).result.current).toBe('t');
    expect(renderHook(() => useIsAuthenticated()).result.current).toBe(true);
  });

  it('useAuthActions: loginUser dispatches login', () => {
    const dispatch = vi.fn();
    useAppDispatchMock.mockReturnValue(dispatch);
    useAppSelectorMock.mockReturnValue({
      token: 't',
      refreshToken: 'r',
      expiresAt: 9,
      user: { id: 'u' },
    });

    const { result } = renderHook(() => useAuthActions());
    act(() => result.current.login({ token: 'new' }));

    expect(loginAction).toHaveBeenCalledWith({ token: 'new' });
    expect(dispatch).toHaveBeenCalledWith({ type: 'auth/login', payload: { token: 'new' } });
  });

  it('useAuthActions: logoutUser snapshots session, dispatches logout + logoutSession, clears query cache', () => {
    const dispatch = vi.fn();
    useAppDispatchMock.mockReturnValue(dispatch);
    useAppSelectorMock.mockReturnValue({
      token: 't',
      refreshToken: 'r',
      expiresAt: 9,
      user: { id: 'u' },
    });

    const { result } = renderHook(() => useAuthActions());
    act(() => result.current.logout());

    expect(logoutSessionAction).toHaveBeenCalledWith({
      token: 't',
      refreshToken: 'r',
      expiresAt: 9,
      userId: 'u',
    });
    expect(logoutAction).toHaveBeenCalled();
    expect(queryClientMock.clear).toHaveBeenCalled();
  });

  it('useAuthActions: logoutUser returns the visitor kiosk landing URL for visitor staff', () => {
    vi.stubEnv('VITE_EXTERNAL_REDIRECT_ALLOWLIST', 'http://172.30.62.31:8888');
    vi.stubEnv('VITE_VISITOR_APP_URL', 'http://172.30.62.31:8888');
    const dispatch = vi.fn();
    useAppDispatchMock.mockReturnValue(dispatch);
    useAppSelectorMock.mockReturnValue({
      token: 't',
      refreshToken: 'r',
      expiresAt: 9,
      user: { id: 'u', groups: ['az_visitor_security'] },
    });

    const { result } = renderHook(() => useAuthActions());
    let redirectUrl = '';
    act(() => {
      redirectUrl = result.current.logout();
    });

    expect(redirectUrl).toBe('http://172.30.62.31:8888/');
    vi.unstubAllEnvs();
  });

  it('useAuthActions: logoutUser defaults snapshot fields when auth is null', () => {
    const dispatch = vi.fn();
    useAppDispatchMock.mockReturnValue(dispatch);
    useAppSelectorMock.mockReturnValue(null);

    const { result } = renderHook(() => useAuthActions());
    act(() => result.current.logout());

    expect(logoutSessionAction).toHaveBeenCalledWith({
      token: null,
      refreshToken: null,
      expiresAt: null,
      userId: '',
    });
  });
});
