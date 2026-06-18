import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { JupyterPanel } from '../JupyterPanel';
import { NotebookEditor } from '../NotebookEditor';

// JupyterPanel is a thin re-export of NotebookEditor. We mock the same heavy
// dependency graph NotebookEditor pulls in so the smoke render stays cheap.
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

const defaultProps = {
  token: 'test-token',
  initialNotebook: null,
  historyContainerRef: { current: null },
  onHistoryOpenChange: vi.fn(),
};

describe('JupyterPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('re-exports NotebookEditor as JupyterPanel', () => {
    expect(JupyterPanel).toBe(NotebookEditor);
  });

  it('is a defined function component', () => {
    expect(typeof JupyterPanel).toBe('function');
  });

  it('renders the notebook editor surface without throwing', () => {
    render(<JupyterPanel {...defaultProps} />);
    expect(screen.getByText(/my_notebook/)).toBeInTheDocument();
  });

  it('renders the Run All control', () => {
    render(<JupyterPanel {...defaultProps} />);
    expect(screen.getByText('Run All')).toBeInTheDocument();
  });
});
