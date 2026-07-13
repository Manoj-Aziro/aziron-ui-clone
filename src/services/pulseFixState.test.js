import { describe, expect, it } from 'vitest';

import {
  decodePulseFixToken,
  normalizePulseFixStatus,
  publishedPulsePRURL,
  pulseFixErrorMessage,
  safeInternalRedirect,
} from './pulseFixState';

const tokenFor = (claims) => {
  const encode = (value) =>
    globalThis
      .btoa(JSON.stringify(value))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replaceAll('=', '');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}.signature`;
};

const validClaims = {
  jti: '3dc8e980-8cc4-4699-9c16-c2b21a26b9f8',
  repo_full_name: 'org/repo',
  pr_number: 42,
  finding_id: 'finding-7',
  source_head_sha: 'abc123',
  source_head_ref: 'feature/fix',
  source_base_ref: 'main',
  exp: 2_000_000_000,
};

describe('Pulse fix confirmation state', () => {
  it('decodes the immutable source summary and rejects expired links', () => {
    expect(decodePulseFixToken(tokenFor(validClaims), 1_900_000_000_000)).toMatchObject({
      repository: 'org/repo',
      pullRequest: 42,
      findingId: 'finding-7',
      sourceHeadSha: 'abc123',
    });
    expect(() => decodePulseFixToken(tokenFor(validClaims), 2_100_000_000_000)).toThrow(/expired/i);
  });

  it.each([
    ['source PR head changed', 'source pull request changed'],
    ['selected finding is no longer available', 'selected finding is missing'],
    ['generated fix changes unrelated path', 'rejected the generated diff'],
    ['flow failed without progress timeout', 'timed out'],
    ['pull request publication failed', 'could not publish'],
  ])('maps %s to an actionable controlled error', (detail, expected) => {
    expect(pulseFixErrorMessage({ message: detail })).toMatch(new RegExp(expected, 'i'));
  });

  it('normalizes terminal states and allows only GitHub pull request URLs', () => {
    expect(normalizePulseFixStatus('stale')).toBe('failed');
    expect(normalizePulseFixStatus('completed')).toBe('completed');
    expect(publishedPulsePRURL('https://github.com/org/repo/pull/9')).toContain('/pull/9');
    expect(publishedPulsePRURL('https://evil.example/org/repo/pull/9')).toBe('');
  });

  it('preserves a safe authenticated return path', () => {
    expect(
      safeInternalRedirect({ pathname: '/pulse/fix/confirm', search: '?token=abc', hash: '' })
    ).toBe('/pulse/fix/confirm?token=abc');
    expect(safeInternalRedirect('//evil.example')).toBe('/dashboard');
  });
});
