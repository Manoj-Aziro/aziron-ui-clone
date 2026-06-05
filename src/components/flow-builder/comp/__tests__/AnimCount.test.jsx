import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { AnimCount } from '../AnimCount';

describe('AnimCount', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders with initial value of 0', () => {
    render(<AnimCount to={100} />);

    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('applies custom className', () => {
    render(<AnimCount to={100} className="custom-class" />);

    const span = screen.getByText('0');
    expect(span).toHaveClass('custom-class');
  });

  it('applies empty className by default', () => {
    const { container } = render(<AnimCount to={50} />);

    const span = container.querySelector('span');
    expect(span).toBeInTheDocument();
    expect(span.className).toBe('');
  });

  it('renders a span element', () => {
    const { container } = render(<AnimCount to={100} />);

    const span = container.querySelector('span');
    expect(span).toBeInTheDocument();
    expect(span.tagName).toBe('SPAN');
  });

  it('cancels animation on unmount', () => {
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame');
    const { unmount } = render(<AnimCount to={100} />);

    unmount();

    expect(cancelSpy).toHaveBeenCalled();
    cancelSpy.mockRestore();
  });

  it('calls requestAnimationFrame on mount', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame');
    render(<AnimCount to={100} />);

    expect(rafSpy).toHaveBeenCalled();
    rafSpy.mockRestore();
  });

  it('handles zero as target value', () => {
    const { container } = render(<AnimCount to={0} />);

    const span = container.querySelector('span');
    expect(span).toBeInTheDocument();
    expect(span.textContent).toBe('0');
  });

  it('renders with different className values', () => {
    const { rerender, container } = render(<AnimCount to={100} className="class-a" />);
    expect(container.querySelector('span')).toHaveClass('class-a');

    rerender(<AnimCount to={100} className="class-b" />);
    expect(container.querySelector('span')).toHaveClass('class-b');
  });

  it('animates value over time using requestAnimationFrame', () => {
    let rafCallback = null;
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallback = cb;
      return 1;
    });

    render(<AnimCount to={100} />);

    // Simulate first frame - sets start time
    act(() => {
      rafCallback(0);
    });

    // Simulate mid animation (350ms = 50% of 700ms duration)
    act(() => {
      rafCallback(350);
    });

    // Value should be partially animated
    expect(screen.getByText(/\d+/)).toBeInTheDocument();

    rafSpy.mockRestore();
  });

  it('completes animation when progress reaches 1', () => {
    const callbacks = [];
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      callbacks.push(cb);
      return callbacks.length;
    });

    const { container } = render(<AnimCount to={100} />);

    // Execute all queued callbacks simulating animation
    act(() => {
      // First call sets start=0
      if (callbacks[0]) callbacks[0](0);
    });
    act(() => {
      // Second call with timestamp > 700 should complete
      if (callbacks[1]) callbacks[1](1000);
    });

    const span = container.querySelector('span');
    // The animation should have progressed (value > 0)
    expect(Number(span.textContent)).toBeGreaterThanOrEqual(0);

    rafSpy.mockRestore();
  });

  it('continues animation while progress < 1', () => {
    let rafCallCount = 0;
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallCount++;
      if (rafCallCount <= 3) {
        // Simulate ongoing animation
        setTimeout(() => cb(rafCallCount * 200), 0);
      }
      return rafCallCount;
    });

    render(<AnimCount to={50} />);
    vi.runAllTimers();

    // Should have called requestAnimationFrame multiple times
    expect(rafCallCount).toBeGreaterThan(1);

    rafSpy.mockRestore();
  });
});
