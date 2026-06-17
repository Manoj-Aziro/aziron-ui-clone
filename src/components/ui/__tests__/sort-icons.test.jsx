import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ArrowDownAZIcon, ArrowDownZAIcon, ArrowDownUpIcon } from '../sort-icons';

describe('sort-icons', () => {
  it('renders ArrowDownAZIcon', () => {
    const { container } = render(<ArrowDownAZIcon className="x" />);
    expect(container.firstChild).toBeTruthy();
  });

  it('renders ArrowDownZAIcon', () => {
    const { container } = render(<ArrowDownZAIcon className="y" />);
    expect(container.firstChild).toBeTruthy();
  });

  it('renders ArrowDownUpIcon without className', () => {
    const { container } = render(<ArrowDownUpIcon />);
    expect(container.firstChild).toBeTruthy();
  });
});
