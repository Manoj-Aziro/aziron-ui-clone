import { describe, expect, it } from 'vitest';

import { tryParseFencePayload } from '../fencePayload';

describe('tryParseFencePayload', () => {
  it('parses valid json directly', () => {
    const result = tryParseFencePayload('{"type":"line","data":{"labels":[],"datasets":[]}}');

    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ type: 'line' });
  });

  it('repairs payloads wrapped with markdown fence markers', () => {
    const result = tryParseFencePayload('```json\n{"a":1}\n```');

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ a: 1 });
  });

  it('repairs trailing semicolons and trailing commas', () => {
    const result = tryParseFencePayload('{"a":1,"b":[1,2,],};');

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ a: 1, b: [1, 2] });
  });

  it('repairs missing closing braces when object is otherwise complete', () => {
    const result = tryParseFencePayload('{"a":1,"b":{"c":2}');

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ a: 1, b: { c: 2 } });
  });

  it('repairs incomplete but recoverable payloads', () => {
    const result = tryParseFencePayload('{"a":');

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ a: null });
  });

  it('returns parse failure for non-string input', () => {
    const result = tryParseFencePayload(null);

    expect(result.success).toBe(false);
    expect(result.data).toBeNull();
  });
});
