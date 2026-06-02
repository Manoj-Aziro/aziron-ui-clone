import { describe, expect, it } from 'vitest';
import { INSURANCE_PAGES } from '../constants';

describe('INSURANCE_PAGES', () => {
  it('exports OVERVIEW as "overview"', () => {
    expect(INSURANCE_PAGES.OVERVIEW).toBe('overview');
  });

  it('exports FINANCES as "financial-insights"', () => {
    expect(INSURANCE_PAGES.FINANCES).toBe('financial-insights');
  });

  it('exports CONFIG as "configuration"', () => {
    expect(INSURANCE_PAGES.CONFIG).toBe('configuration');
  });

  it('has exactly three route keys', () => {
    expect(Object.keys(INSURANCE_PAGES)).toHaveLength(3);
  });

  it('all values are non-empty strings', () => {
    Object.values(INSURANCE_PAGES).forEach((v) => {
      expect(typeof v).toBe('string');
      expect(v.length).toBeGreaterThan(0);
    });
  });

  it('all values are distinct', () => {
    const values = Object.values(INSURANCE_PAGES);
    expect(new Set(values).size).toBe(values.length);
  });
});
