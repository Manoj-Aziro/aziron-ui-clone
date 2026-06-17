import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CodeCellV2 } from '../CodeCellV2';

// Mock child components - use vi.hoisted to define mocks that can be used in vi.mock()
const { CellEditorMock, CellToolbarMock, CellStatusTapeMock, CellOutputMock } = vi.hoisted(() => ({
  CellEditorMock: vi.fn(({ value, onChange }) => (
    <textarea
      data-testid="cell-editor"
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
    />
  )),
  CellToolbarMock: vi.fn(({ onRun, onDelete, onMoveUp, onMoveDown, onAIOpen }) => (
    <div data-testid="cell-toolbar">
      <button onClick={onRun} data-testid="run-button">
        Run
      </button>
      <button onClick={onDelete} data-testid="delete-button">
        Delete
      </button>
      <button onClick={onMoveUp} data-testid="move-up-button">
        Up
      </button>
      <button onClick={onMoveDown} data-testid="move-down-button">
        Down
      </button>
      <button onClick={onAIOpen} data-testid="ai-button">
        AI
      </button>
    </div>
  )),
  CellStatusTapeMock: vi.fn(({ status }) => <div data-testid="cell-status-tape">{status}</div>),
  CellOutputMock: vi.fn(({ output, running, onJumpToLine, onFixWithAI }) => (
    <div data-testid="cell-output">
      {running ? 'Running' : output?.status || 'No output'}
      <button data-testid="jump-to-line" onClick={() => onJumpToLine?.(5)}>
        Jump
      </button>
      <button
        data-testid="fix-with-ai"
        onClick={() => onFixWithAI?.({ type: 'Error', message: 'boom' })}
        disabled={!onFixWithAI}
      >
        Fix
      </button>
    </div>
  )),
}));

vi.mock('../CellEditor', () => ({
  CellEditor: CellEditorMock,
}));

vi.mock('../CellToolbar', () => ({
  CellToolbar: CellToolbarMock,
}));

vi.mock('../CellStatusTape', () => ({
  CellStatusTape: CellStatusTapeMock,
}));

vi.mock('../CellOutput', () => ({
  CellOutput: CellOutputMock,
}));

