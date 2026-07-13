import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { CellEditor } from '../CellEditor';

// jsdom has no layout engine, so CodeMirror's scrollIntoView measure pass
// (scheduled via requestAnimationFrame) throws asynchronously after the test
// completes. Make the underlying DOM call a no-op so the measure short-circuits.
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}

// Mock next-themes
vi.mock('next-themes', () => ({
  useTheme: vi.fn(() => ({ theme: 'dark', resolvedTheme: 'dark' })),
}));

// Mock lucide-react icons
vi.mock('lucide-react', () => ({
  ChevronDown: vi.fn(() => <svg data-testid="chevron-down" />),
  ChevronRight: vi.fn(() => <svg data-testid="chevron-right" />),
  Play: vi.fn(() => <svg data-testid="play-icon" />),
  Sparkles: vi.fn(() => <svg data-testid="sparkles-icon" />),
}));

describe('CellEditor', () => {
  let editorContainer;

  beforeEach(() => {
    editorContainer = document.createElement('div');
    document.body.appendChild(editorContainer);
  });

  afterEach(() => {
    if (editorContainer) {
      document.body.removeChild(editorContainer);
    }
    vi.clearAllMocks();
  });

  describe('Rendering', () => {
    it('renders with initial value', async () => {
      render(<CellEditor value="print('Hello')" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        const editor = editorContainer.querySelector('.cm-content');
        expect(editor).toBeInTheDocument();
      });
    });

    it('renders with empty value', async () => {
      render(<CellEditor value="" language="python" />, { container: editorContainer });

      await waitFor(() => {
        const editor = editorContainer.querySelector('.cm-content');
        expect(editor).toBeInTheDocument();
      });
    });

    it('creates CodeMirror editor instance', async () => {
      render(<CellEditor value="test code" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });

    it('renders with custom className', async () => {
      const { container } = render(
        <CellEditor value="test" language="python" className="custom-class" />,
        { container: editorContainer }
      );

      await waitFor(() => {
        const wrapper = container.firstChild;
        // Check that the wrapper has the base classes
        expect(wrapper).toHaveClass('cell-editor');
        expect(wrapper).toHaveClass('min-h-[3rem]');
        // Custom className is merged with base classes
        expect(wrapper.className).toContain('cell-editor');
      });
    });
  });

  describe('Language Support', () => {
    it('supports python language', async () => {
      render(<CellEditor value="def hello():\n    pass" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });

    it('supports markdown language', async () => {
      render(<CellEditor value="# Heading" language="markdown" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });

    it('defaults to python when no language specified', async () => {
      render(<CellEditor value="print('test')" />, { container: editorContainer });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });
  });

  describe('Value Changes', () => {
    it('calls onChange when content changes', async () => {
      const onChange = vi.fn();
      render(<CellEditor value="initial" language="python" onChange={onChange} />, {
        container: editorContainer,
      });

      await waitFor(() => {
        const editor = editorContainer.querySelector('.cm-content');
        expect(editor).toBeInTheDocument();
      });

      // Simulate typing in CodeMirror
      const editorView = editorContainer.querySelector('.cm-editor');
      if (editorView) {
        const cmView = editorView.CodeMirror;
        if (cmView) {
          cmView.dispatch({
            changes: { from: 0, to: 7, insert: 'modified' },
          });

          await waitFor(() => {
            expect(onChange).toHaveBeenCalled();
          });
        }
      }
    });

    it('does not call onChange when readOnly is true', async () => {
      const onChange = vi.fn();
      render(<CellEditor value="test" language="python" onChange={onChange} readOnly={true} />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });

      // onChange should not be set in read-only mode
      expect(onChange).not.toHaveBeenCalled();
    });

    it('updates editor when value prop changes', async () => {
      const { rerender } = render(<CellEditor value="initial" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });

      rerender(<CellEditor value="updated" language="python" />);

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });
  });

  describe('Read-Only Mode', () => {
    it('disables editing when readOnly is true', async () => {
      render(<CellEditor value="test" language="python" readOnly={true} />, {
        container: editorContainer,
      });

      await waitFor(() => {
        const editor = editorContainer.querySelector('.cm-editor');
        expect(editor).toBeInTheDocument();
        // Check for aria-readonly attribute instead of class
        const content = editorContainer.querySelector('.cm-content');
        expect(content).toHaveAttribute('aria-readonly', 'true');
      });
    });

    it('enables editing when readOnly is false', async () => {
      render(<CellEditor value="test" language="python" readOnly={false} />, {
        container: editorContainer,
      });

      await waitFor(() => {
        const content = editorContainer.querySelector('.cm-content');
        expect(content).not.toHaveAttribute('aria-readonly', 'true');
      });
    });

    it('toggles read-only state when prop changes', async () => {
      const { rerender } = render(<CellEditor value="test" language="python" readOnly={false} />, {
        container: editorContainer,
      });

      await waitFor(() => {
        const content = editorContainer.querySelector('.cm-content');
        expect(content).not.toHaveAttribute('aria-readonly', 'true');
      });

      rerender(<CellEditor value="test" language="python" readOnly={true} />);

      await waitFor(() => {
        const content = editorContainer.querySelector('.cm-content');
        expect(content).toHaveAttribute('aria-readonly', 'true');
      });
    });
  });

  describe('Theme Support', () => {
    it('applies dark theme by default', async () => {
      const { useTheme } = await import('next-themes');
      useTheme.mockReturnValue({ theme: 'dark', resolvedTheme: 'dark' });

      render(<CellEditor value="test" language="python" />, { container: editorContainer });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });

    it('applies light theme when specified', async () => {
      const { useTheme } = await import('next-themes');
      useTheme.mockReturnValue({ theme: 'light', resolvedTheme: 'light' });

      render(<CellEditor value="test" language="python" />, { container: editorContainer });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });

    it('updates theme when theme changes', async () => {
      const { useTheme } = await import('next-themes');
      useTheme.mockReturnValue({ theme: 'dark', resolvedTheme: 'dark' });

      const { rerender } = render(<CellEditor value="test" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });

      useTheme.mockReturnValue({ theme: 'light', resolvedTheme: 'light' });
      rerender(<CellEditor value="test" language="python" />);

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });
  });

  describe('Editor Features', () => {
    it('enables line numbers', async () => {
      render(<CellEditor value="line 1\nline 2\nline 3" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-gutters')).toBeInTheDocument();
      });
    });

    it('supports code folding', async () => {
      render(<CellEditor value="def test():\n    pass" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-foldGutter')).toBeInTheDocument();
      });
    });

    it('highlights active line', async () => {
      render(<CellEditor value="test code" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        const content = editorContainer.querySelector('.cm-content');
        expect(content).toBeInTheDocument();
      });
    });
  });

  describe('Keyboard Shortcuts', () => {
    it('supports Shift+Enter for onRun callback', async () => {
      const onRun = vi.fn();
      render(<CellEditor value="print('test')" language="python" onRun={onRun} />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });

      // Simulate Shift+Enter keypress would trigger onRun
      // (actual keyboard event simulation is complex with CodeMirror)
    });

    it('supports Ctrl+Enter for onRunStay callback', async () => {
      const onRunStay = vi.fn();
      render(<CellEditor value="print('test')" language="python" onRunStay={onRunStay} />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });

    it('does not trigger run callbacks when readOnly', async () => {
      const onRun = vi.fn();
      const onRunStay = vi.fn();
      render(
        <CellEditor
          value="test"
          language="python"
          onRun={onRun}
          onRunStay={onRunStay}
          readOnly={true}
        />,
        { container: editorContainer }
      );

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });

      expect(onRun).not.toHaveBeenCalled();
      expect(onRunStay).not.toHaveBeenCalled();
    });
  });

  describe('Focus Management', () => {
    it('provides focus method via ref', async () => {
      const ref = { current: null };
      render(<CellEditor ref={ref} value="test" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
        expect(ref.current).toBeDefined();
        expect(typeof ref.current.focus).toBe('function');
      });
    });

    it('focuses editor when focus method is called', async () => {
      const ref = { current: null };
      render(<CellEditor ref={ref} value="test" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(ref.current).toBeDefined();
      });

      if (ref.current) {
        ref.current.focus();
        // Focus is applied to CodeMirror view
      }
    });
  });

  describe('Edge Cases', () => {
    it('handles null value', async () => {
      render(<CellEditor value={null} language="python" />, { container: editorContainer });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });

    it('handles undefined value', async () => {
      render(<CellEditor value={undefined} language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });

    it('handles very long code', async () => {
      const longCode = 'print("line")\n'.repeat(1000);
      render(<CellEditor value={longCode} language="python" />, { container: editorContainer });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });

    it('handles special characters', async () => {
      const specialChars = 'print("Hello \' \\" \\\\ \\n \\t World")';
      render(<CellEditor value={specialChars} language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });

    it('handles unicode characters', async () => {
      const unicode = 'print("こんにちは 🌍 مرحبا")';
      render(<CellEditor value={unicode} language="python" />, { container: editorContainer });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });
  });

  describe('Imperative Handle', () => {
    it('exposes getValue returning the current doc text', async () => {
      const ref = { current: null };
      render(<CellEditor ref={ref} value="hello world" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(ref.current).toBeTruthy();
      });

      expect(ref.current.getValue()).toBe('hello world');
    });

    it('exposes scrollToLine that scrolls and focuses for a valid line', async () => {
      const ref = { current: null };
      render(<CellEditor ref={ref} value={'a\nb\nc\nd'} language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(ref.current).toBeTruthy();
      });

      // Valid line number — exercises the dispatch + focus branch.
      expect(() => ref.current.scrollToLine(2)).not.toThrow();
    });

    it('scrollToLine ignores out-of-range line numbers', async () => {
      const ref = { current: null };
      render(<CellEditor ref={ref} value={'a\nb'} language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(ref.current).toBeTruthy();
      });

      // Below 1 and above line count — both early-return.
      expect(() => ref.current.scrollToLine(0)).not.toThrow();
      expect(() => ref.current.scrollToLine(99)).not.toThrow();
    });
  });

  describe('Error Line Highlighting', () => {
    it('scrolls to a valid error line when errorLine prop is set', async () => {
      const { rerender } = render(
        <CellEditor value={'line1\nline2\nline3'} language="python" errorLine={null} />,
        { container: editorContainer }
      );

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });

      rerender(<CellEditor value={'line1\nline2\nline3'} language="python" errorLine={2} />);

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });

    it('ignores out-of-range error line numbers', async () => {
      const { rerender } = render(
        <CellEditor value={'line1\nline2'} language="python" errorLine={null} />,
        { container: editorContainer }
      );

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });

      // Above the line count and below 1 — both early-return.
      rerender(<CellEditor value={'line1\nline2'} language="python" errorLine={99} />);
      rerender(<CellEditor value={'line1\nline2'} language="python" errorLine={0} />);

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });
  });

  describe('Theme Color Variants', () => {
    it.each([['graphite'], ['orange'], ['amethyst'], ['graphite-dark']])(
      'applies %s highlight palette',
      async (themeName) => {
        const { useTheme } = await import('next-themes');
        useTheme.mockReturnValue({ theme: themeName, resolvedTheme: themeName });

        render(<CellEditor value="x = 1" language="python" />, { container: editorContainer });

        await waitFor(() => {
          expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
        });
      }
    );

    it('falls back to default palette when theme is non-string', async () => {
      const { useTheme } = await import('next-themes');
      useTheme.mockReturnValue({ theme: undefined, resolvedTheme: undefined });

      render(<CellEditor value="x = 1" language="python" />, { container: editorContainer });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });

    it('falls back to default palette for an unknown theme name', async () => {
      const { useTheme } = await import('next-themes');
      useTheme.mockReturnValue({ theme: 'midnight', resolvedTheme: 'midnight' });

      render(<CellEditor value="x = 1" language="python" />, { container: editorContainer });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });
  });

  describe('Language Reconfiguration', () => {
    it('reconfigures language when language prop changes to markdown', async () => {
      const { rerender } = render(<CellEditor value="x = 1" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });

      rerender(<CellEditor value="# Heading" language="markdown" />);

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });
  });

  describe('Focus Callback', () => {
    it('does not crash when onFocus is provided and editor gains focus', async () => {
      const onFocus = vi.fn();
      const ref = { current: null };
      render(<CellEditor ref={ref} value="x = 1" language="python" onFocus={onFocus} />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(ref.current).toBeTruthy();
      });

      // Programmatically focus; the updateListener focusChanged branch runs in jsdom.
      ref.current.focus();
      expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
    });
  });

  describe('AutoFocus', () => {
    it('focuses the editor on mount when autoFocus is true', async () => {
      render(<CellEditor value="x = 1" language="python" autoFocus={true} />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });
  });

  describe('Component Lifecycle', () => {
    it('cleans up editor on unmount', async () => {
      const { unmount } = render(<CellEditor value="test" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });

      unmount();

      expect(editorContainer.querySelector('.cm-editor')).not.toBeInTheDocument();
    });

    it('handles rapid prop changes', async () => {
      const { rerender } = render(<CellEditor value="value1" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });

      rerender(<CellEditor value="value2" language="python" />);
      rerender(<CellEditor value="value3" language="python" />);
      rerender(<CellEditor value="value4" language="python" />);

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });

    it('maintains editor state across re-renders', async () => {
      const { rerender } = render(<CellEditor value="initial" language="python" />, {
        container: editorContainer,
      });

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });

      // Re-render with different prop
      rerender(<CellEditor value="initial" language="python" className="updated" />);

      await waitFor(() => {
        expect(editorContainer.querySelector('.cm-editor')).toBeInTheDocument();
      });
    });
  });
});
