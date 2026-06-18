import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// ---------------------------------------------------------------------------
// Mutable mock state shared across mocks (reset in beforeEach)
// ---------------------------------------------------------------------------
const mockDispatch = vi.fn();

let mockBuilderSidebarTab = 'chat';
let mockPanelDock = 'right';

let mockAgentSidebar = { selectedAgent: null, isAgentSidebarOpen: false };

let mockCtx = null;

const headerActionsSpy = vi.fn();

// ---------------------------------------------------------------------------
// react-redux: useDispatch
// ---------------------------------------------------------------------------
vi.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
}));

// ---------------------------------------------------------------------------
// useRedux: useAppSelector calls selector(state)
// ---------------------------------------------------------------------------
vi.mock('@/hooks/useRedux', () => ({
  useAppSelector: (selector) =>
    selector({
      flowBuilder: {
        builderSidebarTab: mockBuilderSidebarTab,
        panelDock: mockPanelDock,
      },
    }),
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  selectBuilderSidebarTab: (state) => state.flowBuilder?.builderSidebarTab,
  selectPanelDock: (state) => state.flowBuilder?.panelDock,
  setBuilderSidebarTab: vi.fn((tab) => ({ type: 'setBuilderSidebarTab', payload: tab })),
}));

// ---------------------------------------------------------------------------
// Flow builder context
// ---------------------------------------------------------------------------
vi.mock('../../useFlowBuilderContext', () => ({
  useFlowBuilderContext: () => mockCtx,
}));

// ---------------------------------------------------------------------------
// Agent sidebar hook
// ---------------------------------------------------------------------------
vi.mock('@/components/app-layout', () => ({
  useAgentSidebar: () => mockAgentSidebar,
}));

// ---------------------------------------------------------------------------
// Header actions hook — spy on the args so we can assert computed values
// ---------------------------------------------------------------------------
vi.mock('@/components/flow-builder/hooks', () => ({
  useFlowBuilderHeaderActions: (args) => headerActionsSpy(args),
}));

// ---------------------------------------------------------------------------
// Heavy children stubs
// ---------------------------------------------------------------------------
vi.mock('@/components/flow-builder/comp/FlowBuilder', () => ({
  default: (props) => (
    <div
      data-testid="flow-builder"
      data-flowid={String(props.flowId)}
      data-iscreate={String(props.isCreatePage)}
    />
  ),
}));

vi.mock('@/components/agent/AgentChatSidebar', () => ({
  default: (props) => (
    <div
      data-testid="agent-chat-sidebar"
      data-agentid={String(props.agent?.id)}
      data-active-tab={String(props.activeTab)}
      data-enable-execute={String(props.enableExecuteTab)}
      data-execute-agent={String(props.executeAgent?.id ?? 'none')}
    >
      <button data-testid="change-tab" onClick={() => props.onActiveTabChange?.('execute')}>
        change-tab
      </button>
      <button data-testid="close-sidebar" onClick={() => props.onClose?.()}>
        close
      </button>
    </div>
  ),
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children }) => <div data-testid="card">{children}</div>,
}));

vi.mock('@/components/stick-to-bottom', () => ({
  default: ({ children }) => <div data-testid="stick-to-bottom">{children}</div>,
}));

vi.mock('@/layouts/resize-layout', () => {
  const ResizableLayout = ({ children, panelDock }) => (
    <div data-testid="resizable-layout" data-paneldock={String(panelDock)}>
      {children}
    </div>
  );
  ResizableLayout.LeftPanel = ({ children }) => <div data-testid="left-panel">{children}</div>;
  ResizableLayout.RightPanel = ({ children, isSelectedAgent }) => (
    <div data-testid="right-panel" data-selected-agent={String(isSelectedAgent)}>
      {children}
    </div>
  );
  return { ResizableLayout };
});

// Import after mocks
import { FlowsBuilderView } from '../FlowsBuilderView';

beforeEach(() => {
  vi.clearAllMocks();
  mockBuilderSidebarTab = 'chat';
  mockPanelDock = 'right';
  mockAgentSidebar = { selectedAgent: null, isAgentSidebarOpen: false };
  mockCtx = null;
});

