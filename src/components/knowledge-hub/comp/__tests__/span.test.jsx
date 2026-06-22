import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Span } from '../span';

describe('Span', () => {
  it('renders children and applies base classes', () => {
    render(<Span>Label</Span>);

    const node = screen.getByText('Label');
    expect(node).toBeInTheDocument();
    expect(node.className).toContain('text-xs');
  });

  it('applies bottom-position class variant', () => {
    render(
      <Span pos="btm" className="custom-cls">
        Details
      </Span>
    );

    const node = screen.getByText('Details');
    expect(node.className).toContain('text-[10px]');
    expect(node.className).toContain('custom-cls');
  });
});
