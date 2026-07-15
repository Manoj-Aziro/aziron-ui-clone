import { describe, it, expect, afterEach, vi } from 'vitest';

import {
  isVscodeRedirect,
  getVscodeCallbackUri,
  extractRedirectUriFromSearch,
  getEditorClientFromSearch,
  getEditorClientLabel,
  buildVscodeCallbackUrl,
  decodeOAuthStateParam,
  getExternalRedirectAllowlist,
  inferEditorClientFromRedirect,
  isEditorAuthRequest,
  isExplicitEditorAuthRequest,
  isVscodeOAuthState,
  isAllowedExternalRedirect,
  buildExternalCallbackUrl,
} from '../oauth';

describe('oauth — isVscodeRedirect', () => {
  it('recognises vscode:// targets', () => {
    expect(isVscodeRedirect('vscode://ext/auth')).toBe(true);
  });

  it('recognises editor loopback callbacks but rejects unsafe local URLs', () => {
    expect(isVscodeRedirect('http://127.0.0.1:54258/auth/callback?state=s1')).toBe(true);
    expect(isVscodeRedirect('http://localhost:54258/auth/callback?state=s1')).toBe(true);
    expect(isVscodeRedirect('http://127.0.0.1:54258/other')).toBe(false);
    expect(isVscodeRedirect('https://127.0.0.1:54258/auth/callback')).toBe(false);
    expect(isVscodeRedirect('http://127.0.0.1/auth/callback')).toBe(false);
  });

  it('rejects non-vscode and empty values', () => {
    expect(isVscodeRedirect('https://app')).toBe(false);
    expect(isVscodeRedirect('')).toBe(false);
    expect(isVscodeRedirect(null)).toBe(false);
    expect(isVscodeRedirect(undefined)).toBe(false);
  });
});