describe('FlowsBuilderView', () => {
  it('renders the base layout with FlowBuilder when context is null', () => {
    render(<FlowsBuilderView />);

    expect(screen.getByTestId('resizable-layout')).toBeInTheDocument();
    expect(screen.getByTestId('left-panel')).toBeInTheDocument();
    expect(screen.getByTestId('card')).toBeInTheDocument();

    const fb = screen.getByTestId('flow-builder');
    // flowId defaults to null, isCreatePage defaults to false
    expect(fb).toHaveAttribute('data-flowid', 'null');
    expect(fb).toHaveAttribute('data-iscreate', 'false');

    // No agent selected -> no right panel / chat sidebar
    expect(screen.queryByTestId('right-panel')).not.toBeInTheDocument();
    expect(screen.queryByTestId('agent-chat-sidebar')).not.toBeInTheDocument();
  });

  it('forwards panelDock from redux to the layout', () => {
    mockPanelDock = 'bottom';
    render(<FlowsBuilderView />);
    expect(screen.getByTestId('resizable-layout')).toHaveAttribute('data-paneldock', 'bottom');
  });

  it('passes context flow data into FlowBuilder (edit page)', () => {
    mockCtx = {
      flowBuilderKey: 'k-1',
      flowId: '42',
      initialFlowData: { id: 42 },
      isCreatePage: false,
    };
    render(<FlowsBuilderView />);
    const fb = screen.getByTestId('flow-builder');
    expect(fb).toHaveAttribute('data-flowid', '42');
    expect(fb).toHaveAttribute('data-iscreate', 'false');
  });

  // -------------------------------------------------------------------------
  // isBuilderChatSidebarOpen — CREATE page branch
  // -------------------------------------------------------------------------
  it('opens chat sidebar on create page when selectedAgent.flowChatMode === "create"', () => {
    mockCtx = {
      isCreatePage: true,
      flowId: null,
      generatedFlowExecuteAgent: { id: 'exec-1' },
      hasActivatedExecuteTab: true,
    };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: 'a1', flowChatMode: 'create' },
    };
    render(<FlowsBuilderView />);

    expect(screen.getByTestId('right-panel')).toBeInTheDocument();
    const sidebar = screen.getByTestId('agent-chat-sidebar');
    expect(sidebar).toHaveAttribute('data-agentid', 'a1');
    // On create page, executeAgent is the generatedFlowExecuteAgent
    expect(sidebar).toHaveAttribute('data-execute-agent', 'exec-1');
    expect(sidebar).toHaveAttribute('data-enable-execute', 'true');
    expect(sidebar).toHaveAttribute('data-active-tab', 'chat');
  });

  it('opens chat sidebar on create page when agent isFlow + execute mode + id matches flowId', () => {
    mockCtx = {
      isCreatePage: true,
      flowId: '7',
      generatedFlowExecuteAgent: null,
    };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: 7, isFlow: true, flowChatMode: 'execute' },
    };
    render(<FlowsBuilderView />);

    expect(screen.getByTestId('agent-chat-sidebar')).toBeInTheDocument();
    // executeAgent null on create -> 'none'
    expect(screen.getByTestId('agent-chat-sidebar')).toHaveAttribute('data-execute-agent', 'none');
  });

  it('keeps chat sidebar closed on create page when conditions are not met', () => {
    mockCtx = { isCreatePage: true, flowId: '7' };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      // execute mode but id does not match flowId, not "create" mode
      selectedAgent: { id: 99, isFlow: true, flowChatMode: 'execute' },
    };
    render(<FlowsBuilderView />);
    expect(screen.queryByTestId('agent-chat-sidebar')).not.toBeInTheDocument();
  });

  // -------------------------------------------------------------------------
  // isBuilderChatSidebarOpen — EDIT page branch
  // -------------------------------------------------------------------------
  it('opens chat sidebar on edit page when agent isFlow, non-create mode, id matches flowId', () => {
    mockCtx = {
      isCreatePage: false,
      flowId: '55',
      generatedFlowExecuteAgent: { id: 'should-not-be-used' },
    };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: '55', isFlow: true, flowChatMode: 'execute' },
    };
    render(<FlowsBuilderView />);

    expect(screen.getByTestId('agent-chat-sidebar')).toBeInTheDocument();
    // On edit page, executeAgent is always null -> 'none'
    expect(screen.getByTestId('agent-chat-sidebar')).toHaveAttribute('data-execute-agent', 'none');
  });

  it('keeps chat sidebar closed on edit page when flowChatMode === "create"', () => {
    mockCtx = { isCreatePage: false, flowId: '55' };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: '55', isFlow: true, flowChatMode: 'create' },
    };
    render(<FlowsBuilderView />);
    expect(screen.queryByTestId('agent-chat-sidebar')).not.toBeInTheDocument();
  });

  it('keeps chat sidebar closed on edit page when agent id does not match flowId', () => {
    mockCtx = { isCreatePage: false, flowId: '55' };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: '999', isFlow: true, flowChatMode: 'execute' },
    };
    render(<FlowsBuilderView />);
    expect(screen.queryByTestId('agent-chat-sidebar')).not.toBeInTheDocument();
  });

  it('keeps chat sidebar closed on edit page when agent is not a flow', () => {
    mockCtx = { isCreatePage: false, flowId: '55' };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: '55', isFlow: false, flowChatMode: 'execute' },
    };
    render(<FlowsBuilderView />);
    expect(screen.queryByTestId('agent-chat-sidebar')).not.toBeInTheDocument();
  });

  // -------------------------------------------------------------------------
  // handleBuilderSidebarTabChange
  // -------------------------------------------------------------------------
  it('dispatches setBuilderSidebarTab when tab changes', () => {
    mockCtx = { isCreatePage: true, flowId: null };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: 'a1', flowChatMode: 'create' },
    };
    render(<FlowsBuilderView />);

    fireEvent.click(screen.getByTestId('change-tab'));
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'setBuilderSidebarTab', payload: 'execute' })
    );
  });

  // -------------------------------------------------------------------------
  // handleToggleBuilderSidebar via useFlowBuilderHeaderActions
  // -------------------------------------------------------------------------
  it('toggle handler calls onCloseSidebar when sidebar is open', () => {
    const onCloseSidebar = vi.fn();
    const onExecuteFlow = vi.fn();
    mockCtx = {
      isCreatePage: true,
      flowId: null,
      onCloseSidebar,
      flowHeaderConfig: { onExecuteFlow },
    };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: 'a1', flowChatMode: 'create' },
    };
    render(<FlowsBuilderView />);

    const args = headerActionsSpy.mock.calls[0][0];
    expect(args.isBuilderView).toBe(true);
    expect(args.isBuilderChatSidebarOpen).toBe(true);

    args.onToggleBuilderSidebar();
    expect(onCloseSidebar).toHaveBeenCalledTimes(1);
    expect(onExecuteFlow).not.toHaveBeenCalled();
  });

  it('toggle handler calls flowHeaderConfig.onExecuteFlow when sidebar is closed', () => {
    const onCloseSidebar = vi.fn();
    const onExecuteFlow = vi.fn();
    mockCtx = {
      isCreatePage: false,
      flowId: null,
      onCloseSidebar,
      flowHeaderConfig: { onExecuteFlow },
    };
    // No agent -> sidebar closed
    mockAgentSidebar = { isAgentSidebarOpen: false, selectedAgent: null };
    render(<FlowsBuilderView />);

    const args = headerActionsSpy.mock.calls[0][0];
    expect(args.isBuilderChatSidebarOpen).toBe(false);

    args.onToggleBuilderSidebar();
    expect(onExecuteFlow).toHaveBeenCalledTimes(1);
    expect(onCloseSidebar).not.toHaveBeenCalled();
  });

  it('toggle handler is safe when optional callbacks are missing', () => {
    mockCtx = { isCreatePage: false, flowId: null };
    mockAgentSidebar = { isAgentSidebarOpen: false, selectedAgent: null };
    render(<FlowsBuilderView />);

    const args = headerActionsSpy.mock.calls[0][0];
    // closed -> tries flowHeaderConfig?.onExecuteFlow?.() which is undefined; should not throw
    expect(() => args.onToggleBuilderSidebar()).not.toThrow();
  });

  it('clicking the sidebar close button invokes onCloseSidebar', () => {
    const onCloseSidebar = vi.fn();
    mockCtx = {
      isCreatePage: true,
      flowId: null,
      onCloseSidebar,
    };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: 'a1', flowChatMode: 'create' },
    };
    render(<FlowsBuilderView />);

    fireEvent.click(screen.getByTestId('close-sidebar'));
    expect(onCloseSidebar).toHaveBeenCalledTimes(1);
  });
});
