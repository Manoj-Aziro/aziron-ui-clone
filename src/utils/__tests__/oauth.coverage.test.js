import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  buildExternalCallbackUrl,
  buildVscodeCallbackUrl,
  extractRedirectUriFromSearch,
  getExternalRedirectAllowlist,
  getVscodeCallbackUri,
  isAllowedExternalRedirect,
  isVscodeRedirect,
} from '../oauth';

// Complementary coverage for src/utils/oauth.js — focuses on the cross-app SSO
// handoff helpers (getExternalRedirectAllowlist / isAllowedExternalRedirect /
// buildExternalCallbackUrl) that the sibling oauth-flow-appversion.test.js does
// not exercise, plus a few extra branches for the vscode helpers.

describe('oauth vscode helpers (complementary branches)', () => {
  it('isVscodeRedirect handles nullish / non-vscode candidates', () => {
    expect(isVscodeRedirect(undefined)).toBe(false);
    expect(isVscodeRedirect(null)).toBe(false);
    expect(isVscodeRedirect('')).toBe(false);
    expect(isVscodeRedirect('vscode://x/y')).toBe(true);
  });

  it('getVscodeCallbackUri returns a vscode:// URI', () => {
    expect(getVscodeCallbackUri()).toMatch(/^vscode:\/\//);
  });

  it('extractRedirectUriFromSearch returns empty for blank / no-match / non-vscode', () => {
    // line 13: empty search (also exercises the default param)
    expect(extractRedirectUriFromSearch()).toBe('');
    expect(extractRedirectUriFromSearch('')).toBe('');
    // line 21: present keys but no matching redirect value
    expect(extractRedirectUriFromSearch('?foo=bar')).toBe('');
    // line 40: a redirect value that is neither a decodable-vscode nor a raw
    // vscode target must be rejected (open-redirect guard).
    expect(extractRedirectUriFromSearch('?redirect_uri=https://evil.com')).toBe('');
  });

  it('extractRedirectUriFromSearch supports alternate query keys', () => {
    // redirectUri (camelCase) key
    expect(
      extractRedirectUriFromSearch('?redirectUri=vscode%3A%2F%2Fabc%2Fcallback')
    ).toBe('vscode://abc/callback');
    // return_uri key
    expect(
      extractRedirectUriFromSearch('?return_uri=vscode%3A%2F%2Fxyz')
    ).toBe('vscode://xyz');
    // already-decoded vscode value that is not URI-encoded still passes the
    // post-decode branch (decodeURIComponent leaves it unchanged).
    expect(extractRedirectUriFromSearch('?state=vscode://plain')).toBe(
      'vscode://plain'
    );
  });

  it('buildVscodeCallbackUrl appends / omits token via URL path', () => {
    const built = buildVscodeCallbackUrl('vscode://abc/cb', 'tok-A');
    expect(built).toContain('token=tok-A');

    // Empty token must not append a token param.
    const noToken = buildVscodeCallbackUrl('vscode://abc/cb', '');
    expect(noToken).not.toContain('token=');
  });

  it('buildVscodeCallbackUrl falls back via catch when new URL throws on a vscode base', () => {
    // A base that starts with vscode:// (so passes isVscodeRedirect and is used
    // as resolvedBase) but is not a parseable URL forces the catch branch which
    // does manual string concatenation of the token.
    const ctor = global.URL;
    const spy = vi.spyOn(global, 'URL').mockImplementation((arg) => {
      if (typeof arg === 'string' && arg.startsWith('vscode://throw')) {
        throw new TypeError('Invalid URL');
      }
      return new ctor(arg);
    });
    try {
      const noQuery = buildVscodeCallbackUrl('vscode://throw/cb', 'tokX');
      expect(noQuery).toBe('vscode://throw/cb?token=tokX');

      const withQuery = buildVscodeCallbackUrl('vscode://throw/cb?a=1', 'tokY');
      expect(withQuery).toBe('vscode://throw/cb?a=1&token=tokY');

      // Falsy token => returns the base unchanged via the catch branch.
      const noTok = buildVscodeCallbackUrl('vscode://throw/cb', '');
      expect(noTok).toBe('vscode://throw/cb');
    } finally {
      spy.mockRestore();
    }
  });

  it('extractRedirectUriFromSearch returns raw vscode value when decode yields non-vscode (decode catch / line 36-40)', () => {
    // A value whose percent-encoding is malformed makes decodeURIComponent throw,
    // skipping the decoded branch; the raw value itself starts with vscode:// so
    // the post-catch isVscodeRedirect(firstMatch) branch returns it.
    expect(extractRedirectUriFromSearch('?redirect_uri=vscode://a%ZZb')).toBe(
      'vscode://a%ZZb'
    );
  });
});

describe('getExternalRedirectAllowlist', () => {
  const original = import.meta.env?.VITE_EXTERNAL_REDIRECT_ALLOWLIST;

  afterEach(() => {
    if (original === undefined) {
      delete import.meta.env.VITE_EXTERNAL_REDIRECT_ALLOWLIST;
    } else {
      import.meta.env.VITE_EXTERNAL_REDIRECT_ALLOWLIST = original;
    }
  });

  it('returns the default local visitor origin when env unset', () => {
    delete import.meta.env.VITE_EXTERNAL_REDIRECT_ALLOWLIST;
    expect(getExternalRedirectAllowlist()).toEqual(['http://localhost:5173']);
  });

  it('parses, trims, and filters a comma-separated allowlist', () => {
    import.meta.env.VITE_EXTERNAL_REDIRECT_ALLOWLIST =
      ' https://a.example.com ,, https://b.example.com ,';
    expect(getExternalRedirectAllowlist()).toEqual([
      'https://a.example.com',
      'https://b.example.com',
    ]);
  });
});

describe('isAllowedExternalRedirect', () => {
  const original = import.meta.env?.VITE_EXTERNAL_REDIRECT_ALLOWLIST;

  beforeEach(() => {
    import.meta.env.VITE_EXTERNAL_REDIRECT_ALLOWLIST = 'https://allowed.example.com';
  });

  afterEach(() => {
    if (original === undefined) {
      delete import.meta.env.VITE_EXTERNAL_REDIRECT_ALLOWLIST;
    } else {
      import.meta.env.VITE_EXTERNAL_REDIRECT_ALLOWLIST = original;
    }
  });

  it('returns false for empty / nullish uris', () => {
    expect(isAllowedExternalRedirect('')).toBe(false);
    expect(isAllowedExternalRedirect(undefined)).toBe(false);
    expect(isAllowedExternalRedirect(null)).toBe(false);
  });

  it('returns false for unparsable uris (catch branch)', () => {
    expect(isAllowedExternalRedirect('not a url')).toBe(false);
    expect(isAllowedExternalRedirect('://broken')).toBe(false);
  });

  it('rejects non-http(s) protocols even if origin would match', () => {
    expect(isAllowedExternalRedirect('vscode://allowed.example.com')).toBe(false);
    expect(isAllowedExternalRedirect('ftp://allowed.example.com')).toBe(false);
    expect(isAllowedExternalRedirect('javascript:alert(1)')).toBe(false);
  });

  it('rejects origins not present in the allowlist', () => {
    expect(isAllowedExternalRedirect('https://evil.example.com')).toBe(false);
    // Right host, wrong scheme => different origin.
    expect(isAllowedExternalRedirect('http://allowed.example.com')).toBe(false);
  });

  it('accepts an allowlisted https origin (with path/query ignored for origin match)', () => {
    expect(isAllowedExternalRedirect('https://allowed.example.com/cb?x=1')).toBe(
      true
    );
  });

  it('accepts an allowlisted http origin', () => {
    import.meta.env.VITE_EXTERNAL_REDIRECT_ALLOWLIST = 'http://localhost:5173';
    expect(isAllowedExternalRedirect('http://localhost:5173/handoff')).toBe(true);
  });
});

describe('buildExternalCallbackUrl', () => {
  const original = import.meta.env?.VITE_EXTERNAL_REDIRECT_ALLOWLIST;

  beforeEach(() => {
    import.meta.env.VITE_EXTERNAL_REDIRECT_ALLOWLIST = 'https://allowed.example.com';
  });

  afterEach(() => {
    if (original === undefined) {
      delete import.meta.env.VITE_EXTERNAL_REDIRECT_ALLOWLIST;
    } else {
      import.meta.env.VITE_EXTERNAL_REDIRECT_ALLOWLIST = original;
    }
  });

  it('returns empty string for disallowed origins (no token leak)', () => {
    const out = buildExternalCallbackUrl('https://evil.example.com', 'secret');
    expect(out).toBe('');
  });

  it('returns empty string for non-http(s) schemes', () => {
    expect(buildExternalCallbackUrl('vscode://allowed.example.com', 'secret')).toBe(
      ''
    );
  });

  it('appends the token to an allowlisted origin', () => {
    const out = buildExternalCallbackUrl(
      'https://allowed.example.com/cb',
      'my-token'
    );
    expect(out).toContain('https://allowed.example.com/cb');
    expect(out).toContain('token=my-token');
  });

  it('omits the token param when token is falsy but base is allowlisted', () => {
    const out = buildExternalCallbackUrl('https://allowed.example.com/cb', '');
    expect(out).toBe('https://allowed.example.com/cb');
    expect(out).not.toContain('token=');
  });

  it('preserves existing query params and adds token', () => {
    const out = buildExternalCallbackUrl(
      'https://allowed.example.com/cb?ref=1',
      'tok'
    );
    expect(out).toContain('ref=1');
    expect(out).toContain('token=tok');
  });

  it('returns empty string when URL construction throws after allowlist passes (catch / line 99)', () => {
    // isAllowedExternalRedirect must succeed (first URL build) while the second
    // URL build inside buildExternalCallbackUrl throws — drive this with a
    // counter-based URL mock so only the second construction fails.
    const ctor = global.URL;
    let calls = 0;
    const spy = vi.spyOn(global, 'URL').mockImplementation((arg) => {
      calls += 1;
      // First construction (inside isAllowedExternalRedirect) succeeds; the
      // second (inside buildExternalCallbackUrl) throws.
      if (calls === 2) {
        throw new TypeError('Invalid URL');
      }
      return new ctor(arg);
    });
    try {
      const out = buildExternalCallbackUrl(
        'https://allowed.example.com/cb',
        'secret'
      );
      expect(out).toBe('');
    } finally {
      spy.mockRestore();
    }
  });
});
