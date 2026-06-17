import { describe, expect, it } from 'vitest';

import { propsOf, arr, isRecord, str } from '../helpers';

describe('helpers', () => {
  describe('propsOf', () => {
    it('returns props object when present', () => {
      expect(propsOf({ props: { a: 1 } })).toEqual({ a: 1 });
    });

    it('returns empty object when props missing or not an object', () => {
      expect(propsOf(undefined)).toEqual({});
      expect(propsOf({})).toEqual({});
      expect(propsOf({ props: 'x' })).toEqual({});
    });
  });

  describe('arr', () => {
    it('returns arrays as-is and others as empty array', () => {
      expect(arr([1, 2])).toEqual([1, 2]);
      expect(arr('x')).toEqual([]);
      expect(arr(null)).toEqual([]);
    });
  });

  describe('isRecord', () => {
    it('is true only for plain objects', () => {
      expect(isRecord({ a: 1 })).toBe(true);
      expect(isRecord([])).toBe(false);
      expect(isRecord(null)).toBe(false);
      expect(isRecord('x')).toBe(false);
    });
  });

  describe('str', () => {
    it('returns empty string for null/undefined', () => {
      expect(str(null)).toBe('');
      expect(str(undefined)).toBe('');
    });

    it('stringifies objects and arrays as JSON', () => {
      expect(str({ a: 1 })).toBe('{"a":1}');
      expect(str([1, 2])).toBe('[1,2]');
    });

    it('coerces primitives to string', () => {
      expect(str(5)).toBe('5');
      expect(str(true)).toBe('true');
      expect(str('hi')).toBe('hi');
    });

    it('falls back to String for non-serializable objects', () => {
      const circular = {};
      circular.self = circular;
      expect(typeof str(circular)).toBe('string');
    });
  });
});
