import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import renderStructuredValue, {
  isRenderablePrimitive,
  safeObjectEntries,
} from '../renderStructuredValue.jsx';

describe('isRenderablePrimitive', () => {
  it('returns true for strings, numbers, and booleans', () => {
    expect(isRenderablePrimitive('hello')).toBe(true);
    expect(isRenderablePrimitive('')).toBe(true);
    expect(isRenderablePrimitive(42)).toBe(true);
    expect(isRenderablePrimitive(0)).toBe(true);
    expect(isRenderablePrimitive(true)).toBe(true);
    expect(isRenderablePrimitive(false)).toBe(true);
  });

  it('returns false for non-primitive values', () => {
    expect(isRenderablePrimitive(null)).toBe(false);
    expect(isRenderablePrimitive(undefined)).toBe(false);
    expect(isRenderablePrimitive({})).toBe(false);
    expect(isRenderablePrimitive([])).toBe(false);
    expect(isRenderablePrimitive(() => {})).toBe(false);
  });
});

describe('safeObjectEntries', () => {
  it('returns entries for a plain object', () => {
    expect(safeObjectEntries({ a: 1, b: 'two' })).toEqual([
      ['a', 1],
      ['b', 'two'],
    ]);
  });

  it('returns empty array for arrays', () => {
    expect(safeObjectEntries([1, 2, 3])).toEqual([]);
  });

  it('returns empty array for null/undefined/primitives', () => {
    expect(safeObjectEntries(null)).toEqual([]);
    expect(safeObjectEntries(undefined)).toEqual([]);
    expect(safeObjectEntries('string')).toEqual([]);
    expect(safeObjectEntries(123)).toEqual([]);
  });
});

describe('renderStructuredValue', () => {
  it('returns null for null and undefined', () => {
    expect(renderStructuredValue(null, 'k')).toBeNull();
    expect(renderStructuredValue(undefined, 'k')).toBeNull();
  });

  it('renders a string primitive in a div', () => {
    const { container } = render(renderStructuredValue('hello world', 'k'));
    const div = container.querySelector('div.text-sm.text-foreground');
    expect(div).toBeTruthy();
    expect(div).toHaveTextContent('hello world');
  });

  it('renders a number primitive as string', () => {
    const { container } = render(renderStructuredValue(123, 'k'));
    const div = container.querySelector('div.text-sm.text-foreground');
    expect(div).toHaveTextContent('123');
  });

  it('renders a boolean primitive as string', () => {
    const { container } = render(renderStructuredValue(false, 'k'));
    const div = container.querySelector('div.text-sm.text-foreground');
    expect(div).toHaveTextContent('false');
  });

  it('returns null for an empty array', () => {
    expect(renderStructuredValue([], 'k')).toBeNull();
  });

  it('renders an array of primitives as a list', () => {
    const { container } = render(
      renderStructuredValue(['one', 2, true], 'prefix'),
    );
    const ul = container.querySelector('ul.list-disc');
    expect(ul).toBeTruthy();
    const items = container.querySelectorAll('li');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('one');
    expect(items[1]).toHaveTextContent('2');
    expect(items[2]).toHaveTextContent('true');
  });

  it('renders an array containing non-primitives as a JSON pre block', () => {
    const value = [{ a: 1 }, 'text'];
    const { container } = render(renderStructuredValue(value, 'k'));
    const pre = container.querySelector('pre');
    expect(pre).toBeTruthy();
    // Use textContent to preserve the multiline JSON.stringify formatting,
    // since toHaveTextContent collapses whitespace.
    expect(pre.textContent).toBe(JSON.stringify(value, null, 2));
    expect(container.querySelector('ul')).toBeNull();
  });

  it('renders an array of objects as a JSON pre block', () => {
    const value = [{ id: 1 }, { id: 2 }];
    const { container } = render(renderStructuredValue(value, 'k'));
    const pre = container.querySelector('pre');
    expect(pre).toBeTruthy();
    expect(pre.textContent).toBe(JSON.stringify(value, null, 2));
  });

  it('renders a plain object as a JSON pre block', () => {
    const value = { name: 'Alice', age: 30 };
    const { container } = render(renderStructuredValue(value, 'k'));
    const pre = container.querySelector('pre.overflow-x-auto');
    expect(pre).toBeTruthy();
    expect(pre.textContent).toBe(JSON.stringify(value, null, 2));
  });
});
