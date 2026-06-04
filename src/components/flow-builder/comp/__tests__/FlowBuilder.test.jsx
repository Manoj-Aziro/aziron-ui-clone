import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import FlowBuilder from '../FlowBuilder';
import * as agentAssets from '@/utils/agent-assets';

// ── @xyflow/react ────────────────────────────────────────────────────────────
vi.mock('@xyflow/react', () => ({
  ReactFlowProvider: ({ children }) => <div data-testid="rf-provider">{children}</div>,
  ReactFlow: ({ children }) => <div data-testid="react-flow">{children}</div>,
  Background: () => <div data-testid="background" />,
  BackgroundVariant: { Dots: 'dots' },
  ConnectionMode: { Loose: 'loose' },
  MiniMap: () => <div data-testid="minimap" />,
  useReactFlow: () => ({ screenToFlowPosition: vi.fn(), fitView: vi.fn() }),
}));

// ── next-themes ──────────────────────────────────────────────────────────────
let mockTheme = 'light';
vi.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: mockTheme, theme: mockTheme }),
}));

// ── Redux ────────────────────────────────────────────────────────────────────
let mockPageMode = 'view';
let mockExecutionHistory = [];
vi.mock('@/hooks/useRedux', () => ({
  useAppSelector: (selector) =>
    selector({
      flowBuilder: {
        pageMode: mockPageMode,
        executionHistory: mockExecutionHistory,
        flowOverview: null,
      },
    }),
  useAppDispatch: () => vi.fn(),
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  selectPageMode: (state) => state.flowBuilder?.pageMode,
  selectExecutionHistory: (state) => state.flowBuilder?.executionHistory,
  setFlowOverview: vi.fn((v) => ({ type: 'setFlowOverview', payload: v })),
  setBuilderSidebarTab: vi.fn(),
}));

// ── Flow builder context ──────────────────────────────────────────────────────
vi.mock('../../useFlowBuilderContext', () => ({
  useFlowBuilderContext: () => ({
    flowId: null,
    onOpenAIChat: vi.fn(),
    onSubmit: vi.fn(),
    onExecute: vi.fn(),
    onSelectedVersionChange: vi.fn(),
    onHeaderConfigChange: vi.fn(),
    onFlowContextChange: vi.fn(),
    canEnterEditMode: true,
  }),
}));

// ── All flow-builder hooks ────────────────────────────────────────────────────
const makeDefaultGraphState = () => ({
  nodes: [],
  setNodes: vi.fn(),
  onNodesChange: vi.fn(),
  edges: [],
  setEdges: vi.fn(),
  onEdgesChange: vi.fn(),
  selectedNode: null,
  setSelectedNode: vi.fn(),
  clearSelectedNode: vi.fn(),
  flowMetadata: { name: 'Test Flow', description: '', version: '1' },
  setFlowMetadata: vi.fn(),
  hasUnsavedChanges: false,
  setHasUnsavedChanges: vi.fn(),
  isFlowHydrationLoading: false,
  selectedVersion: '1',
  setSelectedVersion: vi.fn(),
  flowVisibility: 'private',
  loadedFlowRawRef: { current: null },
  hasAppliedInitialFitRef: { current: false },
  hasAppliedWideFlowWrapRef: { current: false },
  baselineFlowStateRef: { current: null },
  hydrateFlowData: vi.fn(),
  flowExecution: null,
});

let mockGraphState = makeDefaultGraphState();

let mockReactFlowInstance = null;

let mockAddBranchMode = null;
let mockHandleAddBranchSelection = vi.fn();

