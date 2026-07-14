import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ExecutionLogsPanel } from '../ExecutionLogsPanel';

let mockFlowId = 'flow-1';
let mockFlowExecution = null;

vi.mock('../../useFlowBuilderContext', () => ({
  useFlowBuilderContext: () => ({ flowId: mockFlowId }),
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppSelector: (selector) =>
    selector({
      flowChat: {
        chats: {
          [mockFlowId || 'flow-1']: { flowExecution: mockFlowExecution },
        },
      },
    }),
}));

vi.mock('../../utils', () => ({
  formatLogTime: (ts) => (ts ? `T:${ts}` : '—'),
  getLogDotClass: (eventType) => (eventType === 'error' ? 'bg-red-500' : 'bg-emerald-500'),
}));

vi.mock('lucide-react', () => ({
  TerminalSquare: () => <span data-testid="terminal-icon" />,
}));

vi.mock('@/components/ui/table', () => ({
  Table: ({ children }) => <table>{children}</table>,
  TableBody: ({ children }) => <tbody>{children}</tbody>,
  TableCell: ({ children, title }) => <td title={title}>{children}</td>,
  TableHead: ({ children }) => <th>{children}</th>,
  TableHeader: ({ children }) => <thead>{children}</thead>,
  TableRow: ({ children }) => <tr>{children}</tr>,
}));

vi.mock('../PanelEmptyState', () => ({
  PanelEmptyState: ({ title, description }) => (
    <div data-testid="empty-state">
      <span>{title}</span>
      <span>{description}</span>
    </div>
  ),
}));

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