describe('CodeCellV2', () => {
  const defaultCell = {
    id: 'cell-123',
    type: 'code',
    source: 'print("Hello")',
  };

  const defaultProps = {
    cell: defaultCell,
    onChange: vi.fn(),
    onDelete: vi.fn(),
    onMoveUp: vi.fn(),
    onMoveDown: vi.fn(),
    onRun: vi.fn(),
    onAIOpen: vi.fn(),
    isFirst: false,
    isLast: false,
    running: false,
    output: null,
    onFixWithAI: vi.fn(),
    readOnly: false,
    hideToolbar: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Rendering', () => {
    it('renders all child components', () => {
      render(<CodeCellV2 {...defaultProps} />);

      expect(screen.getByTestId('cell-toolbar')).toBeInTheDocument();
      expect(screen.getByTestId('cell-editor')).toBeInTheDocument();
      expect(screen.getByTestId('cell-status-tape')).toBeInTheDocument();
      expect(screen.getByTestId('cell-output')).toBeInTheDocument();
    });

    it('renders with initial cell source', () => {
      render(<CodeCellV2 {...defaultProps} />);

      const editor = screen.getByTestId('cell-editor');
      expect(editor).toHaveValue('print("Hello")');
    });

    it('hides toolbar when hideToolbar is true', () => {
      render(<CodeCellV2 {...defaultProps} hideToolbar={true} />);

      expect(screen.queryByTestId('cell-toolbar')).not.toBeInTheDocument();
      expect(screen.getByTestId('cell-editor')).toBeInTheDocument();
    });

    it('renders with default props', () => {
      render(<CodeCellV2 cell={defaultCell} />);

      expect(screen.getByTestId('cell-editor')).toBeInTheDocument();
    });
  });

  describe('Cell Source Changes', () => {
    it('calls onChange when source is modified', () => {
      const onChange = vi.fn();
      render(<CodeCellV2 {...defaultProps} onChange={onChange} />);

      const editor = screen.getByTestId('cell-editor');
      fireEvent.change(editor, { target: { value: 'print("World")' } });

      expect(onChange).toHaveBeenCalledWith({
        ...defaultCell,
        source: 'print("World")',
      });
    });

    it('does not call onChange when readOnly is true', () => {
      const onChange = vi.fn();

      render(<CodeCellV2 {...defaultProps} onChange={onChange} readOnly={true} />);

      const lastCall = CellEditorMock.mock.calls[CellEditorMock.mock.calls.length - 1];
      expect(lastCall[0].onChange).toBeUndefined();
    });

    it('updates cell source correctly', () => {
      const onChange = vi.fn();
      const { rerender } = render(<CodeCellV2 {...defaultProps} onChange={onChange} />);

      const editor = screen.getByTestId('cell-editor');
      fireEvent.change(editor, { target: { value: 'x = 1' } });

      expect(onChange).toHaveBeenCalledWith({
        id: 'cell-123',
        type: 'code',
        source: 'x = 1',
      });

      // Rerender with updated cell
      rerender(
        <CodeCellV2
          {...defaultProps}
          cell={{ ...defaultCell, source: 'x = 1' }}
          onChange={onChange}
        />
      );

      expect(screen.getByTestId('cell-editor')).toHaveValue('x = 1');
    });
  });

  describe('Toolbar Interactions', () => {
    it('calls onRun when run button is clicked', () => {
      const onRun = vi.fn();
      render(<CodeCellV2 {...defaultProps} onRun={onRun} />);

      const runButton = screen.getByTestId('run-button');
      fireEvent.click(runButton);

      expect(onRun).toHaveBeenCalledTimes(1);
    });

    it('calls onDelete when delete button is clicked', () => {
      const onDelete = vi.fn();
      render(<CodeCellV2 {...defaultProps} onDelete={onDelete} />);

      const deleteButton = screen.getByTestId('delete-button');
      fireEvent.click(deleteButton);

      expect(onDelete).toHaveBeenCalledTimes(1);
    });

    it('calls onMoveUp when move up button is clicked', () => {
      const onMoveUp = vi.fn();
      render(<CodeCellV2 {...defaultProps} onMoveUp={onMoveUp} />);

      const moveUpButton = screen.getByTestId('move-up-button');
      fireEvent.click(moveUpButton);

      expect(onMoveUp).toHaveBeenCalledTimes(1);
    });

    it('calls onMoveDown when move down button is clicked', () => {
      const onMoveDown = vi.fn();
      render(<CodeCellV2 {...defaultProps} onMoveDown={onMoveDown} />);

      const moveDownButton = screen.getByTestId('move-down-button');
      fireEvent.click(moveDownButton);

      expect(onMoveDown).toHaveBeenCalledTimes(1);
    });

    it('calls onAIOpen when AI button is clicked', () => {
      const onAIOpen = vi.fn();
      render(<CodeCellV2 {...defaultProps} onAIOpen={onAIOpen} />);

      const aiButton = screen.getByTestId('ai-button');
      fireEvent.click(aiButton);

      expect(onAIOpen).toHaveBeenCalledTimes(1);
    });
  });

  describe('Running State', () => {
    it('shows running state in status tape', () => {
      const output = {
        status: 'running',
        logs: [],
        startedAt: 1000,
        finishedAt: null,
      };

      render(<CodeCellV2 {...defaultProps} running={true} output={output} />);

      expect(screen.getByText('running')).toBeInTheDocument();
    });

    it('shows running in output when running is true', () => {
      render(<CodeCellV2 {...defaultProps} running={true} />);

      expect(screen.getByText('Running')).toBeInTheDocument();
    });

    it('shows completed state after running', () => {
      const output = {
        status: 'success',
        logs: ['Done'],
        startedAt: 1000,
        finishedAt: 2000,
      };

      render(<CodeCellV2 {...defaultProps} running={false} output={output} />);

      const successElements = screen.getAllByText('success');
      expect(successElements.length).toBeGreaterThan(0);
    });
  });

  describe('Output Display', () => {
    it('passes output to CellOutput component', () => {
      const output = {
        status: 'success',
        logs: ['Hello World'],
        startedAt: 1000,
        finishedAt: 2000,
        execCount: 1,
      };

      render(<CodeCellV2 {...defaultProps} output={output} />);

      const successElements = screen.getAllByText('success');
      expect(successElements.length).toBeGreaterThan(0);
    });

    it('shows no output when output is null', () => {
      render(<CodeCellV2 {...defaultProps} output={null} />);

      expect(screen.getByText('No output')).toBeInTheDocument();
    });

    it('passes onFixWithAI to CellOutput when not readOnly', () => {
      const onFixWithAI = vi.fn();

      render(<CodeCellV2 {...defaultProps} onFixWithAI={onFixWithAI} readOnly={false} />);

      const lastCall = CellOutputMock.mock.calls[CellOutputMock.mock.calls.length - 1];
      expect(lastCall[0].onFixWithAI).toBeDefined();
    });

    it('does not pass onFixWithAI to CellOutput when readOnly', () => {
      const onFixWithAI = vi.fn();

      render(<CodeCellV2 {...defaultProps} onFixWithAI={onFixWithAI} readOnly={true} />);

      const lastCall = CellOutputMock.mock.calls[CellOutputMock.mock.calls.length - 1];
      expect(lastCall[0].onFixWithAI).toBeNull();
    });

    it('passes null onFixWithAI to CellOutput when callback omitted', () => {
      render(<CodeCellV2 {...defaultProps} onFixWithAI={undefined} readOnly={false} />);

      const lastCall = CellOutputMock.mock.calls[CellOutputMock.mock.calls.length - 1];
      expect(lastCall[0].onFixWithAI).toBeNull();
    });

    it('invokes onFixWithAI with cell and traceback when fix clicked', () => {
      const onFixWithAI = vi.fn();
      render(<CodeCellV2 {...defaultProps} onFixWithAI={onFixWithAI} readOnly={false} />);

      fireEvent.click(screen.getByTestId('fix-with-ai'));

      expect(onFixWithAI).toHaveBeenCalledWith(defaultCell, {
        type: 'Error',
        message: 'boom',
      });
    });
  });

  describe('Jump To Line', () => {
    it('sets error line and forwards to editor when onJumpToLine fires', () => {
      render(<CodeCellV2 {...defaultProps} />);

      // Click the jump button exposed by the CellOutput mock; this triggers
      // handleJumpToLine -> setErrorLine + editorRef.current?.scrollToLine.
      fireEvent.click(screen.getByTestId('jump-to-line'));

      // errorLine state propagates to the editor on the next render.
      const lastCall = CellEditorMock.mock.calls[CellEditorMock.mock.calls.length - 1];
      expect(lastCall[0].errorLine).toBe(5);
    });
  });

  describe('Read-Only Mode', () => {
    it('passes readOnly to CellEditor', () => {
      render(<CodeCellV2 {...defaultProps} readOnly={true} />);

      const lastCall = CellEditorMock.mock.calls[CellEditorMock.mock.calls.length - 1];
      expect(lastCall[0].readOnly).toBe(true);
    });

    it('does not pass onChange when readOnly', () => {
      render(<CodeCellV2 {...defaultProps} readOnly={true} />);

      const lastCall = CellEditorMock.mock.calls[CellEditorMock.mock.calls.length - 1];
      expect(lastCall[0].onChange).toBeUndefined();
    });

    it('does not pass onRun when readOnly', () => {
      render(<CodeCellV2 {...defaultProps} readOnly={true} />);

      const lastCall = CellEditorMock.mock.calls[CellEditorMock.mock.calls.length - 1];
      expect(lastCall[0].onRun).toBeUndefined();
      expect(lastCall[0].onRunStay).toBeUndefined();
    });
  });

  describe('Position Props', () => {
    it('passes isFirst prop to toolbar', () => {
      render(<CodeCellV2 {...defaultProps} isFirst={true} />);

      const lastCall = CellToolbarMock.mock.calls[CellToolbarMock.mock.calls.length - 1];
      expect(lastCall[0].isFirst).toBe(true);
    });

    it('passes isLast prop to toolbar', () => {
      render(<CodeCellV2 {...defaultProps} isLast={true} />);

      const lastCall = CellToolbarMock.mock.calls[CellToolbarMock.mock.calls.length - 1];
      expect(lastCall[0].isLast).toBe(true);
    });
  });

  describe('CSS Classes and Styling', () => {
    it('applies correct container classes', () => {
      const { container } = render(<CodeCellV2 {...defaultProps} />);

      const cellContainer = container.firstChild;
      expect(cellContainer).toHaveClass(
        'group',
        'rounded-lg',
        'border',
        'border-zinc-700',
        'overflow-hidden'
      );
    });

    it('applies hover and focus-within border colors', () => {
      const { container } = render(<CodeCellV2 {...defaultProps} />);

      const cellContainer = container.firstChild;
      expect(cellContainer).toHaveClass(
        'hover:border-blue-500/50',
        'focus-within:border-blue-500/70'
      );
    });

    it('applies flex layout classes', () => {
      const { container } = render(<CodeCellV2 {...defaultProps} />);

      const flexContainer = container.querySelector('.flex');
      expect(flexContainer).toBeInTheDocument();
    });
  });

  describe('Edge Cases', () => {
    it('handles empty cell source', () => {
      const emptyCell = { ...defaultCell, source: '' };
      render(<CodeCellV2 {...defaultProps} cell={emptyCell} />);

      const editor = screen.getByTestId('cell-editor');
      expect(editor).toHaveValue('');
    });

    it('handles very long cell source', () => {
      const longSource = 'x = 1\n'.repeat(1000);
      const longCell = { ...defaultCell, source: longSource };
      render(<CodeCellV2 {...defaultProps} cell={longCell} />);

      const editor = screen.getByTestId('cell-editor');
      expect(editor).toHaveValue(longSource);
    });

    it('handles missing optional props', () => {
      render(
        <CodeCellV2
          cell={defaultCell}
          onChange={vi.fn()}
          onDelete={vi.fn()}
          onMoveUp={vi.fn()}
          onMoveDown={vi.fn()}
        />
      );

      expect(screen.getByTestId('cell-editor')).toBeInTheDocument();
    });

    it('handles null output gracefully', () => {
      render(<CodeCellV2 {...defaultProps} output={null} />);

      expect(screen.getByText('No output')).toBeInTheDocument();
    });
  });
});
