import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { NotebookEditor } from '../NotebookEditor';

// ─── service mocks ────────────────────────────────────────────────────────────
vi.mock('@/services/apiService', () => ({
  updateNotebookContent: vi.fn().mockResolvedValue({}),
  getNotebookAIModels: vi.fn().mockResolvedValue({ data: { data: {} } }),
  getNotebookContent: vi.fn().mockResolvedValue({ data: { content: '' } }),
  kernelExecuteCell: vi.fn(() => () => {}),
  kernelShutdown: vi.fn().mockResolvedValue({}),
  createNotebookRun: vi.fn().mockResolvedValue({ data: { id: 'parent-run-1' } }),
  finalizeNotebookRun: vi.fn().mockResolvedValue({}),
  listNotebookRunsFiltered: vi.fn().mockResolvedValue({ data: { runs: [] } }),
  listNotebooks: vi.fn().mockResolvedValue({ data: { notebooks: [] } }),
  getNotebookRunDetail: vi.fn().mockResolvedValue({ data: {} }),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('lucide-react', () => {
  const Icon = (name) => (p) => <svg data-testid={`${name}-icon`} {...p} />;
  return {
    Play: Icon('play'),
    StopCircle: Icon('stop'),
    Plus: Icon('plus'),
    Save: Icon('save'),
    FileText: Icon('filetext'),
    Code2: Icon('code2'),
    Loader2: Icon('loader'),
    X: Icon('x'),
    RotateCcw: Icon('reset'),
    Pencil: Icon('pencil'),
    Sparkles: Icon('sparkles'),
    History: Icon('history'),
    RefreshCw: Icon('refresh'),
    ChevronRight: Icon('chevron'),
  };
});

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, ...props }) => (
    <button onClick={onClick} disabled={disabled} {...props}>
      {children}
    </button>
  ),
}));

// Rich CodeCellV2 stub: exposes every callback prop as a clickable control so
// the NotebookEditor's cell handlers (run/delete/move/AI/fix/change) are exercised.
vi.mock('@/components/notebooks/cell/CodeCellV2', () => ({
  CodeCellV2: ({
    cell,
    onChange,
    onDelete,
    onMoveUp,
    onMoveDown,
    onRun,
    onAIOpen,
    onFixWithAI,
    running,
    output,
    readOnly,
    hideToolbar,
  }) => (
    <div data-testid={`code-cell-${cell.id}`} data-running={String(!!running)}>
      <span data-testid={`code-src-${cell.id}`}>{cell.source}</span>
      <span data-testid={`code-readonly-${cell.id}`}>{String(!!readOnly)}</span>
      <span data-testid={`code-hidetoolbar-${cell.id}`}>{String(!!hideToolbar)}</span>
      <span data-testid={`code-status-${cell.id}`}>{output ? output.status : 'none'}</span>
      <span data-testid={`code-logs-${cell.id}`}>{output ? (output.logs || []).join('|') : ''}</span>
      <button data-testid={`code-run-${cell.id}`} onClick={() => onRun?.()}>run</button>
      <button data-testid={`code-delete-${cell.id}`} onClick={() => onDelete?.()}>del</button>
      <button data-testid={`code-up-${cell.id}`} onClick={() => onMoveUp?.()}>up</button>
      <button data-testid={`code-down-${cell.id}`} onClick={() => onMoveDown?.()}>down</button>
      <button data-testid={`code-ai-${cell.id}`} onClick={() => onAIOpen?.()}>ai</button>
      <button
        data-testid={`code-fix-${cell.id}`}
        onClick={() => onFixWithAI?.(cell, { type: 'ValueError', message: 'boom' })}
      >
        fix
      </button>
      <button
        data-testid={`code-fix-nomsg-${cell.id}`}
        onClick={() => onFixWithAI?.(cell, null)}
      >
        fix-nomsg
      </button>
      <button
        data-testid={`code-change-${cell.id}`}
        onClick={() => onChange?.({ ...cell, source: 'edited-source' })}
      >
        change
      </button>
    </div>
  ),
}));

vi.mock('@/components/notebooks/cell/MarkdownCellV2', () => ({
  MarkdownCellV2: ({
    cell,
    onChange,
    onDelete,
    onMoveUp,
    onMoveDown,
    onAIOpen,
    readOnly,
    hideToolbar,
  }) => (
    <div data-testid={`md-cell-${cell.id}`}>
      <span data-testid={`md-src-${cell.id}`}>{cell.source}</span>
      <span data-testid={`md-readonly-${cell.id}`}>{String(!!readOnly)}</span>
      <span data-testid={`md-hidetoolbar-${cell.id}`}>{String(!!hideToolbar)}</span>
      <button data-testid={`md-delete-${cell.id}`} onClick={() => onDelete?.()}>del</button>
      <button data-testid={`md-up-${cell.id}`} onClick={() => onMoveUp?.()}>up</button>
      <button data-testid={`md-down-${cell.id}`} onClick={() => onMoveDown?.()}>down</button>
      <button data-testid={`md-ai-${cell.id}`} onClick={() => onAIOpen?.()}>ai</button>
      <button
        data-testid={`md-change-${cell.id}`}
        onClick={() => onChange?.({ ...cell, source: 'edited-md' })}
      >
        change
      </button>
    </div>
  ),
}));

// CellAIPrompt stub: exposes onApply (with operations) and onCancel.
let aiApplyOps = [];
let aiApplyShouldRun = false;
vi.mock('@/components/notebooks/CellAIPrompt', () => ({
  default: ({ onApply, onCancel, initialPrompt, cell }) => (
    <div data-testid="cell-ai-prompt">
      <span data-testid="ai-prefill">{initialPrompt}</span>
      <span data-testid="ai-cell-id">{cell?.id}</span>
      <button data-testid="ai-apply" onClick={() => onApply?.(aiApplyOps, aiApplyShouldRun)}>
        apply
      </button>
      <button data-testid="ai-cancel" onClick={() => onCancel?.()}>cancel</button>
    </div>
  ),
}));

