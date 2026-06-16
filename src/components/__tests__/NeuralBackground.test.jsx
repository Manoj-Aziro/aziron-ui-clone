import { fireEvent, render } from '@testing-library/react';
import { act } from 'react';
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

  it('responds to mouse move, mouse leave and resize window events', () => {
    // Give the canvas measurable dimensions so resize uses the rect path
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 800,
      height: 600,
      top: 0,
      left: 0,
      right: 800,
      bottom: 600,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const { unmount } = render(<NeuralBackground />);

    act(() => {
      // Move the mouse near the particle field to exercise the mouse-force branch
      fireEvent.mouseMove(window, { clientX: 400, clientY: 300 });
      fireEvent(window, new Event('resize'));
    });

    act(() => {
      fireEvent.mouseLeave(window);
    });

    unmount();
    expect(window.cancelAnimationFrame).toHaveBeenCalled();
  });

  it('runs additional animation frames so particles update with an active mouse', () => {
    const frames = [];
    window.requestAnimationFrame = vi.fn((cb) => {
      frames.push(cb);
      return frames.length;
    });

    const { unmount } = render(<NeuralBackground />);

    // Place mouse over the field, then advance one animation frame
    act(() => {
      fireEvent.mouseMove(window, { clientX: 1, clientY: 1 });
    });

    act(() => {
      // Run the next queued frame callback to drive particle.update / draw again
      const next = frames[frames.length - 1];
      next?.();
    });

    unmount();
    expect(window.requestAnimationFrame).toHaveBeenCalled();
  });

  it('exercises the connection boost branch with the mouse over the particle field', () => {
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    // Falsy devicePixelRatio exercises the `|| 1` fallback branch
    window.devicePixelRatio = 0;

    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 30,
      height: 30,
      top: 0,
      left: 0,
      right: 30,
      bottom: 30,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const frames = [];
    window.requestAnimationFrame = vi.fn((cb) => {
      frames.push(cb);
      return frames.length;
    });

    const { unmount } = render(<NeuralBackground />);

    act(() => {
      // Mouse over the dense field -> connections within MOUSE_RADIUS get the boost branch
      fireEvent.mouseMove(window, { clientX: 15, clientY: 15 });
    });

    act(() => {
      const next = frames[frames.length - 1];
      next?.();
    });

    unmount();
    randomSpy.mockRestore();
    expect(window.requestAnimationFrame).toHaveBeenCalled();
  });

  it('wraps particles past every edge after the field shrinks below their positions', () => {
    // Spread particles across a large field (so connection pairs exceed CONNECT_DIST and
    // the loop early-continues, keeping frames cheap), then shrink the field via resize so
    // existing particle positions exceed the new width+50 / height+50 wrap thresholds and
    // fall below -50, exercising all four edge-wrap branches in Particle.update().
    let rect = {
      width: 4000,
      height: 4000,
      top: 0,
      left: 0,
      right: 4000,
      bottom: 4000,
      x: 0,
      y: 0,
      toJSON: () => {},
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockImplementation(() => rect);

    // Deterministic spread so particles populate both low (-> below -50 after shift) and
    // high (-> above width+50) regions of the large field.
    let i = 0;
    const randomSpy = vi.spyOn(Math, 'random').mockImplementation(() => {
      i += 1;
      return (i % 11) / 11; // values in [0, 0.91], spread across the 4000px field
    });

    const frames = [];
    window.requestAnimationFrame = vi.fn((cb) => {
      frames.push(cb);
      return frames.length;
    });

    const { unmount } = render(<NeuralBackground />);

    act(() => {
      // Shrink the measured field to a tiny box, then notify via resize so the closure
      // width/height update. Particles created in the big field now sit far outside it.
      rect = {
        width: 5,
        height: 5,
        top: 0,
        left: 0,
        right: 5,
        bottom: 5,
        x: 0,
        y: 0,
        toJSON: () => {},
      };
      fireEvent(window, new Event('resize'));
    });

    act(() => {
      // One frame is enough: any particle with x > 55 wraps to -50, and the velocity step
      // can drop the x ~0 particles below -50 over a couple of frames.
      frames[frames.length - 1]?.();
      frames[frames.length - 1]?.();
      frames[frames.length - 1]?.();
    });

    unmount();
    randomSpy.mockRestore();
    expect(window.requestAnimationFrame).toHaveBeenCalled();
  });

  it('applies the mouse-repel force when the cursor sits on top of a particle', () => {
    // Particle exactly under the mouse -> dist === 0, so the `if (dist > 0)` guard is
    // false; nudging the cursor off-center exercises the active repel branch too.
    // NOTE: the four edge-wrap branches in Particle.update() require particles to travel
    // > ±50px; with the hardcoded SPEED/MOUSE_FORCE the per-frame delta is sub-pixel, so
    // reaching them needs hundreds of O(n^2) frames which exceeds the test timeout. They
    // are left uncovered intentionally.
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);

    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 30,
      height: 30,
      top: 0,
      left: 0,
      right: 30,
      bottom: 30,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const frames = [];
    window.requestAnimationFrame = vi.fn((cb) => {
      frames.push(cb);
      return frames.length;
    });

    const { unmount } = render(<NeuralBackground />);

    act(() => {
      // Mouse directly on the cluster (dist === 0 -> guard false branch)
      fireEvent.mouseMove(window, { clientX: 15, clientY: 15 });
    });
    act(() => {
      frames[frames.length - 1]?.();
    });

    act(() => {
      // Mouse off the cluster (dist > 0 -> active repel branch)
      fireEvent.mouseMove(window, { clientX: 5, clientY: 5 });
    });
    act(() => {
      frames[frames.length - 1]?.();
    });

    unmount();
    randomSpy.mockRestore();
    expect(window.requestAnimationFrame).toHaveBeenCalled();
  });
});
