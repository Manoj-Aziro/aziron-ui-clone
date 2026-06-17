import { describe, it, expect, beforeEach, vi } from 'vitest';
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
  SUGGESTED_COVERAGE_LAKHS,
  nextCoverageLakh,
  premiumMatrixCsvTemplate,
  parseAgeBandCells,
  parseCoverageHeaderToLakh,
  parsePremiumMatrixCsv,
  coverageColumnHeader,
  coverageSumInsuredInr,
  coverageColumnsSummary,
  DISCARD_CHANGES_DIALOG,
} from '../utils.js';

// A small valid matrix: 2 age bands, 2 coverage columns
function makeValidMatrix() {
  return {
    coverageColumns: [
      { id: 1, lakh: 1 },
      { id: 2, lakh: 2 },
    ],
    ageBands: [
      { id: 1, ageFrom: 0, ageTo: 35, premiums: { 1: 4852, 2: 9145 } },
      { id: 2, ageFrom: 36, ageTo: 45, premiums: { 1: 5276, 2: 9937 } },
    ],
  };
}

describe('constants', () => {
  it('exposes the storage key', () => {
    expect(PREMIUM_MATRIX_STORAGE_KEY).toBe('insurance-premium-matrix-v1');
  });

  it('exposes default coverage lakhs', () => {
    expect(DEFAULT_COVERAGE_LAKHS).toEqual([1, 2, 3, 4, 5, 7, 10]);
    expect(SUGGESTED_COVERAGE_LAKHS).toBe(DEFAULT_COVERAGE_LAKHS);
  });

  it('exposes the discard dialog copy', () => {
    expect(DISCARD_CHANGES_DIALOG).toMatchObject({
      title: 'Discard unsaved changes?',
      confirmText: 'Discard changes',
      cancelText: 'Keep editing',
    });
    expect(typeof DISCARD_CHANGES_DIALOG.description).toBe('string');
  });
});

describe('clonePremiumMatrix', () => {
  it('deep clones the matrix', () => {
    const m = makeValidMatrix();
    const copy = clonePremiumMatrix(m);
    expect(copy).toEqual(m);
    expect(copy).not.toBe(m);
    expect(copy.ageBands).not.toBe(m.ageBands);
    copy.ageBands[0].ageFrom = 99;
    expect(m.ageBands[0].ageFrom).toBe(0);
  });
});

describe('premiumMatricesEqual', () => {
  it('returns true for structurally equal matrices', () => {
    expect(premiumMatricesEqual(makeValidMatrix(), makeValidMatrix())).toBe(true);
  });

  it('returns false for differing matrices', () => {
    const a = makeValidMatrix();
    const b = makeValidMatrix();
    b.ageBands[0].premiums[1] = 1;
    expect(premiumMatricesEqual(a, b)).toBe(false);
  });
});

describe('loadPremiumMatrixFromStorage / savePremiumMatrixToStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('returns null when nothing stored', () => {
    expect(loadPremiumMatrixFromStorage()).toBeNull();
  });

  it('saves then loads a valid matrix', () => {
    const m = makeValidMatrix();
    expect(savePremiumMatrixToStorage(m)).toBe(true);
    expect(loadPremiumMatrixFromStorage()).toEqual(m);
  });

  it('returns null when stored JSON is malformed', () => {
    window.localStorage.setItem(PREMIUM_MATRIX_STORAGE_KEY, '{not json');
    expect(loadPremiumMatrixFromStorage()).toBeNull();
  });

  it('returns null when stored matrix lacks coverageColumns/ageBands', () => {
    window.localStorage.setItem(
      PREMIUM_MATRIX_STORAGE_KEY,
      JSON.stringify({ coverageColumns: [], ageBands: [] })
    );
    expect(loadPremiumMatrixFromStorage()).toBeNull();

    window.localStorage.setItem(
      PREMIUM_MATRIX_STORAGE_KEY,
      JSON.stringify({ coverageColumns: [{ id: 1, lakh: 1 }] })
    );
    expect(loadPremiumMatrixFromStorage()).toBeNull();
  });

  it('returns false from save when setItem throws', () => {
    const spy = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(savePremiumMatrixToStorage(makeValidMatrix())).toBe(false);
    spy.mockRestore();
  });

  it('returns null from load when getItem throws', () => {
    const spy = vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
      throw new Error('boom');
    });
    expect(loadPremiumMatrixFromStorage()).toBeNull();
    spy.mockRestore();
  });
});

