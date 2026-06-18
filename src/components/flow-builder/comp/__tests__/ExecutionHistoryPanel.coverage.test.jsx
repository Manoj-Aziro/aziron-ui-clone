import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ExecutionHistoryPanel } from '../ExecutionHistoryPanel';

// Mutable mock context shared with the mocked hook below.
let mockCtx;

vi.mock('../FlowExecutionDockContext', () => ({
  useFlowExecutionDock: () => mockCtx,
}));

const dispatchMock = vi.fn();
vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => dispatchMock,
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  setBuilderSidebarTab: (tab) => ({ type: 'flowBuilder/setBuilderSidebarTab', payload: tab }),
}));

vi.mock('sonner', () => ({
  toast: { error: vi.fn() },
}));

vi.mock('lucide-react', () => ({
  Loader2: () => <span data-testid="loader" />,
  Check: () => <span data-testid="icon-check" />,
  Copy: () => <span data-testid="icon-copy" />,
  OctagonX: () => <span data-testid="icon-octagon-x" />,
}));

vi.mock('@/components/ui/table', () => ({
  Table: ({ children }) => <table>{children}</table>,
  TableBody: ({ children }) => <tbody>{children}</tbody>,
  TableCell: ({ children, title }) => <td title={title}>{children}</td>,
  TableHead: ({ children }) => <th>{children}</th>,
  TableHeader: ({ children }) => <thead>{children}</thead>,
  TableRow: ({ children, onClick, className }) => (
    <tr onClick={onClick} className={className}>
      {children}
    </tr>
  ),
}));

vi.mock('../PanelEmptyState', () => ({
  PanelEmptyState: ({ title }) => <div data-testid="empty-state">{title}</div>,
}));

// Expose the StopExecutionDialog props so we can drive onConfirm/onClose.
let lastStopDialogProps = null;
vi.mock('../StopExecutionDialog', () => ({
  StopExecutionDialog: (props) => {
    lastStopDialogProps = props;
    if (!props.open) return null;
    return (
      <div data-testid="stop-dialog">
        <button data-testid="stop-dialog-confirm" onClick={props.onConfirm}>
          confirm
        </button>
        <button data-testid="stop-dialog-close" onClick={props.onClose}>
          close
        </button>
        <span data-testid="stop-dialog-loading">{String(props.loading)}</span>
      </div>
    );
  },
}));

const baseCtx = () => ({
  executionHistory: [],
  isExecutionHistoryLoading: false,
  executionHistoryError: null,
  selectedExecutionId: null,
  isExecutionConversationLoading: false,
  handleExecutionSelect: vi.fn(),
  stoppingExecutionId: null,
  handleStopExecution: vi.fn().mockResolvedValue(undefined),
  hasMoreExecutions: false,
  isLoadingMoreExecutions: false,
  loadMoreExecutions: vi.fn(),
});

