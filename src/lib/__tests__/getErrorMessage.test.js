import { describe, expect, it } from 'vitest';

import { getErrorMessage } from '../getErrorMessage';

describe('getErrorMessage', () => {
  it('returns the default fallback for falsy errors', () => {
    expect(getErrorMessage(null)).toBe('Something went wrong');
    expect(getErrorMessage(undefined)).toBe('Something went wrong');
    expect(getErrorMessage(0)).toBe('Something went wrong');
    expect(getErrorMessage('')).toBe('Something went wrong');
  });

  it('honors a custom fallback', () => {
    expect(getErrorMessage(null, 'Custom')).toBe('Custom');
  });

  it('returns a string error as-is', () => {
    expect(getErrorMessage('boom')).toBe('boom');
  });

  it('returns the message from an Error instance', () => {
    expect(getErrorMessage(new Error('explode'))).toBe('explode');
  });

  it('reads preferred keys from an object in priority order', () => {
    expect(getErrorMessage({ error: 'e', message: 'm' })).toBe('e');
    expect(getErrorMessage({ message: 'm', detail: 'd' })).toBe('m');
    expect(getErrorMessage({ detail: 'd', title: 't' })).toBe('d');
    expect(getErrorMessage({ title: 't' })).toBe('t');
  });

  it('ignores empty/whitespace-only preferred-key values', () => {
    expect(getErrorMessage({ error: '   ', message: 'real' })).toBe('real');
  });

  it('joins array errors into a comma-separated message', () => {
    expect(getErrorMessage(['a', 'b', ''])).toBe('a, b');
  });

  it('falls back when an array has no usable messages', () => {
    expect(getErrorMessage([null, ''], 'none')).toBe('none');
  });

  it('reads nested errors[] on an object', () => {
    expect(getErrorMessage({ errors: ['n1', 'n2'] })).toBe('n1, n2');
  });

  it('falls through to JSON.stringify when no known keys exist', () => {
    expect(getErrorMessage({ code: 42 })).toBe('{"code":42}');
  });

  it('returns the fallback when JSON.stringify throws (circular object)', () => {
    const circular = {};
    circular.self = circular;
    expect(getErrorMessage(circular, 'fallback-here')).toBe('fallback-here');
  });

  it('falls through to stringify when nested errors array yields nothing', () => {
    expect(getErrorMessage({ errors: [null, ''] })).toBe('{"errors":[null,""]}');
  });

  it('stringifies other primitive types', () => {
    expect(getErrorMessage(42)).toBe('42');
    expect(getErrorMessage(true)).toBe('true');
  });

  it('handles arrays containing objects', () => {
    expect(getErrorMessage([{ message: 'first' }, { error: 'second' }])).toBe('first, second');
  });
});
