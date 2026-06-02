import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { NotebookEditor } from '../NotebookEditor';

// Mock all external services
vi.mock('@/services/apiService', () => ({
  updateNotebookContent: vi.fn().mockResolvedValue({}),
  getNotebookAIModels: vi.fn().mockResolvedValue({ data: { data: {} } }),
  getNotebookContent: vi.fn().mockResolvedValue({ data: { content: '' } }),
  kernelExecuteCell: vi.fn(() => () => {}),
  kernelShutdown: vi.fn().mockResolvedValue({}),
  createNotebookRun: vi.fn().mockResolvedValue({ data: { id: 'run-1' } }),
  finalizeNotebookRun: vi.fn().mockResolvedValue({}),
  listNotebookRunsFiltered: vi.fn().mockResolvedValue({ data: { runs: [] } }),
  listNotebooks: vi.fn().mockResolvedValue({ data: { notebooks: [] } }),
  getNotebookRunDetail: vi.fn().mockResolvedValue({ data: {} }),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('lucide-react', () => ({
  Play: (p) => <svg data-testid="play-icon" {...p} />,
  StopCircle: (p) => <svg data-testid="stop-icon" {...p} />,
  Plus: (p) => <svg data-testid="plus-icon" {...p} />,
  Save: (p) => <svg data-testid="save-icon" {...p} />,
  FileText: (p) => <svg data-testid="filetext-icon" {...p} />,
  Code2: (p) => <svg data-testid="code2-icon" {...p} />,
  Loader2: (p) => <svg data-testid="loader-icon" {...p} />,
  X: (p) => <svg data-testid="x-icon" {...p} />,
  RotateCcw: (p) => <svg data-testid="reset-icon" {...p} />,
  Pencil: (p) => <svg data-testid="pencil-icon" {...p} />,
  Sparkles: (p) => <svg data-testid="sparkles-icon" {...p} />,
  History: (p) => <svg data-testid="history-icon" {...p} />,
  RefreshCw: (p) => <svg data-testid="refresh-icon" {...p} />,
  ChevronRight: (p) => <svg data-testid="chevron-icon" {...p} />,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, ...props }) => (
    <button onClick={onClick} disabled={disabled} {...props}>{children}</button>
  ),
}));

vi.mock('@/components/notebooks/CellAIPrompt', () => ({
  default: () => <div data-testid="cell-ai-prompt" />,
}));

vi.mock('@/components/notebooks/RunList', () => ({
  RunList: () => <div data-testid="run-list" />,
}));

vi.mock('@/components/notebooks/ExecutionLogPanel', () => ({
  ExecutionLogPanel: () => <div data-testid="execution-log-panel" />,
}));

vi.mock('@/components/notebooks/NotebookPanelRenderer', () => ({
  NotebookPanelRenderer: () => <div data-testid="notebook-panel-renderer" />,
}));

vi.mock('@/components/notebooks/cell/CodeCellV2', () => ({
  CodeCellV2: ({ cell }) => <div data-testid={`code-cell-${cell.id}`}>{cell.source}</div>,
}));

vi.mock('@/components/notebooks/cell/MarkdownCellV2', () => ({
  MarkdownCellV2: ({ cell }) => <div data-testid={`md-cell-${cell.id}`}>{cell.source}</div>,
}));

vi.mock('@/components/notebooks/RunProgressBar', () => ({
  RunProgressBar: () => <div data-testid="run-progress-bar" />,
}));

vi.mock('@/hooks/useNotebookHotkeys', () => ({
  useNotebookHotkeys: vi.fn(),
}));

import { toast } from 'sonner';
import { updateNotebookContent, getNotebookContent } from '@/services/apiService';

const defaultProps = {
  token: 'test-token',
  initialNotebook: null,
  historyContainerRef: { current: null },
  onHistoryOpenChange: vi.fn(),
};

describe('NotebookEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renders with default notebook name', () => {
    render(<NotebookEditor {...defaultProps} />);
    expect(screen.getByText(/my_notebook/)).toBeInTheDocument();
  });

  it('renders toolbar buttons for adding code and markdown cells', () => {
    render(<NotebookEditor {...defaultProps} />);
    expect(screen.getByText('Code')).toBeInTheDocument();
    expect(screen.getByText('Markdown')).toBeInTheDocument();
  });

  it('renders default cells on first load', () => {
    render(<NotebookEditor {...defaultProps} />);
    // Default has a markdown and a code cell
    expect(screen.getByText(/Hello from Aziron Notebooks/)).toBeInTheDocument();
  });

  it('allows renaming the notebook', () => {
    render(<NotebookEditor {...defaultProps} />);
    // Click notebook name to start editing
    const nameBtn = screen.getByTitle('Click to rename');
    fireEvent.click(nameBtn);
    // Should show an input
    const input = screen.getByDisplayValue('my_notebook');
    fireEvent.change(input, { target: { value: 'new_name' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText(/new_name/)).toBeInTheDocument();
  });

  it('saves notebook name to localStorage', () => {
    render(<NotebookEditor {...defaultProps} />);
    expect(localStorage.getItem('aziron_notebook_name_v2')).toBe('my_notebook');
  });

  it('saves cells to localStorage', () => {
    render(<NotebookEditor {...defaultProps} />);
    const stored = localStorage.getItem('aziron_notebook_cells_v2');
    expect(stored).not.toBeNull();
    const parsed = JSON.parse(stored);
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed.length).toBe(2); // default markdown + code
  });

  it('calls updateNotebookContent on save', async () => {
    updateNotebookContent.mockResolvedValue({});
    render(<NotebookEditor {...defaultProps} />);
    const saveBtn = screen.getByText('Save');
    await act(async () => {
      fireEvent.click(saveBtn);
    });
    await waitFor(() => {
      expect(updateNotebookContent).toHaveBeenCalled();
    });
  });

  it('shows success toast after save', async () => {
    updateNotebookContent.mockResolvedValue({});
    render(<NotebookEditor {...defaultProps} />);
    const saveBtn = screen.getByText('Save');
    await act(async () => {
      fireEvent.click(saveBtn);
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Saved as'));
    });
  });

  it('shows error toast when save fails', async () => {
    updateNotebookContent.mockRejectedValue(new Error('fail'));
    render(<NotebookEditor {...defaultProps} />);
    const saveBtn = screen.getByText('Save');
    await act(async () => {
      fireEvent.click(saveBtn);
    });
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Save to server failed');
    });
  });

  it('loads notebook content when initialNotebook is provided', async () => {
    getNotebookContent.mockResolvedValue({
      data: { content: 'print("loaded")' },
    });
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: '12345678-1234-1234-1234-123456789abc', name: 'test_nb', created_at: '2026-01-01' }}
      />
    );
    await waitFor(() => {
      expect(getNotebookContent).toHaveBeenCalledWith('test_nb');
    });
  });

  it('loads ipynb content and shows .ipynb extension', async () => {
    const ipynb = JSON.stringify({
      cells: [
        { cell_type: 'code', source: 'x = 1', metadata: {} },
        { cell_type: 'markdown', source: '# Hello', metadata: {} },
      ],
      metadata: {},
      nbformat: 4,
      nbformat_minor: 5,
    });
    getNotebookContent.mockResolvedValue({ data: { content: ipynb } });
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: '12345678-1234-1234-1234-123456789abc', name: 'demo', created_at: '2026-01-01' }}
      />
    );
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('.ipynb'));
    });
  });

  it('resets notebook when initialNotebook becomes null', () => {
    const { rerender } = render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: '12345678-1234-1234-1234-123456789abc', name: 'x', created_at: '2026-01-01' }}
      />
    );
    rerender(<NotebookEditor {...defaultProps} initialNotebook={null} />);
    // Should reset to default name
    expect(screen.getByText(/my_notebook/)).toBeInTheDocument();
  });

  it('renders .py extension by default', () => {
    render(<NotebookEditor {...defaultProps} />);
    expect(screen.getByText(/\.py/)).toBeInTheDocument();
  });
});
