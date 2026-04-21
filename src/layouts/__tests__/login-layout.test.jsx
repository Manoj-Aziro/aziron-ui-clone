import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import LoginLayout from '../login-layout';

vi.mock('react-router-dom', () => ({
  Outlet: () => <div data-testid="outlet-mock">Outlet Content</div>,
}));

vi.mock('@/components/NeuralBackground', () => ({
  default: () => <div data-testid="neural-background-mock">Neural Background</div>,
}));

describe('LoginLayout', () => {
  it('renders neural background and outlet content', () => {
    render(<LoginLayout />);

    expect(screen.getByTestId('neural-background-mock')).toBeInTheDocument();
    expect(screen.getByTestId('outlet-mock')).toBeInTheDocument();
  });

  it('applies the expected root and main layout classes', () => {
    const { container } = render(<LoginLayout />);

    const root = container.firstChild;
    expect(root).toHaveClass('min-h-screen');
    expect(root).toHaveClass('lg:flex-row');

    const main = container.querySelector('main');
    expect(main).toHaveClass('h-screen');
    expect(main).toHaveClass('items-center');
  });
});
