import { describe, expect, it } from 'vitest';

import { mergeStreamText } from '../mergeStreamText';

describe('mergeStreamText', () => {
  it('appends normal delta chunks', () => {
    expect(mergeStreamText('Hello', ' world')).toBe('Hello world');
  });

  it('prefers the latest full snapshot when the backend repeats the full response', () => {
    expect(mergeStreamText('Hello', 'Hello world')).toBe('Hello world');
  });

  it('avoids duplicating an already-merged chunk', () => {
    expect(mergeStreamText('Hello world', ' world')).toBe('Hello world');
  });

  it('merges overlapping chunks without repeating the overlap', () => {
    expect(mergeStreamText('Hello wor', 'world')).toBe('Hello world');
  });
});
