import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PREMIUM_MATRIX_STORAGE_KEY,
  clonePremiumMatrix,
  premiumMatricesEqual,
  loadPremiumMatrixFromStorage,
  savePremiumMatrixToStorage,
  formatMatrixPremiumInr,
  parseMatrixPremiumInput,
  lookupPremiumFromMatrix,
  ageBandsValidationError,
  coverageColumnLabel,
  premiumMatrixValidationError,
  getPremiumMatrixStatus,
  lakhToRupees,
  rupeesToLakh,
  DEFAULT_COVERAGE_LAKHS,
  buildDefaultPremiumMatrix,
  DEFAULT_PREMIUM_MATRIX,
  defaultNewAgeBand,
  nextCoverageLakh,
  premiumMatrixCsvTemplate,
  parseAgeBandCells,
  parseCoverageHeaderToLakh,
  parsePremiumMatrixCsv,
  coverageColumnHeader,
  coverageSumInsuredInr,
  coverageColumnsSummary,
  DISCARD_CHANGES_DIALOG,
} from '../utils';

const matrix = {
  coverageColumns: [
    { id: 1, lakh: 1 },
    { id: 2, lakh: 2 },
  ],
  ageBands: [
    { id: 1, ageFrom: 0, ageTo: 35, premiums: { 1: 4852, 2: 9145 } },
    { id: 2, ageFrom: 36, ageTo: 45, premiums: { 1: 5276, 2: 9937 } },
  ],
};

