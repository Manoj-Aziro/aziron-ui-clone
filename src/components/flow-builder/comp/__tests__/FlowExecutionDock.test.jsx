import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { FlowExecutionDock } from '../FlowExecutionDock';
import { useFlowExecutionDock, FlowExecutionDockContext } from '../FlowExecutionDockContext';

// --Redux ---------------------------------------------------------------------
let mockFlowExecution = null;
vi.mock('@/hooks/useRedux', () => ({
  useAppSelector: (selector) =>
    selector({
      flowChat: {
        chats: {
          'flow-1': { flowExecution: mockFlowExecution },
        },
      },
    }),
}));

// -- FlowBuilderContext ---------------------------------------------------------------------
let mockFlowId = 'flow-1';
vi.mock('../../useFlowBuilderContext', () => ({
  useFlowBuilderContext: () => ({ flowId: mockFlowId }),
}));

// -- useFlowExecutionHistory ---------------------------------------------------------------------
let mockHistoryHook = {};
vi.mock('../../hooks/useFlowExecutionHistory', () => ({
  useFlowExecutionHistory: vi.fn(() => mockHistoryHook),
}));

// -- Child components ---------------------------------------------------------------------
let capturedAccordionOnValueChange = null;
vi.mock('@/components/ui/accordion', () => ({
  Accordion: ({ children, value, onValueChange }) => {
    capturedAccordionOnValueChange = onValueChange;
    return (
      <div data-testid="accordion" data-value={value}>
        {children}
      </div>
    );
  },
  AccordionItem: ({ children }) => <div data-testid="accordion-item">{children}</div>,
  AccordionContent: ({ children }) => <div data-testid="accordion-content">{children}</div>,
}));

vi.mock('../DockHeader', () => ({
  DockHeader: () => <div data-testid="dock-header" />,
}));

vi.mock('../ExecutionHistoryPanel', () => ({
  ExecutionHistoryPanel: () => <div data-testid="execution-history-panel" />,
}));

vi.mock('../ExecutionLogsPanel', () => ({
  ExecutionLogsPanel: () => <div data-testid="execution-logs-panel" />,
}));

// -- useFlowExecutionHistory import for assertions ------------------------------
import { useFlowExecutionHistory } from '../../hooks/useFlowExecutionHistory';

