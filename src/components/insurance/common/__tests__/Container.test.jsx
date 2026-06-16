import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Container from '../Container';

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.flat().filter(Boolean).join(' '),
}));

describe('Container', () => {
  it('renders children inside the wrapper', () => {
    render(
      <Container>
        <span data-testid="child">Hello</span>
      </Container>
    );
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });

  it('renders outer flex-centering div', () => {
    const { container } = render(<Container>content</Container>);
    const outer = container.firstChild;
    expect(outer.className).toContain('flex');
    expect(outer.className).toContain('justify-center');
  });

  it('applies default inner classes', () => {
    const { container } = render(<Container>content</Container>);
    const inner = container.firstChild.firstChild;
    expect(inner.className).toContain('max-w-7xl');
    expect(inner.className).toContain('w-full');
    expect(inner.className).toContain('p-5');
  });

  it('merges custom className onto the inner div', () => {
    const { container } = render(<Container className="custom-class">content</Container>);
    const inner = container.firstChild.firstChild;
    expect(inner.className).toContain('custom-class');
  });

  it('spreads additional props onto the inner div', () => {
    const { container } = render(<Container data-testid="inner-div">content</Container>);
    expect(screen.getByTestId('inner-div')).toBeInTheDocument();
  });
});