describe('formatMatrixPremiumInr', () => {
  it('formats a numeric amount as INR currency without fractions', () => {
    const out = formatMatrixPremiumInr(127096);
    expect(out).toContain('1,27,096');
    expect(out).toContain('₹');
  });

  it('returns empty string for empty/null/NaN inputs', () => {
    expect(formatMatrixPremiumInr('')).toBe('');
    expect(formatMatrixPremiumInr(null)).toBe('');
    expect(formatMatrixPremiumInr(undefined)).toBe('');
    expect(formatMatrixPremiumInr('abc')).toBe('');
  });

  it('formats numeric strings', () => {
    expect(formatMatrixPremiumInr('5000')).toContain('5,000');
  });
});

describe('parseMatrixPremiumInput', () => {
  it('strips currency symbols, commas and spaces and rounds', () => {
    expect(parseMatrixPremiumInput('₹1,27,096')).toBe(127096);
    expect(parseMatrixPremiumInput('  5 000 ')).toBe(5000);
    expect(parseMatrixPremiumInput('100.6')).toBe(101);
  });

  it('returns empty string for empty input', () => {
    expect(parseMatrixPremiumInput('')).toBe('');
    expect(parseMatrixPremiumInput(null)).toBe('');
    expect(parseMatrixPremiumInput(undefined)).toBe('');
  });

  it('returns empty string for non-numeric input', () => {
    expect(parseMatrixPremiumInput('abc')).toBe('');
  });
});

describe('lookupPremiumFromMatrix', () => {
  const matrix = makeValidMatrix();

  it('returns the premium for a matching band and column', () => {
    expect(lookupPremiumFromMatrix(matrix, 20, 1)).toBe(4852);
    expect(lookupPremiumFromMatrix(matrix, 40, 2)).toBe(9937);
  });

  it('returns null for invalid matrix or args', () => {
    expect(lookupPremiumFromMatrix(null, 20, 1)).toBeNull();
    expect(lookupPremiumFromMatrix(matrix, 'x', 1)).toBeNull();
    expect(lookupPremiumFromMatrix(matrix, 20, 0)).toBeNull();
    expect(lookupPremiumFromMatrix(matrix, 20, 'x')).toBeNull();
  });

  it('returns null when no age band matches', () => {
    expect(lookupPremiumFromMatrix(matrix, 200, 1)).toBeNull();
  });

  it('returns null when no coverage column matches', () => {
    expect(lookupPremiumFromMatrix(matrix, 20, 99)).toBeNull();
  });

  it('returns null when the premium cell is missing or zero', () => {
    const m = makeValidMatrix();
    m.ageBands[0].premiums[1] = 0;
    expect(lookupPremiumFromMatrix(m, 20, 1)).toBeNull();
    const m2 = makeValidMatrix();
    m2.ageBands[0].premiums = {};
    expect(lookupPremiumFromMatrix(m2, 20, 1)).toBeNull();
  });

  it('handles missing ageBands/coverageColumns arrays via defaults', () => {
    expect(lookupPremiumFromMatrix({}, 20, 1)).toBeNull();
  });
});

