import { describe, it, expect } from 'vitest';
import { getErrorMessage } from '@/lib/getErrorMessage';

describe('getErrorMessage', () => {
  describe('falsy / fallback', () => {
    it('returns default fallback for null', () => {
      expect(getErrorMessage(null)).toBe('Something went wrong');
    });

    it('returns default fallback for undefined', () => {
      expect(getErrorMessage(undefined)).toBe('Something went wrong');
    });

    it('returns custom fallback for falsy input', () => {
      expect(getErrorMessage(null, 'Custom fallback')).toBe('Custom fallback');
    });

    it('returns custom fallback for empty string (falsy)', () => {
      // '' is falsy so it returns fallback, not the empty string
      expect(getErrorMessage('', 'fb')).toBe('fb');
    });

    it('returns fallback for 0 (falsy number)', () => {
      expect(getErrorMessage(0, 'fb')).toBe('fb');
    });
  });

  describe('string input', () => {
    it('returns the string as-is', () => {
      expect(getErrorMessage('Network failure')).toBe('Network failure');
    });
  });

  describe('Error instances', () => {
    it('returns the Error message', () => {
      expect(getErrorMessage(new Error('boom'))).toBe('boom');
    });

    it('handles subclasses of Error', () => {
      expect(getErrorMessage(new TypeError('bad type'))).toBe('bad type');
    });
  });

  describe('array input', () => {
    it('joins string entries with a comma', () => {
      expect(getErrorMessage(['first', 'second'])).toBe('first, second');
    });

    it('filters out empty/falsy entries before joining', () => {
      expect(getErrorMessage(['only', '', null, undefined])).toBe('only');
    });

    it('flattens nested error objects within the array', () => {
      expect(getErrorMessage([{ message: 'a' }, { error: 'b' }])).toBe('a, b');
    });

    it('returns fallback when array yields no message', () => {
      expect(getErrorMessage([null, '', undefined], 'empty array')).toBe('empty array');
    });

    it('returns fallback for an empty array', () => {
      expect(getErrorMessage([], 'no items')).toBe('no items');
    });
  });

  describe('object input - preferred keys', () => {
    it('prefers the "error" key', () => {
      expect(getErrorMessage({ error: 'E', message: 'M' })).toBe('E');
    });

    it('falls back to "message" when "error" absent', () => {
      expect(getErrorMessage({ message: 'M', detail: 'D' })).toBe('M');
    });

    it('falls back to "detail" when error/message absent', () => {
      expect(getErrorMessage({ detail: 'D', title: 'T' })).toBe('D');
    });

    it('falls back to "title" when others absent', () => {
      expect(getErrorMessage({ title: 'T' })).toBe('T');
    });

    it('ignores non-string preferred values', () => {
      // error is a number -> skipped; message used
      expect(getErrorMessage({ error: 123, message: 'real' })).toBe('real');
    });

    it('ignores whitespace-only preferred values', () => {
      expect(getErrorMessage({ error: '   ', message: 'real' })).toBe('real');
    });
  });

  describe('object input - nested errors array', () => {
    it('uses nested errors array when no preferred string key', () => {
      expect(getErrorMessage({ errors: ['x', 'y'] })).toBe('x, y');
    });

    it('falls through past empty nested errors to JSON', () => {
      const obj = { errors: [] };
      expect(getErrorMessage(obj)).toBe(JSON.stringify(obj));
    });

    it('prefers a string key over the nested errors array', () => {
      expect(getErrorMessage({ message: 'M', errors: ['x'] })).toBe('M');
    });
  });

  describe('object input - JSON stringify fallback', () => {
    it('stringifies a plain object with no recognizable keys', () => {
      const obj = { code: 500, status: 'fail' };
      expect(getErrorMessage(obj)).toBe(JSON.stringify(obj));
    });

    it('returns fallback when JSON.stringify throws (circular ref)', () => {
      const circular = { foo: 'bar' };
      circular.self = circular; // creates a cycle, no preferred string keys
      expect(getErrorMessage(circular, 'circular fb')).toBe('circular fb');
    });
  });

  describe('other primitive input', () => {
    it('stringifies a number', () => {
      expect(getErrorMessage(42)).toBe('42');
    });

    it('stringifies a boolean true', () => {
      expect(getErrorMessage(true)).toBe('true');
    });
  });
});
