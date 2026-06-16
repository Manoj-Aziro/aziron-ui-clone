import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Progress } from '../progress';

describe('Progress', () => {
  it.each([
    ['default', undefined],
    ['uploading', 30],
    ['completed', 100],
    ['error', 50],
  ])('renders status=%s with value', (status, value) => {
    const { container } = render(<Progress status={status} value={value} />);
    expect(container.firstChild).toBeTruthy();
  });

  it('renders with no value (falls back to 0)', () => {
    const { container } = render(<Progress />);
    expect(container.firstChild).toBeTruthy();
  });

  it('applies custom className', () => {
    const { container } = render(<Progress className="custom" value={10} />);
    expect(container.querySelector('.custom')).toBeTruthy();
  });
});
