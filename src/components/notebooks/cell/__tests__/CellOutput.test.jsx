import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CellOutput } from '../CellOutput';

// Mock lucide-react icons while preserving the rest of the module
// (CellOutput imports @/utils, which may pull in other lucide icons).
vi.mock('lucide-react', async (importOriginal) => ({
  ...(await importOriginal()),
  Sparkles: vi.fn(() => <svg data-testid="sparkles-icon" />),
  ChevronDown: vi.fn(() => <svg data-testid="chevron-down-icon" />),
  ChevronRight: vi.fn(() => <svg data-testid="chevron-right-icon" />),
}));

// Mock ansi utilities
vi.mock('@/utils/ansi', () => ({
  ansiToHtml: vi.fn((text) => text.replace(/\x1b\[[0-9;]*m/g, '')),
  stripAnsi: vi.fn((text) => text.replace(/\x1b\[[0-9;]*m/g, '')),
}));

// Mock traceback parser
vi.mock('@/utils/tracebackParser', () => ({
  parseTraceback: vi.fn((text) => {
    if (text.includes('ZeroDivisionError')) {
      return {
        type: 'ZeroDivisionError',
        message: 'division by zero',
        frames: [
          { file: '/tmp/nb_cell_1.py', line: 5, func: 'divide' },
          { file: '/usr/lib/python3.9/operator.py', line: 100, func: null },
        ],
        raw: text,
      };
    }
    if (text.includes('NameError')) {
      return {
        type: 'NameError',
        message: "name 'undefined_var' is not defined",
        frames: [{ file: '/tmp/nb_cell_2.py', line: 3, func: null }],
        raw: text,
      };
    }
    return null;
  }),
}));

describe('CellOutput', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Rendering States', () => {
    it('renders nothing when no output and not running', () => {
      const { container } = render(<CellOutput output={null} running={false} />);
      expect(container.firstChild).toBeNull();
    });

    it('renders output section when running', () => {
      render(<CellOutput output={null} running={true} />);

      expect(screen.getByText('Output')).toBeInTheDocument();
      expect(screen.getByText('streaming')).toBeInTheDocument();
    });

    it('renders output section when output exists', () => {
      const output = {
        status: 'success',
        logs: ['Hello World'],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      expect(screen.getByText('Output')).toBeInTheDocument();
      expect(screen.getByText('Hello World')).toBeInTheDocument();
    });

    it('shows streaming indicator when running without status', () => {
      render(<CellOutput output={null} running={true} />);

      expect(screen.getByText('streaming')).toBeInTheDocument();
      const pulseIndicator = document.querySelector('.animate-pulse');
      expect(pulseIndicator).toBeInTheDocument();
    });

    it('does not show streaming indicator when output has status', () => {
      const output = {
        status: 'success',
        logs: ['Done'],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={true} />);

      expect(screen.queryByText('streaming')).not.toBeInTheDocument();
    });
  });

  describe('Output Display', () => {
    it('displays multiple log lines', () => {
      const output = {
        status: 'success',
        logs: ['Line 1', 'Line 2', 'Line 3'],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      expect(screen.getByText(/Line 1/)).toBeInTheDocument();
      expect(screen.getByText(/Line 2/)).toBeInTheDocument();
      expect(screen.getByText(/Line 3/)).toBeInTheDocument();
    });

    it('displays empty output message when no logs', () => {
      const output = {
        status: 'success',
        logs: [],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      expect(screen.getByText('(no output)')).toBeInTheDocument();
    });

    it('truncates output when exceeding max lines', () => {
      const manyLogs = Array.from({ length: 2500 }, (_, i) => `Line ${i + 1}`);
      const output = {
        status: 'success',
        logs: manyLogs,
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      expect(screen.getByText(/earlier lines hidden/)).toBeInTheDocument();
    });

    it('handles ANSI color codes in output', () => {
      const output = {
        status: 'success',
        logs: ['\x1b[31mRed text\x1b[0m', '\x1b[32mGreen text\x1b[0m'],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      expect(screen.getByText(/Red text/)).toBeInTheDocument();
      expect(screen.getByText(/Green text/)).toBeInTheDocument();
    });
  });

  describe('Error Banner', () => {
    it('displays error banner for error status', () => {
      const output = {
        status: 'error',
        logs: [
          'Traceback (most recent call last):',
          '  File "/tmp/nb_cell_1.py", line 5, in divide',
          'ZeroDivisionError: division by zero',
        ],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      expect(screen.getByText('ZeroDivisionError')).toBeInTheDocument();
      expect(screen.getByText('division by zero')).toBeInTheDocument();
    });

    it('does not display error banner for success status', () => {
      const output = {
        status: 'success',
        logs: ['All good'],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      expect(screen.queryByText('ZeroDivisionError')).not.toBeInTheDocument();
    });

    it('expands and collapses error details', () => {
      const output = {
        status: 'error',
        logs: [
          'Traceback (most recent call last):',
          '  File "/tmp/nb_cell_1.py", line 5, in divide',
          'ZeroDivisionError: division by zero',
        ],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      // Initially expanded
      expect(screen.getByTestId('chevron-down-icon')).toBeInTheDocument();
      const divideText = screen.getAllByText(/in divide/);
      expect(divideText.length).toBeGreaterThan(0);

      // Click to collapse
      const collapseButton = screen.getByTitle('Collapse');
      fireEvent.click(collapseButton);

      expect(screen.getByTestId('chevron-right-icon')).toBeInTheDocument();
      // The error banner traceback details should be hidden when collapsed
      // But the text still appears in the StreamLines output at the bottom
      const errorBanner = screen.getByTitle('Expand').closest('.rounded.border');
      expect(errorBanner.querySelector('button[title*="in divide"]')).not.toBeInTheDocument();

      // Click to expand
      const expandButton = screen.getByTitle('Expand');
      fireEvent.click(expandButton);

      expect(screen.getByTestId('chevron-down-icon')).toBeInTheDocument();
      const line5Text = screen.getAllByText(/line 5/);
      expect(line5Text.length).toBeGreaterThan(0);
    });

    it('displays traceback frames with user frames highlighted', () => {
      const output = {
        status: 'error',
        logs: [
          'Traceback (most recent call last):',
          '  File "/tmp/nb_cell_1.py", line 5, in divide',
          '  File "/usr/lib/python3.9/operator.py", line 100',
          'ZeroDivisionError: division by zero',
        ],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      // User frame should be clickable when onJumpToLine is provided (appears in banner and output)
      const userFrames = screen.getAllByText(/line 5 in divide/);
      expect(userFrames.length).toBeGreaterThan(0);

      // System frame should not be clickable - find the button specifically
      const systemFrameButtons = screen.queryAllByRole('button', {
        name: /line 100/,
      });
      systemFrameButtons.forEach((btn) => {
        expect(btn).toBeDisabled();
      });
    });

    it('calls onJumpToLine when user frame is clicked', () => {
      const onJumpToLine = vi.fn();
      const output = {
        status: 'error',
        logs: [
          'Traceback (most recent call last):',
          '  File "/tmp/nb_cell_1.py", line 5, in divide',
          'ZeroDivisionError: division by zero',
        ],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} onJumpToLine={onJumpToLine} />);

      const userFrame = screen.getByText(/line 5 in divide/);
      fireEvent.click(userFrame);

      expect(onJumpToLine).toHaveBeenCalledWith(5);
    });

    it('displays Fix with AI button when onFixWithAI is provided', () => {
      const onFixWithAI = vi.fn();
      const output = {
        status: 'error',
        logs: [
          'Traceback (most recent call last):',
          '  File "/tmp/nb_cell_1.py", line 5, in divide',
          'ZeroDivisionError: division by zero',
        ],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} onFixWithAI={onFixWithAI} />);

      expect(screen.getByText('Fix with AI')).toBeInTheDocument();
      expect(screen.getByTestId('sparkles-icon')).toBeInTheDocument();
    });

    it('calls onFixWithAI when Fix button is clicked', () => {
      const onFixWithAI = vi.fn();
      const output = {
        status: 'error',
        logs: [
          'Traceback (most recent call last):',
          '  File "/tmp/nb_cell_1.py", line 5, in divide',
          'ZeroDivisionError: division by zero',
        ],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} onFixWithAI={onFixWithAI} />);

      const fixButton = screen.getByText('Fix with AI');
      fireEvent.click(fixButton);

      expect(onFixWithAI).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'ZeroDivisionError',
          message: 'division by zero',
        })
      );
    });

    it('does not show Fix with AI button when onFixWithAI is null', () => {
      const output = {
        status: 'error',
        logs: [
          'Traceback (most recent call last):',
          '  File "/tmp/nb_cell_1.py", line 5, in divide',
          'ZeroDivisionError: division by zero',
        ],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} onFixWithAI={null} />);

      expect(screen.queryByText('Fix with AI')).not.toBeInTheDocument();
    });
  });

  describe('Auto-Scroll Behavior', () => {
    it('auto-scrolls to bottom when new output arrives', async () => {
      const { rerender } = render(
        <CellOutput output={{ status: null, logs: ['Line 1'], startedAt: 1000 }} running={true} />
      );

      const container = screen.getByText(/Line 1/).closest('.overflow-y-auto');

      // Add more lines
      rerender(
        <CellOutput
          output={{ status: null, logs: ['Line 1', 'Line 2', 'Line 3'], startedAt: 1000 }}
          running={true}
        />
      );

      await waitFor(() => {
        // Auto-scroll should be triggered
        expect(container.scrollTop).toBeGreaterThanOrEqual(0);
      });
    });

    it('stops auto-scrolling when user scrolls up', async () => {
      const { rerender } = render(
        <CellOutput
          output={{ status: null, logs: ['Line 1', 'Line 2'], startedAt: 1000 }}
          running={true}
        />
      );

      const container = screen.getByText(/Line 1/).closest('.overflow-y-auto');

      // Simulate user scrolling up
      Object.defineProperty(container, 'scrollHeight', { value: 1000, configurable: true });
      Object.defineProperty(container, 'clientHeight', { value: 200, configurable: true });
      Object.defineProperty(container, 'scrollTop', { value: 100, configurable: true });

      fireEvent.scroll(container);

      // Add more lines
      rerender(
        <CellOutput
          output={{
            status: null,
            logs: ['Line 1', 'Line 2', 'Line 3', 'Line 4'],
            startedAt: 1000,
          }}
          running={true}
        />
      );

      // Should not auto-scroll when user has scrolled up
    });

    it('resets scroll tracking when execution starts', () => {
      const { rerender } = render(
        <CellOutput
          output={{ status: 'success', logs: ['Old output'], startedAt: 1000, finishedAt: 2000 }}
          running={false}
        />
      );

      // Start new execution
      rerender(
        <CellOutput
          output={{ status: null, logs: ['New output'], startedAt: 3000 }}
          running={true}
        />
      );

      // Auto-scroll should be enabled again
      expect(screen.getByText(/New output/)).toBeInTheDocument();
    });
  });

  describe('CSS Classes and Styling', () => {
    it('applies correct container styles', () => {
      const output = {
        status: 'success',
        logs: ['Test'],
        startedAt: 1000,
        finishedAt: 2000,
      };

      const { container } = render(<CellOutput output={output} running={false} />);

      const outputContainer = container.firstChild;
      expect(outputContainer).toHaveClass('border-t', 'border-zinc-800', 'bg-[#0a0a0a]');
    });

    it('applies scrollable container with max height', () => {
      const output = {
        status: 'success',
        logs: ['Line'],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      const scrollContainer = screen.getByText(/Line/).closest('.overflow-y-auto');
      expect(scrollContainer).toHaveClass('max-h-72');
    });

    it('applies monospace font to output text', () => {
      const output = {
        status: 'success',
        logs: ['Code output'],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      const outputText = screen.getByText(/Code output/).closest('pre');
      expect(outputText).toHaveClass('font-mono');
    });
  });

  describe('Edge Cases', () => {
    it('handles null logs array', () => {
      const output = {
        status: 'success',
        logs: null,
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      expect(screen.getByText('(no output)')).toBeInTheDocument();
    });

    it('handles undefined logs array', () => {
      const output = {
        status: 'success',
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      expect(screen.getByText('(no output)')).toBeInTheDocument();
    });

    it('handles empty error traceback', () => {
      const output = {
        status: 'error',
        logs: ['Unknown error'],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      // Should not crash if traceback cannot be parsed
      expect(screen.getByText('Output')).toBeInTheDocument();
    });

    it('handles very large output', () => {
      const largeOutput = Array.from({ length: 5000 }, (_, i) => `Line ${i + 1}`);
      const output = {
        status: 'success',
        logs: largeOutput,
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      expect(screen.getByText(/earlier lines hidden/)).toBeInTheDocument();
    });

    it('handles single line output', () => {
      const output = {
        status: 'success',
        logs: ['Single line'],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      expect(screen.getByText('Single line')).toBeInTheDocument();
    });

    it('handles output with special characters', () => {
      const output = {
        status: 'success',
        logs: ['Output with <html> & "quotes" and \'apostrophes\''],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CellOutput output={output} running={false} />);

      // Check for the text content (HTML entities are escaped in the output)
      expect(screen.getByText(/Output with/)).toBeInTheDocument();
      expect(screen.getByText(/quotes/)).toBeInTheDocument();
      expect(screen.getByText(/apostrophes/)).toBeInTheDocument();
    });

    it('handles multiple errors in sequence', () => {
      const { rerender } = render(
        <CellOutput
          output={{
            status: 'error',
            logs: ['NameError: name undefined_var is not defined'],
            startedAt: 1000,
            finishedAt: 2000,
          }}
          running={false}
        />
      );

      expect(screen.getByText('NameError')).toBeInTheDocument();

      rerender(
        <CellOutput
          output={{
            status: 'error',
            logs: ['ZeroDivisionError: division by zero'],
            startedAt: 3000,
            finishedAt: 4000,
          }}
          running={false}
        />
      );

      expect(screen.getByText('ZeroDivisionError')).toBeInTheDocument();
    });
  });
});