describe('ExecutionLogsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFlowId = 'flow-1';
    mockFlowExecution = null;
  });

  it('shows empty state when no logs', () => {
    render(<ExecutionLogsPanel />);
    expect(screen.getByTestId('empty-state')).toBeInTheDocument();
    expect(screen.getByText('No logs yet')).toBeInTheDocument();
  });

  it('shows empty state description', () => {
    render(<ExecutionLogsPanel />);
    expect(screen.getByText(/Run this flow once/)).toBeInTheDocument();
  });

  it('renders log table when events exist', () => {
    mockFlowExecution = {
      executionId: 'exec-abc-123',
      events: [
        {
          id: '1',
          executionId: 'exec-abc-123',
          timestamp: '10:00:00',
          eventType: 'info',
          nodeName: 'NodeA',
          message: 'Started',
        },
      ],
    };
    render(<ExecutionLogsPanel />);
    expect(screen.getByText('Execution ID')).toBeInTheDocument();
    expect(screen.getByText('Time')).toBeInTheDocument();
    expect(screen.getByText('Event')).toBeInTheDocument();
  });

  it('renders log row with node name and message', () => {
    mockFlowExecution = {
      executionId: 'exec-abc-123',
      events: [
        {
          id: '1',
          executionId: 'exec-abc-123',
          timestamp: '10:00:00',
          eventType: 'info',
          nodeName: 'NodeA',
          message: 'Started',
        },
      ],
    };
    render(<ExecutionLogsPanel />);
    expect(screen.getByText(/NodeA/)).toBeInTheDocument();
    expect(screen.getByText(/Started/)).toBeInTheDocument();
  });

  it('uses nodeId as fallback when nodeName is absent', () => {
    mockFlowExecution = {
      executionId: 'exec-abc-123',
      events: [
        {
          id: '2',
          executionId: 'exec-abc-123',
          timestamp: '10:00:01',
          eventType: 'info',
          nodeId: 'node-42',
          message: 'Done',
        },
      ],
    };
    render(<ExecutionLogsPanel />);
    expect(screen.getByText(/node-42/)).toBeInTheDocument();
  });

  it('falls back to "flow" when no nodeName or nodeId', () => {
    mockFlowExecution = {
      executionId: 'exec-abc-123',
      events: [
        {
          id: '3',
          executionId: 'exec-abc-123',
          timestamp: '10:00:02',
          eventType: 'info',
          message: 'Flow started',
        },
      ],
    };
    render(<ExecutionLogsPanel />);
    expect(screen.getByText(/\[flow\]/)).toBeInTheDocument();
  });

  it('applies error styling for error eventType', () => {
    mockFlowExecution = {
      executionId: 'exec-abc-123',
      events: [
        {
          id: '4',
          executionId: 'exec-abc-123',
          timestamp: '10:00:03',
          eventType: 'error',
          nodeName: 'NodeX',
          message: 'Something failed',
        },
      ],
    };
    const { container } = render(<ExecutionLogsPanel />);
    expect(container.querySelector('.bg-red-500')).toBeInTheDocument();
  });

  it('shows short executionId from event', () => {
    mockFlowExecution = {
      executionId: 'exec-abc-123-xyz',
      events: [
        {
          id: '5',
          executionId: 'execabc123xyz',
          timestamp: '10:00:04',
          eventType: 'info',
          message: 'test',
        },
      ],
    };
    render(<ExecutionLogsPanel />);
    // Short ID = first 8 chars of executionId with dashes removed
    expect(screen.getAllByText('execabc1').length).toBeGreaterThan(0);
  });

  it('shows "—" when event has no executionId and no shortExecutionId', () => {
    mockFlowExecution = {
      executionId: null,
      events: [{ id: '6', timestamp: '10:00:05', eventType: 'info', message: 'No exec id' }],
    };
    const { container } = render(<ExecutionLogsPanel />);
    // executionId is null → shortExecutionId is null → should render "—"
    const tds = container.querySelectorAll('td');
    const dashCells = Array.from(tds).filter((td) => td.textContent.trim() === '—');
    expect(dashCells.length).toBeGreaterThan(0);
  });

  it('deduplicates events with same key', () => {
    const event = {
      id: '7',
      executionId: 'exec-1',
      timestamp: '10:00:06',
      eventType: 'info',
      message: 'dup',
    };
    mockFlowExecution = {
      executionId: 'exec-1',
      events: [event, event],
    };
    render(<ExecutionLogsPanel />);
    // Should render only one row
    expect(screen.getAllByText(/dup/).length).toBe(1);
  });

  it('uses nodeOutput.message when message is absent', () => {
    mockFlowExecution = {
      executionId: 'exec-abc-123',
      events: [
        {
          id: '8',
          executionId: 'exec-abc-123',
          timestamp: '10:00:07',
          eventType: 'info',
          nodeName: 'NodeB',
          nodeOutput: { message: 'Output msg' },
        },
      ],
    };
    render(<ExecutionLogsPanel />);
    expect(screen.getByText(/Output msg/)).toBeInTheDocument();
  });

  it('renders empty state when flowId is null', () => {
    mockFlowId = null;
    render(<ExecutionLogsPanel />);
    expect(screen.getByTestId('empty-state')).toBeInTheDocument();
  });

  it('deduplicates events without an id using their composite key', () => {
    const event = {
      executionId: 'exec-1',
      timestamp: '10:00:06',
      eventType: 'info',
      nodeId: 'n1',
      nodeName: 'NodeKey',
      message: 'no-id-dup',
    };
    mockFlowExecution = {
      executionId: 'exec-1',
      events: [event, { ...event }],
    };
    render(<ExecutionLogsPanel />);
    expect(screen.getAllByText(/no-id-dup/).length).toBe(1);
  });

  it('keeps two distinct id-less events with different keys', () => {
    mockFlowExecution = {
      executionId: 'exec-1',
      events: [
        { executionId: 'exec-1', timestamp: '10:00:06', eventType: 'info', message: 'first-key' },
        { executionId: 'exec-1', timestamp: '10:00:07', eventType: 'info', message: 'second-key' },
      ],
    };
    render(<ExecutionLogsPanel />);
    expect(screen.getByText(/first-key/)).toBeInTheDocument();
    expect(screen.getByText(/second-key/)).toBeInTheDocument();
  });

  it('skips events that produce an empty key (null entries)', () => {
    mockFlowExecution = {
      executionId: 'exec-1',
      events: [
        null,
        { executionId: 'exec-1', timestamp: '10:00:06', eventType: 'info', message: 'kept' },
      ],
    };
    render(<ExecutionLogsPanel />);
    expect(screen.getByText(/kept/)).toBeInTheDocument();
  });

  it('resets accumulated events when the flow changes', () => {
    mockFlowId = 'flow-1';
    mockFlowExecution = {
      executionId: 'exec-old',
      events: [
        {
          id: 'a',
          executionId: 'exec-old',
          timestamp: '1',
          eventType: 'info',
          message: 'old-flow',
        },
      ],
    };
    const { rerender } = render(<ExecutionLogsPanel />);
    expect(screen.getByText(/old-flow/)).toBeInTheDocument();

    // Switch to a different flow id with different events; the reducer must
    // start from an empty baseline (different flowKey) so old rows drop out.
    mockFlowId = 'flow-2';
    mockFlowExecution = {
      executionId: 'exec-new',
      events: [
        {
          id: 'b',
          executionId: 'exec-new',
          timestamp: '2',
          eventType: 'info',
          message: 'new-flow',
        },
      ],
    };
    rerender(<ExecutionLogsPanel />);
    expect(screen.getByText(/new-flow/)).toBeInTheDocument();
    expect(screen.queryByText(/old-flow/)).not.toBeInTheDocument();
  });

  it('handles a flowExecution with non-array events gracefully', () => {
    mockFlowExecution = { executionId: 'exec-1', events: 'not-an-array' };
    render(<ExecutionLogsPanel />);
    // No logs → empty state
    expect(screen.getByTestId('empty-state')).toBeInTheDocument();
  });
});
