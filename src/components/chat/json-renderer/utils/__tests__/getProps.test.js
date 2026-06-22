import { describe, expect, it } from 'vitest';

import { extractJsonRendererStyle, extractJsonRendererChildren } from '../getProps';

describe('extractJsonRendererStyle', () => {
  it('returns base style with empty color when no props', () => {
    expect(extractJsonRendererStyle(undefined)).toEqual({ color: '' });
    expect(extractJsonRendererStyle({})).toEqual({ color: '' });
  });

  it('keeps primitive string/number style values', () => {
    const style = extractJsonRendererStyle({
      props: { style: { fontSize: 14, fontWeight: 'bold' } },
    });
    expect(style.fontSize).toBe(14);
    expect(style.fontWeight).toBe('bold');
    expect(style.color).toBe('');
  });

  it('drops numeric/indexed keys', () => {
    const style = extractJsonRendererStyle({
      props: { style: { 0: 'r', 1: 'g', display: 'flex' } },
    });
    expect(style['0']).toBeUndefined();
    expect(style.display).toBe('flex');
  });

  it('drops non-primitive style values', () => {
    const style = extractJsonRendererStyle({
      props: { style: { nested: { a: 1 }, margin: '4px' } },
    });
    expect(style.nested).toBeUndefined();
    expect(style.margin).toBe('4px');
  });

  it('ignores string and array style values entirely', () => {
    expect(extractJsonRendererStyle({ props: { style: 'body' } })).toEqual({ color: '' });
    expect(extractJsonRendererStyle({ props: { style: ['a'] } })).toEqual({ color: '' });
  });
});

describe('extractJsonRendererChildren', () => {
  it('prefers element.children', () => {
    expect(extractJsonRendererChildren({ children: ['a'], props: { children: ['b'] } })).toEqual([
      'a',
    ]);
  });

  it('falls back to props.children', () => {
    expect(extractJsonRendererChildren({ props: { children: ['b'] } })).toEqual(['b']);
  });

  it('returns empty array when neither present', () => {
    expect(extractJsonRendererChildren({})).toEqual([]);
    expect(extractJsonRendererChildren(undefined)).toEqual([]);
  });
});