// RunList stub: exposes onSelect to enter review mode.
let runListProps = null;
vi.mock('@/components/notebooks/RunList', () => ({
  RunList: (props) => {
    runListProps = props;
    return (
      <div data-testid="run-list" data-loading={String(!!props.loading)}>
        <span data-testid="run-list-count">{(props.runs || []).length}</span>
        <span data-testid="run-list-selected">{props.selectedRunName || ''}</span>
        {(props.runs || []).map((r) => (
          <button
            key={r.id || r.run_name}
            data-testid={`run-select-${r.id || r.run_name}`}
            onClick={() => props.onSelect?.(r)}
          >
            {r.run_name || r.id}
          </button>
        ))}
        <button data-testid="run-select-empty" onClick={() => props.onSelect?.({})}>
          empty
        </button>
      </div>
    );
  },
}));

vi.mock('@/components/notebooks/ExecutionLogPanel', () => ({
  ExecutionLogPanel: ({ run }) => (
    <div data-testid="execution-log-panel">{run?.id || 'no-run'}</div>
  ),
}));

vi.mock('@/components/notebooks/NotebookPanelRenderer', () => ({
  NotebookPanelRenderer: ({ panels }) => (
    <div data-testid="notebook-panel-renderer">{(panels || []).length}</div>
  ),
}));

vi.mock('@/components/notebooks/RunProgressBar', () => ({
  RunProgressBar: ({ running, currentIndex, total, onScrollToCell }) => (
    <div data-testid="run-progress-bar" data-running={String(!!running)}>
      <span data-testid="progress-index">{currentIndex}</span>
      <span data-testid="progress-total">{total}</span>
      <button data-testid="progress-scroll" onClick={() => onScrollToCell?.()}>scroll</button>
    </div>
  ),
}));

// Capture the args passed to useNotebookHotkeys so we can invoke the hotkey
// callbacks directly (onSave / onRunAll / onStop / onAIToggle).
let hotkeyArgs = null;
vi.mock('@/hooks/useNotebookHotkeys', () => ({
  useNotebookHotkeys: (args) => {
    hotkeyArgs = args;
  },
}));

import { toast } from 'sonner';
import {
  updateNotebookContent,
  getNotebookAIModels,
  getNotebookContent,
  kernelExecuteCell,
  kernelShutdown,
  createNotebookRun,
  finalizeNotebookRun,
  listNotebookRunsFiltered,
  listNotebooks,
  getNotebookRunDetail,
} from '@/services/apiService';

const UUID = '12345678-1234-1234-1234-123456789abc';

const defaultProps = {
  token: 'test-token',
  initialNotebook: null,
  historyContainerRef: { current: null },
  onHistoryOpenChange: vi.fn(),
};

// Helper: a kernelExecuteCell impl that drives onLog -> onRunStarted -> onDone
// synchronously (inside the awaited promise) with a configurable result status.
function makeKernel(status = 'success', { withRunId = true, logs = ['line-1'] } = {}) {
  return vi.fn((opts, onLog, onDone, onRunStarted) => {
    logs.forEach((l) => onLog(l));
    if (withRunId && onRunStarted) onRunStarted(`run-for-${opts.cellId}`);
    // Resolve on a microtask so React state updates batch naturally.
    Promise.resolve().then(() => onDone({ status }));
    return () => {};
  });
}

function setName(name) {
  const nameBtn = screen.getByTitle('Click to rename');
  fireEvent.click(nameBtn);
  const input = screen.getByDisplayValue(/.+/);
  fireEvent.change(input, { target: { value: name } });
  fireEvent.blur(input);
}

