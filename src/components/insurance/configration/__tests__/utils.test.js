import { describe, expect, it } from 'vitest';
import { fmtINR, defaultNewSlab } from '../utils';

describe('fmtINR', () => {
  it('formats zero as ₹0', () => {
    expect(fmtINR(0)).toMatch(/₹\s*0/);
  });

  it('formats a plain integer without decimals', () => {
    expect(fmtINR(5000)).toMatch(/₹/);
    expect(fmtINR(5000)).toMatch(/5,000|5000/);
  });

  it('formats a lakh amount correctly', () => {
    expect(fmtINR(100000)).toMatch(/₹/);
    expect(fmtINR(100000)).toMatch(/1,00,000|100,000/);
  });

  it('returns a string', () => {
    expect(typeof fmtINR(12345)).toBe('string');
  });
});

describe('defaultNewSlab', () => {
  it('computes the next slab starting after the maximum ageTo', () => {
    const existing = [
      { ageFrom: 18, ageTo: 30, premium: 500 },
      { ageFrom: 31, ageTo: 45, premium: 700 },
    ];
    const result = defaultNewSlab(existing);
    expect(result.ageFrom).toBe(46);
    expect(result.ageTo).toBe(55);
    expect(result.premium).toBe('');
  });

  it('starts from 1 when existing slabs array is empty', () => {
    const result = defaultNewSlab([]);
    expect(result.ageFrom).toBe(1);
    expect(result.ageTo).toBe(10);
  });

  it('returns premium as empty string for manual entry', () => {
    const result = defaultNewSlab([{ ageFrom: 0, ageTo: 20, premium: 100 }]);
    expect(result.premium).toBe('');
  });

  it('uses the highest ageTo when slabs are out of order', () => {
    const existing = [
      { ageFrom: 40, ageTo: 60, premium: 900 },
      { ageFrom: 18, ageTo: 39, premium: 600 },
    ];
    const result = defaultNewSlab(existing);
    expect(result.ageFrom).toBe(61);
  });
});
