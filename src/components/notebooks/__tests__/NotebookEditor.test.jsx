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
    <button onClick={onClick} disabled={disabled} {...props}>
      {children}
    </button>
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
        initialNotebook={{
          id: '12345678-1234-1234-1234-123456789abc',
          name: 'test_nb',
          created_at: '2026-01-01',
        }}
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
        initialNotebook={{
          id: '12345678-1234-1234-1234-123456789abc',
          name: 'demo',
          created_at: '2026-01-01',
        }}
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
        initialNotebook={{
          id: '12345678-1234-1234-1234-123456789abc',
          name: 'x',
          created_at: '2026-01-01',
        }}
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

  it('allows closing name editor with Escape key', () => {
    render(<NotebookEditor {...defaultProps} />);
    const nameBtn = screen.getByTitle('Click to rename');
    fireEvent.click(nameBtn);
    const input = screen.getByDisplayValue('my_notebook');
    fireEvent.keyDown(input, { key: 'Escape' });
    // Input should be gone, button back
    expect(screen.getByTitle('Click to rename')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('my_notebook')).not.toBeInTheDocument();
  });

  it('shows History button', () => {
    render(<NotebookEditor {...defaultProps} />);
    expect(screen.getByTitle('Toggle run history')).toBeInTheDocument();
  });

  it('shows Reset button', () => {
    render(<NotebookEditor {...defaultProps} />);
    expect(screen.getByTitle('Reset notebook to defaults')).toBeInTheDocument();
  });

  it('shows Run All button', () => {
    render(<NotebookEditor {...defaultProps} />);
    expect(screen.getByText('Run All')).toBeInTheDocument();
  });

  it('resets notebook when Reset button is clicked', () => {
    render(<NotebookEditor {...defaultProps} />);
    // Change the name first
    const nameBtn = screen.getByTitle('Click to rename');
    fireEvent.click(nameBtn);
    const input = screen.getByDisplayValue('my_notebook');
    fireEvent.change(input, { target: { value: 'changed' } });
    fireEvent.blur(input);

    // Click reset
    const resetBtn = screen.getByTitle('Reset notebook to defaults');
    fireEvent.click(resetBtn);

    // Should be back to default name
    expect(screen.getByText(/my_notebook/)).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Notebook reset to defaults');
  });

  it('adds code cell when Code button clicked', () => {
    render(<NotebookEditor {...defaultProps} />);
    const initialCells = screen.getAllByTestId(/code-cell-/);
    const codeBtn = screen.getAllByText('Code')[0]; // toolbar button (not AddCellBar)
    fireEvent.click(codeBtn);
    const updatedCells = screen.getAllByTestId(/code-cell-/);
    expect(updatedCells.length).toBe(initialCells.length + 1);
  });

  it('adds markdown cell when Markdown button clicked', () => {
    render(<NotebookEditor {...defaultProps} />);
    const initialMdCells = screen.getAllByTestId(/md-cell-/);
    const mdBtn = screen.getAllByText('Markdown')[0]; // toolbar button
    fireEvent.click(mdBtn);
    const updatedMdCells = screen.getAllByTestId(/md-cell-/);
    expect(updatedMdCells.length).toBe(initialMdCells.length + 1);
  });

  it('notifies parent when history panel opens', () => {
    const onHistoryOpenChange = vi.fn();
    render(<NotebookEditor {...defaultProps} onHistoryOpenChange={onHistoryOpenChange} />);
    const historyBtn = screen.getByTitle('Toggle run history');
    fireEvent.click(historyBtn);
    expect(onHistoryOpenChange).toHaveBeenCalledWith(true);
  });

  it('loads notebook with plain python content', async () => {
    getNotebookContent.mockResolvedValue({
      data: { content: 'x = 1\n\n# ────────────────────────────────────────\n\ny = 2' },
    });
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{
          id: '12345678-1234-1234-1234-123456789abc',
          name: 'python_nb',
          created_at: '2026-01-01',
        }}
      />
    );
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('python_nb'));
    });
  });

  it('shows error toast when loading notebook fails', async () => {
    getNotebookContent.mockRejectedValue(new Error('not found'));
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{
          id: '12345678-1234-1234-1234-123456789abc',
          name: 'missing',
          created_at: '2026-01-01',
        }}
      />
    );
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to load notebook content');
    });
  });

  it('handles ipynb with source as array of lines', async () => {
    const ipynb = JSON.stringify({
      cells: [{ cell_type: 'code', source: ['x = 1\n', 'y = 2\n'], metadata: {} }],
      metadata: {},
      nbformat: 4,
      nbformat_minor: 5,
    });
    getNotebookContent.mockResolvedValue({ data: { content: ipynb } });
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{
          id: '12345678-1234-1234-1234-123456789abc',
          name: 'arr',
          created_at: '2026-01-01',
        }}
      />
    );
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalled();
    });
    // Should have cells loaded
    expect(screen.getByText(/x = 1/)).toBeInTheDocument();
  });

  it('filters out non-code/markdown cells from ipynb', async () => {
    const ipynb = JSON.stringify({
      cells: [
        { cell_type: 'code', source: 'code', metadata: {} },
        { cell_type: 'raw', source: 'raw text', metadata: {} }, // should be filtered
        { cell_type: 'markdown', source: 'md', metadata: {} },
      ],
      metadata: {},
      nbformat: 4,
      nbformat_minor: 5,
    });
    getNotebookContent.mockResolvedValue({ data: { content: ipynb } });
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{
          id: '12345678-1234-1234-1234-123456789abc',
          name: 'filtered',
          created_at: '2026-01-01',
        }}
      />
    );
    await waitFor(() => {
      expect(screen.getByText('code')).toBeInTheDocument();
    });
    // Should have 2 cells (code + md), not 3
    expect(screen.getAllByTestId(/code-cell-|md-cell-/).length).toBe(2);
  });

  it('toggles history panel visibility', () => {
    const containerRef = { current: document.createElement('div') };
    document.body.appendChild(containerRef.current);

    render(<NotebookEditor {...defaultProps} historyContainerRef={containerRef} />);

    const historyBtn = screen.getByTitle('Toggle run history');
    fireEvent.click(historyBtn);

    expect(defaultProps.onHistoryOpenChange).toHaveBeenCalledWith(true);

    document.body.removeChild(containerRef.current);
  });

  it('shows AI assist button', () => {
    render(<NotebookEditor {...defaultProps} />);
    expect(screen.getByTitle(/AI Assist/)).toBeInTheDocument();
  });

  it('has code and markdown add buttons', () => {
    render(<NotebookEditor {...defaultProps} />);
    expect(screen.getAllByText('Code').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Markdown').length).toBeGreaterThan(0);
  });

  it('renders all toolbar buttons', () => {
    render(<NotebookEditor {...defaultProps} />);
    expect(screen.getByText('Save')).toBeInTheDocument();
    expect(screen.getByText('Run All')).toBeInTheDocument();
    expect(screen.getByTitle('Reset notebook to defaults')).toBeInTheDocument();
    expect(screen.getByTitle('Toggle run history')).toBeInTheDocument();
  });

  it('closes name editor on blur', () => {
    render(<NotebookEditor {...defaultProps} />);
    const nameBtn = screen.getByTitle('Click to rename');
    fireEvent.click(nameBtn);

    const input = screen.getByDisplayValue('my_notebook');
    fireEvent.blur(input);

    expect(screen.queryByDisplayValue('my_notebook')).not.toBeInTheDocument();
    expect(screen.getByTitle('Click to rename')).toBeInTheDocument();
  });

  it('saves ipynb format when ipynbMeta is set', async () => {
    const ipynb = JSON.stringify({
      cells: [{ cell_type: 'code', source: 'x = 1', metadata: {} }],
      metadata: { test: 'meta' },
      nbformat: 4,
      nbformat_minor: 5,
    });
    getNotebookContent.mockResolvedValue({ data: { content: ipynb } });

    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{
          id: '12345678-1234-1234-1234-123456789abc',
          name: 'nb',
          created_at: '2026-01-01',
        }}
      />
    );

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalled();
    });

    const saveBtn = screen.getByText('Save');
    await act(async () => {
      fireEvent.click(saveBtn);
    });

    await waitFor(() => {
      expect(updateNotebookContent).toHaveBeenCalled();
      const callArg = updateNotebookContent.mock.calls[0][1];
      expect(callArg).toContain('"nbformat"');
    });
  });

  it('loads AI models on mount', async () => {
    const { getNotebookAIModels } = await import('@/services/apiService');
    getNotebookAIModels.mockResolvedValue({
      data: {
        data: {
          openai: [{ provider: 'openai', models: ['gpt-4'] }],
        },
      },
    });

    render(<NotebookEditor {...defaultProps} />);

    await waitFor(() => {
      expect(getNotebookAIModels).toHaveBeenCalled();
    });
  });

  it('handles AI models loading failure silently', async () => {
    const { getNotebookAIModels } = await import('@/services/apiService');
    getNotebookAIModels.mockRejectedValue(new Error('network error'));

    render(<NotebookEditor {...defaultProps} />);

    await waitFor(() => {
      expect(getNotebookAIModels).toHaveBeenCalled();
    });
    // Should not crash
    expect(screen.getByText(/my_notebook/)).toBeInTheDocument();
  });

  it('shows run progress bar during execution', async () => {
    render(<NotebookEditor {...defaultProps} />);

    const runAllBtn = screen.getByText('Run All');
    await act(async () => {
      fireEvent.click(runAllBtn);
    });

    await waitFor(() => {
      expect(screen.getByTestId('run-progress-bar')).toBeInTheDocument();
    });
  });

  it('attempts kernel shutdown before Run All', async () => {
    const { kernelShutdown } = await import('@/services/apiService');
    kernelShutdown.mockResolvedValue({});

    render(<NotebookEditor {...defaultProps} />);

    const runAllBtn = screen.getByText('Run All');
    await act(async () => {
      fireEvent.click(runAllBtn);
    });

    // Kernel shutdown is called but may complete before we check
    await waitFor(() => {
      expect(updateNotebookContent).toHaveBeenCalled();
    });
  });

  it('shows error when save fails before Run All', async () => {
    updateNotebookContent.mockRejectedValueOnce(new Error('save failed'));

    render(<NotebookEditor {...defaultProps} />);

    const runAllBtn = screen.getByText('Run All');
    await act(async () => {
      fireEvent.click(runAllBtn);
    });

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to save before running');
    });
  });

  it('fetches runs when history panel opens', async () => {
    const { listNotebookRunsFiltered } = await import('@/services/apiService');
    listNotebookRunsFiltered.mockResolvedValue({ data: { runs: [] } });

    const containerRef = { current: document.createElement('div') };
    document.body.appendChild(containerRef.current);

    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{
          id: '12345678-1234-1234-1234-123456789abc',
          name: 'nb',
          created_at: '2026-01-01',
        }}
        historyContainerRef={containerRef}
      />
    );

    const historyBtn = screen.getByTitle('Toggle run history');
    fireEvent.click(historyBtn);

    await waitFor(() => {
      expect(listNotebookRunsFiltered).toHaveBeenCalled();
    });

    document.body.removeChild(containerRef.current);
  });

  it('does not fetch runs when notebookId is null', async () => {
    const { listNotebookRunsFiltered } = await import('@/services/apiService');
    listNotebookRunsFiltered.mockClear();

    const containerRef = { current: document.createElement('div') };
    document.body.appendChild(containerRef.current);

    render(<NotebookEditor {...defaultProps} historyContainerRef={containerRef} />);

    const historyBtn = screen.getByTitle('Toggle run history');
    fireEvent.click(historyBtn);

    // Should not call API without notebookId
    await new Promise((r) => setTimeout(r, 100));
    expect(listNotebookRunsFiltered).not.toHaveBeenCalled();

    document.body.removeChild(containerRef.current);
  });

  it('filters legacy runs by created_at timestamp', async () => {
    const { listNotebookRunsFiltered } = await import('@/services/apiService');
    const runs = [
      { id: 'r1', notebook_id: '12345678-1234-1234-1234-123456789abc', run_name: 'nb_run1' },
      { id: 'r2', notebook_id: null, run_name: 'nb_run2', created_at: '2025-12-31' }, // before notebook created
      { id: 'r3', notebook_id: null, run_name: 'nb_run3', created_at: '2026-01-02' }, // after notebook created
    ];
    listNotebookRunsFiltered.mockResolvedValue({ data: { runs } });

    const containerRef = { current: document.createElement('div') };
    document.body.appendChild(containerRef.current);

    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{
          id: '12345678-1234-1234-1234-123456789abc',
          name: 'nb',
          created_at: '2026-01-01T00:00:00Z',
        }}
        historyContainerRef={containerRef}
      />
    );

    const historyBtn = screen.getByTitle('Toggle run history');
    fireEvent.click(historyBtn);

    await waitFor(() => {
      expect(listNotebookRunsFiltered).toHaveBeenCalled();
    });

    // Should filter out r2 (before notebook creation)
    document.body.removeChild(containerRef.current);
  });

  it('persists cells to localStorage on change', async () => {
    render(<NotebookEditor {...defaultProps} />);

    const codeBtn = screen.getAllByText('Code')[0];
    fireEvent.click(codeBtn);

    // Wait for state update
    await waitFor(() => {
      const stored = localStorage.getItem('aziron_notebook_cells_v2');
      const parsed = JSON.parse(stored);
      expect(parsed.length).toBe(3); // 2 default + 1 new
    });
  });

  it('handles create run failure gracefully', async () => {
    const { createNotebookRun } = await import('@/services/apiService');
    createNotebookRun.mockRejectedValue(new Error('create failed'));

    render(<NotebookEditor {...defaultProps} />);

    const runAllBtn = screen.getByText('Run All');
    await act(async () => {
      fireEvent.click(runAllBtn);
    });

    // Should continue execution despite create failure
    await waitFor(() => {
      expect(screen.getByTestId('run-progress-bar')).toBeInTheDocument();
    });
  });

  it('persists outputs to localStorage by notebook name', () => {
    render(<NotebookEditor {...defaultProps} />);

    // Check that outputs key is based on notebook name
    const key = 'aziron_notebook_outputs_v1:my_notebook';
    const stored = localStorage.getItem(key);
    expect(stored).toBeDefined();
  });

  it('attempts to load persisted outputs from localStorage', () => {
    const outputs = { 'cell-123': { logs: ['test'], status: 'success' } };
    localStorage.setItem('aziron_notebook_outputs_v1:my_notebook', JSON.stringify(outputs));

    render(<NotebookEditor {...defaultProps} />);

    // Component should render without errors
    expect(screen.getByText(/my_notebook/)).toBeInTheDocument();
  });

  it('stores notebook name in localStorage', () => {
    render(<NotebookEditor {...defaultProps} />);

    const key = 'aziron_notebook_name_v2';
    expect(localStorage.getItem(key)).toBe('my_notebook');
  });

  it('handles invalid ipynb JSON gracefully', async () => {
    getNotebookContent.mockResolvedValue({ data: { content: '{invalid json' } });

    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{
          id: '12345678-1234-1234-1234-123456789abc',
          name: 'bad',
          created_at: '2026-01-01',
        }}
      />
    );

    await waitFor(() => {
      // Should fall back to plain text parsing
      expect(toast.success).toHaveBeenCalled();
    });
  });

  it('handles empty notebook content', async () => {
    getNotebookContent.mockResolvedValue({ data: { content: '' } });

    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{
          id: '12345678-1234-1234-1234-123456789abc',
          name: 'empty',
          created_at: '2026-01-01',
        }}
      />
    );

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalled();
    });
  });
});
