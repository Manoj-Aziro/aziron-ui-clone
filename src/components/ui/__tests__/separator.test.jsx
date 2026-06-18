import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Separator } from '../separator';

describe('Separator', () => {
  it('renders horizontal by default', () => {
    const { container } = render(<Separator />);
    expect(container.firstChild).toBeTruthy();
  });

  it('renders vertical orientation', () => {
    const { container } = render(<Separator orientation="vertical" />);
    expect(container.firstChild).toBeTruthy();
  });

  it('renders non-decorative with custom className', () => {
    const { container } = render(<Separator decorative={false} className="custom" />);
    expect(container.querySelector('.custom')).toBeTruthy();
  });
});