describe('ageBandsValidationError', () => {
  it('returns null for contiguous, valid bands', () => {
    const bands = [
      { ageFrom: 0, ageTo: 35 },
      { ageFrom: 36, ageTo: 45 },
    ];
    expect(ageBandsValidationError(bands)).toBeNull();
  });

  it('flags invalid band where from > to', () => {
    expect(ageBandsValidationError([{ ageFrom: 40, ageTo: 30 }])).toMatch(/invalid/i);
  });

  it('flags NaN bounds', () => {
    expect(ageBandsValidationError([{ ageFrom: 'x', ageTo: 30 }])).toMatch(/invalid/i);
  });

  it('flags overlapping bands', () => {
    const bands = [
      { ageFrom: 0, ageTo: 35 },
      { ageFrom: 30, ageTo: 45 },
    ];
    expect(ageBandsValidationError(bands)).toMatch(/overlaps/i);
  });

  it('flags a single uncovered age', () => {
    const bands = [
      { ageFrom: 0, ageTo: 35 },
      { ageFrom: 37, ageTo: 45 },
    ];
    expect(ageBandsValidationError(bands)).toMatch(/Age 36 isn't covered/);
  });

  it('flags a multi-age uncovered gap', () => {
    const bands = [
      { ageFrom: 0, ageTo: 35 },
      { ageFrom: 40, ageTo: 45 },
    ];
    expect(ageBandsValidationError(bands)).toMatch(/Ages 36–39 aren't covered/);
  });
});

describe('coverageColumnLabel', () => {
  it('labels valid lakh values', () => {
    expect(coverageColumnLabel(5)).toBe('5L');
    expect(coverageColumnLabel('10')).toBe('10L');
  });

  it('falls back to "Coverage" for invalid/zero values', () => {
    expect(coverageColumnLabel(0)).toBe('Coverage');
    expect(coverageColumnLabel('abc')).toBe('Coverage');
    expect(coverageColumnLabel(null)).toBe('Coverage');
  });
});

describe('premiumMatrixValidationError', () => {
  it('returns null for a valid matrix', () => {
    expect(premiumMatrixValidationError(makeValidMatrix())).toBeNull();
  });

  it('requires at least one age band', () => {
    expect(premiumMatrixValidationError({ coverageColumns: [{ id: 1, lakh: 1 }], ageBands: [] }))
      .toMatch(/at least one age band/);
    expect(premiumMatrixValidationError(undefined)).toMatch(/at least one age band/);
  });

  it('requires at least one coverage column', () => {
    expect(
      premiumMatrixValidationError({
        coverageColumns: [],
        ageBands: [{ id: 1, ageFrom: 0, ageTo: 35, premiums: {} }],
      })
    ).toMatch(/at least one coverage column/);
  });

  it('propagates age band errors', () => {
    const m = makeValidMatrix();
    m.ageBands[1].ageFrom = 30; // overlap
    expect(premiumMatrixValidationError(m)).toMatch(/overlaps/i);
  });

  it('flags an invalid coverage column sum insured', () => {
    const m = makeValidMatrix();
    m.coverageColumns[0].lakh = 0;
    expect(premiumMatrixValidationError(m)).toMatch(/valid sum insured/);
  });

  it('flags duplicate coverage columns', () => {
    const m = makeValidMatrix();
    m.coverageColumns[1].lakh = 1; // duplicate of col 0
    expect(premiumMatrixValidationError(m)).toMatch(/Duplicate coverage column/);
  });

  it('flags missing or non-positive premium cells', () => {
    const m = makeValidMatrix();
    m.ageBands[0].premiums[1] = 0;
    expect(premiumMatrixValidationError(m)).toMatch(/Enter a premium greater than/);
  });
});

describe('getPremiumMatrixStatus', () => {
  it('returns ok:true with null error for valid matrix', () => {
    expect(getPremiumMatrixStatus(makeValidMatrix())).toEqual({ ok: true, error: null });
  });

  it('returns ok:false with the error for invalid matrix', () => {
    const status = getPremiumMatrixStatus(undefined);
    expect(status.ok).toBe(false);
    expect(status.error).toMatch(/at least one age band/);
  });
});

describe('lakhToRupees', () => {
  it('converts lakh to rupee string', () => {
    expect(lakhToRupees(1)).toBe('100000');
    expect(lakhToRupees(2.5)).toBe('250000');
  });

  it('returns empty string for invalid/zero input', () => {
    expect(lakhToRupees(0)).toBe('');
    expect(lakhToRupees('abc')).toBe('');
    expect(lakhToRupees(null)).toBe('');
  });
});

describe('rupeesToLakh', () => {
  it('converts large rupee values to lakhs', () => {
    expect(rupeesToLakh(100000)).toBe(1);
    expect(rupeesToLakh('₹2,50,000')).toBe(2.5);
  });

  it('returns the number directly when under 1 lakh', () => {
    expect(rupeesToLakh(5)).toBe(5);
  });

  it('returns NaN for invalid/zero input', () => {
    expect(rupeesToLakh('abc')).toBeNaN();
    expect(rupeesToLakh(0)).toBeNaN();
    expect(rupeesToLakh(null)).toBeNaN();
  });
});

describe('buildDefaultPremiumMatrix / DEFAULT_PREMIUM_MATRIX', () => {
  it('builds a matrix matching the default coverage lakhs', () => {
    const m = buildDefaultPremiumMatrix();
    expect(m.coverageColumns).toHaveLength(DEFAULT_COVERAGE_LAKHS.length);
    expect(m.coverageColumns.map((c) => c.lakh)).toEqual(DEFAULT_COVERAGE_LAKHS);
    expect(m.ageBands).toHaveLength(8);
    expect(m.ageBands[0]).toMatchObject({ id: 1, ageFrom: 0, ageTo: 35 });
    // premiums keyed by column id, first column matches the production row value
    expect(m.ageBands[0].premiums[1]).toBe(4852);
    expect(premiumMatrixValidationError(m)).toBeNull();
  });

  it('DEFAULT_PREMIUM_MATRIX is a valid built matrix', () => {
    expect(DEFAULT_PREMIUM_MATRIX.coverageColumns).toHaveLength(DEFAULT_COVERAGE_LAKHS.length);
    expect(premiumMatrixValidationError(DEFAULT_PREMIUM_MATRIX)).toBeNull();
  });
});

describe('defaultNewAgeBand', () => {
  it('returns a starter band when there are no existing bands', () => {
    const cols = [{ id: 1 }, { id: 2 }];
    const band = defaultNewAgeBand([], cols);
    expect(band).toMatchObject({ ageFrom: '0', ageTo: '35' });
    expect(band.premiums).toEqual({ 1: '5000', 2: '5000' });
  });

  it('returns a starter band when ageBands is undefined', () => {
    const band = defaultNewAgeBand(undefined, undefined);
    expect(band.ageFrom).toBe('0');
    expect(band.premiums).toEqual({});
  });

  it('extends from the last band with a +12% premium bump', () => {
    const cols = [{ id: 1 }, { id: 2 }];
    const existing = [{ id: 1, ageFrom: 0, ageTo: 35, premiums: { 1: 1000, 2: 2000 } }];
    const band = defaultNewAgeBand(existing, cols);
    expect(band.ageFrom).toBe('36');
    expect(band.ageTo).toBe('45'); // 36 + 9
    expect(band.premiums[1]).toBe(String(Math.round(1000 * 1.12)));
    expect(band.premiums[2]).toBe(String(Math.round(2000 * 1.12)));
  });

  it('caps ageTo at 100', () => {
    const cols = [{ id: 1 }];
    const existing = [{ id: 1, ageFrom: 80, ageTo: 95, premiums: { 1: 1000 } }];
    const band = defaultNewAgeBand(existing, cols);
    expect(band.ageFrom).toBe('96');
    expect(band.ageTo).toBe('100');
  });

  it('falls back to default starter when last band fully covers up to 100', () => {
    const cols = [{ id: 1 }, { id: 2 }];
    const existing = [{ id: 1, ageFrom: 0, ageTo: 100, premiums: { 1: 1000, 2: 2000 } }];
    const band = defaultNewAgeBand(existing, cols);
    // ageFrom (101) > ageTo (100) so it returns the default starter with empty premiums
    expect(band.ageFrom).toBe('0');
    expect(band.ageTo).toBe('35');
    expect(band.premiums).toEqual({ 1: '', 2: '' });
  });

  it('uses 5000 baseline when previous premium missing', () => {
    const cols = [{ id: 1 }];
    const existing = [{ id: 1, ageFrom: 0, ageTo: 35, premiums: {} }];
    const band = defaultNewAgeBand(existing, cols);
    expect(band.premiums[1]).toBe(String(Math.round(5000 * 1.12)));
  });

  it('picks the band with the greatest ageTo as "last"', () => {
    const cols = [{ id: 1 }];
    const existing = [
      { id: 2, ageFrom: 36, ageTo: 45, premiums: { 1: 100 } },
      { id: 1, ageFrom: 0, ageTo: 35, premiums: { 1: 50 } },
    ];
    const band = defaultNewAgeBand(existing, cols);
    expect(band.ageFrom).toBe('46');
  });
});

describe('nextCoverageLakh', () => {
  it('returns the first unused suggested lakh', () => {
    expect(nextCoverageLakh([{ lakh: 1 }, { lakh: 2 }])).toBe(3);
  });

  it('returns the first suggested when no columns used', () => {
    expect(nextCoverageLakh([])).toBe(1);
    expect(nextCoverageLakh(undefined)).toBe(1);
  });

  it('returns max+1 when all suggested are used', () => {
    const cols = SUGGESTED_COVERAGE_LAKHS.map((lakh) => ({ lakh }));
    expect(nextCoverageLakh(cols)).toBe(11); // max is 10
  });
});

describe('premiumMatrixCsvTemplate', () => {
  it('serialises matrix to CSV with rupee headers and age band rows', () => {
    const csv = premiumMatrixCsvTemplate(makeValidMatrix());
    const lines = csv.split('\n');
    expect(lines[0]).toBe('Age Band,100000,200000');
    expect(lines[1]).toBe('0-35,4852,9145');
    expect(lines[2]).toBe('36-45,5276,9937');
  });

  it('handles missing arrays and empty premium cells', () => {
    const csv = premiumMatrixCsvTemplate({
      coverageColumns: [{ id: 1, lakh: 1 }],
      ageBands: [{ ageFrom: 0, ageTo: 35, premiums: {} }],
    });
    const lines = csv.split('\n');
    expect(lines[0]).toBe('Age Band,100000');
    expect(lines[1]).toBe('0-35,');
  });

  it('handles a matrix with no ageBands / no columns', () => {
    const csv = premiumMatrixCsvTemplate({});
    expect(csv).toBe('Age Band');
  });
});

describe('parseAgeBandCells', () => {
  it('parses a hyphenated range from cell0', () => {
    expect(parseAgeBandCells('0-35', null)).toEqual({ ageFrom: 0, ageTo: 35 });
  });

  it('parses an en-dash range', () => {
    expect(parseAgeBandCells('36–45', null)).toEqual({ ageFrom: 36, ageTo: 45 });
  });

  it('parses separate from/to cells', () => {
    expect(parseAgeBandCells('36', '45')).toEqual({ ageFrom: 36, ageTo: 45 });
  });

  it('defaults ageTo to ageFrom when cell1 is empty', () => {
    expect(parseAgeBandCells('40', '')).toEqual({ ageFrom: 40, ageTo: 40 });
    expect(parseAgeBandCells('40', null)).toEqual({ ageFrom: 40, ageTo: 40 });
  });

  it('returns null when values are not numeric', () => {
    expect(parseAgeBandCells('abc', null)).toBeNull();
    expect(parseAgeBandCells('40', 'xyz')).toBeNull();
  });
});

describe('parseCoverageHeaderToLakh', () => {
  it('parses bare lakh numbers', () => {
    expect(parseCoverageHeaderToLakh('5')).toBe(5);
  });

  it('parses an "L" suffix', () => {
    expect(parseCoverageHeaderToLakh('10L')).toBe(10);
    expect(parseCoverageHeaderToLakh('2.5 l')).toBe(2.5);
  });

  it('converts large rupee figures to lakhs', () => {
    expect(parseCoverageHeaderToLakh('₹1,00,000')).toBe(1);
    expect(parseCoverageHeaderToLakh('200000')).toBe(2);
  });

  it('returns NaN for empty or non-numeric headers', () => {
    expect(parseCoverageHeaderToLakh('')).toBeNaN();
    expect(parseCoverageHeaderToLakh('   ')).toBeNaN();
    expect(parseCoverageHeaderToLakh('abc')).toBeNaN();
    expect(parseCoverageHeaderToLakh(null)).toBeNaN();
  });
});

describe('parsePremiumMatrixCsv', () => {
  it('errors when fewer than two lines', () => {
    expect(parsePremiumMatrixCsv('only header')).toEqual({
      error: 'Paste at least a header row and one data row.',
    });
    expect(parsePremiumMatrixCsv('')).toMatchObject({ error: expect.any(String) });
    expect(parsePremiumMatrixCsv(null)).toMatchObject({ error: expect.any(String) });
  });

  it('errors when header has fewer than two columns', () => {
    expect(parsePremiumMatrixCsv('Age\n0-35')).toEqual({
      error: 'Header must include age band(s) and at least one coverage column.',
    });
  });

  it('parses a single age column layout with L headers', () => {
    const text = ['Age Band,1L,2L', '0-35,4852,9145', '36-45,5276,9937'].join('\n');
    const result = parsePremiumMatrixCsv(text);
    expect(result.error).toBeUndefined();
    expect(result.matrix.coverageColumns).toHaveLength(2);
    expect(result.matrix.coverageColumns.map((c) => c.lakh)).toEqual([1, 2]);
    expect(result.matrix.ageBands).toHaveLength(2);
    expect(result.matrix.ageBands[0]).toMatchObject({ ageFrom: 0, ageTo: 35 });
  });

  it('assigns column ids continuing from existingColumnIds', () => {
    const text = ['Age Band,1L', '0-35,4852'].join('\n');
    const result = parsePremiumMatrixCsv(text, [5, 9]);
    expect(result.matrix.coverageColumns[0].id).toBe(10);
  });

  it('parses a dual age column layout (Age From / Age To)', () => {
    const text = ['Age From,Age To,100000,200000', '0,35,4852,9145', '36,45,5276,9937'].join('\n');
    const result = parsePremiumMatrixCsv(text);
    expect(result.error).toBeUndefined();
    expect(result.matrix.coverageColumns.map((c) => c.lakh)).toEqual([1, 2]);
    expect(result.matrix.ageBands[0]).toMatchObject({ ageFrom: 0, ageTo: 35 });
  });

  it('infers coverage start when header has no "age" label (numeric first cell)', () => {
    // header[0] not "age", header[1] is "1" (numeric) -> falls into firstNumeric search
    const text = ['Band,1,2', '0-35,4852,9145'].join('\n');
    const result = parsePremiumMatrixCsv(text);
    expect(result.error).toBeUndefined();
    expect(result.matrix.coverageColumns.map((c) => c.lakh)).toEqual([1, 2]);
  });

  it('errors when no coverage columns can be located in header', () => {
    const text = ['Band,Foo,Bar', '0-35,1,2'].join('\n');
    expect(parsePremiumMatrixCsv(text)).toEqual({
      error: 'Could not find coverage columns in the header row.',
    });
  });

  it('errors when coverage headers are not valid sums', () => {
    const text = ['Age Band,foo,bar', '0-35,1,2'].join('\n');
    expect(parsePremiumMatrixCsv(text)).toEqual({
      error: 'Coverage headers must be sum insured in lakhs (1, 2) or rupees (100000, 200000).',
    });
  });

  it('skips data rows with too few cells and errors when none remain', () => {
    const text = ['Age Band,1L,2L', '0-35'].join('\n');
    // data row has only 1 cell, needs coverageStartIdx(1)+1 = 2 -> skipped, no bands
    expect(parsePremiumMatrixCsv(text)).toEqual({ error: 'No data rows found.' });
  });

  it('errors on an invalid age band in a data row', () => {
    const text = ['Age Band,1L,2L', 'notanage,4852,9145'].join('\n');
    const result = parsePremiumMatrixCsv(text);
    expect(result.error).toMatch(/invalid age band/);
  });

  it('propagates matrix validation errors (e.g. bad premium cell)', () => {
    const text = ['Age Band,1L', '0-35,'].join('\n');
    const result = parsePremiumMatrixCsv(text);
    // empty premium cell -> validation error about premium > 0
    expect(result.error).toMatch(/premium greater than/);
  });

  it('handles tab-delimited rows', () => {
    const text = ['Age Band\t1L\t2L', '0-35\t4852\t9145', '36-45\t5276\t9937'].join('\n');
    const result = parsePremiumMatrixCsv(text);
    expect(result.error).toBeUndefined();
    expect(result.matrix.ageBands).toHaveLength(2);
  });

  it('parses premium cells stripping currency formatting', () => {
    const text = ['Age Band,1L', '0-35,"4,852"'].join('\n');
    // commas inside quotes would split, so instead test plain formatted value via spaces
    const text2 = ['Age Band,1L', '0-35,₹4852'].join('\n');
    const result = parsePremiumMatrixCsv(text2);
    expect(result.error).toBeUndefined();
    expect(result.matrix.ageBands[0].premiums[result.matrix.coverageColumns[0].id]).toBe(4852);
    expect(text).toBeDefined();
  });
});

describe('coverageColumnHeader', () => {
  it('appends " coverage" to the label', () => {
    expect(coverageColumnHeader(5)).toBe('5L coverage');
    expect(coverageColumnHeader(0)).toBe('Coverage coverage');
  });
});

describe('coverageSumInsuredInr', () => {
  it('formats lakh as a full INR sum insured', () => {
    expect(coverageSumInsuredInr(10)).toBe(`₹${(1000000).toLocaleString('en-IN')}`);
    expect(coverageSumInsuredInr(1)).toContain('₹');
  });

  it('returns empty string for invalid/zero lakh', () => {
    expect(coverageSumInsuredInr(0)).toBe('');
    expect(coverageSumInsuredInr('abc')).toBe('');
    expect(coverageSumInsuredInr(null)).toBe('');
  });
});

describe('coverageColumnsSummary', () => {
  it('returns placeholder when there are no labelled columns', () => {
    expect(coverageColumnsSummary([])).toBe('No coverage tiers');
    expect(coverageColumnsSummary(undefined)).toBe('No coverage tiers');
    expect(coverageColumnsSummary([{ lakh: 0 }])).toBe('No coverage tiers');
  });

  it('joins up to four labels with commas', () => {
    expect(coverageColumnsSummary([{ lakh: 1 }, { lakh: 2 }, { lakh: 3 }, { lakh: 4 }])).toBe(
      '1L, 2L, 3L, 4L'
    );
  });

  it('truncates with ellipsis when more than four labels', () => {
    expect(
      coverageColumnsSummary([
        { lakh: 1 },
        { lakh: 2 },
        { lakh: 3 },
        { lakh: 4 },
        { lakh: 5 },
        { lakh: 10 },
      ])
    ).toBe('1L, 2L, 3L … 10L');
  });
});