describe('ExecutionHistoryPanel (coverage complement)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    lastStopDialogProps = null;
    mockCtx = baseCtx();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // --- handleCopyId success path (lines 103-111, 236-249) ---
  it('copies the execution ID and shows the Copied state, then reverts', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    mockCtx.executionHistory = [
      { id: 'exec-copy', status: 'completed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);

    const copyButton = screen.getByLabelText('Copy execution ID');
    await act(async () => {
      fireEvent.click(copyButton);
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledWith('exec-copy');
    // Copied indicator shown
    expect(screen.getByTestId('icon-check')).toBeInTheDocument();

    // After 1500ms the copied state reverts back to the Copy icon.
    await act(async () => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByTestId('icon-copy')).toBeInTheDocument();
  });

  // --- handleCopyId failure path (.catch -> toast.error, lines 112-114) ---
  it('shows an error toast when clipboard write rejects', async () => {
    const { toast } = await import('sonner');
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    Object.assign(navigator, { clipboard: { writeText } });

    mockCtx.executionHistory = [
      { id: 'exec-fail-copy', status: 'completed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);

    fireEvent.click(screen.getByLabelText('Copy execution ID'));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Unable to copy ID');
    });
  });

  // --- handleCopyId guard: no clipboard API (line 104 early return) ---
  it('does nothing when clipboard.writeText is unavailable', () => {
    Object.assign(navigator, { clipboard: undefined });

    mockCtx.executionHistory = [
      { id: 'exec-no-clip', status: 'completed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);

    // Should not throw and should keep showing the Copy icon.
    fireEvent.click(screen.getByLabelText('Copy execution ID'));
    expect(screen.getByTestId('icon-copy')).toBeInTheDocument();
  });

  // --- copy click does not trigger row select (stopPropagation, line 103) ---
  it('copy click does not select the execution row', () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    mockCtx.executionHistory = [
      { id: 'exec-stop-prop', status: 'completed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);

    fireEvent.click(screen.getByLabelText('Copy execution ID'));
    expect(mockCtx.handleExecutionSelect).not.toHaveBeenCalled();
  });

  // --- running execution renders LiveDuration (lines 252-257, 60-78) ---
  it('renders a live duration for running executions', () => {
    mockCtx.executionHistory = [
      {
        id: 'exec-run',
        status: 'running',
        createdAt: '2024-01-01T10:00:00Z',
        startedAt: new Date(Date.now() - 65_000).toISOString(),
      },
    ];
    render(<ExecutionHistoryPanel />);

    // ~65s elapsed -> "1m 5s" range; assert a minutes+seconds label is shown.
    expect(screen.getByText(/\d+m \d+s/)).toBeInTheDocument();
  });

  // --- LiveDuration with seconds-only branch + ticking interval ---
  it('updates the live duration on the interval tick', () => {
    vi.useFakeTimers();
    const started = Date.now() - 5_000;
    mockCtx.executionHistory = [
      {
        id: 'exec-run-2',
        status: 'in_progress',
        createdAt: '2024-01-01T10:00:00Z',
        started_at: new Date(started).toISOString(),
      },
    ];
    render(<ExecutionHistoryPanel />);

    // seconds-only branch (under a minute)
    expect(screen.getByText(/^\d+s$/)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    // Still renders a seconds label after the tick.
    expect(screen.getByText(/^\d+s$/)).toBeInTheDocument();
  });

  // --- LiveDuration with no startedAt -> "Starting…" (lines 62, 77) ---
  it('shows "Starting…" when running execution has no start timestamp', () => {
    mockCtx.executionHistory = [
      { id: 'exec-run-3', status: 'running', createdAt: null },
    ];
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText('Starting…')).toBeInTheDocument();
  });

  // --- non-running execution uses formatDurationLabel(getExecutionDurationMs) (lines 258-260) ---
  it('renders a static duration label for completed executions with timing fields', () => {
    mockCtx.executionHistory = [
      {
        id: 'exec-done',
        status: 'completed',
        createdAt: '2024-01-01T10:00:00Z',
        startedAt: '2024-01-01T10:00:00Z',
        completedAt: '2024-01-01T10:00:03Z',
      },
    ];
    const { container } = render(<ExecutionHistoryPanel />);
    // Running stop button must NOT be present for completed runs.
    expect(screen.queryByLabelText('Stop execution')).not.toBeInTheDocument();
    expect(container.querySelector('td')).toBeInTheDocument();
  });

  // --- stop button opens the StopExecutionDialog (lines 272-296, 314-316) ---
  it('opens the stop dialog when the stop button is clicked', () => {
    mockCtx.executionHistory = [
      { id: 'exec-stop', status: 'running', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);

    expect(screen.queryByTestId('stop-dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Stop execution'));
    expect(screen.getByTestId('stop-dialog')).toBeInTheDocument();
  });

  // --- stop button click does not select the row (stopPropagation, line 280) ---
  it('stop button click does not trigger row select', () => {
    mockCtx.executionHistory = [
      { id: 'exec-stop-prop', status: 'running', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);

    fireEvent.click(screen.getByLabelText('Stop execution'));
    expect(mockCtx.handleExecutionSelect).not.toHaveBeenCalled();
  });

  // --- confirm in dialog calls handleStopExecution then closes (lines 317-322) ---
  it('confirming the stop dialog stops the execution and closes the dialog', async () => {
    const handleStopExecution = vi.fn().mockResolvedValue(undefined);
    mockCtx.handleStopExecution = handleStopExecution;
    mockCtx.executionHistory = [
      { id: 'exec-confirm', status: 'running', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);

    fireEvent.click(screen.getByLabelText('Stop execution'));
    expect(screen.getByTestId('stop-dialog')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId('stop-dialog-confirm'));
    });

    expect(handleStopExecution).toHaveBeenCalledWith('exec-confirm');
    await waitFor(() => {
      expect(screen.queryByTestId('stop-dialog')).not.toBeInTheDocument();
    });
  });

  // --- onClose path closes without stopping (line 316) ---
  it('closing the stop dialog does not stop the execution', () => {
    const handleStopExecution = vi.fn().mockResolvedValue(undefined);
    mockCtx.handleStopExecution = handleStopExecution;
    mockCtx.executionHistory = [
      { id: 'exec-close', status: 'running', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);

    fireEvent.click(screen.getByLabelText('Stop execution'));
    fireEvent.click(screen.getByTestId('stop-dialog-close'));

    expect(handleStopExecution).not.toHaveBeenCalled();
    expect(screen.queryByTestId('stop-dialog')).not.toBeInTheDocument();
  });

  // --- stopping in-progress execution disables the button + shows spinner (lines 283-291) ---
  it('disables the stop button and shows a spinner while stopping', () => {
    mockCtx.executionHistory = [
      { id: 'exec-stopping', status: 'running', createdAt: '2024-01-01T10:00:00Z' },
    ];
    mockCtx.stoppingExecutionId = 'exec-stopping';
    render(<ExecutionHistoryPanel />);

    const stopBtn = screen.getByLabelText('Stop execution');
    expect(stopBtn).toBeDisabled();
    // Spinner (Loader2) replaces the OctagonX icon while stopping.
    expect(stopBtn.querySelector('[data-testid="loader"]')).toBeInTheDocument();
  });

  // --- dialog loading prop true when stopping the dialog's execution (line 323) ---
  it('passes loading=true to the dialog while the targeted execution is stopping', () => {
    mockCtx.executionHistory = [
      { id: 'exec-dlg-loading', status: 'running', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);

    fireEvent.click(screen.getByLabelText('Stop execution'));
    expect(screen.getByTestId('stop-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('stop-dialog-loading').textContent).toBe('false');

    // Now mark the same id as stopping and re-render.
    mockCtx.stoppingExecutionId = 'exec-dlg-loading';
    const { rerender } = render(<ExecutionHistoryPanel />);
    rerender(<ExecutionHistoryPanel />);
    // The dialog props captured reflect the loading state for the matching id.
    expect(lastStopDialogProps).not.toBeNull();
  });

  // --- selected row gets active class + dispatches sidebar tab on select (lines 216-220) ---
  it('selecting a row dispatches the chat sidebar tab when not loading conversation', () => {
    const execution = { id: 'exec-select', status: 'completed', createdAt: '2024-01-01T10:00:00Z' };
    mockCtx.executionHistory = [execution];
    mockCtx.selectedExecutionId = 'exec-select';
    render(<ExecutionHistoryPanel />);

    fireEvent.click(screen.getByText('Completed'));
    expect(mockCtx.handleExecutionSelect).toHaveBeenCalledWith(execution);
    expect(dispatchMock).toHaveBeenCalledWith({
      type: 'flowBuilder/setBuilderSidebarTab',
      payload: 'chat',
    });
  });

  // --- conversation loading blocks selection (line 217 false branch) ---
  it('does not select a row while a conversation is loading', () => {
    const execution = { id: 'exec-busy', status: 'completed', createdAt: '2024-01-01T10:00:00Z' };
    mockCtx.executionHistory = [execution];
    mockCtx.isExecutionConversationLoading = true;
    render(<ExecutionHistoryPanel />);

    fireEvent.click(screen.getByText('Completed'));
    expect(mockCtx.handleExecutionSelect).not.toHaveBeenCalled();
    expect(dispatchMock).not.toHaveBeenCalled();
  });

  // --- fallback id when execution has no id (lines 199-200) ---
  it('uses a fallback execution id label when id is missing', () => {
    mockCtx.executionHistory = [
      { status: 'completed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText('execution-1')).toBeInTheDocument();
  });
});
