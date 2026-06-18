import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ExecutionHistoryPanel } from '../ExecutionHistoryPanel';

// Mock context
let mockCtx = {
  executionHistory: [],
  isExecutionHistoryLoading: false,
  executionHistoryError: null,
  selectedExecutionId: null,
  isExecutionConversationLoading: false,
  handleExecutionSelect: vi.fn(),
  stoppingExecutionId: null,
  handleStopExecution: vi.fn(),
  hasMoreExecutions: false,
  isLoadingMoreExecutions: false,
  loadMoreExecutions: vi.fn(),
};

vi.mock('../FlowExecutionDockContext', () => ({
  useFlowExecutionDock: () => mockCtx,
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => vi.fn(),
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  setBuilderSidebarTab: vi.fn(),
}));

vi.mock('lucide-react', () => ({
  Loader2: () => <span data-testid="loader" />,
  Square: () => <span data-testid="stop-icon" />,
  X: () => <span data-testid="x-icon" />,
  Check: () => <span data-testid="icon-check" />,
  Copy: () => <span data-testid="icon-copy" />,
  OctagonX: () => <span data-testid="icon-octagon-x" />,
}));

vi.mock('@/components/ui/table', () => ({
  Table: ({ children }) => <table>{children}</table>,
  TableBody: ({ children }) => <tbody>{children}</tbody>,
  TableCell: ({ children }) => <td>{children}</td>,
  TableHead: ({ children }) => <th>{children}</th>,
  TableHeader: ({ children }) => <thead>{children}</thead>,
  TableRow: ({ children, onClick }) => <tr onClick={onClick}>{children}</tr>,
}));

vi.mock('../PanelEmptyState', () => ({
  PanelEmptyState: ({ title }) => <div data-testid="empty-state">{title}</div>,
}));

vi.mock('../StopExecutionDialog', () => ({
  StopExecutionDialog: ({ open, onClose, onConfirm, loading }) =>
    open ? (
      <div data-testid="stop-dialog">
        <button onClick={onClose}>dialog-close</button>
        <button onClick={onConfirm} disabled={loading}>
          dialog-confirm
        </button>
      </div>
    ) : null,
}));

const mockToast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock('sonner', () => ({ toast: mockToast }));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <span>{children}</span>,
  TooltipContent: ({ children }) => <span>{children}</span>,
  TooltipTrigger: ({ children }) => <span>{children}</span>,
  TooltipProvider: ({ children }) => <span>{children}</span>,
}));