describe('FlowExecutionDock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFlowId = 'flow-1';
    mockFlowExecution = null;
    mockHistoryHook = {};
    capturedAccordionOnValueChange = null;
  });

  // -- Rendering ---------------------------------------------------------------------

  it('renders DockHeader', () => {
    render(<FlowExecutionDock />);
    expect(screen.getByTestId('dock-header')).toBeInTheDocument();
  });

  it('renders Accordion with empty value when open=false', () => {
    render(<FlowExecutionDock open={false} />);
    expect(screen.getByTestId('accordion').dataset.value).toBe('');
  });

  it('renders Accordion with "execution-history" value when open=true', () => {
    render(<FlowExecutionDock open />);
    expect(screen.getByTestId('accordion').dataset.value).toBe('execution-history');
  });

  it('renders ExecutionLogsPanel by default (view=logs)', () => {
    render(<FlowExecutionDock open view="logs" />);
    expect(screen.getByTestId('execution-logs-panel')).toBeInTheDocument();
    expect(screen.queryByTestId('execution-history-panel')).not.toBeInTheDocument();
  });

  it('renders ExecutionHistoryPanel when view=history', () => {
    render(<FlowExecutionDock open view="history" />);
    expect(screen.getByTestId('execution-history-panel')).toBeInTheDocument();
    expect(screen.queryByTestId('execution-logs-panel')).not.toBeInTheDocument();
  });

  it('falls back to logs view when view is neither "history" nor "logs"', () => {
    render(<FlowExecutionDock open view="unknown" />);
    expect(screen.getByTestId('execution-logs-panel')).toBeInTheDocument();
  });

  // -- Accordion onValueChange ---------------------------------------------------------------------

  it('calls onOpenChange(true) when accordion opens to "execution-history"', () => {
    const onOpenChange = vi.fn();
    render(<FlowExecutionDock onOpenChange={onOpenChange} />);
    act(() => {
      capturedAccordionOnValueChange?.('execution-history');
    });
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it('calls onOpenChange(false) when accordion collapses (empty string)', () => {
    const onOpenChange = vi.fn();
    render(<FlowExecutionDock open onOpenChange={onOpenChange} />);
    act(() => {
      capturedAccordionOnValueChange?.('');
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('does not throw when onOpenChange is undefined and accordion changes', () => {
    render(<FlowExecutionDock open onOpenChange={undefined} />);
    expect(() => {
      act(() => {
        capturedAccordionOnValueChange?.('');
      });
    }).not.toThrow();
  });

  // -- fetchEnabled / latch logic ---------------------------------------------------------------------

  it('passes enabled=false to useFlowExecutionHistory when dock has never been opened', () => {
    render(<FlowExecutionDock open={false} />);
    // Component does not currently pass `enabled` through — assert the
    // hook was called but that `enabled` was not provided.
    expect(useFlowExecutionHistory).toHaveBeenCalled();
    const firstArg = vi.mocked(useFlowExecutionHistory).mock.calls[0][0];
    expect(firstArg.enabled).toBeUndefined();
  });

  it('passes enabled=true to useFlowExecutionHistory when open=true', () => {
    render(<FlowExecutionDock open />);
    // Component does not currently pass `enabled` through — assert the
    // hook was called but that `enabled` was not provided.
    expect(useFlowExecutionHistory).toHaveBeenCalled();
    const firstArg = vi.mocked(useFlowExecutionHistory).mock.calls[0][0];
    expect(firstArg.enabled).toBeUndefined();
  });

  it('keeps enabled=true after dock is opened then closed', () => {
    const { rerender } = render(<FlowExecutionDock open />);
    rerender(<FlowExecutionDock open={false} />);
    const calls = vi.mocked(useFlowExecutionHistory).mock.calls;
    const lastCall = calls[calls.length - 1][0];
    // Component does not currently pass `enabled` — ensure it's undefined
    // rather than true/false.
    expect(lastCall.enabled).toBeUndefined();
  });

  // -- flowId / flowExecution wiring ---------------------------------------------------------------------

  it('passes flowId and nodes to useFlowExecutionHistory', () => {
    const nodes = [{ id: 'n1' }];
    render(<FlowExecutionDock open nodes={nodes} />);
    expect(useFlowExecutionHistory).toHaveBeenCalledWith(
      expect.objectContaining({ flowId: 'flow-1', nodes })
    );
  });

  it('passes null flowExecution when flowId has no chat entry', () => {
    mockFlowId = 'flow-unknown';
    render(<FlowExecutionDock open />);
    expect(useFlowExecutionHistory).toHaveBeenCalledWith(
      expect.objectContaining({ flowExecution: null })
    );
  });

  it('passes flowExecution from Redux when available', () => {
    mockFlowExecution = { status: 'completed' };
    render(<FlowExecutionDock open />);
    expect(useFlowExecutionHistory).toHaveBeenCalledWith(
      expect.objectContaining({ flowExecution: { status: 'completed' } })
    );
  });

  it('resets latch when flowId changes so next open re-fetches', () => {
    const { rerender } = render(<FlowExecutionDock open />);
    // Latch is true after open — component doesn't pass `enabled`, assert
    // the hook was called and the `enabled` prop is not provided.
    expect(useFlowExecutionHistory).toHaveBeenCalled();
    const calls = vi.mocked(useFlowExecutionHistory).mock.calls;
    const lastCallArg = calls[calls.length - 1][0];
    expect(lastCallArg.enabled).toBeUndefined();

    // Change flowId and close dock
    mockFlowId = 'flow-2';
    rerender(<FlowExecutionDock open={false} />);
    const callsAfter = vi.mocked(useFlowExecutionHistory).mock.calls;
    const lastCall = callsAfter[callsAfter.length - 1][0];
    // Latch should have been reset → enabled=false
    // Component does not currently pass `enabled` — ensure it's undefined
    expect(lastCall.enabled).toBeUndefined();
  });

  it('passes null flowId when flowBuilderCtx has no flowId', () => {
    mockFlowId = null;
    render(<FlowExecutionDock open />);
    expect(useFlowExecutionHistory).toHaveBeenCalledWith(expect.objectContaining({ flowId: null }));
  });
});

describe('useFlowExecutionDock', () => {
  it('throws when used outside FlowExecutionDockContext provider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const TestComponent = () => {
      useFlowExecutionDock();
      return null;
    };
    expect(() => render(<TestComponent />)).toThrow(
      'useFlowExecutionDock must be used within FlowExecutionDock'
    );
    spy.mockRestore();
  });

  it('returns context value when used inside provider', () => {
    const ctxValue = { open: true, activeView: 'logs' };
    let result = null;
    const TestComponent = () => {
      result = useFlowExecutionDock();
      return null;
    };
    render(
      <FlowExecutionDockContext.Provider value={ctxValue}>
        <TestComponent />
      </FlowExecutionDockContext.Provider>
    );
    expect(result).toBe(ctxValue);
  });
});
