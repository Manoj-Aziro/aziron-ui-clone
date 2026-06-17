import { describe, expect, it } from 'vitest';

import { parseTraceback, detectErrorInLines } from '../tracebackParser';

const PY_TRACEBACK = `Traceback (most recent call last):
  File "/app/main.py", line 42, in run
    do_thing()
  File "/app/util.py", line 7, in do_thing
    raise ValueError("nope")
ValueError: nope`;

describe('parseTraceback', () => {
  it('returns null for empty/falsy input', () => {
    expect(parseTraceback('')).toBeNull();
    expect(parseTraceback(null)).toBeNull();
    expect(parseTraceback(undefined)).toBeNull();
  });

  it('returns null for text with no traceback or error line', () => {
    expect(parseTraceback('just some normal log output')).toBeNull();
  });

  it('parses a full python traceback with frames and error', () => {
    const result = parseTraceback(PY_TRACEBACK);
    expect(result).not.toBeNull();
    expect(result.type).toBe('ValueError');
    expect(result.message).toBe('nope');
    expect(result.frames).toHaveLength(2);
    expect(result.frames[0]).toEqual({ file: '/app/main.py', line: 42, func: 'run' });
    expect(result.frames[1].file).toBe('/app/util.py');
    expect(result.raw).toContain('Traceback');
  });

  it('parses a bare error line without a traceback header', () => {
    const result = parseTraceback('RuntimeError: something broke');
    expect(result.type).toBe('RuntimeError');
    expect(result.message).toBe('something broke');
    expect(result.frames).toEqual([]);
  });

  it('matches Warning/Exception/Interrupt error suffixes', () => {
    expect(parseTraceback('DeprecationWarning: old').type).toBe('DeprecationWarning');
    expect(parseTraceback('KeyboardInterrupt: ').type).toBe('KeyboardInterrupt');
    expect(parseTraceback('MyCustomException: boom').type).toBe('MyCustomException');
  });

  it('handles frame without a function name (func null)', () => {
    const text = `Traceback (most recent call last):
  File "/a.py", line 3
ValueError: x`;
    const result = parseTraceback(text);
    expect(result.frames[0].func).toBeNull();
    expect(result.frames[0].line).toBe(3);
  });

  it('falls back to default error type when only traceback header present', () => {
    const text = 'Traceback (most recent call last):\n  File "/x.py", line 1, in main';
    const result = parseTraceback(text);
    expect(result.type).toBe('Error');
    expect(result.message).toBe('');
    expect(result.frames).toHaveLength(1);
  });

  it('strips ANSI escape codes before parsing', () => {
    const colored = '\u001b[31mValueError: red error\u001b[0m';
    const result = parseTraceback(colored);
    expect(result.type).toBe('ValueError');
    expect(result.message).toBe('red error');
    expect(result.raw).not.toContain('\u001b');
  });
});

describe('detectErrorInLines', () => {
  it('returns null for non-array or empty input', () => {
    expect(detectErrorInLines(null)).toBeNull();
    expect(detectErrorInLines([])).toBeNull();
    expect(detectErrorInLines('not array')).toBeNull();
  });

  it('joins lines and parses the traceback', () => {
    const lines = PY_TRACEBACK.split('\n');
    const result = detectErrorInLines(lines);
    expect(result.type).toBe('ValueError');
    expect(result.frames).toHaveLength(2);
  });

  it('returns null when joined lines have no error', () => {
    expect(detectErrorInLines(['line a', 'line b'])).toBeNull();
  });
});
