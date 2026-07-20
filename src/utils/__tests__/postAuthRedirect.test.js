import { beforeEach, describe, expect, it } from 'vitest';

import {
  clearPendingPostAuthTarget,
  consumePendingPostAuthTarget,
  sanitizePostAuthTarget,
  storePendingPostAuthTarget,
} from '@/utils/postAuthRedirect';

describe('postAuthRedirect utilities', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it.each([
    ['/insurance/overview', '/insurance/overview'],
    ['/dashboard?tab=1#notes', '/dashboard?tab=1#notes'],
  ])('accepts %s', (candidate, expectedTarget) => {
    expect(sanitizePostAuthTarget(candidate)).toBe(expectedTarget);
  });

  it.each([
    'https://evil.example',
    '//evil.example',
    'javascript:alert(1)',
    '/login',
    '/login/reset',
    '/auth/callback',
    '/auth/callback/continue',
    '/sso/handoff',
    '/sso/handoff/external',
    '/dashboard\\evil',
    '',
  ])('rejects %s', (candidate) => {
    expect(sanitizePostAuthTarget(candidate)).toBeNull();
  });

  it('allows an allowlisted SSO handoff to be stored for post-login resume', () => {
    const redirect = encodeURIComponent('http://localhost:5173/auth/callback?next=%2Fdashboard');
    expect(sanitizePostAuthTarget(`/sso/handoff?redirect=${redirect}`)).toBe(
      `/sso/handoff?redirect=${redirect}`
    );
  });

  it('stores and consumes sanitized targets', () => {
    expect(storePendingPostAuthTarget('/insurance/overview')).toBe('/insurance/overview');
    expect(window.sessionStorage.getItem('aziron_post_auth_redirect')).toBe('/insurance/overview');

    expect(consumePendingPostAuthTarget()).toBe('/insurance/overview');
    expect(window.sessionStorage.getItem('aziron_post_auth_redirect')).toBeNull();
  });

  it('clears invalid stored targets when consuming', () => {
    window.sessionStorage.setItem('aziron_post_auth_redirect', 'https://evil.example');

    expect(consumePendingPostAuthTarget()).toBeNull();
    expect(window.sessionStorage.getItem('aziron_post_auth_redirect')).toBeNull();
  });

  it('clears the pending target explicitly', () => {
    storePendingPostAuthTarget('/insurance/overview');

    clearPendingPostAuthTarget();

    expect(window.sessionStorage.getItem('aziron_post_auth_redirect')).toBeNull();
  });
});
