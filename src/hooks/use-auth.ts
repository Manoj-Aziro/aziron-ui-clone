import {
  authToken,
  authRefreshToken,
  authUser,
  authExpiresAt,
  authLoading,
  authError,
  authStatus,
  isAuthenticated,
  validUser,
  login as loginAction,
  ssoLogin as ssoLoginAction,
  logout as logoutAction,
  resetAuth as resetAuthAction,
} from '@/stores/authStore';
import type { User } from '@/types';

// Hook to get all auth state
export function useAuth() {
  return {
    isAuthenticated: isAuthenticated.value,
    user: authUser.value,
    token: authToken.value,
    refreshToken: authRefreshToken.value,
    expiresAt: authExpiresAt.value,
    loading: authLoading.value,
    status: authStatus.value,
    error: authError.value,
  };
}

// Hook to get auth user
export function useAuthUser(): User | null {
  return authUser.value;
}

// Hook to get auth token
export function useAuthToken(): string | null {
  return authToken.value;
}

// Hook to get authentication status
export function useIsAuthenticated(): boolean {
  return isAuthenticated.value;
}

// Hook to get valid user (null if token expired)
export function useValidUser(): User | null {
  return validUser.value;
}

// Hook to get auth actions
export function useAuthActions() {
  return {
    login: loginAction,
    ssoLogin: ssoLoginAction,
    logout: logoutAction,
    resetAuth: resetAuthAction,
  };
}
