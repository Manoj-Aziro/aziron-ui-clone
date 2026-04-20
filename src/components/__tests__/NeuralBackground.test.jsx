import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import NeuralBackground from '../NeuralBackground';

describe('NeuralBackground', () => {
  beforeEach(() => {
    const context2d = {
      setTransform: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      fillRect: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    };

    HTMLCanvasElement.prototype.getContext = vi.fn(() => context2d);
    window.requestAnimationFrame = vi.fn(() => 1);
    window.cancelAnimationFrame = vi.fn();
  });

  it('renders a background canvas and cleans up animation handle on unmount', () => {
    const { unmount, getByRole } = render(<NeuralBackground className="custom-bg" />);

    expect(getByRole('img', { hidden: true })).toBeInTheDocument();

    unmount();
    expect(window.cancelAnimationFrame).toHaveBeenCalled();
  });
});