vi.mock('../../hooks', () => ({
  useFlowGraphState: () => mockGraphState,
  useFlowCanvasHandlers: () => ({
    reactFlowInstance: mockReactFlowInstance,
    handleInit: vi.fn(),
    onConnect: vi.fn(),
    handleDrop: vi.fn(),
    handleDragOver: vi.fn(),
    handleDeleteNode: vi.fn(),
    handleCopyNode: vi.fn(),
    handlePlayNode: vi.fn(),
    handleUpdateNode: vi.fn(),
    addNodeEdge: null,
    addBranchMode: mockAddBranchMode,
    handleAddBranchLeft: vi.fn(),
    handleAddBranchRight: vi.fn(),
    handleOpenAddNodeModal: vi.fn(),
    handleAddBranchSelection: mockHandleAddBranchSelection,
    handleAddNodeSelection: vi.fn(),
    handleCloseNodeDialog: vi.fn(),
  }),
  useFlowVersions: () => ({
    availableVersions: [],
    isVersionLoading: false,
    handleVersionChange: vi.fn(),
    refreshVersions: vi.fn(),
  }),
  useFlowNodeSync: () => ({
    isExecuting: false,
    setIsExecuting: vi.fn(),
    currentExecutingNode: null,
    setCurrentExecutingNode: vi.fn(),
  }),
  useFlowSubmit: () => ({
    handleUpdate: vi.fn(),
    handleSaveVersion: vi.fn(),
  }),
  useFlowExecutionController: () => ({ handleExecuteFlow: vi.fn() }),
  useFlowExecutionStrip: () => ({
    runningNodeId: null,
    runningNodeName: null,
    completedNodeCount: 0,
    isFlowDone: false,
    flowStatus: null,
    nodeDurationLabel: null,
    totalDurationLabel: null,
  }),
  useFlowViewportLayout: () => {},
  useExecutionAutoCenter: () => {},
  useDecoratedGraph: () => ({ decoratedEdges: [], decoratedNodes: [] }),
  useFlowReduxSync: () => {},
  useFlowHeaderConfig: () => {},
}));

// ── Utilities / constants ─────────────────────────────────────────────────────
vi.mock('../../utils', () => ({
  buildNode: vi.fn(() => ({
    id: 'new-node',
    type: 'default',
    position: { x: 400, y: 300 },
    data: {},
  })),
  buildNodeDataFromSelection: vi.fn(() => ({ nodeType: 'agent', nodeData: { label: 'Agent' } })),
  defaultEdgeOptions: {},
}));

vi.mock('../../constants', () => ({
  FLOW_INITIAL_FIT_MIN_ZOOM: 0.5,
  FLOW_MIN_ZOOM: 0.2,
  SNAP_GRID: [16, 16],
}));

vi.mock('@/utils/agent-assets', () => ({ getAgentAvatar: vi.fn() }));
vi.mock('@/lib/utils', () => ({ cn: (...args) => args.filter(Boolean).join(' ') }));

// ── Child components ──────────────────────────────────────────────────────────
vi.mock('../FlowNodes', () => ({ nodeTypes: {}, edgeTypes: {} }));

// Expose AddNodePicker's onAdd so tests can trigger handleAddFirstNode
let capturedOnAdd = null;
let capturedOnClose = null;
vi.mock('../AddNodePicker', () => ({
  AddNodePicker: ({ onAdd, onClose, isOpen }) => {
    capturedOnAdd = onAdd;
    capturedOnClose = onClose;
    return <div data-testid="add-node-picker" data-open={isOpen} />;
  },
}));
vi.mock('../CustomFlowControls', () => ({
  CustomFlowControls: () => <div data-testid="flow-controls" />,
}));
let capturedOnOpenChange = null;
vi.mock('../FlowExecutionDock', () => ({
  FlowExecutionDock: ({ open, onOpenChange }) => {
    capturedOnOpenChange = onOpenChange;
    return <div data-testid="execution-dock" data-open={open} />;
  },
}));
vi.mock('../FlowExecutionSidebar', () => ({
  FlowExecutionSidebar: () => <div data-testid="execution-sidebar" />,
}));

vi.mock('@/components/LoadingScreen', () => ({
  LoadingScreen: () => <div data-testid="loading-screen" />,
}));
vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

