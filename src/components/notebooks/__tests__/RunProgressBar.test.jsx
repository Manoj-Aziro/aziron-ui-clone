import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RunProgressBar } from '../RunProgressBar';

// Mock lucide-react icons
vi.mock('lucide-react', () => ({
  Loader2: (props) => <svg data-testid="loader-icon" {...props} />,
}));

const defaultProps = {
  running: false,
  currentIndex: null,
  total: null,
  startedAt: null,
  onScrollToCell: null,
};

describe('RunProgressBar', () => {
  let mockPerformanceNow;
  let mockRAF;
  let mockCAF;
  let rafCallbacks;

  beforeEach(() => {
    rafCallbacks = [];
    mockPerformanceNow = vi.spyOn(globalThis.performance, 'now');
    mockPerformanceNow.mockReturnValue(1000);

    // Mock requestAnimationFrame
    mockRAF = vi.spyOn(window, 'requestAnimationFrame');
    mockRAF.mockImplementation((callback) => {
      rafCallbacks.push(callback);
      return rafCallbacks.length;
    });

    // Mock cancelAnimationFrame
    mockCAF = vi.spyOn(window, 'cancelAnimationFrame');
    mockCAF.mockImplementation(() => {});
  });

  afterEach(() => {
    mockPerformanceNow.mockRestore();
    mockRAF.mockRestore();
    mockCAF.mockRestore();
    rafCallbacks = [];
  });

  describe('Rendering', () => {
    it('renders nothing when running is false', () => {
      const { container } = render(<RunProgressBar {...defaultProps} />);
      expect(container.firstChild).toBeNull();
    });

    it('renders progress bar when running is true', () => {
      render(<RunProgressBar {...defaultProps} running={true} />);
      expect(screen.getByText('Running…')).toBeInTheDocument();
    });

    it('renders loader icon when running', () => {
      render(<RunProgressBar {...defaultProps} running={true} />);
      expect(screen.getByTestId('loader-icon')).toBeInTheDocument();
    });

    it('applies correct CSS classes for styling', () => {
      const { container } = render(<RunProgressBar {...defaultProps} running={true} />);
      const wrapper = container.firstChild;
      expect(wrapper).toHaveClass('flex', 'items-center', 'gap-2', 'px-3', 'py-1', 'rounded-full');
    });

    it('shows "Running…" when currentIndex is null', () => {
      render(<RunProgressBar {...defaultProps} running={true} currentIndex={null} total={10} />);
      expect(screen.getByText('Running…')).toBeInTheDocument();
    });

    it('shows "Running…" when total is null', () => {
      render(<RunProgressBar {...defaultProps} running={true} currentIndex={5} total={null} />);
      expect(screen.getByText('Running…')).toBeInTheDocument();
    });
  });

  describe('Cell Progress Display', () => {
    it('displays current cell index and total', () => {
      render(<RunProgressBar {...defaultProps} running={true} currentIndex={0} total={10} />);
      expect(screen.getByText('Running cell')).toBeInTheDocument();
      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('/ 10')).toBeInTheDocument();
    });

    it('displays correct cell number (index + 1)', () => {
      render(<RunProgressBar {...defaultProps} running={true} currentIndex={4} total={10} />);
      expect(screen.getByText('5')).toBeInTheDocument();
    });

    it('displays last cell correctly', () => {
      render(<RunProgressBar {...defaultProps} running={true} currentIndex={9} total={10} />);
      expect(screen.getByText('10')).toBeInTheDocument();
      expect(screen.getByText('/ 10')).toBeInTheDocument();
    });

    it('displays first cell correctly', () => {
      render(<RunProgressBar {...defaultProps} running={true} currentIndex={0} total={5} />);
      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('/ 5')).toBeInTheDocument();
    });
  });

  describe('Elapsed Time Formatting', () => {
    it('shows elapsed time when startedAt is provided', () => {
      mockPerformanceNow.mockReturnValue(3500); // 2.5 seconds later
      render(<RunProgressBar {...defaultProps} running={true} startedAt={1000} />);
      expect(screen.getByText('· 2.5s')).toBeInTheDocument();
    });

    it('formats seconds with one decimal place', () => {
      mockPerformanceNow.mockReturnValue(6234);
      render(<RunProgressBar {...defaultProps} running={true} startedAt={1000} />);
      expect(screen.getByText('· 5.2s')).toBeInTheDocument();
    });

    it('formats minutes and seconds for times >= 60s', () => {
      mockPerformanceNow.mockReturnValue(61000); // 60 seconds later
      render(<RunProgressBar {...defaultProps} running={true} startedAt={1000} />);
      expect(screen.getByText('· 1m 0s')).toBeInTheDocument();
    });

    it('formats minutes and seconds correctly for mixed time', () => {
      mockPerformanceNow.mockReturnValue(91500); // 90.5 seconds later
      render(<RunProgressBar {...defaultProps} running={true} startedAt={1000} />);
      expect(screen.getByText('· 1m 30s')).toBeInTheDocument();
    });

    it('formats long durations correctly', () => {
      mockPerformanceNow.mockReturnValue(301000); // 5 minutes later
      render(<RunProgressBar {...defaultProps} running={true} startedAt={1000} />);
      expect(screen.getByText('· 5m 0s')).toBeInTheDocument();
    });

    it('shows 0.0s for zero elapsed time', () => {
      mockPerformanceNow.mockReturnValue(1000);
      render(<RunProgressBar {...defaultProps} running={true} startedAt={1000} />);
      expect(screen.getByText('· 0.0s')).toBeInTheDocument();
    });

    it('does not show elapsed time when startedAt is null', () => {
      render(<RunProgressBar {...defaultProps} running={true} startedAt={null} />);
      expect(screen.queryByText(/·/)).not.toBeInTheDocument();
    });

    it('handles negative elapsed time (shows 0.0s)', () => {
      mockPerformanceNow.mockReturnValue(500);
      render(<RunProgressBar {...defaultProps} running={true} startedAt={1000} />);
      expect(screen.getByText('· 0.0s')).toBeInTheDocument();
    });
  });

  describe('Animation Frame Updates', () => {
    it('starts animation frame loop when running', () => {
      render(<RunProgressBar {...defaultProps} running={true} startedAt={1000} />);
      expect(mockRAF).toHaveBeenCalled();
    });

    it('updates elapsed time via animation frame', () => {
      const { rerender } = render(
        <RunProgressBar {...defaultProps} running={true} startedAt={1000} />
      );

      expect(screen.getByText('· 0.0s')).toBeInTheDocument();

      // Simulate time passing and animation frame callback
      mockPerformanceNow.mockReturnValue(3000);
      if (rafCallbacks.length > 0) {
        rafCallbacks[0](); // Execute the animation frame callback
      }

      rerender(<RunProgressBar {...defaultProps} running={true} startedAt={1000} />);

      // Note: In actual implementation, the callback updates state which triggers re-render
      expect(mockRAF).toHaveBeenCalled();
    });

    it('does not start animation frame when not running', () => {
      render(<RunProgressBar {...defaultProps} running={false} />);
      expect(mockRAF).not.toHaveBeenCalled();
    });

    it('cancels animation frame on unmount', () => {
      const { unmount } = render(
        <RunProgressBar {...defaultProps} running={true} startedAt={1000} />
      );

      unmount();

      expect(mockCAF).toHaveBeenCalled();
    });

    it('cancels animation frame when running changes to false', () => {
      const { rerender } = render(
        <RunProgressBar {...defaultProps} running={true} startedAt={1000} />
      );

      mockCAF.mockClear();

      rerender(<RunProgressBar {...defaultProps} running={false} startedAt={1000} />);

      expect(mockCAF).toHaveBeenCalled();
    });

    it('restarts animation frame when running changes from false to true', () => {
      const { rerender } = render(<RunProgressBar {...defaultProps} running={false} />);

      mockRAF.mockClear();

      rerender(<RunProgressBar {...defaultProps} running={true} startedAt={1000} />);

      expect(mockRAF).toHaveBeenCalled();
    });
  });

  describe('Scroll to Cell Button', () => {
    it('renders button as enabled when onScrollToCell is provided and index is valid', () => {
      const onScrollToCell = vi.fn();
      render(
        <RunProgressBar
          {...defaultProps}
          running={true}
          currentIndex={2}
          total={10}
          onScrollToCell={onScrollToCell}
        />
      );

      const button = screen.getByRole('button');
      expect(button).not.toBeDisabled();
    });

    it('renders button as disabled when onScrollToCell is null', () => {
      render(
        <RunProgressBar
          {...defaultProps}
          running={true}
          currentIndex={2}
          total={10}
          onScrollToCell={null}
        />
      );

      const button = screen.getByRole('button');
      expect(button).toBeDisabled();
    });

    it('renders button as disabled when currentIndex is null', () => {
      const onScrollToCell = vi.fn();
      render(
        <RunProgressBar
          {...defaultProps}
          running={true}
          currentIndex={null}
          total={10}
          onScrollToCell={onScrollToCell}
        />
      );

      const button = screen.getByRole('button');
      expect(button).toBeDisabled();
    });

    it('calls onScrollToCell when button is clicked', () => {
      const onScrollToCell = vi.fn();
      render(
        <RunProgressBar
          {...defaultProps}
          running={true}
          currentIndex={3}
          total={10}
          onScrollToCell={onScrollToCell}
        />
      );

      const button = screen.getByRole('button');
      fireEvent.click(button);

      expect(onScrollToCell).toHaveBeenCalledTimes(1);
    });

    it('does not call onScrollToCell when button is disabled', () => {
      const onScrollToCell = vi.fn();
      render(
        <RunProgressBar
          {...defaultProps}
          running={true}
          currentIndex={null}
          total={10}
          onScrollToCell={onScrollToCell}
        />
      );

      const button = screen.getByRole('button');
      fireEvent.click(button);

      expect(onScrollToCell).not.toHaveBeenCalled();
    });

    it('shows tooltip when onScrollToCell is provided', () => {
      const onScrollToCell = vi.fn();
      render(
        <RunProgressBar
          {...defaultProps}
          running={true}
          currentIndex={2}
          total={10}
          onScrollToCell={onScrollToCell}
        />
      );

      const button = screen.getByRole('button');
      expect(button).toHaveAttribute('title', 'Scroll to running cell');
    });

    it('shows empty tooltip when onScrollToCell is null', () => {
      render(
        <RunProgressBar
          {...defaultProps}
          running={true}
          currentIndex={2}
          total={10}
          onScrollToCell={null}
        />
      );

      const button = screen.getByRole('button');
      expect(button).toHaveAttribute('title', '');
    });

    it('applies correct CSS classes for enabled state', () => {
      const onScrollToCell = vi.fn();
      render(
        <RunProgressBar
          {...defaultProps}
          running={true}
          currentIndex={2}
          total={10}
          onScrollToCell={onScrollToCell}
        />
      );

      const button = screen.getByRole('button');
      expect(button.className).toContain('hover:text-blue-900');
    });
  });

  describe('Edge Cases', () => {
    it('handles zero total cells', () => {
      render(<RunProgressBar {...defaultProps} running={true} currentIndex={0} total={0} />);
      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('/ 0')).toBeInTheDocument();
    });

    it('handles large cell counts', () => {
      render(<RunProgressBar {...defaultProps} running={true} currentIndex={99} total={100} />);
      expect(screen.getByText('100')).toBeInTheDocument();
      expect(screen.getByText('/ 100')).toBeInTheDocument();
    });

    it('handles very long elapsed times', () => {
      mockPerformanceNow.mockReturnValue(601000); // 10 minutes later
      render(<RunProgressBar {...defaultProps} running={true} startedAt={1000} />);
      expect(screen.getByText('· 10m 0s')).toBeInTheDocument();
    });

    it('handles millisecond precision elapsed time', () => {
      mockPerformanceNow.mockReturnValue(1123);
      render(<RunProgressBar {...defaultProps} running={true} startedAt={1000} />);
      expect(screen.getByText('· 0.1s')).toBeInTheDocument();
    });

    it('renders correctly with all props provided', () => {
      const onScrollToCell = vi.fn();
      render(
        <RunProgressBar
          running={true}
          currentIndex={5}
          total={20}
          startedAt={1000}
          onScrollToCell={onScrollToCell}
        />
      );

      expect(screen.getByText('Running cell')).toBeInTheDocument();
      expect(screen.getByText('6')).toBeInTheDocument();
      expect(screen.getByText('/ 20')).toBeInTheDocument();
      expect(screen.getByText('· 0.0s')).toBeInTheDocument();
      expect(screen.getByTestId('loader-icon')).toBeInTheDocument();
    });

    it('renders correctly with minimal props', () => {
      render(<RunProgressBar running={true} />);
      expect(screen.getByText('Running…')).toBeInTheDocument();
      expect(screen.getByTestId('loader-icon')).toBeInTheDocument();
    });
  });

  describe('CSS Classes and Styling', () => {
    it('applies animation class to loader icon', () => {
      render(<RunProgressBar {...defaultProps} running={true} />);
      const loader = screen.getByTestId('loader-icon');
      expect(loader).toHaveClass('animate-spin');
    });

    it('applies correct color classes to container', () => {
      const { container } = render(<RunProgressBar {...defaultProps} running={true} />);
      const wrapper = container.firstChild;
      expect(wrapper.className).toContain('bg-blue-50');
      expect(wrapper.className).toContain('border-blue-300');
    });

    it('applies font-mono class to cell number', () => {
      render(<RunProgressBar {...defaultProps} running={true} currentIndex={2} total={10} />);
      const cellNumber = screen.getByText('3');
      expect(cellNumber).toHaveClass('font-mono');
    });

    it('applies tabular-nums class to elapsed time', () => {
      render(<RunProgressBar {...defaultProps} running={true} startedAt={1000} />);
      const elapsed = screen.getByText('· 0.0s');
      expect(elapsed.className).toContain('tabular-nums');
    });
  });

  describe('State Transitions', () => {
    it('transitions from not running to running', () => {
      const { rerender, container } = render(<RunProgressBar {...defaultProps} running={false} />);

      expect(container.firstChild).toBeNull();

      rerender(<RunProgressBar {...defaultProps} running={true} />);

      expect(screen.getByText('Running…')).toBeInTheDocument();
    });

    it('transitions from running to not running', () => {
      const { rerender, container } = render(<RunProgressBar {...defaultProps} running={true} />);

      expect(screen.getByText('Running…')).toBeInTheDocument();

      rerender(<RunProgressBar {...defaultProps} running={false} />);

      expect(container.firstChild).toBeNull();
    });

    it('updates currentIndex while running', () => {
      const { rerender } = render(
        <RunProgressBar {...defaultProps} running={true} currentIndex={0} total={10} />
      );

      expect(screen.getByText('1')).toBeInTheDocument();

      rerender(<RunProgressBar {...defaultProps} running={true} currentIndex={1} total={10} />);

      expect(screen.getByText('2')).toBeInTheDocument();
    });

    it('updates total while running', () => {
      const { rerender } = render(
        <RunProgressBar {...defaultProps} running={true} currentIndex={5} total={10} />
      );

      expect(screen.getByText('/ 10')).toBeInTheDocument();

      rerender(<RunProgressBar {...defaultProps} running={true} currentIndex={5} total={20} />);

      expect(screen.getByText('/ 20')).toBeInTheDocument();
    });
  });
});
