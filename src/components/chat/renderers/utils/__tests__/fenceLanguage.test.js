import { describe, expect, it } from 'vitest';

import { parseFenceLanguage } from '../fenceLanguage';

describe('parseFenceLanguage', () => {
  it('parses plain fence type', () => {
    expect(parseFenceLanguage('chartjs')).toEqual({
      raw: 'chartjs',
      type: 'chartjs',
      version: null,
    });
  });

  it('parses versioned fence type', () => {
    expect(parseFenceLanguage('workflow:v1')).toEqual({
      raw: 'workflow:v1',
      type: 'workflow',
      version: 'v1',
    });
  });

  it('returns null for invalid tokens', () => {
    expect(parseFenceLanguage('')).toBeNull();
    expect(parseFenceLanguage('invalid type')).toBeNull();
    expect(parseFenceLanguage(null)).toBeNull();
  });
});
