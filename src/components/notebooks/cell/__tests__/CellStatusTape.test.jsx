import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { CellStatusTape } from '../CellStatusTape';

describe('CellStatusTape', () => {
  let mockNow = 1000;
  let rafCallbacks = [];
  let rafId = 0;

  beforeEach(() => {
    vi.clearAllMocks();
    mockNow = 1000;
    rafCallbacks = [];
    rafId = 0;

    // Mock performance.now()
    vi.spyOn(globalThis.performance, 'now').mockImplementation(() => mockNow);

    // Mock requestAnimationFrame
    globalThis.requestAnimationFrame = vi.fn((callback) => {
      rafCallbacks.push(callback);
      return ++rafId;
    });

    // Mock cancelAnimationFrame
    globalThis.cancelAnimationFrame = vi.fn((id) => {
      rafCallbacks = rafCallbacks.filter((_, index) => index + 1 !== id);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const advanceTime = (ms) => {
    mockNow += ms;
    rafCallbacks.forEach((cb) => cb());
  };

  describe('Rendering States', () => {
    it('renders empty state when no status is provided', () => {
      const { container } = render(<CellStatusTape />);

      expect(screen.getByText('[ ]')).toBeInTheDocument();
      expect(container.querySelector('.bg-zinc-600')).not.toBeInTheDocument();
    });

    it('renders queued state', () => {
      const { container } = render(<CellStatusTape status="queued" />);

      expect(screen.getByText('queued')).toBeInTheDocument();
      expect(container.querySelector('.bg-zinc-500')).toBeInTheDocument();
    });

    it('renders running state', () => {
      const { container } = render(<CellStatusTape status="running" startedAt={1000} />);

      expect(screen.getByText('running')).toBeInTheDocument();
      expect(container.querySelector('.bg-yellow-400')).toBeInTheDocument();
      expect(container.querySelector('.animate-pulse')).toBeInTheDocument();
    });

    it('renders success state', () => {
      const { container } = render(
        <CellStatusTape status="success" startedAt={1000} finishedAt={2500} />
      );

      expect(screen.getByText('done')).toBeInTheDocument();
      expect(container.querySelector('.bg-emerald-500')).toBeInTheDocument();
    });

    it('renders cancelled state', () => {
      const { container } = render(
        <CellStatusTape status="cancelled" startedAt={1000} finishedAt={1500} />
      );

      expect(screen.getByText('cancelled')).toBeInTheDocument();
      expect(container.querySelector('.bg-amber-500')).toBeInTheDocument();
    });

    it('renders error state', () => {
      const { container } = render(
        <CellStatusTape status="error" startedAt={1000} finishedAt={2000} />
      );

      expect(screen.getByText('error')).toBeInTheDocument();
      expect(container.querySelector('.bg-red-500')).toBeInTheDocument();
    });
  });

  describe('Time Formatting', () => {
    it('formats milliseconds correctly', () => {
      const { container } = render(
        <CellStatusTape status="success" startedAt={1000} finishedAt={1500} />
      );

      const element = container.querySelector('[title*="500ms"]');
      expect(element).toBeInTheDocument();
    });

    it('formats seconds correctly', () => {
      const { container } = render(
        <CellStatusTape status="success" startedAt={1000} finishedAt={3500} />
      );

      const element = container.querySelector('[title*="2.5s"]');
      expect(element).toBeInTheDocument();
    });

    it('formats minutes and seconds correctly', () => {
      const { container } = render(
        <CellStatusTape status="success" startedAt={1000} finishedAt={125000} />
      );

      const element = container.querySelector('[title*="2m 4s"]');
      expect(element).toBeInTheDocument();
    });

    it('handles elapsed time less than 1 second', () => {
      const { container } = render(
        <CellStatusTape status="success" startedAt={1000} finishedAt={1250} />
      );

      const element = container.querySelector('[title*="250ms"]');
      expect(element).toBeInTheDocument();
    });

    it('handles elapsed time with decimal seconds', () => {
      const { container } = render(
        <CellStatusTape status="success" startedAt={1000} finishedAt={5750} />
      );

      const element = container.querySelector('[title*="4.8s"]');
      expect(element).toBeInTheDocument();
    });
  });

  describe('Execution Count', () => {
    it('displays execution count in title', () => {
      const { container } = render(
        <CellStatusTape status="success" startedAt={1000} finishedAt={2000} execCount={5} />
      );

      const element = container.querySelector('[title*="[5]"]');
      expect(element).toBeInTheDocument();
    });

    it('does not display execution count when not provided', () => {
      const { container } = render(
        <CellStatusTape status="success" startedAt={1000} finishedAt={2000} />
      );

      const element = container.querySelector('[title]');
      expect(element?.getAttribute('title')).not.toContain('[');
    });
  });

  describe('Live Timer Updates', () => {
    it('starts animation frame loop when running', () => {
      render(<CellStatusTape status="running" startedAt={1000} />);

      expect(globalThis.requestAnimationFrame).toHaveBeenCalled();
    });

    it('updates elapsed time during running state', async () => {
      const { container } = render(<CellStatusTape status="running" startedAt={1000} />);

      // Initially shows running
      expect(screen.getByText('running')).toBeInTheDocument();

      // Advance time
      advanceTime(5000);

      await waitFor(() => {
        const element = container.querySelector('[title*="5.0s"]');
        expect(element).toBeInTheDocument();
      });
    });

    it('cancels animation frame when status changes from running', () => {
      const { rerender } = render(<CellStatusTape status="running" startedAt={1000} />);

      expect(globalThis.requestAnimationFrame).toHaveBeenCalled();

      // Change to success
      rerender(<CellStatusTape status="success" startedAt={1000} finishedAt={2000} />);

      expect(globalThis.cancelAnimationFrame).toHaveBeenCalled();
    });

    it('cancels animation frame on unmount', () => {
      const { unmount } = render(<CellStatusTape status="running" startedAt={1000} />);

      expect(globalThis.requestAnimationFrame).toHaveBeenCalled();

      unmount();

      expect(globalThis.cancelAnimationFrame).toHaveBeenCalled();
    });

    it('does not start animation frame for non-running states', () => {
      render(<CellStatusTape status="success" startedAt={1000} finishedAt={2000} />);

      expect(globalThis.requestAnimationFrame).not.toHaveBeenCalled();
    });
  });

  describe('Title Attribute', () => {
    it('shows complete information in title', () => {
      const { container } = render(
        <CellStatusTape status="success" startedAt={1000} finishedAt={3500} execCount={3} />
      );

      const element = container.querySelector('[title]');
      expect(element?.getAttribute('title')).toBe('done · 2.5s · [3]');
    });

    it('shows only status when no time or count', () => {
      const { container } = render(<CellStatusTape status="queued" />);

      const element = container.querySelector('[title]');
      expect(element?.getAttribute('title')).toBe('queued');
    });

    it('shows status and time without count', () => {
      const { container } = render(
        <CellStatusTape status="success" startedAt={1000} finishedAt={2000} />
      );

      const element = container.querySelector('[title]');
      expect(element?.getAttribute('title')).toBe('done · 1.0s');
    });
  });

  describe('Edge Cases', () => {
    it('handles null startedAt gracefully', () => {
      const { container } = render(
        <CellStatusTape status="running" startedAt={null} finishedAt={null} />
      );

      expect(screen.getByText('running')).toBeInTheDocument();
      expect(container.querySelector('[title]')?.getAttribute('title')).toBe('running');
    });

    it('handles missing finishedAt in completed state', () => {
      const { container } = render(<CellStatusTape status="success" startedAt={1000} />);

      expect(screen.getByText('done')).toBeInTheDocument();
      expect(container.querySelector('[title]')?.getAttribute('title')).toBe('done');
    });

    it('handles very large elapsed times', () => {
      const { container } = render(
        <CellStatusTape status="success" startedAt={1000} finishedAt={300000} />
      );

      const element = container.querySelector('[title*="4m 59s"]');
      expect(element).toBeInTheDocument();
    });

    it('handles zero elapsed time', () => {
      const { container } = render(
        <CellStatusTape status="success" startedAt={1000} finishedAt={1000} />
      );

      const element = container.querySelector('[title*="0ms"]');
      expect(element).toBeInTheDocument();
    });
  });

  describe('CSS Classes', () => {
    it('applies correct classes for the container', () => {
      const { container } = render(<CellStatusTape status="running" startedAt={1000} />);

      const element = container.firstChild;
      expect(element).toHaveClass('flex', 'flex-col', 'items-center', 'gap-1', 'shrink-0');
    });

    it('applies animation class for running state dot', () => {
      const { container } = render(<CellStatusTape status="running" startedAt={1000} />);

      const dot = container.querySelector('.animate-pulse');
      expect(dot).toBeInTheDocument();
      expect(dot).toHaveClass('bg-yellow-400');
    });

    it('does not apply animation class for completed states', () => {
      const { container } = render(
        <CellStatusTape status="success" startedAt={1000} finishedAt={2000} />
      );

      const dot = container.querySelector('.animate-pulse');
      expect(dot).not.toBeInTheDocument();
    });
  });
});
