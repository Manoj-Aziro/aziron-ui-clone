import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MarkdownCellV2 } from '../MarkdownCellV2';

// Mock child components
const { CellEditorMock, CellToolbarMock } = vi.hoisted(() => ({
  CellEditorMock: vi.fn(({ value, onChange }) => (
    <textarea
      data-testid="cell-editor"
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
    />
  )),
  CellToolbarMock: vi.fn(({ onToggleMarkdownEdit, markdownEditing }) => (
    <div data-testid="cell-toolbar">
      <button onClick={onToggleMarkdownEdit}>
        {markdownEditing ? 'Preview' : 'Edit'}
      </button>
    </div>
  )),
}));

vi.mock('../CellEditor', () => ({ CellEditor: CellEditorMock }));
vi.mock('../CellToolbar', () => ({ CellToolbar: CellToolbarMock }));
vi.mock('react-markdown', () => ({
  default: ({ children }) => <div data-testid="markdown-preview">{children}</div>,
}));
vi.mock('remark-gfm', () => ({ default: vi.fn() }));
vi.mock('rehype-highlight', () => ({ default: vi.fn() }));

describe('MarkdownCellV2', () => {
  const defaultProps = {
    cell: { id: '1', type: 'markdown', source: '# Hello' },
    onChange: vi.fn(),
    onDelete: vi.fn(),
    onMoveUp: vi.fn(),
    onMoveDown: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders in preview mode by default when cell has content', () => {
    render(<MarkdownCellV2 {...defaultProps} />);
    
    expect(screen.getByTestId('markdown-preview')).toBeInTheDocument();
    expect(screen.getByText('# Hello')).toBeInTheDocument();
  });

  it('renders in edit mode when cell is empty', () => {
    const emptyCell = { ...defaultProps.cell, source: '' };
    render(<MarkdownCellV2 {...defaultProps} cell={emptyCell} />);
    
    expect(screen.getByTestId('cell-editor')).toBeInTheDocument();
  });

  it('toggles between edit and preview mode', () => {
    render(<MarkdownCellV2 {...defaultProps} />);
    
    // Switch to edit
    fireEvent.click(screen.getByText('Edit'));
    expect(screen.getByTestId('cell-editor')).toBeInTheDocument();
    
    // Switch back to preview
    fireEvent.click(screen.getByText('Preview'));
    expect(screen.getByTestId('markdown-preview')).toBeInTheDocument();
  });

  it('calls onChange when editing', () => {
    const onChange = vi.fn();
    render(<MarkdownCellV2 {...defaultProps} onChange={onChange} />);
    
    fireEvent.click(screen.getByText('Edit'));
    fireEvent.change(screen.getByTestId('cell-editor'), { 
      target: { value: '## Updated' } 
    });
    
    expect(onChange).toHaveBeenCalledWith({
      ...defaultProps.cell,
      source: '## Updated',
    });
  });

  it('hides toolbar when hideToolbar is true', () => {
    render(<MarkdownCellV2 {...defaultProps} hideToolbar />);
    
    expect(screen.queryByTestId('cell-toolbar')).not.toBeInTheDocument();
  });

  it('shows empty message when no content in preview mode', () => {
    const emptyCell = { ...defaultProps.cell, source: '' };
    render(<MarkdownCellV2 {...defaultProps} cell={emptyCell} readOnly />);
    
    expect(screen.getByText(/Empty cell/)).toBeInTheDocument();
  });

  it('disables editing in readOnly mode', () => {
    render(<MarkdownCellV2 {...defaultProps} readOnly />);
    
    const toolbarProps = CellToolbarMock.mock.calls[0][0];
    expect(toolbarProps.onToggleMarkdownEdit).toBeUndefined();
  });
});