describe('premium-matrix utils', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('clonePremiumMatrix deep-clones', () => {
    const cloned = clonePremiumMatrix(matrix);
    expect(cloned).toEqual(matrix);
    expect(cloned).not.toBe(matrix);
    expect(cloned.ageBands).not.toBe(matrix.ageBands);
  });

  it('premiumMatricesEqual compares by JSON', () => {
    expect(premiumMatricesEqual(matrix, clonePremiumMatrix(matrix))).toBe(true);
    expect(premiumMatricesEqual(matrix, { ...matrix, ageBands: [] })).toBe(false);
  });

  it('storage round trip', () => {
    expect(loadPremiumMatrixFromStorage()).toBeNull();
    expect(savePremiumMatrixToStorage(matrix)).toBe(true);
    expect(loadPremiumMatrixFromStorage()).toEqual(matrix);
    expect(PREMIUM_MATRIX_STORAGE_KEY).toBe('insurance-premium-matrix-v1');
  });

  it('loadPremiumMatrixFromStorage returns null for incomplete data', () => {
    window.localStorage.setItem(
      PREMIUM_MATRIX_STORAGE_KEY,
      JSON.stringify({ coverageColumns: [] })
    );
    expect(loadPremiumMatrixFromStorage()).toBeNull();
  });

  it('loadPremiumMatrixFromStorage returns null on bad JSON', () => {
    window.localStorage.setItem(PREMIUM_MATRIX_STORAGE_KEY, '{not json');
    expect(loadPremiumMatrixFromStorage()).toBeNull();
  });

  it('savePremiumMatrixToStorage returns false on error', () => {
    const spy = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(savePremiumMatrixToStorage(matrix)).toBe(false);
    spy.mockRestore();
  });

  it('formatMatrixPremiumInr', () => {
    expect(formatMatrixPremiumInr('')).toBe('');
    expect(formatMatrixPremiumInr(null)).toBe('');
    expect(formatMatrixPremiumInr('abc')).toBe('');
    expect(formatMatrixPremiumInr(127096)).toContain('1,27,096');
  });

  it('parseMatrixPremiumInput', () => {
    expect(parseMatrixPremiumInput('')).toBe('');
    expect(parseMatrixPremiumInput('₹1,27,096')).toBe(127096);
    expect(parseMatrixPremiumInput('abc')).toBe('');
    expect(parseMatrixPremiumInput('100.6')).toBe(101);
  });

  it('lookupPremiumFromMatrix', () => {
    expect(lookupPremiumFromMatrix(null, 30, 1)).toBeNull();
    expect(lookupPremiumFromMatrix(matrix, 'x', 1)).toBeNull();
    expect(lookupPremiumFromMatrix(matrix, 30, 0)).toBeNull();
    expect(lookupPremiumFromMatrix(matrix, 200, 1)).toBeNull(); // no band
    expect(lookupPremiumFromMatrix(matrix, 30, 99)).toBeNull(); // no col
    expect(lookupPremiumFromMatrix(matrix, 30, 1)).toBe(4852);
    const noPrem = {
      coverageColumns: [{ id: 1, lakh: 1 }],
      ageBands: [{ id: 1, ageFrom: 0, ageTo: 35, premiums: {} }],
    };
    expect(lookupPremiumFromMatrix(noPrem, 30, 1)).toBeNull();
  });

  it('ageBandsValidationError', () => {
    expect(ageBandsValidationError(matrix.ageBands)).toBeNull();
    expect(ageBandsValidationError([{ ageFrom: 10, ageTo: 5 }])).toContain('invalid');
    expect(
      ageBandsValidationError([
        { ageFrom: 0, ageTo: 35 },
        { ageFrom: 20, ageTo: 40 },
      ])
    ).toContain('overlaps');
    // single-age gap
    expect(
      ageBandsValidationError([
        { ageFrom: 0, ageTo: 35 },
        { ageFrom: 37, ageTo: 40 },
      ])
    ).toContain("isn't covered");
    // multi-age gap
    expect(
      ageBandsValidationError([
        { ageFrom: 0, ageTo: 35 },
        { ageFrom: 40, ageTo: 50 },
      ])
    ).toContain("aren't covered");
  });

  it('coverageColumnLabel', () => {
    expect(coverageColumnLabel(0)).toBe('Coverage');
    expect(coverageColumnLabel('x')).toBe('Coverage');
    expect(coverageColumnLabel(5)).toBe('5L');
  });

  it('premiumMatrixValidationError', () => {
    expect(premiumMatrixValidationError(matrix)).toBeNull();
    expect(premiumMatrixValidationError(null)).toContain('age band');
    expect(premiumMatrixValidationError({ ageBands: [], coverageColumns: [] })).toContain(
      'age band'
    );
    expect(
      premiumMatrixValidationError({ ageBands: [{ ageFrom: 0, ageTo: 5 }], coverageColumns: [] })
    ).toContain('coverage column');
    // invalid coverage lakh
    expect(
      premiumMatrixValidationError({
        ageBands: [{ id: 1, ageFrom: 0, ageTo: 5, premiums: {} }],
        coverageColumns: [{ id: 1, lakh: 0 }],
      })
    ).toContain('valid sum insured');
    // duplicate lakh
    expect(
      premiumMatrixValidationError({
        ageBands: [{ id: 1, ageFrom: 0, ageTo: 5, premiums: { 1: 10, 2: 10 } }],
        coverageColumns: [
          { id: 1, lakh: 5 },
          { id: 2, lakh: 5 },
        ],
      })
    ).toContain('Duplicate');
    // missing premium
    expect(
      premiumMatrixValidationError({
        ageBands: [{ id: 1, ageFrom: 0, ageTo: 5, premiums: { 1: 0 } }],
        coverageColumns: [{ id: 1, lakh: 5 }],
      })
    ).toContain('premium');
  });

  it('getPremiumMatrixStatus', () => {
    expect(getPremiumMatrixStatus(matrix)).toEqual({ ok: true, error: null });
    const bad = getPremiumMatrixStatus(null);
    expect(bad.ok).toBe(false);
    expect(bad.error).toBeTruthy();
  });

  it('lakhToRupees and rupeesToLakh', () => {
    expect(lakhToRupees(5)).toBe('500000');
    expect(lakhToRupees(0)).toBe('');
    expect(rupeesToLakh('₹5,00,000')).toBe(5);
    expect(rupeesToLakh('3')).toBe(3);
    expect(rupeesToLakh('')).toBeNaN();
  });

  it('buildDefaultPremiumMatrix exposes default lakhs', () => {
    expect(DEFAULT_COVERAGE_LAKHS).toContain(10);
    const m = buildDefaultPremiumMatrix();
    expect(m.coverageColumns.length).toBe(DEFAULT_COVERAGE_LAKHS.length);
    expect(m.ageBands.length).toBeGreaterThan(0);
    expect(DEFAULT_PREMIUM_MATRIX.coverageColumns.length).toBeGreaterThan(0);
  });

  it('defaultNewAgeBand', () => {
    const cols = [{ id: 1 }, { id: 2 }];
    // no bands
    const first = defaultNewAgeBand([], cols);
    expect(first.ageFrom).toBe('0');
    expect(first.premiums[1]).toBe('5000');
    // with bands
    const next = defaultNewAgeBand(
      [{ id: 1, ageFrom: 0, ageTo: 35, premiums: { 1: 5000, 2: 6000 } }],
      cols
    );
    expect(Number(next.ageFrom)).toBe(36);
    expect(next.premiums[1]).toBeDefined();
    // overflow (ageFrom > ageTo branch)
    const overflow = defaultNewAgeBand([{ id: 1, ageFrom: 95, ageTo: 100, premiums: {} }], cols);
    expect(overflow.ageFrom).toBe('0');
  });

  it('nextCoverageLakh', () => {
    expect(nextCoverageLakh([])).toBe(1);
    expect(nextCoverageLakh([{ lakh: 1 }, { lakh: 2 }])).toBe(3);
    // all suggested used -> max + 1
    const allUsed = DEFAULT_COVERAGE_LAKHS.map((lakh) => ({ lakh }));
    expect(nextCoverageLakh(allUsed)).toBe(11);
  });

  it('premiumMatrixCsvTemplate', () => {
    const tpl = premiumMatrixCsvTemplate(matrix);
    expect(tpl.split('\n')[0]).toContain('Age Band');
    expect(tpl).toContain('0-35');
  });

  it('parseAgeBandCells', () => {
    expect(parseAgeBandCells('0-35')).toEqual({ ageFrom: 0, ageTo: 35 });
    expect(parseAgeBandCells('0', '35')).toEqual({ ageFrom: 0, ageTo: 35 });
    expect(parseAgeBandCells('40', '')).toEqual({ ageFrom: 40, ageTo: 40 });
    expect(parseAgeBandCells('abc', 'x')).toBeNull();
  });

  it('parseCoverageHeaderToLakh', () => {
    expect(parseCoverageHeaderToLakh('')).toBeNaN();
    expect(parseCoverageHeaderToLakh('5L')).toBe(5);
    expect(parseCoverageHeaderToLakh('500000')).toBe(5);
    expect(parseCoverageHeaderToLakh('3')).toBe(3);
    expect(parseCoverageHeaderToLakh('abc')).toBeNaN();
  });

  it('parsePremiumMatrixCsv success (dual age columns)', () => {
    const csv = 'Age From,Age To,100000,200000\n0,35,4852,9145\n36,45,5276,9937';
    const result = parsePremiumMatrixCsv(csv, []);
    expect(result.error).toBeUndefined();
    expect(result.matrix.coverageColumns.length).toBe(2);
    expect(result.matrix.ageBands.length).toBe(2);
  });

  it('parsePremiumMatrixCsv success (single age column)', () => {
    const csv = 'Age Band,100000,200000\n0-35,4852,9145\n36-45,5276,9937';
    const result = parsePremiumMatrixCsv(csv, [10]);
    expect(result.error).toBeUndefined();
    expect(result.matrix.coverageColumns[0].id).toBe(11);
  });

  it('parsePremiumMatrixCsv errors', () => {
    expect(parsePremiumMatrixCsv('', []).error).toContain('header row');
    expect(parsePremiumMatrixCsv('single', []).error).toContain('header row');
    expect(parsePremiumMatrixCsv('Age\n0-35', []).error).toBeTruthy();
    // bad coverage header
    const badHead = parsePremiumMatrixCsv('Age Band,abc\n0-35,100', []);
    expect(badHead.error).toBeTruthy();
    // invalid age band row
    const badRow = parsePremiumMatrixCsv('Age Band,100000\nabc,4852', []);
    expect(badRow.error).toBeTruthy();
  });

  it('parsePremiumMatrixCsv numeric-only header path', () => {
    const csv = '100000,200000\n0-35,4852,9145';
    const result = parsePremiumMatrixCsv(csv, []);
    // Either parses or errors gracefully without throwing
    expect(result).toBeTruthy();
  });

  it('coverageColumnHeader / coverageSumInsuredInr', () => {
    expect(coverageColumnHeader(5)).toBe('5L coverage');
    expect(coverageSumInsuredInr(0)).toBe('');
    expect(coverageSumInsuredInr(5)).toContain('₹');
  });

  it('coverageColumnsSummary', () => {
    expect(coverageColumnsSummary([])).toBe('No coverage tiers');
    expect(coverageColumnsSummary([{ lakh: 1 }, { lakh: 2 }])).toBe('1L, 2L');
    const many = [1, 2, 3, 4, 5, 7].map((lakh) => ({ lakh }));
    expect(coverageColumnsSummary(many)).toContain('…');
  });

  it('DISCARD_CHANGES_DIALOG constant', () => {
    expect(DISCARD_CHANGES_DIALOG.title).toContain('Discard');
  });
});
