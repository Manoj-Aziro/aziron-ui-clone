import { describe, it, expect } from 'vitest';
import { parseTraceback, detectErrorInLines } from '../tracebackParser';

describe('parseTraceback', () => {
  it('returns null for empty / falsy input', () => {
    expect(parseTraceback('')).toBeNull();
    expect(parseTraceback(null)).toBeNull();
    expect(parseTraceback(undefined)).toBeNull();
  });

  it('returns null when text has no traceback header and no error line', () => {
    expect(parseTraceback('just some ordinary log output\nnothing special here')).toBeNull();
  });

  it('parses a full Python traceback with frames and error', () => {
    const text = [
      'Traceback (most recent call last):',
      '  File "/app/main.py", line 10, in <module>',
      '    run()',
      '  File "/app/lib/worker.py", line 42, in run',
      '    raise ValueError("boom")',
      'ValueError: boom',
    ].join('\n');

    const result = parseTraceback(text);
    expect(result).not.toBeNull();
    expect(result.type).toBe('ValueError');
    expect(result.message).toBe('boom');
    expect(result.frames).toHaveLength(2);
    expect(result.frames[0]).toEqual({
      file: '/app/main.py',
      line: 10,
      func: '<module>',
    });
    expect(result.frames[1]).toEqual({
      file: '/app/lib/worker.py',
      line: 42,
      func: 'run',
    });
    expect(result.raw).toBe(text);
  });

  it('handles a frame without a function name (func is null)', () => {
    // "File "x", line N" without ", in func" — third capture group undefined -> null
    const text = [
      'Traceback (most recent call last):',
      '  File "/app/script.py", line 7',
      'RuntimeError: something failed',
    ].join('\n');

    const result = parseTraceback(text);
    expect(result.frames).toHaveLength(1);
    expect(result.frames[0].func).toBeNull();
    expect(result.frames[0].file).toBe('/app/script.py');
    expect(result.frames[0].line).toBe(7);
    expect(result.type).toBe('RuntimeError');
    expect(result.message).toBe('something failed');
  });

  it('parses frames that use single quotes around the filename', () => {
    const text = [
      'Traceback (most recent call last):',
      "  File '/tmp/a.py', line 3, in helper",
      'KeyError: missing',
    ].join('\n');

    const result = parseTraceback(text);
    expect(result.frames).toHaveLength(1);
    expect(result.frames[0].file).toBe('/tmp/a.py');
    expect(result.frames[0].func).toBe('helper');
    expect(result.type).toBe('KeyError');
    expect(result.message).toBe('missing');
  });

  it('detects an error line even without a traceback header (no frames)', () => {
    const result = parseTraceback('TypeError: cannot do that');
    expect(result).not.toBeNull();
    expect(result.type).toBe('TypeError');
    expect(result.message).toBe('cannot do that');
    expect(result.frames).toEqual([]);
  });

  it('matches Warning/Exception/Interrupt error suffixes', () => {
    expect(parseTraceback('DeprecationWarning: old api').type).toBe('DeprecationWarning');
    expect(parseTraceback('CustomException: nope').type).toBe('CustomException');
    expect(parseTraceback('KeyboardInterrupt: ').type).toBe('KeyboardInterrupt');
  });

  it('matches dotted error type names', () => {
    const result = parseTraceback('asyncio.TimeoutError: timed out');
    expect(result).not.toBeNull();
    expect(result.type).toBe('asyncio.TimeoutError');
    expect(result.message).toBe('timed out');
  });

  it('falls back to default error type when only the traceback header is present', () => {
    const text = 'Traceback (most recent call last):\n  some incomplete output';
    const result = parseTraceback(text);
    expect(result).not.toBeNull();
    expect(result.type).toBe('Error');
    expect(result.message).toBe('');
    expect(result.frames).toEqual([]);
  });

  it('handles an error line with no message (empty message)', () => {
    const result = parseTraceback('ValueError:');
    expect(result).not.toBeNull();
    expect(result.type).toBe('ValueError');
    expect(result.message).toBe('');
  });

  it('strips ANSI escape codes before parsing', () => {
    const ansi = '\x1b[31mValueError\x1b[0m: \x1b[1mbad value\x1b[0m';
    const result = parseTraceback(ansi);
    expect(result).not.toBeNull();
    expect(result.type).toBe('ValueError');
    expect(result.message).toBe('bad value');
    // raw should be the cleaned (ansi-stripped) text
    expect(result.raw).not.toContain('\x1b');
  });

  it('is detected purely via traceback header (case-insensitive)', () => {
    const text = 'traceback (most recent call last):\n  File "/x.py", line 1, in main\n  oops';
    const result = parseTraceback(text);
    expect(result).not.toBeNull();
    expect(result.frames).toHaveLength(1);
    // no proper error line -> defaults
    expect(result.type).toBe('Error');
  });
});

describe('detectErrorInLines', () => {
  it('returns null for non-array input', () => {
    expect(detectErrorInLines(null)).toBeNull();
    expect(detectErrorInLines(undefined)).toBeNull();
    expect(detectErrorInLines('not an array')).toBeNull();
    expect(detectErrorInLines({})).toBeNull();
  });

  it('returns null for an empty array', () => {
    expect(detectErrorInLines([])).toBeNull();
  });

  it('returns null when joined lines contain no error', () => {
    expect(detectErrorInLines(['line one', 'line two'])).toBeNull();
  });

  it('joins lines and delegates to parseTraceback', () => {
    const lines = [
      'Traceback (most recent call last):',
      '  File "/app/run.py", line 5, in main',
      'OSError: disk full',
    ];
    const result = detectErrorInLines(lines);
    expect(result).not.toBeNull();
    expect(result.type).toBe('OSError');
    expect(result.message).toBe('disk full');
    expect(result.frames).toHaveLength(1);
    expect(result.frames[0].file).toBe('/app/run.py');
  });
});
