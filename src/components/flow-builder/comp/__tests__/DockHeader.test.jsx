import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DockHeader } from '../DockHeader';

// Mock context
let mockCtx = {
  open: true,
  onOpenChange: vi.fn(),
  activeView: 'logs',
  onViewChange: vi.fn(),
  fetchExecutionHistory: vi.fn(),
  isExecutionHistoryLoading: false,
  flowExecution: null,
};

vi.mock('../FlowExecutionDockContext', () => ({
  useFlowExecutionDock: () => mockCtx,
}));

vi.mock('lucide-react', () => ({
  Loader2: () => <span data-testid="loader" />,
  ChevronDown: () => <span data-testid="chevron-down" />,
  ChevronRight: () => <span data-testid="chevron-right" />,
  TerminalSquare: () => <span data-testid="terminal" />,
  RefreshCw: () => <span data-testid="refresh" />,
}));

vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ children, onValueChange }) => (
    <div data-onvaluechange={onValueChange ? 'true' : 'false'}>{children}</div>
  ),
  TabsList: ({ children }) => <div>{children}</div>,
  TabsTrigger: ({ children, value }) => (
    <button data-testid={`tab-${value}`} data-value={value}>
      {children}
    </button>
  ),
}));

describe('DockHeader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCtx = {
      open: true,
      onOpenChange: vi.fn(),
      activeView: 'logs',
      onViewChange: vi.fn(),
      fetchExecutionHistory: vi.fn(),
      isExecutionHistoryLoading: false,
      flowExecution: null,
    };
  });

  it('renders tabs for logs and history', () => {
    render(<DockHeader />);
    expect(screen.getByText('Logs')).toBeInTheDocument();
    expect(screen.getByText('History')).toBeInTheDocument();
  });

  it('toggles panel open/close', () => {
    render(<DockHeader />);
    fireEvent.click(screen.getByLabelText('Collapse panel'));
    expect(mockCtx.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('shows refresh button only on history tab', () => {
    mockCtx.activeView = 'history';
    render(<DockHeader />);
    expect(screen.getByLabelText('Refresh history')).toBeInTheDocument();
  });

  it('shows Running badge when flow is running', () => {
    mockCtx.flowExecution = { flowStatus: 'running' };
    render(<DockHeader />);
    expect(screen.getByText('Running')).toBeInTheDocument();
  });

  it('shows Done badge when flow is completed', () => {
    mockCtx.flowExecution = { flowStatus: 'completed' };
    render(<DockHeader />);
    expect(screen.getByText('Done')).toBeInTheDocument();
  });

  it('shows Failed badge when flow fails', () => {
    mockCtx.flowExecution = { flowStatus: 'failed' };
    render(<DockHeader />);
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });

  it('shows Running badge for in_progress status', () => {
    mockCtx.flowExecution = { flowStatus: 'in_progress' };
    render(<DockHeader />);
    expect(screen.getByText('Running')).toBeInTheDocument();
  });

  it('shows Running badge for processing status', () => {
    mockCtx.flowExecution = { flowStatus: 'processing' };
    render(<DockHeader />);
    expect(screen.getByText('Running')).toBeInTheDocument();
  });

  it('shows Done badge for success status', () => {
    mockCtx.flowExecution = { flowStatus: 'success' };
    render(<DockHeader />);
    expect(screen.getByText('Done')).toBeInTheDocument();
  });

  it('shows Done badge for succeeded status', () => {
    mockCtx.flowExecution = { flowStatus: 'succeeded' };
    render(<DockHeader />);
    expect(screen.getByText('Done')).toBeInTheDocument();
  });

  it('shows Failed badge for error status', () => {
    mockCtx.flowExecution = { flowStatus: 'error' };
    render(<DockHeader />);
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });

  it('shows duration in seconds when events < 1 minute', () => {
    mockCtx.flowExecution = {
      flowStatus: 'completed',
      events: [{ timestamp: '2024-01-01T10:00:00Z' }, { timestamp: '2024-01-01T10:00:45Z' }],
    };
    render(<DockHeader />);
    expect(screen.getByText('Done · 45s')).toBeInTheDocument();
  });

  it('shows duration in minutes when events >= 1 minute', () => {
    mockCtx.flowExecution = {
      flowStatus: 'completed',
      events: [{ timestamp: '2024-01-01T10:00:00Z' }, { timestamp: '2024-01-01T10:05:30Z' }],
    };
    render(<DockHeader />);
    expect(screen.getByText('Done · 5m 30s')).toBeInTheDocument();
  });

  it('shows duration in hours when events >= 1 hour', () => {
    mockCtx.flowExecution = {
      flowStatus: 'completed',
      events: [{ timestamp: '2024-01-01T10:00:00Z' }, { timestamp: '2024-01-01T12:30:00Z' }],
    };
    render(<DockHeader />);
    expect(screen.getByText('Done · 2h 30m')).toBeInTheDocument();
  });

  it('returns null for idle status', () => {
    mockCtx.flowExecution = { flowStatus: 'idle' };
    render(<DockHeader />);
    expect(screen.queryByText('Running')).not.toBeInTheDocument();
    expect(screen.queryByText('Done')).not.toBeInTheDocument();
  });

  it('handles invalid events array', () => {
    mockCtx.flowExecution = {
      flowStatus: 'completed',
      events: [{ timestamp: '2024-01-01T10:00:00Z' }],
    };
    render(<DockHeader />);
    expect(screen.getByText('Done')).toBeInTheDocument();
  });

  it('returns null for unknown status', () => {
    mockCtx.flowExecution = { flowStatus: 'unknown_status' };
    render(<DockHeader />);
    expect(screen.queryByText('Running')).not.toBeInTheDocument();
    expect(screen.queryByText('Done')).not.toBeInTheDocument();
    expect(screen.queryByText('Failed')).not.toBeInTheDocument();
  });

  it('expands the panel when collapsed and chevron clicked', () => {
    mockCtx.open = false;
    render(<DockHeader />);
    fireEvent.click(screen.getByLabelText('Expand panel'));
    expect(mockCtx.onOpenChange).toHaveBeenCalledWith(true);
  });

  it('invokes fetchExecutionHistory from the refresh button', () => {
    mockCtx.activeView = 'history';
    render(<DockHeader />);
    fireEvent.click(screen.getByLabelText('Refresh history'));
    expect(mockCtx.fetchExecutionHistory).toHaveBeenCalled();
  });

  it('disables the refresh button while history is loading', () => {
    mockCtx.activeView = 'history';
    mockCtx.isExecutionHistoryLoading = true;
    render(<DockHeader />);
    expect(screen.getByLabelText('Refresh history')).toBeDisabled();
  });

  it('tolerates missing onOpenChange callback', () => {
    mockCtx.onOpenChange = undefined;
    render(<DockHeader />);
    expect(() => fireEvent.click(screen.getByLabelText('Collapse panel'))).not.toThrow();
  });
});
