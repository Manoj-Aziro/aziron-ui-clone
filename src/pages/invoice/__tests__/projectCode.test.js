import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  toCodeToken,
  createRandomCodeToken,
  normalizeProjectCode,
  generateProjectCode,
} from '../shared/projectCode';

describe('projectCode helpers', () => {
  describe('toCodeToken', () => {
    it('trims, uppercases and strips non-alphanumeric characters', () => {
      expect(toCodeToken('  Acme Inc. ')).toBe('ACMEINC');
      expect(toCodeToken('My-Project_2026!')).toBe('MYPROJECT2026');
      expect(toCodeToken('a@b#c$1%2')).toBe('ABC12');
    });

    it('returns an empty string for empty, null or undefined input', () => {
      expect(toCodeToken('')).toBe('');
      expect(toCodeToken(null)).toBe('');
      expect(toCodeToken(undefined)).toBe('');
      expect(toCodeToken('   ')).toBe('');
      expect(toCodeToken('!!!')).toBe('');
    });
  });

  describe('createRandomCodeToken', () => {
    const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('uses crypto.getRandomValues when available', () => {
      const getRandomValues = vi.fn((arr) => {
        for (let i = 0; i < arr.length; i += 1) {
          arr[i] = i;
        }
        return arr;
      });
      vi.stubGlobal('crypto', { getRandomValues });

      expect(createRandomCodeToken()).toBe('ABCD');
      expect(createRandomCodeToken(8)).toBe('ABCDEFGH');
      expect(getRandomValues).toHaveBeenCalledTimes(2);
    });

    it('throws when crypto is unavailable', () => {
      vi.stubGlobal('crypto', undefined);
      expect(() => createRandomCodeToken()).toThrow(/Web Crypto API is required/);
    });

    it('throws when crypto.getRandomValues is missing', () => {
      vi.stubGlobal('crypto', {});
      expect(() => createRandomCodeToken(4)).toThrow(/Web Crypto API is required/);
    });

    it('only returns characters from the allowed alphabet', () => {
      const getRandomValues = vi.fn((arr) => {
        for (let i = 0; i < arr.length; i += 1) {
          arr[i] = i;
        }
        return arr;
      });
      vi.stubGlobal('crypto', { getRandomValues });

      const token = createRandomCodeToken(ALPHABET.length);
      expect(token).toBe(ALPHABET);
      expect(token).toMatch(/^[A-HJ-NP-Z2-9]+$/);
      expect(token).not.toMatch(/[IO01]/);
    });

    it('wraps uniformly using modulo of the random value', () => {
      const getRandomValues = vi.fn((arr) => {
        for (let i = 0; i < arr.length; i += 1) {
          arr[i] = ALPHABET.length + i;
        }
        return arr;
      });
      vi.stubGlobal('crypto', { getRandomValues });

      const token = createRandomCodeToken(ALPHABET.length);
      expect(token).toBe(ALPHABET);
    });
  });

  describe('normalizeProjectCode', () => {
    it('uppercases, trims and keeps allowed alphanumeric and dash characters', () => {
      expect(normalizeProjectCode('  abc-123  ')).toBe('ABC-123');
    });

    it('replaces invalid characters and sequences with a single dash', () => {
      expect(normalizeProjectCode('abc@#$123')).toBe('ABC-123');
      expect(normalizeProjectCode('abc---123')).toBe('ABC-123');
      expect(normalizeProjectCode('abc!@#123')).toBe('ABC-123');
    });

    it('trims leading and trailing dashes', () => {
      expect(normalizeProjectCode('---abc-123---')).toBe('ABC-123');
      expect(normalizeProjectCode('-abc')).toBe('ABC');
    });

    it('caps the result at 50 characters', () => {
      const long = 'A'.repeat(60);
      expect(normalizeProjectCode(long)).toHaveLength(50);
    });

    it('returns an empty string for empty, null or undefined input', () => {
      expect(normalizeProjectCode('')).toBe('');
      expect(normalizeProjectCode(null)).toBe('');
      expect(normalizeProjectCode(undefined)).toBe('');
      expect(normalizeProjectCode('   ')).toBe('');
      expect(normalizeProjectCode('!@#')).toBe('');
    });
  });

  describe('generateProjectCode', () => {
    it('builds a code from customer, project and random tokens', () => {
      const code = generateProjectCode({
        projectName: 'My Project',
        customerName: 'Acme Corporation',
        randomToken: 'XY7Z',
      });

      expect(code).toBe('ACM-MYPRO-XY7Z');
    });

    it('uses default tokens when inputs are empty', () => {
      const code = generateProjectCode({
        projectName: '',
        customerName: '',
        randomToken: 'ABCD',
      });

      expect(code).toMatch(/^CUS-PROJ-ABCD$/);
    });

    it('falls back to a generated random token when randomToken is empty', () => {
      const code = generateProjectCode({
        projectName: 'Website Redesign',
        customerName: 'Globex',
        randomToken: '',
      });

      expect(code).toMatch(/^GLO-WEBSI-[A-Z0-9]{4}$/);
    });

    it('falls back to a generated random token when randomToken contains only invalid characters', () => {
      const code = generateProjectCode({
        projectName: 'Portal',
        customerName: 'Initech',
        randomToken: '!!!!',
      });

      expect(code).toMatch(/^INI-PORTA-[A-Z0-9]{4}$/);
    });
  });
});
