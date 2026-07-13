import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FlowsBuilderView } from '../FlowsBuilderView';

const mockDispatch = vi.fn();
vi.mock('react-redux', () => ({ useDispatch: () => mockDispatch }));

let mockSidebarTab = 'execute';
let mockPanelDock = 'right';
vi.mock('@/hooks/useRedux', () => ({
  useAppSelector: (selector) => selector(),
}));
vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  selectBuilderSidebarTab: () => mockSidebarTab,
  selectPanelDock: () => mockPanelDock,
  setBuilderSidebarTab: (tab) => ({ type: 'setBuilderSidebarTab', payload: tab }),
}));

let mockAgentSidebar = { selectedAgent: null, isAgentSidebarOpen: false };
vi.mock('@/components/app-layout', () => ({
  useAgentSidebar: () => mockAgentSidebar,
}));

let mockCtx = null;
vi.mock('../../useFlowBuilderContext', () => ({
  useFlowBuilderContext: () => mockCtx,
}));

const headerActionsSpy = vi.fn();
vi.mock('@/components/flow-builder/hooks', () => ({
  useFlowBuilderHeaderActions: (args) => headerActionsSpy(args),
}));

vi.mock('@/components/agent/AgentChatSidebar', () => ({
  default: (props) => (
    <div data-testid="agent-chat-sidebar">
      {props.activeTab}
      <button data-testid="change-tab" onClick={() => props.onActiveTabChange('chat')}>
        change-tab
      </button>
    </div>
  ),
}));
vi.mock('@/components/flow-builder/comp/FlowBuilder', () => ({
  default: (props) => <div data-testid="flow-builder">{String(props.isCreatePage)}</div>,
}));
vi.mock('@/components/ui/card', () => ({ Card: ({ children }) => <div>{children}</div> }));
vi.mock('@/components/stick-to-bottom', () => ({
  default: ({ children }) => <div>{children}</div>,
}));
vi.mock('@/layouts/resize-layout', () => {
  const ResizableLayout = ({ children }) => <div data-testid="layout">{children}</div>;
  ResizableLayout.LeftPanel = ({ children }) => <div>{children}</div>;
  ResizableLayout.RightPanel = ({ children }) => <div data-testid="right-panel">{children}</div>;
  return { ResizableLayout };
});

describe('FlowsBuilderView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSidebarTab = 'execute';
    mockPanelDock = 'right';
    mockAgentSidebar = { selectedAgent: null, isAgentSidebarOpen: false };
    mockCtx = null;
  });

  it('renders the builder with null context (defaults)', () => {
    render(<FlowsBuilderView />);
    expect(screen.getByTestId('flow-builder')).toHaveTextContent('false');
    expect(screen.queryByTestId('agent-chat-sidebar')).not.toBeInTheDocument();
    expect(headerActionsSpy).toHaveBeenCalled();
  });

  it('opens the chat sidebar in edit mode when agent matches flow', () => {
    mockCtx = {
      flowId: '42',
      isCreatePage: false,
      flowHeaderConfig: { onExecuteFlow: vi.fn() },
      onCloseSidebar: vi.fn(),
    };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: '42', isFlow: true, flowChatMode: 'execute' },
    };
    render(<FlowsBuilderView />);
    expect(screen.getByTestId('agent-chat-sidebar')).toBeInTheDocument();
  });

  it('opens the chat sidebar in create mode', () => {
    mockCtx = {
      flowId: null,
      isCreatePage: true,
      flowHeaderConfig: null,
      onCloseSidebar: vi.fn(),
      generatedFlowExecuteAgent: { id: 'gen' },
      hasActivatedExecuteTab: true,
    };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: 'a1', flowChatMode: 'create' },
    };
    render(<FlowsBuilderView />);
    expect(screen.getByTestId('agent-chat-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('flow-builder')).toHaveTextContent('true');
  });

  it('toggle handler closes sidebar when open and executes flow when closed', () => {
    const onCloseSidebar = vi.fn();
    const onExecuteFlow = vi.fn();
    // Open path
    mockCtx = {
      flowId: '7',
      isCreatePage: false,
      flowHeaderConfig: { onExecuteFlow },
      onCloseSidebar,
    };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: '7', isFlow: true, flowChatMode: 'execute' },
    };
    render(<FlowsBuilderView />);
    const openArgs = headerActionsSpy.mock.calls.at(-1)[0];
    openArgs.onToggleBuilderSidebar();
    expect(onCloseSidebar).toHaveBeenCalled();

    // Closed path -> executes flow
    headerActionsSpy.mockClear();
    mockAgentSidebar = { isAgentSidebarOpen: false, selectedAgent: null };
    render(<FlowsBuilderView />);
    const closedArgs = headerActionsSpy.mock.calls.at(-1)[0];
    closedArgs.onToggleBuilderSidebar();
    expect(onExecuteFlow).toHaveBeenCalled();
  });

  it('dispatches a tab change from the chat sidebar', () => {
    mockCtx = {
      flowId: '42',
      isCreatePage: false,
      flowHeaderConfig: { onExecuteFlow: vi.fn() },
      onCloseSidebar: vi.fn(),
    };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: '42', isFlow: true, flowChatMode: 'execute' },
    };
    render(<FlowsBuilderView />);
    fireEvent.click(screen.getByTestId('change-tab'));
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'setBuilderSidebarTab', payload: 'chat' });
  });

  it('opens the sidebar in create mode for a matching execute flow agent', () => {
    mockCtx = {
      flowId: '99',
      isCreatePage: true,
      flowHeaderConfig: null,
      onCloseSidebar: vi.fn(),
      generatedFlowExecuteAgent: { id: 'gen' },
      hasActivatedExecuteTab: false,
    };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: '99', isFlow: true, flowChatMode: 'execute' },
    };
    render(<FlowsBuilderView />);
    expect(screen.getByTestId('agent-chat-sidebar')).toBeInTheDocument();
  });

  it('keeps the sidebar closed when the agent does not match the flow in edit mode', () => {
    mockCtx = {
      flowId: '42',
      isCreatePage: false,
      flowHeaderConfig: { onExecuteFlow: vi.fn() },
      onCloseSidebar: vi.fn(),
    };
    mockAgentSidebar = {
      isAgentSidebarOpen: true,
      selectedAgent: { id: 'different', isFlow: true, flowChatMode: 'execute' },
    };
    render(<FlowsBuilderView />);
    expect(screen.queryByTestId('agent-chat-sidebar')).not.toBeInTheDocument();
  });
});