describe('ExecutionHistoryPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCtx = {
      executionHistory: [],
      isExecutionHistoryLoading: false,
      executionHistoryError: null,
      selectedExecutionId: null,
      isExecutionConversationLoading: false,
      handleExecutionSelect: vi.fn(),
      stoppingExecutionId: null,
      handleStopExecution: vi.fn(),
      hasMoreExecutions: false,
      isLoadingMoreExecutions: false,
      loadMoreExecutions: vi.fn(),
    };
  });

  it('shows loading state', () => {
    mockCtx.isExecutionHistoryLoading = true;
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText(/Loading execution history/)).toBeInTheDocument();
  });

  it('shows empty state when no executions', () => {
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText(/no execution history/i)).toBeInTheDocument();
  });

  it('shows error message', () => {
    mockCtx.executionHistoryError = 'Failed to load';
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText('Failed to load')).toBeInTheDocument();
  });

  it('renders execution history table', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'completed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText('Date & Time')).toBeInTheDocument();
    expect(screen.getByText('Status')).toBeInTheDocument();
  });

  it('shows stop button for running executions', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'running', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);
    expect(screen.getByLabelText('Stop execution')).toBeInTheDocument();
  });

  it('calls handleExecutionSelect when row is clicked', () => {
    const execution = { id: 'exec-1', status: 'completed', createdAt: '2024-01-01T10:00:00Z' };
    mockCtx.executionHistory = [execution];
    render(<ExecutionHistoryPanel />);

    fireEvent.click(screen.getByText('Completed'));
    expect(mockCtx.handleExecutionSelect).toHaveBeenCalledWith(execution);
  });

  it('shows loading more indicator', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'completed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    mockCtx.isLoadingMoreExecutions = true;
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText(/Loading more executions/)).toBeInTheDocument();
  });

  it('calls loadMoreExecutions when scrolled near bottom', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'completed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    mockCtx.hasMoreExecutions = true;
    mockCtx.isLoadingMoreExecutions = false;

    const { container } = render(<ExecutionHistoryPanel />);
    const scrollContainer = container.querySelector('.overflow-y-auto');

    // Simulate scroll near bottom
    Object.defineProperty(scrollContainer, 'scrollHeight', { value: 500, configurable: true });
    Object.defineProperty(scrollContainer, 'scrollTop', { value: 350, configurable: true });
    Object.defineProperty(scrollContainer, 'clientHeight', { value: 100, configurable: true });

    fireEvent.scroll(scrollContainer);

    expect(mockCtx.loadMoreExecutions).toHaveBeenCalled();
  });

  it('does not call loadMoreExecutions when not near bottom', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'completed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    mockCtx.hasMoreExecutions = true;

    const { container } = render(<ExecutionHistoryPanel />);
    const scrollContainer = container.querySelector('.overflow-y-auto');

    // Simulate scroll NOT near bottom
    Object.defineProperty(scrollContainer, 'scrollHeight', { value: 500, configurable: true });
    Object.defineProperty(scrollContainer, 'scrollTop', { value: 0, configurable: true });
    Object.defineProperty(scrollContainer, 'clientHeight', { value: 100, configurable: true });

    fireEvent.scroll(scrollContainer);

    expect(mockCtx.loadMoreExecutions).not.toHaveBeenCalled();
  });

  it('does not call loadMoreExecutions when already loading', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'completed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    mockCtx.hasMoreExecutions = true;
    mockCtx.isLoadingMoreExecutions = true;

    const { container } = render(<ExecutionHistoryPanel />);
    const scrollContainer = container.querySelector('.overflow-y-auto');

    Object.defineProperty(scrollContainer, 'scrollHeight', { value: 500, configurable: true });
    Object.defineProperty(scrollContainer, 'scrollTop', { value: 350, configurable: true });
    Object.defineProperty(scrollContainer, 'clientHeight', { value: 100, configurable: true });

    fireEvent.scroll(scrollContainer);

    expect(mockCtx.loadMoreExecutions).not.toHaveBeenCalled();
  });

  it('does not call loadMoreExecutions when no more executions', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'completed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    mockCtx.hasMoreExecutions = false;

    const { container } = render(<ExecutionHistoryPanel />);
    const scrollContainer = container.querySelector('.overflow-y-auto');

    Object.defineProperty(scrollContainer, 'scrollHeight', { value: 500, configurable: true });
    Object.defineProperty(scrollContainer, 'scrollTop', { value: 350, configurable: true });
    Object.defineProperty(scrollContainer, 'clientHeight', { value: 100, configurable: true });

    fireEvent.scroll(scrollContainer);

    expect(mockCtx.loadMoreExecutions).not.toHaveBeenCalled();
  });

  // --- formatExecutionTimestamp branches ---

  it('shows "Unknown time" when createdAt is null', () => {
    mockCtx.executionHistory = [{ id: 'exec-1', status: 'completed', createdAt: null }];
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText('Unknown time')).toBeInTheDocument();
  });

  it('shows raw value when createdAt is an invalid date string', () => {
    mockCtx.executionHistory = [{ id: 'exec-1', status: 'completed', createdAt: 'not-a-date' }];
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText('not-a-date')).toBeInTheDocument();
  });

  // --- formatExecutionStatus branches ---

  it('shows "Unknown" when status is null', () => {
    mockCtx.executionHistory = [{ id: 'exec-1', status: null, createdAt: '2024-01-01T10:00:00Z' }];
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText('Unknown')).toBeInTheDocument();
  });

  it('shows "Stopped" for cancelled status', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'cancelled', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText('Stopped')).toBeInTheDocument();
  });

  it('shows "Failed" for failed status', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'failed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });

  it('shows "Failed" for error status', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'error', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);
    // "error" status gets the failed CSS class and renders as "Error"
    expect(screen.getByText('Error')).toBeInTheDocument();
    expect(
      document.querySelector('.flow-builder__execution-status-chip--failed')
    ).toBeInTheDocument();
  });

  it('shows "Running" for in_progress status', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'in_progress', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText('In Progress')).toBeInTheDocument();
  });

  it('shows idle chip class for unknown status value', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'idle', createdAt: '2024-01-01T10:00:00Z' },
    ];
    const { container } = render(<ExecutionHistoryPanel />);
    expect(
      container.querySelector('.flow-builder__execution-status-chip--idle')
    ).toBeInTheDocument();
  });

  it('shows succeeded chip class as completed', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'succeeded', createdAt: '2024-01-01T10:00:00Z' },
    ];
    const { container } = render(<ExecutionHistoryPanel />);
    expect(
      container.querySelector('.flow-builder__execution-status-chip--completed')
    ).toBeInTheDocument();
  });

  it('falls back to "execution-N" label when id is missing', () => {
    mockCtx.executionHistory = [{ status: 'completed', createdAt: '2024-01-01T10:00:00Z' }];
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText('execution-1')).toBeInTheDocument();
  });

  it('does not select a row while a conversation is loading', () => {
    const execution = { id: 'exec-1', status: 'completed', createdAt: '2024-01-01T10:00:00Z' };
    mockCtx.executionHistory = [execution];
    mockCtx.isExecutionConversationLoading = true;
    render(<ExecutionHistoryPanel />);
    fireEvent.click(screen.getByText('Completed'));
    expect(mockCtx.handleExecutionSelect).not.toHaveBeenCalled();
  });

  // --- copy ID ---

  it('copies the execution id to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue();
    Object.assign(navigator, { clipboard: { writeText } });
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'completed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);
    fireEvent.click(screen.getByLabelText('Copy execution ID'));
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith('exec-1');
  });

  it('toasts when the clipboard write rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    Object.assign(navigator, { clipboard: { writeText } });
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'completed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);
    fireEvent.click(screen.getByLabelText('Copy execution ID'));
    await Promise.resolve();
    await Promise.resolve();
    expect(mockToast.error).toHaveBeenCalledWith('Unable to copy ID');
  });

  it('does nothing on copy when clipboard API is unavailable', () => {
    Object.assign(navigator, { clipboard: undefined });
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'completed', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);
    // Should not throw
    fireEvent.click(screen.getByLabelText('Copy execution ID'));
    expect(mockToast.error).not.toHaveBeenCalled();
  });

  // --- LiveDuration ---

  it('renders a live duration for running executions with a startedAt', () => {
    mockCtx.executionHistory = [
      {
        id: 'exec-1',
        status: 'running',
        createdAt: '2024-01-01T10:00:00Z',
        startedAt: new Date(Date.now() - 5000).toISOString(),
      },
    ];
    render(<ExecutionHistoryPanel />);
    // LiveDuration renders elapsed seconds
    expect(screen.getByText(/\ds/)).toBeInTheDocument();
  });

  it('renders "Starting…" for running executions without a valid startedAt', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'running', createdAt: 'not-a-date' },
    ];
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText(/Starting/)).toBeInTheDocument();
  });

  it('renders minutes in live duration when elapsed exceeds 60s', () => {
    mockCtx.executionHistory = [
      {
        id: 'exec-1',
        status: 'running',
        createdAt: '2024-01-01T10:00:00Z',
        started_at: new Date(Date.now() - 125000).toISOString(),
      },
    ];
    render(<ExecutionHistoryPanel />);
    expect(screen.getByText(/\dm /)).toBeInTheDocument();
  });

  // --- Stop dialog ---

  it('opens the stop dialog and confirms the stop', async () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'running', createdAt: '2024-01-01T10:00:00Z' },
    ];
    mockCtx.handleStopExecution = vi.fn().mockResolvedValue();
    render(<ExecutionHistoryPanel />);

    fireEvent.click(screen.getByLabelText('Stop execution'));
    expect(screen.getByTestId('stop-dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByText('dialog-confirm'));
    await Promise.resolve();
    expect(mockCtx.handleStopExecution).toHaveBeenCalledWith('exec-1');
  });

  it('closes the stop dialog without stopping', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'running', createdAt: '2024-01-01T10:00:00Z' },
    ];
    render(<ExecutionHistoryPanel />);
    fireEvent.click(screen.getByLabelText('Stop execution'));
    fireEvent.click(screen.getByText('dialog-close'));
    expect(screen.queryByTestId('stop-dialog')).not.toBeInTheDocument();
  });

  it('shows the spinner on the stop button while stopping', () => {
    mockCtx.executionHistory = [
      { id: 'exec-1', status: 'running', createdAt: '2024-01-01T10:00:00Z' },
    ];
    mockCtx.stoppingExecutionId = 'exec-1';
    render(<ExecutionHistoryPanel />);
    expect(screen.getByLabelText('Stop execution')).toBeDisabled();
  });
});
