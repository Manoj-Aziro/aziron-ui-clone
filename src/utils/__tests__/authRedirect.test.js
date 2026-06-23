import { beforeEach, describe, expect, it } from 'vitest';

import {
  clearPostAuthRedirect,
  consumeStoredPostAuthRedirect,
  DEFAULT_POST_AUTH_REDIRECT,
  getPostAuthRedirectFromLocation,
  normalizePostAuthRedirect,
  POST_AUTH_REDIRECT_STORAGE_KEY,
  readStoredPostAuthRedirect,
  rememberPostAuthRedirect,
} from '@/utils/authRedirect';

describe('auth redirect helpers', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it('preserves safe internal paths with search and hash', () => {
    expect(normalizePostAuthRedirect('/profile/insurance?cycle=2026#family')).toBe(
      '/profile/insurance?cycle=2026#family'
    );
  });

  it('converts router location objects into an internal path', () => {
    expect(
      normalizePostAuthRedirect({
        pathname: '/profile/insurance',
        search: '?cycle=2026',
        hash: '#family',
      })
    ).toBe('/profile/insurance?cycle=2026#family');
  });

  it('returns the fallback for external or unsupported targets', () => {
    for (const target of [
      '',
      'profile/insurance',
      'https://evil.example/profile/insurance',
      '//evil.example/profile/insurance',
      '/\\evil.example/profile/insurance',
      '/login',
      '/login/reset',
      '/auth/callback?code=abc',
      '/sso/handoff?redirect=https%3A%2F%2Fapp.example.com',
    ]) {
      expect(normalizePostAuthRedirect(target)).toBe(DEFAULT_POST_AUTH_REDIRECT);
    }
  });

  it('reads the protected route target from React Router location state', () => {
    expect(
      getPostAuthRedirectFromLocation({
        state: {
          from: {
            pathname: '/profile/insurance',
            search: '?cycle=2026',
            hash: '#family',
          },
        },
      })
    ).toBe('/profile/insurance?cycle=2026#family');
  });

  it('uses the stored redirect when router state is missing', () => {
    rememberPostAuthRedirect('/profile/insurance?cycle=2026#family');

    expect(readStoredPostAuthRedirect()).toBe('/profile/insurance?cycle=2026#family');
    expect(getPostAuthRedirectFromLocation({ state: null })).toBe(
      '/profile/insurance?cycle=2026#family'
    );
  });

  it('prefers router state over a stored redirect', () => {
    rememberPostAuthRedirect('/profile/insurance');

    expect(
      getPostAuthRedirectFromLocation({
        state: {
          from: {
            pathname: '/settings/account',
            search: '?tab=security',
            hash: '',
          },
        },
      })
    ).toBe('/settings/account?tab=security');
  });

  it('consumes stored redirects after they are used', () => {
    rememberPostAuthRedirect('/profile/insurance');

    expect(consumeStoredPostAuthRedirect()).toBe('/profile/insurance');
    expect(window.sessionStorage.getItem(POST_AUTH_REDIRECT_STORAGE_KEY)).toBeNull();
  });

  it('clears stale redirects when the remembered target is the default', () => {
    rememberPostAuthRedirect('/profile/insurance');
    rememberPostAuthRedirect(DEFAULT_POST_AUTH_REDIRECT);

    expect(readStoredPostAuthRedirect()).toBe(DEFAULT_POST_AUTH_REDIRECT);
    expect(window.sessionStorage.getItem(POST_AUTH_REDIRECT_STORAGE_KEY)).toBeNull();
  });

  it('falls back for unsafe values written directly to storage', () => {
    window.sessionStorage.setItem(
      POST_AUTH_REDIRECT_STORAGE_KEY,
      'https://evil.example/profile/insurance'
    );

    expect(readStoredPostAuthRedirect()).toBe(DEFAULT_POST_AUTH_REDIRECT);
    clearPostAuthRedirect();
  });
});
