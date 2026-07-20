import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  buildVisitorAppCallbackUrl,
  buildVisitorAppLandingUrl,
  getVisitorAppOrigin,
} from '../visitorAppRedirect';

describe('visitor app redirect helpers', () => {
  const originalLocation = window.location;

  const tokenWithClaims = (claims) => {
    const encode = (value) =>
      btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(claims)}.sig`;
  };

  afterEach(() => {
    vi.unstubAllEnvs();
    window.location = originalLocation;
  });

  it('prefers the configured visitor app URL', () => {
    vi.stubEnv('VITE_EXTERNAL_REDIRECT_ALLOWLIST', 'http://172.30.62.31:8888');
    vi.stubEnv('VITE_VISITOR_APP_URL', 'http://172.30.62.31:8888/');

    expect(getVisitorAppOrigin()).toBe('http://172.30.62.31:8888');
  });

  it('selects the visitor :8888 origin from the external redirect allowlist', () => {
    delete window.location;
    window.location = { ...originalLocation, origin: 'http://172.30.62.31:81' };
    vi.stubEnv(
      'VITE_EXTERNAL_REDIRECT_ALLOWLIST',
      'http://localhost:5173,http://172.30.62.31:8888'
    );

    expect(getVisitorAppOrigin()).toBe('http://172.30.62.31:8888');
  });

  it('builds a callback only for visitor-management users and allowlisted origins', () => {
    vi.stubEnv('VITE_EXTERNAL_REDIRECT_ALLOWLIST', 'http://172.30.62.31:8888');
    vi.stubEnv('VITE_VISITOR_APP_URL', 'http://172.30.62.31:8888');

    const url = buildVisitorAppCallbackUrl({
      user: { groups: ['az_visitor_security'] },
      token: 'visitor-token',
    });

    const parsed = new URL(url);
    expect(parsed.origin).toBe('http://172.30.62.31:8888');
    expect(parsed.pathname).toBe('/auth/callback');
    expect(parsed.searchParams.get('next')).toBe('/dashboard');
    expect(parsed.searchParams.get('token')).toBe('visitor-token');

    expect(
      buildVisitorAppCallbackUrl({ user: { groups: ['ar_admin'] }, token: 'visitor-token' })
    ).toBe('');
  });

  it('builds the kiosk landing URL for visitor-management users after logout', () => {
    vi.stubEnv('VITE_EXTERNAL_REDIRECT_ALLOWLIST', 'http://172.30.62.31:8888');
    vi.stubEnv('VITE_VISITOR_APP_URL', 'http://172.30.62.31:8888');

    expect(buildVisitorAppLandingUrl({ user: { groups: ['az_visitor_security'] } })).toBe(
      'http://172.30.62.31:8888/'
    );
    expect(buildVisitorAppLandingUrl({ user: { groups: ['ar_admin'] } })).toBe('');
  });

  it('builds the kiosk landing URL when visitor groups are only in token claims', () => {
    vi.stubEnv('VITE_VISITOR_APP_URL', 'http://172.30.62.31:8888');

    expect(
      buildVisitorAppLandingUrl({
        user: { id: 'u1' },
        token: tokenWithClaims({ groups: ['az_visitor_security'] }),
      })
    ).toBe('http://172.30.62.31:8888/');
  });
});
