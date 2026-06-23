import { describe, expect, it } from 'vitest';

import {
  DEFAULT_POST_AUTH_REDIRECT,
  getPostAuthRedirectFromLocation,
  normalizePostAuthRedirect,
} from '@/utils/authRedirect';

describe('auth redirect helpers', () => {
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
});
