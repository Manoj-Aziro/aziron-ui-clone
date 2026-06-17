import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';

import renderStructuredValue, {
  isRenderablePrimitive,
  safeObjectEntries,
} from '../renderStructuredValue';

describe('isRenderablePrimitive', () => {
  it('matches string/number/boolean only', () => {
    expect(isRenderablePrimitive('x')).toBe(true);
    expect(isRenderablePrimitive(1)).toBe(true);
    expect(isRenderablePrimitive(true)).toBe(true);
    expect(isRenderablePrimitive({})).toBe(false);
    expect(isRenderablePrimitive(null)).toBe(false);
  });
});

describe('safeObjectEntries', () => {
  it('returns entries for plain objects', () => {
    expect(safeObjectEntries({ a: 1 })).toEqual([['a', 1]]);
  });

  it('returns empty array for arrays/null/primitives', () => {
    expect(safeObjectEntries([1])).toEqual([]);
    expect(safeObjectEntries(null)).toEqual([]);
    expect(safeObjectEntries('x')).toEqual([]);
  });
});

describe('renderStructuredValue', () => {
  it('returns null for null/undefined', () => {
    expect(renderStructuredValue(null, 'k')).toBeNull();
    expect(renderStructuredValue(undefined, 'k')).toBeNull();
  });

  it('renders a primitive in a div', () => {
    const { getByText } = render(<>{renderStructuredValue('hello', 'k')}</>);
    expect(getByText('hello')).toBeInTheDocument();
  });

  it('returns null for empty arrays', () => {
    expect(renderStructuredValue([], 'k')).toBeNull();
  });

  it('renders a list for arrays of primitives', () => {
    const { getByText } = render(<>{renderStructuredValue(['a', 'b'], 'k')}</>);
    expect(getByText('a')).toBeInTheDocument();
    expect(getByText('b')).toBeInTheDocument();
  });

  it('renders JSON for arrays of objects', () => {
    const { getByText } = render(<>{renderStructuredValue([{ x: 1 }], 'k')}</>);
    expect(getByText(/"x": 1/)).toBeInTheDocument();
  });

  it('renders JSON for plain objects', () => {
    const { getByText } = render(<>{renderStructuredValue({ status: 'ok' }, 'k')}</>);
    expect(getByText(/"status": "ok"/)).toBeInTheDocument();
  });
});