describe('oauth — getVscodeCallbackUri', () => {
  it('returns a vscode:// uri', () => {
    expect(getVscodeCallbackUri()).toMatch(/^vscode:\/\//);
  });
});

describe('oauth — extractRedirectUriFromSearch', () => {
  it('returns empty string for empty search', () => {
    expect(extractRedirectUriFromSearch('')).toBe('');
    expect(extractRedirectUriFromSearch()).toBe('');
  });

  it('returns empty string when no redirect key present', () => {
    expect(extractRedirectUriFromSearch('?foo=bar')).toBe('');
  });

  it('decodes an encoded vscode redirect_uri', () => {
    expect(extractRedirectUriFromSearch('?redirect_uri=vscode%3A%2F%2Fabc%2Fcb')).toBe(
      'vscode://abc/cb'
    );
  });

  it('decodes an explicit Pulse loopback callback with a double-encoded query separator', () => {
    const search =
      '?redirect_uri=http://127.0.0.1:54258/auth/callback%253Fstate=440e6151-a4a1-45eb-a4ba-4f06f8ae2e2c&editor_auth=1&editor_client=pulse';

    expect(extractRedirectUriFromSearch(search)).toBe(
      'http://127.0.0.1:54258/auth/callback?state=440e6151-a4a1-45eb-a4ba-4f06f8ae2e2c'
    );
  });

  it('requires explicit editor metadata before accepting a loopback callback', () => {
    const callback = 'http://127.0.0.1:54258/auth/callback%253Fstate=s1';
    expect(extractRedirectUriFromSearch(`?redirect_uri=${callback}`)).toBe('');
    expect(
      extractRedirectUriFromSearch(`?redirect_uri=${callback}&editor_auth=1&editor_client=bad%20id`)
    ).toBe('');
  });

  it('accepts a raw (already-decoded) vscode value', () => {
    expect(extractRedirectUriFromSearch('?redirectUri=vscode://abc/cb')).toBe('vscode://abc/cb');
  });

  it('reads from alternate query keys', () => {
    expect(extractRedirectUriFromSearch('?return_uri=vscode%3A%2F%2Fy')).toBe('vscode://y');
  });

  it('accepts legacy editor callbacks sent in OAuth state', () => {
    expect(extractRedirectUriFromSearch('?state=vscode%3A%2F%2Fx')).toBe('vscode://x');
  });

  it('rejects non-vscode targets (open redirect guard)', () => {
    expect(extractRedirectUriFromSearch('?redirect_uri=https://evil.com')).toBe('');
    expect(extractRedirectUriFromSearch('?state=https%3A%2F%2Fevil.com')).toBe('');
    expect(extractRedirectUriFromSearch('?state=random-oauth-state')).toBe('');
  });

  it('returns empty for malformed percent-encoding', () => {
    expect(extractRedirectUriFromSearch('?redirect_uri=%E0%A4%A')).toBe('');
  });

  it('returns the raw vscode value when decode throws but raw is already vscode://', () => {
    // URLSearchParams already decodes %3A%2F%2F → vscode://; the trailing bad
    // escape makes decodeURIComponent throw, so the catch falls through to the
    // raw isVscodeRedirect(firstMatch) branch.
    expect(extractRedirectUriFromSearch('?redirect_uri=vscode%3A%2F%2Fabc%2F%E0%A4%A')).toMatch(
      /^vscode:\/\//
    );
  });
});

describe('oauth — editor auth metadata', () => {
  it('reads a valid editor client from the query string', () => {
    expect(getEditorClientFromSearch('?editor_auth=1&editor_client=pulse')).toBe('pulse');
    expect(getEditorClientFromSearch('?editor_auth=1&editor_client=FusionX')).toBe('fusionx');
    expect(getEditorClientFromSearch('?editor_client=pulse')).toBe('');
  });

  it('rejects malformed editor client names', () => {
    expect(getEditorClientFromSearch('?editor_client=https://evil.example')).toBe('');
    expect(getEditorClientFromSearch('?editor_client=pulse%20editor')).toBe('');
  });

  it('requires both the explicit flag and an editor callback for editor auth requests', () => {
    const callback = 'vscode%3A%2F%2Faziron.aziron-pulse-review%2Fauth%2Fcallback';
    expect(isExplicitEditorAuthRequest(`?editor_auth=1&redirect_uri=${callback}`)).toBe(true);
    expect(isExplicitEditorAuthRequest(`?redirect_uri=${callback}`)).toBe(false);
    expect(isExplicitEditorAuthRequest('?editor_auth=1&redirect_uri=https%3A%2F%2Fapp')).toBe(
      false
    );
  });

  it('detects editor auth from redirect_uri alone', () => {
    const callback = 'vscode%3A%2F%2Faziron.aziron-pulse-review%2Fauth%2Fcallback%3Fstate%3Ds1';
    expect(isEditorAuthRequest(`?redirect_uri=${callback}`)).toBe(true);
    expect(isEditorAuthRequest('?redirect_uri=https%3A%2F%2Fevil.test')).toBe(false);
  });

  it('decodes vscode oauth state flags', () => {
    const state = window.btoa(JSON.stringify({ vscode: true, redirectUri: 'vscode://app/cb' }));
    expect(isVscodeOAuthState(state)).toBe(true);
    expect(decodeOAuthStateParam(state)).toEqual({
      vscode: true,
      redirectUri: 'vscode://app/cb',
    });
    expect(isVscodeOAuthState('not-json')).toBe(false);
  });

  it('infers pulse as the editor client from the callback authority', () => {
    expect(
      inferEditorClientFromRedirect('vscode://aziron.aziron-pulse-review/auth/callback?state=s1')
    ).toBe('pulse');
    expect(inferEditorClientFromRedirect('vscode://other/auth/callback')).toBe('');
  });

  it('maps known editor clients to user-facing labels', () => {
    expect(getEditorClientLabel('pulse')).toBe('Aziron Pulse');
    expect(getEditorClientLabel('fusionx')).toBe('FusionX');
    expect(getEditorClientLabel('unknown')).toBe('FusionX');
  });
});

describe('oauth — buildVscodeCallbackUrl', () => {
  it('appends a token to a vscode:// base', () => {
    const url = buildVscodeCallbackUrl('vscode://abc/cb', 'tok');
    expect(url).toContain('token=tok');
    expect(url).toMatch(/^vscode:\/\//);
  });

  it('does not append when token is empty/null', () => {
    expect(buildVscodeCallbackUrl('vscode://abc/cb', null)).not.toContain('token=');
    expect(buildVscodeCallbackUrl('vscode://abc/cb', '')).not.toContain('token=');
  });

  it('falls back to the safe default when base is not vscode://', () => {
    const built = buildVscodeCallbackUrl('https://evil.com', 'tok3');
    expect(built).not.toContain('evil.com');
    expect(built).toMatch(/^vscode:\/\//);
  });

  it('uses string fallback when URL constructor throws on the resolved base', () => {
    // '://broken' is not vscode:// so it resolves to the default vscode uri.
    expect(buildVscodeCallbackUrl('://broken', 'tok4')).toMatch(/^vscode:\/\//);
  });

  it('falls back to string concatenation when the URL constructor throws (with token)', () => {
    const spy = vi.spyOn(global, 'URL').mockImplementation(() => {
      throw new Error('boom');
    });
    // base is vscode:// (passes isVscodeRedirect, string-based) → resolvedBase used in catch.
    const withToken = buildVscodeCallbackUrl('vscode://abc/cb', 'tokX');
    expect(withToken).toBe('vscode://abc/cb?token=tokX&access_token=tokX');

    // existing query string → uses '&' separator.
    const withQuery = buildVscodeCallbackUrl('vscode://abc/cb?x=1', 'tokY');
    expect(withQuery).toBe('vscode://abc/cb?x=1&token=tokY&access_token=tokY');

    // no token → returns the base unchanged.
    const noToken = buildVscodeCallbackUrl('vscode://abc/cb', '');
    expect(noToken).toBe('vscode://abc/cb');
    spy.mockRestore();
  });
});

describe('oauth — external redirect helpers', () => {
  let urlSpy;

  afterEach(() => {
    if (urlSpy) {
      urlSpy.mockRestore();
      urlSpy = null;
    }
  });

  it('returns a default allowlist with localhost', () => {
    const list = getExternalRedirectAllowlist();
    expect(Array.isArray(list)).toBe(true);
    expect(list).toContain('http://localhost:5173');
  });

  it('allows http/https origins in the allowlist', () => {
    expect(isAllowedExternalRedirect('http://localhost:5173/path')).toBe(true);
  });

  it('rejects origins not in the allowlist', () => {
    expect(isAllowedExternalRedirect('https://evil.com')).toBe(false);
  });

  it('rejects non-http(s) protocols and empty input', () => {
    expect(isAllowedExternalRedirect('vscode://x')).toBe(false);
    expect(isAllowedExternalRedirect('')).toBe(false);
    expect(isAllowedExternalRedirect(null)).toBe(false);
  });

  it('rejects unparseable uris', () => {
    expect(isAllowedExternalRedirect('not a url')).toBe(false);
  });

  it('builds an external callback url with token for allowed origin', () => {
    const url = buildExternalCallbackUrl('http://localhost:5173/done', 'tk');
    expect(url).toContain('token=tk');
    expect(url).toContain('localhost:5173');
  });

  it('omits token when none provided', () => {
    const url = buildExternalCallbackUrl('http://localhost:5173/done');
    expect(url).not.toContain('token=');
  });

  it('returns empty string for disallowed origins', () => {
    expect(buildExternalCallbackUrl('https://evil.com', 'tk')).toBe('');
  });

  it('returns empty string when URL construction throws on an allowed-looking base', () => {
    // Force isAllowedExternalRedirect to pass, then make the URL constructor throw.
    const realURL = global.URL;
    let calls = 0;
    urlSpy = vi.spyOn(global, 'URL').mockImplementation((_arg) => {
      calls += 1;
      // First call is inside isAllowedExternalRedirect — succeed.
      if (calls === 1) return new realURL('http://localhost:5173');
      throw new Error('boom');
    });
    expect(buildExternalCallbackUrl('http://localhost:5173/done', 'tk')).toBe('');
  });
});