describe('NotebookEditor coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    hotkeyArgs = null;
    runListProps = null;
    aiApplyOps = [];
    aiApplyShouldRun = false;
    updateNotebookContent.mockResolvedValue({});
    getNotebookAIModels.mockResolvedValue({ data: { data: {} } });
    getNotebookContent.mockResolvedValue({ data: { content: '' } });
    kernelExecuteCell.mockImplementation(() => () => {});
    kernelShutdown.mockResolvedValue({});
    createNotebookRun.mockResolvedValue({ data: { id: 'parent-run-1' } });
    finalizeNotebookRun.mockResolvedValue({});
    listNotebookRunsFiltered.mockResolvedValue({ data: { runs: [] } });
    listNotebooks.mockResolvedValue({ data: { notebooks: [] } });
    getNotebookRunDetail.mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    localStorage.clear();
  });

  // ─── single-cell run flow (executeCellWithKernel + handleRunCell) ───────────
  it('runs a single code cell: logs, runId stamp, success status', async () => {
    kernelExecuteCell.mockImplementation(makeKernel('success'));
    render(<NotebookEditor {...defaultProps} />);

    // Find the default code cell run button (the second default cell is code).
    const runBtns = screen.getAllByTestId(/^code-run-/);
    expect(runBtns.length).toBeGreaterThan(0);

    await act(async () => {
      fireEvent.click(runBtns[0]);
    });

    await waitFor(() => {
      expect(kernelExecuteCell).toHaveBeenCalled();
    });
    // onLog populated logs and status moved to success after onDone.
    const cellId = runBtns[0].getAttribute('data-testid').replace('code-run-', '');
    await waitFor(() => {
      expect(screen.getByTestId(`code-status-${cellId}`)).toHaveTextContent('success');
    });
    expect(screen.getByTestId(`code-logs-${cellId}`)).toHaveTextContent('line-1');
  });

  it('marks cell error when kernel returns error status', async () => {
    kernelExecuteCell.mockImplementation(makeKernel('error'));
    render(<NotebookEditor {...defaultProps} />);
    const runBtn = screen.getAllByTestId(/^code-run-/)[0];
    const cellId = runBtn.getAttribute('data-testid').replace('code-run-', '');
    await act(async () => {
      fireEvent.click(runBtn);
    });
    await waitFor(() => {
      expect(screen.getByTestId(`code-status-${cellId}`)).toHaveTextContent('error');
    });
  });

  it('marks cell cancelled when kernel returns cancelled status', async () => {
    kernelExecuteCell.mockImplementation(makeKernel('cancelled'));
    render(<NotebookEditor {...defaultProps} />);
    const runBtn = screen.getAllByTestId(/^code-run-/)[0];
    const cellId = runBtn.getAttribute('data-testid').replace('code-run-', '');
    await act(async () => {
      fireEvent.click(runBtn);
    });
    await waitFor(() => {
      expect(screen.getByTestId(`code-status-${cellId}`)).toHaveTextContent('cancelled');
    });
  });

  it('cancels in-flight kernel before running another cell', async () => {
    const cancel = vi.fn();
    // first call returns a cancel fn and never completes; second completes.
    kernelExecuteCell
      .mockImplementationOnce(() => cancel)
      .mockImplementationOnce(makeKernel('success'));
    render(<NotebookEditor {...defaultProps} />);
    const runBtn = screen.getAllByTestId(/^code-run-/)[0];
    await act(async () => {
      fireEvent.click(runBtn);
    });
    await act(async () => {
      fireEvent.click(runBtn);
    });
    expect(cancel).toHaveBeenCalled();
  });

  // ─── handleRunAll happy path with multiple cells ────────────────────────────
  it('runs all code cells in sequence and finalizes the parent run', async () => {
    kernelExecuteCell.mockImplementation(makeKernel('success'));
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: UUID, name: 'nb', created_at: '2026-01-01' }}
      />
    );
    // Wait for load (plain python -> 1 empty cell; add another non-empty cell)
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());

    // Add a code cell with content via the toolbar, then edit it to have source.
    // The loaded notebook had empty content => one empty code cell. Edit it.
    const changeBtn = screen.getAllByTestId(/^code-change-/)[0];
    fireEvent.click(changeBtn); // gives it source 'edited-source'

    const runAll = screen.getByText('Run All');
    await act(async () => {
      fireEvent.click(runAll);
    });

    await waitFor(() => {
      expect(createNotebookRun).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(kernelShutdown).toHaveBeenCalledWith('nb');
    });
    await waitFor(() => {
      expect(finalizeNotebookRun).toHaveBeenCalledWith(
        'parent-run-1',
        expect.objectContaining({ status: 'success' })
      );
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Run complete');
    });
  });

  it('run-all reports failure at the failing cell and finalizes with error', async () => {
    kernelExecuteCell.mockImplementation(makeKernel('error'));
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: UUID, name: 'nb', created_at: '2026-01-01' }}
      />
    );
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    fireEvent.click(screen.getAllByTestId(/^code-change-/)[0]);

    await act(async () => {
      fireEvent.click(screen.getByText('Run All'));
    });

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Run failed at code cell'));
    });
    await waitFor(() => {
      expect(finalizeNotebookRun).toHaveBeenCalledWith(
        'parent-run-1',
        expect.objectContaining({ status: 'error' })
      );
    });
  });

  it('run-all shows "No code cells to run" when no non-empty code cells', async () => {
    // Load notebook with empty content => single empty code cell (no source)
    getNotebookContent.mockResolvedValue({ data: { content: '' } });
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: UUID, name: 'nb', created_at: '2026-01-01' }}
      />
    );
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    // Delete the default markdown? Loaded notebook replaces cells with one empty code cell.
    await act(async () => {
      fireEvent.click(screen.getByText('Run All'));
    });
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('No code cells to run');
    });
  });

  it('run-all continues when createNotebookRun rejects (no parent finalize)', async () => {
    kernelExecuteCell.mockImplementation(makeKernel('success'));
    createNotebookRun.mockRejectedValue(new Error('nope'));
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: UUID, name: 'nb', created_at: '2026-01-01' }}
      />
    );
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    fireEvent.click(screen.getAllByTestId(/^code-change-/)[0]);

    await act(async () => {
      fireEvent.click(screen.getByText('Run All'));
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Run complete');
    });
    // parentRunId was null -> finalize not called
    expect(finalizeNotebookRun).not.toHaveBeenCalled();
  });

  // ─── Stop button / handleStop ───────────────────────────────────────────────
  it('Stop button appears while running and stops the run', async () => {
    const cancel = vi.fn();
    // never resolves so `running` stays true
    kernelExecuteCell.mockImplementation((opts, onLog) => {
      onLog('x');
      return cancel;
    });
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: UUID, name: 'nb', created_at: '2026-01-01' }}
      />
    );
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    fireEvent.click(screen.getAllByTestId(/^code-change-/)[0]);

    await act(async () => {
      fireEvent.click(screen.getByText('Run All'));
    });

    // Stop button should be visible
    const stopBtn = await screen.findByText('Stop');
    await act(async () => {
      fireEvent.click(stopBtn);
    });
    expect(cancel).toHaveBeenCalled();
    // Run All button returns
    await waitFor(() => {
      expect(screen.getByText('Run All')).toBeInTheDocument();
    });
  });

  // ─── cell operations: delete / move ─────────────────────────────────────────
  it('deletes a cell via the cell delete control', () => {
    render(<NotebookEditor {...defaultProps} />);
    const before = screen.getAllByTestId(/^(code|md)-cell-/).length;
    const delBtn = screen.getAllByTestId(/^code-delete-/)[0];
    fireEvent.click(delBtn);
    const after = screen.getAllByTestId(/^(code|md)-cell-/).length;
    expect(after).toBe(before - 1);
  });

  it('moves a cell down and up', () => {
    render(<NotebookEditor {...defaultProps} />);
    // default order: [md, code]; move md down -> [code, md]
    const mdDown = screen.getAllByTestId(/^md-down-/)[0];
    const mdId = mdDown.getAttribute('data-testid').replace('md-down-', '');
    fireEvent.click(mdDown);
    let cells = screen.getAllByTestId(/^(code|md)-cell-/);
    expect(cells[cells.length - 1].getAttribute('data-testid')).toBe(`md-cell-${mdId}`);
    // move it back up
    const mdUp = screen.getByTestId(`md-up-${mdId}`);
    fireEvent.click(mdUp);
    cells = screen.getAllByTestId(/^(code|md)-cell-/);
    expect(cells[0].getAttribute('data-testid')).toBe(`md-cell-${mdId}`);
  });

  it('move up at top edge is a no-op', () => {
    render(<NotebookEditor {...defaultProps} />);
    const firstUp = screen.getAllByTestId(/^md-up-|^code-up-/)[0];
    const before = screen
      .getAllByTestId(/^(code|md)-cell-/)
      .map((n) => n.getAttribute('data-testid'));
    fireEvent.click(firstUp);
    const after = screen
      .getAllByTestId(/^(code|md)-cell-/)
      .map((n) => n.getAttribute('data-testid'));
    expect(after).toEqual(before);
  });

  it('move down at bottom edge is a no-op', () => {
    render(<NotebookEditor {...defaultProps} />);
    const downBtns = screen.getAllByTestId(/^code-down-|^md-down-/);
    const lastDown = downBtns[downBtns.length - 1];
    const before = screen
      .getAllByTestId(/^(code|md)-cell-/)
      .map((n) => n.getAttribute('data-testid'));
    fireEvent.click(lastDown);
    const after = screen
      .getAllByTestId(/^(code|md)-cell-/)
      .map((n) => n.getAttribute('data-testid'));
    expect(after).toEqual(before);
  });

  it('updates a cell source via onChange', () => {
    render(<NotebookEditor {...defaultProps} />);
    const changeBtn = screen.getAllByTestId(/^code-change-/)[0];
    const cellId = changeBtn.getAttribute('data-testid').replace('code-change-', '');
    fireEvent.click(changeBtn);
    expect(screen.getByTestId(`code-src-${cellId}`)).toHaveTextContent('edited-source');
  });

  it('updates a markdown cell source via onChange', () => {
    render(<NotebookEditor {...defaultProps} />);
    const changeBtn = screen.getAllByTestId(/^md-change-/)[0];
    const cellId = changeBtn.getAttribute('data-testid').replace('md-change-', '');
    fireEvent.click(changeBtn);
    expect(screen.getByTestId(`md-src-${cellId}`)).toHaveTextContent('edited-md');
  });

  it('AddCellBar inserts a code and markdown cell after a given cell', () => {
    render(<NotebookEditor {...defaultProps} />);
    const beforeCode = screen.getAllByTestId(/^code-cell-/).length;
    // AddCellBar uses "+ Code" / "+ MD" buttons rendered after each cell.
    const addCode = screen.getAllByText('+ Code')[0];
    fireEvent.click(addCode);
    expect(screen.getAllByTestId(/^code-cell-/).length).toBe(beforeCode + 1);
    const beforeMd = screen.getAllByTestId(/^md-cell-/).length;
    const addMd = screen.getAllByText('+ MD')[0];
    fireEvent.click(addMd);
    expect(screen.getAllByTestId(/^md-cell-/).length).toBe(beforeMd + 1);
  });

  // ─── AI prompt open / apply / cancel ────────────────────────────────────────
  it('opens the per-cell AI prompt and cancels it', () => {
    render(<NotebookEditor {...defaultProps} />);
    const aiBtn = screen.getAllByTestId(/^code-ai-/)[0];
    fireEvent.click(aiBtn);
    expect(screen.getByTestId('cell-ai-prompt')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('ai-cancel'));
    expect(screen.queryByTestId('cell-ai-prompt')).not.toBeInTheDocument();
  });

  it('opens AI prompt from markdown cell', () => {
    render(<NotebookEditor {...defaultProps} />);
    const aiBtn = screen.getAllByTestId(/^md-ai-/)[0];
    fireEvent.click(aiBtn);
    expect(screen.getByTestId('cell-ai-prompt')).toBeInTheDocument();
  });

  it('toolbar AI button toggles the prompt on the first cell', () => {
    render(<NotebookEditor {...defaultProps} />);
    const toolbarAI = screen.getByTitle(/AI Assist/);
    fireEvent.click(toolbarAI);
    expect(screen.getByTestId('cell-ai-prompt')).toBeInTheDocument();
    fireEvent.click(toolbarAI); // toggle off
    expect(screen.queryByTestId('cell-ai-prompt')).not.toBeInTheDocument();
  });

  it('Fix with AI prefills the prompt with the error summary', () => {
    render(<NotebookEditor {...defaultProps} />);
    const fixBtn = screen.getAllByTestId(/^code-fix-[0-9a-f]/)[0];
    fireEvent.click(fixBtn);
    expect(screen.getByTestId('cell-ai-prompt')).toBeInTheDocument();
    expect(screen.getByTestId('ai-prefill')).toHaveTextContent('ValueError: boom');
  });

  it('Fix with AI handles missing traceback message', () => {
    render(<NotebookEditor {...defaultProps} />);
    const fixBtn = screen.getAllByTestId(/^code-fix-nomsg-/)[0];
    fireEvent.click(fixBtn);
    expect(screen.getByTestId('ai-prefill')).toHaveTextContent('this error');
  });

  // ─── handleApplyDiff: all operation branches ────────────────────────────────
  it('applies AI diff: modify_current, insert_after, insert_before, delete_current', () => {
    render(<NotebookEditor {...defaultProps} />);
    // Open AI on the code (2nd) cell
    const aiBtn = screen.getAllByTestId(/^code-ai-/)[0];
    const cellId = aiBtn.getAttribute('data-testid').replace('code-ai-', '');
    fireEvent.click(aiBtn);

    aiApplyOps = [
      { action: 'modify_current', content: 'mod', cell_type: 'code' },
      { action: 'insert_after', content: 'after', cell_type: 'code' },
      { action: 'insert_before', content: 'before', cell_type: 'markdown' },
      { action: 'delete_current' },
      { action: 'unknown_op' },
    ];
    aiApplyShouldRun = false;
    fireEvent.click(screen.getByTestId('ai-apply'));
    expect(toast.success).toHaveBeenCalledWith('AI changes applied');
    // prompt closes after apply
    expect(screen.queryByTestId('cell-ai-prompt')).not.toBeInTheDocument();
  });

  it('applies AI diff with explicit target_index in modify_current', () => {
    render(<NotebookEditor {...defaultProps} />);
    const aiBtn = screen.getAllByTestId(/^code-ai-/)[0];
    fireEvent.click(aiBtn);
    aiApplyOps = [{ action: 'modify_current', content: 'x', target_index: 0 }];
    fireEvent.click(screen.getByTestId('ai-apply'));
    expect(toast.success).toHaveBeenCalledWith('AI changes applied');
  });

  it('applies AI diff with shouldRun=true and runs the modified cell', async () => {
    vi.useFakeTimers();
    kernelExecuteCell.mockImplementation(makeKernel('success'));
    try {
      render(<NotebookEditor {...defaultProps} />);
      const aiBtn = screen.getAllByTestId(/^code-ai-/)[0];
      const cellId = aiBtn.getAttribute('data-testid').replace('code-ai-', '');
      fireEvent.click(aiBtn);
      aiApplyOps = [{ action: 'modify_current', content: 'print(1)', cell_type: 'code' }];
      aiApplyShouldRun = true;
      act(() => {
        fireEvent.click(screen.getByTestId('ai-apply'));
      });
      // advance the setTimeout(50) that schedules the run
      await act(async () => {
        vi.advanceTimersByTime(60);
      });
      expect(kernelExecuteCell).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  // ─── run history / review mode ──────────────────────────────────────────────
  function mountWithHistory(extra = {}) {
    const containerRef = { current: document.createElement('div') };
    document.body.appendChild(containerRef.current);
    const utils = render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: UUID, name: 'nb', created_at: '2026-01-01T00:00:00Z' }}
        historyContainerRef={containerRef}
        {...extra}
      />
    );
    return { ...utils, containerRef };
  }

  it('opens history panel, renders runs, and refreshes via the refresh button', async () => {
    listNotebookRunsFiltered.mockResolvedValue({
      data: {
        runs: [{ id: 'r1', notebook_id: UUID, run_name: 'nb_run1', status: 'success' }],
      },
    });
    const { containerRef } = mountWithHistory();
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());

    fireEvent.click(screen.getByTitle('Toggle run history'));
    await waitFor(() => {
      expect(listNotebookRunsFiltered).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(within(containerRef.current).getByTestId('run-list-count')).toHaveTextContent('1');
    });

    // Refresh button
    const refreshBtn = within(containerRef.current).getByTitle('Refresh');
    listNotebookRunsFiltered.mockClear();
    fireEvent.click(refreshBtn);
    await waitFor(() => {
      expect(listNotebookRunsFiltered).toHaveBeenCalled();
    });

    // Close via X
    const closeBtn = within(containerRef.current).getByTitle('Close');
    fireEvent.click(closeBtn);
    await waitFor(() => {
      expect(within(containerRef.current).queryByTestId('run-list')).not.toBeInTheDocument();
    });
    document.body.removeChild(containerRef.current);
  });

  it('selecting a run loads review mode with detail + children', async () => {
    listNotebookRunsFiltered.mockResolvedValue({
      data: { runs: [{ id: 'r1', notebook_id: UUID, run_name: 'nb_run1', status: 'success' }] },
    });
    getNotebookRunDetail.mockResolvedValue({
      data: {
        run: {
          id: 'r1',
          run_name: 'nb_run1',
          status: 'success',
          started_at: '2026-01-02T00:00:00Z',
          finished_at: '2026-01-02T00:01:00Z',
          duration_seconds: 12.5,
          kind: 'run-all',
          metrics: { rows: 5, info: { a: 1 } },
          panels: [{ type: 'table' }],
        },
        children: [
          { id: 'c1', cell_id: 'nope', status: 'success', stdout: 'out1\nout2', duration_seconds: 1 },
          { id: 'c2', status: 'error', stdout: '', duration_seconds: 2 },
        ],
      },
    });
    const { containerRef } = mountWithHistory();
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());

    fireEvent.click(screen.getByTitle('Toggle run history'));
    await waitFor(() => {
      expect(within(containerRef.current).getByTestId('run-select-r1')).toBeInTheDocument();
    });
    await act(async () => {
      fireEvent.click(within(containerRef.current).getByTestId('run-select-r1'));
    });
    await waitFor(() => {
      expect(getNotebookRunDetail).toHaveBeenCalledWith('r1');
    });
    // Review header appears with Back button + short id
    await waitFor(() => {
      expect(screen.getByTitle('Back to notebook')).toBeInTheDocument();
    });
    // synthetic review-top markdown cell rendered + read-only cells + execution log
    expect(screen.getByTestId('md-cell-__review_top__')).toBeInTheDocument();
    expect(screen.getByTestId('execution-log-panel')).toBeInTheDocument();
    expect(screen.getByTestId('notebook-panel-renderer')).toBeInTheDocument();

    // Exit review via Back
    fireEvent.click(screen.getByTitle('Back to notebook'));
    await waitFor(() => {
      expect(screen.queryByTitle('Back to notebook')).not.toBeInTheDocument();
    });
    document.body.removeChild(containerRef.current);
  });

  it('review header X button also exits review', async () => {
    getNotebookRunDetail.mockResolvedValue({
      data: {
        run: { id: 'rx', run_name: 'nb_rx', status: 'running', started_at: '2026-01-02T00:00:00Z' },
        children: [],
      },
    });
    listNotebookRunsFiltered.mockResolvedValue({
      data: { runs: [{ id: 'rx', notebook_id: UUID, run_name: 'nb_rx', status: 'running' }] },
    });
    const { containerRef } = mountWithHistory();
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    fireEvent.click(screen.getByTitle('Toggle run history'));
    await waitFor(() =>
      expect(within(containerRef.current).getByTestId('run-select-rx')).toBeInTheDocument()
    );
    await act(async () => {
      fireEvent.click(within(containerRef.current).getByTestId('run-select-rx'));
    });
    await waitFor(() => expect(screen.getByTitle('Close run review')).toBeInTheDocument());
    fireEvent.click(screen.getByTitle('Close run review'));
    await waitFor(() =>
      expect(screen.queryByTitle('Close run review')).not.toBeInTheDocument()
    );
    document.body.removeChild(containerRef.current);
  });

  it('selecting an empty run row is a no-op (no detail fetch)', async () => {
    listNotebookRunsFiltered.mockResolvedValue({ data: { runs: [] } });
    const { containerRef } = mountWithHistory();
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    fireEvent.click(screen.getByTitle('Toggle run history'));
    await waitFor(() =>
      expect(within(containerRef.current).getByTestId('run-select-empty')).toBeInTheDocument()
    );
    getNotebookRunDetail.mockClear();
    fireEvent.click(within(containerRef.current).getByTestId('run-select-empty'));
    await new Promise((r) => setTimeout(r, 50));
    expect(getNotebookRunDetail).not.toHaveBeenCalled();
    document.body.removeChild(containerRef.current);
  });

  it('run review falls back gracefully when detail fetch rejects', async () => {
    listNotebookRunsFiltered.mockResolvedValue({
      data: { runs: [{ id: 'rz', notebook_id: UUID, run_name: 'nb_rz', status: 'error' }] },
    });
    getNotebookRunDetail.mockRejectedValue(new Error('detail fail'));
    const { containerRef } = mountWithHistory();
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    fireEvent.click(screen.getByTitle('Toggle run history'));
    await waitFor(() =>
      expect(within(containerRef.current).getByTestId('run-select-rz')).toBeInTheDocument()
    );
    await act(async () => {
      fireEvent.click(within(containerRef.current).getByTestId('run-select-rz'));
    });
    // Falls back to the list row -> still enters review mode
    await waitFor(() => expect(screen.getByTitle('Back to notebook')).toBeInTheDocument());
    document.body.removeChild(containerRef.current);
  });

  it('review mode with no metrics and no duration renders fallback content', async () => {
    listNotebookRunsFiltered.mockResolvedValue({
      data: { runs: [{ id: 'rm', notebook_id: UUID, run_name: 'nb_rm', status: 'success' }] },
    });
    getNotebookRunDetail.mockResolvedValue({
      data: {
        run: {
          id: 'rm',
          run_name: 'nb_rm',
          status: 'success',
          // no started_at, no duration_seconds, no metrics, no panels
        },
        children: [],
      },
    });
    const { containerRef } = mountWithHistory();
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    fireEvent.click(screen.getByTitle('Toggle run history'));
    await waitFor(() =>
      expect(within(containerRef.current).getByTestId('run-select-rm')).toBeInTheDocument()
    );
    await act(async () => {
      fireEvent.click(within(containerRef.current).getByTestId('run-select-rm'));
    });
    await waitFor(() => expect(screen.getByTitle('Back to notebook')).toBeInTheDocument());
    // No panels => NotebookPanelRenderer not rendered
    expect(screen.queryByTestId('notebook-panel-renderer')).not.toBeInTheDocument();
    document.body.removeChild(containerRef.current);
  });

  it('review mode with sub-second duration formats as ms', async () => {
    listNotebookRunsFiltered.mockResolvedValue({
      data: { runs: [{ id: 'rs', notebook_id: UUID, run_name: 'nb_rs', status: 'cancelled' }] },
    });
    getNotebookRunDetail.mockResolvedValue({
      data: {
        run: {
          id: 'rs',
          run_name: 'nb_rs',
          status: 'cancelled',
          started_at: '2026-01-02T00:00:00Z',
          duration_seconds: 0.25,
          metrics: {},
        },
        children: [],
      },
    });
    const { containerRef } = mountWithHistory();
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    fireEvent.click(screen.getByTitle('Toggle run history'));
    await waitFor(() =>
      expect(within(containerRef.current).getByTestId('run-select-rs')).toBeInTheDocument()
    );
    await act(async () => {
      fireEvent.click(within(containerRef.current).getByTestId('run-select-rs'));
    });
    await waitFor(() => expect(screen.getByTitle('Back to notebook')).toBeInTheDocument());
    // ms duration in header: Math.round(0.25 * 1000) = 250 ms
    // (appears in both the compact header span and the synthetic markdown table)
    expect(screen.getAllByText(/250 ms/).length).toBeGreaterThan(0);
    document.body.removeChild(containerRef.current);
  });

  it('review mode with minutes+seconds duration', async () => {
    listNotebookRunsFiltered.mockResolvedValue({
      data: { runs: [{ id: 'rd', notebook_id: UUID, run_name: 'nb_rd', status: 'success' }] },
    });
    getNotebookRunDetail.mockResolvedValue({
      data: {
        run: {
          id: 'rd',
          run_name: 'nb_rd',
          status: 'success',
          started_at: '2026-01-02T00:00:00Z',
          duration_seconds: 125,
          metrics: { foo: 'bar' },
        },
        children: [],
      },
    });
    const { containerRef } = mountWithHistory();
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    fireEvent.click(screen.getByTitle('Toggle run history'));
    await waitFor(() =>
      expect(within(containerRef.current).getByTestId('run-select-rd')).toBeInTheDocument()
    );
    await act(async () => {
      fireEvent.click(within(containerRef.current).getByTestId('run-select-rd'));
    });
    await waitFor(() => expect(screen.getByTitle('Back to notebook')).toBeInTheDocument());
    document.body.removeChild(containerRef.current);
  });

  // ─── reviewOutputs positional fallback ──────────────────────────────────────
  it('review outputs map children to code cells positionally', async () => {
    // Load a notebook with two code cells so positional mapping kicks in.
    getNotebookContent.mockResolvedValue({
      data: {
        content: 'a = 1\n\n# ────────────────────────────────────────\n\nb = 2',
      },
    });
    listNotebookRunsFiltered.mockResolvedValue({
      data: { runs: [{ id: 'rp', notebook_id: UUID, run_name: 'nb_rp', status: 'success' }] },
    });
    getNotebookRunDetail.mockResolvedValue({
      data: {
        run: { id: 'rp', run_name: 'nb_rp', status: 'success', started_at: '2026-01-02T00:00:00Z' },
        children: [
          { id: 'ch1', status: 'success', stdout: 'first', duration_seconds: 1 },
          { id: 'ch2', status: 'running', stdout: '', duration_seconds: null },
        ],
      },
    });
    const { containerRef } = mountWithHistory();
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    fireEvent.click(screen.getByTitle('Toggle run history'));
    await waitFor(() =>
      expect(within(containerRef.current).getByTestId('run-select-rp')).toBeInTheDocument()
    );
    await act(async () => {
      fireEvent.click(within(containerRef.current).getByTestId('run-select-rp'));
    });
    await waitFor(() => expect(screen.getByTitle('Back to notebook')).toBeInTheDocument());
    // Two code cells should now display review statuses (success + running).
    await waitFor(() => {
      const statuses = screen.getAllByTestId(/^code-status-/).map((n) => n.textContent);
      expect(statuses).toContain('success');
      expect(statuses).toContain('running');
    });
    document.body.removeChild(containerRef.current);
  });

  // ─── hotkey callbacks ───────────────────────────────────────────────────────
  it('exposes working hotkey callbacks (save/runAll/stop/aiToggle)', async () => {
    kernelExecuteCell.mockImplementation(makeKernel('success'));
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: UUID, name: 'nb', created_at: '2026-01-01' }}
      />
    );
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    expect(hotkeyArgs).toBeTruthy();

    // onSave
    await act(async () => {
      hotkeyArgs.onSave();
    });
    await waitFor(() => expect(updateNotebookContent).toHaveBeenCalled());

    // onAIToggle opens then closes AI prompt
    act(() => hotkeyArgs.onAIToggle());
    expect(screen.getByTestId('cell-ai-prompt')).toBeInTheDocument();
    act(() => hotkeyArgs.onAIToggle());
    expect(screen.queryByTestId('cell-ai-prompt')).not.toBeInTheDocument();

    // onStop when not running -> no-op (running is false)
    act(() => hotkeyArgs.onStop());

    // onRunAll when not running -> triggers run
    fireEvent.click(screen.getAllByTestId(/^code-change-/)[0]);
    await act(async () => {
      hotkeyArgs.onRunAll();
    });
    await waitFor(() => expect(kernelExecuteCell).toHaveBeenCalled());
  });

  // ─── progress bar scroll + saving spinner ───────────────────────────────────
  it('progress bar scroll-to-cell uses the running cell ref', async () => {
    const scrollSpy = vi.fn();
    // jsdom doesn't implement scrollIntoView; stub it.
    Element.prototype.scrollIntoView = scrollSpy;
    // Long-running kernel keeps a runningCellId set.
    kernelExecuteCell.mockImplementation((opts, onLog) => {
      onLog('x');
      return () => {};
    });
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: UUID, name: 'nb', created_at: '2026-01-01' }}
      />
    );
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    fireEvent.click(screen.getAllByTestId(/^code-change-/)[0]);
    await act(async () => {
      fireEvent.click(screen.getByText('Run All'));
    });
    // While running, click scroll on progress bar.
    fireEvent.click(screen.getByTestId('progress-scroll'));
    expect(scrollSpy).toHaveBeenCalled();
    // stop it
    fireEvent.click(screen.getByText('Stop'));
  });

  it('Clear button removes outputs and disappears', async () => {
    kernelExecuteCell.mockImplementation(makeKernel('success'));
    render(<NotebookEditor {...defaultProps} />);
    const runBtn = screen.getAllByTestId(/^code-run-/)[0];
    const cellId = runBtn.getAttribute('data-testid').replace('code-run-', '');
    await act(async () => {
      fireEvent.click(runBtn);
    });
    await waitFor(() =>
      expect(screen.getByTestId(`code-status-${cellId}`)).toHaveTextContent('success')
    );
    // Clear button now visible (cellOutputs non-empty)
    const clearBtn = await screen.findByText('Clear');
    fireEvent.click(clearBtn);
    await waitFor(() => {
      expect(screen.queryByText('Clear')).not.toBeInTheDocument();
    });
  });

  it('save resolves notebook id by name for brand-new notebooks', async () => {
    listNotebooks.mockResolvedValue({
      data: { notebooks: [{ id: UUID, name: 'my_notebook', created_at: '2026-01-01' }] },
    });
    render(<NotebookEditor {...defaultProps} />);
    await act(async () => {
      fireEvent.click(screen.getByText('Save'));
    });
    await waitFor(() => {
      expect(listNotebooks).toHaveBeenCalled();
    });
  });

  it('save id resolution handles listNotebooks rejection silently', async () => {
    listNotebooks.mockRejectedValue(new Error('list fail'));
    render(<NotebookEditor {...defaultProps} />);
    await act(async () => {
      fireEvent.click(screen.getByText('Save'));
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Saved as'));
    });
  });

  it('shows empty-state when all cells are deleted', () => {
    render(<NotebookEditor {...defaultProps} />);
    // delete all cells
    let delBtns = screen.queryAllByTestId(/^(code|md)-delete-/);
    while (delBtns.length > 0) {
      fireEvent.click(delBtns[0]);
      delBtns = screen.queryAllByTestId(/^(code|md)-delete-/);
    }
    expect(screen.getByText(/No cells\. Add a Code or Markdown cell above\./)).toBeInTheDocument();
  });

  it('cancels in-flight run when switching to a different notebook', async () => {
    const cancel = vi.fn();
    kernelExecuteCell.mockImplementation((opts, onLog) => {
      onLog('x');
      return cancel;
    });
    const { rerender } = render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: UUID, name: 'nb1', created_at: '2026-01-01' }}
      />
    );
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    fireEvent.click(screen.getAllByTestId(/^code-change-/)[0]);
    await act(async () => {
      fireEvent.click(screen.getByText('Run All'));
    });
    await screen.findByText('Stop');
    // Switch notebooks -> should cancel the previous kernel.
    const UUID2 = '87654321-4321-4321-4321-cba987654321';
    rerender(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: UUID2, name: 'nb2', created_at: '2026-02-01' }}
      />
    );
    expect(cancel).toHaveBeenCalled();
  });

  // ─── AI models discovery flattening ─────────────────────────────────────────
  it('flattens AI model discovery response into provider/model list', async () => {
    getNotebookAIModels.mockResolvedValue({
      data: {
        data: {
          anthropic: [{ provider: 'anthropic', models: ['claude-a', 'claude-b'] }],
          openai: [{ provider: 'openai', models: ['gpt-x'] }],
          grok: 'not-an-array', // exercises the Array.isArray guard
        },
      },
    });
    render(<NotebookEditor {...defaultProps} />);
    await waitFor(() => expect(getNotebookAIModels).toHaveBeenCalled());
    // Component renders normally (models are passed to CellAIPrompt internally).
    expect(screen.getByText(/my_notebook/)).toBeInTheDocument();
  });

  // ─── resetNotebook (toolbar Reset) ──────────────────────────────────────────
  it('Reset button restores defaults, clears name and outputs', async () => {
    kernelExecuteCell.mockImplementation(makeKernel('success'));
    render(<NotebookEditor {...defaultProps} />);
    // run a cell to create outputs first
    await act(async () => {
      fireEvent.click(screen.getAllByTestId(/^code-run-/)[0]);
    });
    await screen.findByText('Clear');
    fireEvent.click(screen.getByTitle('Reset notebook to defaults'));
    expect(toast.success).toHaveBeenCalledWith('Notebook reset to defaults');
    expect(localStorage.getItem('aziron_notebook_name_v2')).toBe('my_notebook');
    // outputs cleared -> Clear button gone
    await waitFor(() => expect(screen.queryByText('Clear')).not.toBeInTheDocument());
  });

  // ─── name editor focus/select effect (editingName) ──────────────────────────
  it('selects the name input text when entering edit mode', () => {
    const selectSpy = vi
      .spyOn(HTMLInputElement.prototype, 'select')
      .mockImplementation(() => {});
    render(<NotebookEditor {...defaultProps} />);
    fireEvent.click(screen.getByTitle('Click to rename'));
    expect(selectSpy).toHaveBeenCalled();
    selectSpy.mockRestore();
  });

  // ─── ipynb mapping (markdown + code) + ipynb save round-trip ─────────────────
  it('maps ipynb cells (markdown + code) and round-trips to .ipynb on save', async () => {
    const ipynb = JSON.stringify({
      cells: [
        { cell_type: 'markdown', source: ['# Title\n', 'body'], metadata: {} },
        { cell_type: 'code', source: 'print(1)', metadata: {} },
        { cell_type: 'raw', source: 'ignored', metadata: {} },
      ],
      metadata: { kernelspec: { name: 'python3' } },
      nbformat: 4,
      nbformat_minor: 5,
    });
    getNotebookContent.mockResolvedValue({ data: { content: ipynb } });
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: UUID, name: 'demo', created_at: '2026-01-01' }}
      />
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('.ipynb'))
    );
    // raw cell filtered out -> 1 md + 1 code
    expect(screen.getAllByTestId(/^(code|md)-cell-/).length).toBe(2);

    // Save -> should serialize ipynb JSON including original metadata.
    await act(async () => {
      fireEvent.click(screen.getByText('Save'));
    });
    await waitFor(() => {
      const content = updateNotebookContent.mock.calls.at(-1)[1];
      expect(content).toContain('"kernelspec"');
      expect(content).toContain('"nbformat"');
    });
  });

  // ─── run-all over ipynb notebook saves ipynb content before running ──────────
  it('run-all on an ipynb notebook saves ipynb content first', async () => {
    kernelExecuteCell.mockImplementation(makeKernel('success'));
    const ipynb = JSON.stringify({
      cells: [{ cell_type: 'code', source: 'print(1)', metadata: {} }],
      metadata: {},
      nbformat: 4,
      nbformat_minor: 5,
    });
    getNotebookContent.mockResolvedValue({ data: { content: ipynb } });
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: UUID, name: 'demo', created_at: '2026-01-01' }}
      />
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('.ipynb'))
    );
    await act(async () => {
      fireEvent.click(screen.getByText('Run All'));
    });
    await waitFor(() => {
      const content = updateNotebookContent.mock.calls.at(-1)[1];
      expect(content).toContain('"nbformat"');
    });
  });

  // ─── run-all cancellation mid-loop (handleStop during run) ───────────────────
  it('cancelled run-all does not toast success or error', async () => {
    let stopFns = [];
    // First cell: report a log then leave it pending; we stop before it resolves.
    kernelExecuteCell.mockImplementation((opts, onLog) => {
      onLog('partial');
      const fn = vi.fn();
      stopFns.push(fn);
      return fn;
    });
    render(
      <NotebookEditor
        {...defaultProps}
        initialNotebook={{ id: UUID, name: 'nb', created_at: '2026-01-01' }}
      />
    );
    await waitFor(() => expect(getNotebookContent).toHaveBeenCalled());
    fireEvent.click(screen.getAllByTestId(/^code-change-/)[0]);
    await act(async () => {
      fireEvent.click(screen.getByText('Run All'));
    });
    const stopBtn = await screen.findByText('Stop');
    toast.success.mockClear();
    toast.error.mockClear();
    await act(async () => {
      fireEvent.click(stopBtn);
    });
    // Cancelled path: neither success nor failure toast for the batch.
    expect(toast.success).not.toHaveBeenCalledWith('Run complete');
    expect(toast.error).not.toHaveBeenCalledWith(expect.stringContaining('Run failed'));
  });

  // ─── handleRunCell ignores non-code or empty cells ──────────────────────────
  it('running an empty/markdown cell is a no-op (no kernel call)', () => {
    render(<NotebookEditor {...defaultProps} />);
    kernelExecuteCell.mockClear();
    // markdown cells have no run button; ensure code cell with empty source no-ops.
    // Default code cell has source, so make a fresh empty code cell via toolbar.
    const addCodeToolbar = screen.getAllByText('Code')[0];
    fireEvent.click(addCodeToolbar);
    // The newly added cell has empty source; find its run button (last one).
    const runBtns = screen.getAllByTestId(/^code-run-/);
    const lastRun = runBtns[runBtns.length - 1];
    fireEvent.click(lastRun);
    expect(kernelExecuteCell).not.toHaveBeenCalled();
  });
});
