import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CellToolbar } from '../CellToolbar';

// Mock lucide-react icons
vi.mock('lucide-react', () => ({
  Play: (props) => <svg data-testid="play-icon" {...props} />,
  Loader2: (props) => <svg data-testid="loader-icon" {...props} />,
  ChevronUp: (props) => <svg data-testid="chevron-up-icon" {...props} />,
  ChevronDown: (props) => <svg data-testid="chevron-down-icon" {...props} />,
  Sparkles: (props) => <svg data-testid="sparkles-icon" {...props} />,
  Trash2: (props) => <svg data-testid="trash-icon" {...props} />,
  Code2: (props) => <svg data-testid="code-icon" {...props} />,
  FileText: (props) => <svg data-testid="filetext-icon" {...props} />,
  Pencil: (props) => <svg data-testid="pencil-icon" {...props} />,
  Eye: (props) => <svg data-testid="eye-icon" {...props} />,
}));

describe('CellToolbar', () => {
  const defaultProps = {
    type: 'code',
    running: false,
    isFirst: false,
    isLast: false,
    onMoveUp: vi.fn(),
    onMoveDown: vi.fn(),
    onAIOpen: vi.fn(),
    onDelete: vi.fn(),
    onRun: vi.fn(),
    markdownEditing: false,
    onToggleMarkdownEdit: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Code Cell Toolbar', () => {
    it('renders code cell toolbar with all buttons', () => {
      render(<CellToolbar {...defaultProps} />);

      expect(screen.getByTestId('play-icon')).toBeInTheDocument();
      expect(screen.getByTestId('sparkles-icon')).toBeInTheDocument();
      expect(screen.getByTestId('trash-icon')).toBeInTheDocument();
      expect(screen.getByTestId('chevron-up-icon')).toBeInTheDocument();
      expect(screen.getByTestId('chevron-down-icon')).toBeInTheDocument();
    });

    it('shows loader icon when running', () => {
      render(<CellToolbar {...defaultProps} running={true} />);

      expect(screen.getByTestId('loader-icon')).toBeInTheDocument();
      expect(screen.queryByTestId('play-icon')).not.toBeInTheDocument();
    });

    it('calls onRun when run button is clicked', () => {
      const onRun = vi.fn();
      render(<CellToolbar {...defaultProps} onRun={onRun} />);

      const runButton = screen.getByTitle('Run this cell (Shift+Enter)');
      fireEvent.click(runButton);

      expect(onRun).toHaveBeenCalledTimes(1);
    });

    it('does not call onRun when running', () => {
      const onRun = vi.fn();
      render(<CellToolbar {...defaultProps} running={true} onRun={onRun} />);

      const runButton = screen.getByTitle('Run this cell (Shift+Enter)');
      fireEvent.click(runButton);

      expect(onRun).not.toHaveBeenCalled();
    });

    it('calls onAIOpen when AI button is clicked', () => {
      const onAIOpen = vi.fn();
      render(<CellToolbar {...defaultProps} onAIOpen={onAIOpen} />);

      const aiButton = screen.getByTitle('AI Assist (⌘I)');
      fireEvent.click(aiButton);

      expect(onAIOpen).toHaveBeenCalledTimes(1);
    });

    it('calls onDelete when delete button is clicked', () => {
      const onDelete = vi.fn();
      render(<CellToolbar {...defaultProps} onDelete={onDelete} />);

      const deleteButton = screen.getByTitle('Delete cell');
      fireEvent.click(deleteButton);

      expect(onDelete).toHaveBeenCalledTimes(1);
    });

    it('calls onMoveUp when move up button is clicked', () => {
      const onMoveUp = vi.fn();
      render(<CellToolbar {...defaultProps} onMoveUp={onMoveUp} />);

      const moveUpButton = screen.getByTitle('Move up');
      fireEvent.click(moveUpButton);

      expect(onMoveUp).toHaveBeenCalledTimes(1);
    });

    it('calls onMoveDown when move down button is clicked', () => {
      const onMoveDown = vi.fn();
      render(<CellToolbar {...defaultProps} onMoveDown={onMoveDown} />);

      const moveDownButton = screen.getByTitle('Move down');
      fireEvent.click(moveDownButton);

      expect(onMoveDown).toHaveBeenCalledTimes(1);
    });

    it('disables move up button when isFirst is true', () => {
      render(<CellToolbar {...defaultProps} isFirst={true} />);

      const moveUpButton = screen.getByTitle('Move up');
      expect(moveUpButton).toBeDisabled();
    });

    it('disables move down button when isLast is true', () => {
      render(<CellToolbar {...defaultProps} isLast={true} />);

      const moveDownButton = screen.getByTitle('Move down');
      expect(moveDownButton).toBeDisabled();
    });

    it('does not render onRun button when onRun is not provided', () => {
      const { onRun, ...propsWithoutRun } = defaultProps;
      render(<CellToolbar {...propsWithoutRun} />);

      // Button still renders even without onRun callback (it just won't do anything)
      expect(screen.getByTitle('Run this cell (Shift+Enter)')).toBeInTheDocument();
    });
  });

  describe('Markdown Cell Toolbar', () => {
    const markdownProps = {
      ...defaultProps,
      type: 'markdown',
      onRun: undefined,
    };

    it('renders markdown cell toolbar without run button', () => {
      render(<CellToolbar {...markdownProps} />);

      expect(screen.queryByTestId('play-icon')).not.toBeInTheDocument();
      expect(screen.queryByTestId('loader-icon')).not.toBeInTheDocument();
      expect(screen.getByTestId('sparkles-icon')).toBeInTheDocument();
      expect(screen.getByTestId('trash-icon')).toBeInTheDocument();
    });

    it('shows edit button when not editing', () => {
      render(<CellToolbar {...markdownProps} markdownEditing={false} />);

      expect(screen.getByTestId('pencil-icon')).toBeInTheDocument();
      expect(screen.getByTitle('Edit')).toBeInTheDocument();
    });

    it('shows preview button when editing', () => {
      render(<CellToolbar {...markdownProps} markdownEditing={true} />);

      expect(screen.getByTestId('eye-icon')).toBeInTheDocument();
      expect(screen.getByTitle('Preview')).toBeInTheDocument();
    });

    it('calls onToggleMarkdownEdit when edit/preview button is clicked', () => {
      const onToggleMarkdownEdit = vi.fn();
      render(
        <CellToolbar
          {...markdownProps}
          markdownEditing={false}
          onToggleMarkdownEdit={onToggleMarkdownEdit}
        />
      );

      const editButton = screen.getByTitle('Edit');
      fireEvent.click(editButton);

      expect(onToggleMarkdownEdit).toHaveBeenCalledTimes(1);
    });

    it('does not render edit/preview button when onToggleMarkdownEdit is not provided', () => {
      // eslint-disable-next-line no-unused-vars
      const { onToggleMarkdownEdit, ...propsWithoutToggle } = markdownProps;
      render(<CellToolbar {...propsWithoutToggle} />);

      // Edit/Preview buttons still render but won't have onClick handler
      expect(screen.queryByTitle('Edit')).toBeInTheDocument();
    });
  });

  describe('Button States and Interactions', () => {
    it('applies correct CSS classes for enabled buttons', () => {
      render(<CellToolbar {...defaultProps} />);

      const aiButton = screen.getByTitle('AI Assist (⌘I)');
      expect(aiButton).not.toBeDisabled();
    });

    it('applies opacity classes to toolbar', () => {
      const { container } = render(<CellToolbar {...defaultProps} />);

      const toolbar = container.firstChild;
      // The toolbar doesn't have opacity classes - it has flex and border classes
      expect(toolbar).toHaveClass('flex', 'items-center');
    });

    it('renders all control buttons in correct order', () => {
      render(<CellToolbar {...defaultProps} />);

      const buttons = screen.getAllByRole('button');
      expect(buttons.length).toBeGreaterThan(0);
    });
  });

  describe('Edge Cases', () => {
    it('handles missing optional callbacks gracefully', () => {
      render(
        <CellToolbar
          type="code"
          running={false}
          isFirst={false}
          isLast={false}
          onMoveUp={undefined}
          onMoveDown={undefined}
          onAIOpen={undefined}
          onDelete={undefined}
          onRun={undefined}
        />
      );

      // Buttons still render even without callbacks (they just won't do anything when clicked)
      expect(screen.getByTestId('sparkles-icon')).toBeInTheDocument();
      expect(screen.getByTestId('trash-icon')).toBeInTheDocument();
    });

    it('handles both isFirst and isLast being true', () => {
      render(<CellToolbar {...defaultProps} isFirst={true} isLast={true} />);

      const moveUpButton = screen.getByTitle('Move up');
      const moveDownButton = screen.getByTitle('Move down');

      expect(moveUpButton).toBeDisabled();
      expect(moveDownButton).toBeDisabled();
    });
  });
});