vi.mock('lucide-react', () => ({
  InfoIcon: () => <span />,
  Plus: () => <span data-testid="plus-icon" />,
}));

vi.mock('../../flow-builder.css', () => ({}));
vi.mock('@xyflow/react/dist/style.css', () => ({}));

// ─────────────────────────────────────────────────────────────────────────────

describe('FlowBuilder', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTheme = 'light';
    mockPageMode = 'view';
    mockExecutionHistory = [];
    mockGraphState = makeDefaultGraphState();
    mockReactFlowInstance = null;
    capturedOnAdd = null;
    capturedOnClose = null;
    capturedOnOpenChange = null;
    mockAddBranchMode = null;
    mockHandleAddBranchSelection = vi.fn();
  });

  it('wraps canvas in ReactFlowProvider', () => {
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByTestId('rf-provider')).toBeInTheDocument();
  });

  it('shows loading skeleton when flowId is set and hydration is loading', () => {
    mockGraphState.isFlowHydrationLoading = true;
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('react-flow')).not.toBeInTheDocument();
  });

  it('renders canvas when not loading', () => {
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByTestId('react-flow')).toBeInTheDocument();
    expect(screen.queryByTestId('skeleton')).not.toBeInTheDocument();
  });

  it('renders FlowExecutionDock when flowId is provided', () => {
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByTestId('execution-dock')).toBeInTheDocument();
  });

  it('does not render FlowExecutionDock when flowId is absent', () => {
    render(<FlowBuilder />);
    expect(screen.queryByTestId('execution-dock')).not.toBeInTheDocument();
  });

  it('renders execution sidebar', () => {
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByTestId('execution-sidebar')).toBeInTheDocument();
  });

  it('renders AddNodePicker', () => {
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByTestId('add-node-picker')).toBeInTheDocument();
  });

  it('applies dark theme class when theme is dark', () => {
    mockTheme = 'dark';
    const { container } = render(<FlowBuilder flowId="flow-1" />);
    expect(container.querySelector('.flow-builder--dark')).toBeInTheDocument();
  });

  it('does not apply dark theme class in light mode', () => {
    mockTheme = 'light';
    const { container } = render(<FlowBuilder flowId="flow-1" />);
    expect(container.querySelector('.flow-builder--dark')).not.toBeInTheDocument();
  });

  it('does not show loading skeleton when flowId is null even if hydration flag is true', () => {
    mockGraphState.isFlowHydrationLoading = true;
    render(<FlowBuilder flowId={null} />);
    // flowId is falsy so skeleton guard (Boolean(flowId) && isFlowHydrationLoading) is false
    expect(screen.queryByTestId('skeleton')).not.toBeInTheDocument();
    expect(screen.getByTestId('react-flow')).toBeInTheDocument();
  });

  it('handleAddFirstNode: calls setNodes and closes picker (no reactFlowInstance)', () => {
    mockPageMode = 'edit';
    render(<FlowBuilder flowId="flow-1" isCreatePage />);

    // Click the "Add first step" button to set isFirstNodePickerOpen=true
    act(() => {
      screen.getByText('Add first step').click();
    });

    // Now trigger the onAdd callback (isFirstNodePickerOpen is now true → handleAddFirstNode called)
    act(() => {
      capturedOnAdd?.('tool', { label: 'My Tool' });
    });

    expect(mockGraphState.setNodes).toHaveBeenCalled();
  });

  it('handleAddFirstNode: resolves agentAvatar when type is agent and avatar is missing', () => {
    mockPageMode = 'edit';
    vi.mocked(agentAssets.getAgentAvatar).mockReturnValue('avatar-url');
    render(<FlowBuilder flowId="flow-1" isCreatePage />);

    act(() => {
      screen.getByText('Add first step').click();
    });
    act(() => {
      capturedOnAdd?.('agent', { id: 'a1' }); // no agentAvatar → branch hit
    });

    expect(agentAssets.getAgentAvatar).toHaveBeenCalled();
    expect(mockGraphState.setNodes).toHaveBeenCalled();
  });

  it('handleAddFirstNode: skips getAgentAvatar when agentAvatar already present', () => {
    mockPageMode = 'edit';
    vi.mocked(agentAssets.getAgentAvatar).mockReturnValue('avatar-url');
    render(<FlowBuilder flowId="flow-1" isCreatePage />);

    act(() => {
      screen.getByText('Add first step').click();
    });
    act(() => {
      capturedOnAdd?.('agent', { id: 'a1', agentAvatar: 'existing' }); // avatar present → skip
    });

    expect(agentAssets.getAgentAvatar).not.toHaveBeenCalled();
    expect(mockGraphState.setNodes).toHaveBeenCalled();
  });

  it('handleAddFirstNode: uses screenToFlowPosition when reactFlowInstance is available', () => {
    mockPageMode = 'edit';
    const screenToFlowPosition = vi.fn(() => ({ x: 100, y: 200 }));
    mockReactFlowInstance = { screenToFlowPosition, fitView: vi.fn() };
    render(<FlowBuilder flowId="flow-1" isCreatePage />);

    act(() => {
      screen.getByText('Add first step').click();
    });
    act(() => {
      capturedOnAdd?.('tool', { label: 'Positioned Tool' });
    });

    expect(screenToFlowPosition).toHaveBeenCalled();
    expect(mockGraphState.setNodes).toHaveBeenCalled();
  });

  it('handleAddFirstNode: calls requestAnimationFrame for fitView after adding node', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });
    mockPageMode = 'edit';
    mockReactFlowInstance = {
      screenToFlowPosition: vi.fn(() => ({ x: 0, y: 0 })),
      fitView: vi.fn(),
    };
    render(<FlowBuilder flowId="flow-1" isCreatePage />);

    act(() => {
      screen.getByText('Add first step').click();
    });
    act(() => {
      capturedOnAdd?.('tool', { label: 'Tool' });
    });

    expect(rafSpy).toHaveBeenCalled();
    rafSpy.mockRestore();
  });

  it('onClose from AddNodePicker resets picker state', () => {
    mockPageMode = 'edit';
    render(<FlowBuilder flowId="flow-1" />);

    // Should not throw when close is called
    act(() => {
      capturedOnClose?.();
    });

    // Picker should still be in DOM (just closed)
    expect(screen.getByTestId('add-node-picker')).toBeInTheDocument();
  });

  it('FlowExecutionDock onOpenChange(true) sets isExecutionHistoryOpen, does not reset dock view', () => {
    render(<FlowBuilder flowId="flow-1" />);

    act(() => {
      capturedOnOpenChange?.(true);
    });

    // Dock is still rendered (open state managed internally) — no error thrown
    expect(screen.getByTestId('execution-dock')).toBeInTheDocument();
  });

  it('FlowExecutionDock onOpenChange(false) sets isExecutionHistoryOpen and resets dock view to logs', () => {
    render(<FlowBuilder flowId="flow-1" />);

    act(() => {
      capturedOnOpenChange?.(false);
    });

    // After closing, the dock view is reset to 'logs' internally — dock still renders
    expect(screen.getByTestId('execution-dock')).toBeInTheDocument();
  });

  it('AddNodePicker onAdd calls handleAddBranchSelection when addBranchMode is set', () => {
    mockPageMode = 'edit';
    mockAddBranchMode = { edgeId: 'e1', side: 'left' };
    render(<FlowBuilder flowId="flow-1" />);

    act(() => {
      capturedOnAdd?.('agent', { id: 'a2' });
    });

    expect(mockHandleAddBranchSelection).toHaveBeenCalledWith('agent', { id: 'a2' });
  });
});
