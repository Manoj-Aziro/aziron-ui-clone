import { describe, expect, it } from 'vitest';

import normalizeComponentType, {
  normalizeComponentType as named,
} from '../normalizeComponentType';

describe('normalizeComponentType', () => {
  it('default and named exports are the same function', () => {
    expect(named).toBe(normalizeComponentType);
  });

  it.each([
    ['Card', 'card'],
    ['LINEGRAPH', 'linegraph'],
    ['MixedCase', 'mixedcase'],
    [42, '42'],
    [0, 'fallback'],
    ['', 'fallback'],
    [null, 'fallback'],
    [undefined, 'fallback'],
    [false, 'fallback'],
  ])('normalizes %p to %p', (input, expected) => {
    expect(normalizeComponentType(input)).toBe(expected);
  });
});
