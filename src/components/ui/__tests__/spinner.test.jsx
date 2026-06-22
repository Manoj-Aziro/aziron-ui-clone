import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Spinner } from '../spinner';

describe('Spinner', () => {
  const variants = [
    undefined,
    'circle',
    'pinwheel',
    'circle-filled',
    'ellipsis',
    'ring',
    'bars',
    'infinite',
    'unknown-fallback',
  ];

  it.each(variants)('renders without throwing for variant=%s', (variant) => {
    const { container } = render(<Spinner variant={variant} />);
    expect(container.firstChild).toBeTruthy();
  });

  it('passes through className/size props', () => {
    const { container } = render(<Spinner variant="circle" className="custom" />);
    expect(container.querySelector('.custom')).toBeTruthy();
  });

  it('renders circle-filled with custom size', () => {
    const { container } = render(<Spinner variant="circle-filled" size={48} />);
    expect(container.firstChild).toBeTruthy();
  });
});
