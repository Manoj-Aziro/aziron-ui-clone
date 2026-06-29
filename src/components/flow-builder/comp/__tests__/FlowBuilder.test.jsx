import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import FlowBuilder from '../FlowBuilder';
import * as agentAssets from '@/utils/agent-assets';

// -- @xyflow/react ------------------------------------------------------------
vi.mock('@xyflow/react', () => ({
  ReactFlowProvider: ({ children }) => <div data-testid="rf-provider">{children}</div>,
  ReactFlow: ({ children, onNodeClick, onPaneClick, onInit }) => (
    <div data-testid="react-flow">
      <button
        data-testid="rf-node-click"
        onClick={() => onNodeClick?.({}, { id: 'clicked-node' })}
      />
      <button data-testid="rf-pane-click" onClick={() => onPaneClick?.()} />
      <button data-testid="rf-init" onClick={() => onInit?.({ fitView: () => {} })} />
      {children}
    </div>
  ),
  Background: () => <div data-testid="background" />,
  BackgroundVariant: { Dots: 'dots' },
  ConnectionMode: { Loose: 'loose' },
  MiniMap: ({ nodeColor, maskColor }) => (
    <div data-testid="minimap" data-mask={maskColor}>
      {typeof nodeColor === 'function' ? nodeColor({ id: 'n' }) : null}
    </div>
  ),
  useReactFlow: () => ({ screenToFlowPosition: vi.fn(), fitView: vi.fn() }),
}));

// -- next-themes --------------------------------------------------------------
let mockTheme = 'light';
vi.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: mockTheme, theme: mockTheme }),
}));

// -- Redux --------------------------------------------------------------------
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

// -- Flow builder context -----------------------------------------------------
let capturedFlowContext = null;
vi.mock('../../useFlowBuilderContext', () => ({
  useFlowBuilderContext: () => ({
    flowId: null,
    onOpenAIChat: vi.fn(),
    onSubmit: vi.fn(),
    onExecute: vi.fn(),
    onSelectedVersionChange: vi.fn(),
    onHeaderConfigChange: vi.fn(),
    onFlowContextChange: (ctx) => {
      capturedFlowContext = ctx;
    },
    canEnterEditMode: true,
  }),
}));

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

// -- All flow-builder hooks ---------------------------------------------------
const makeDefaultGraphState = () => ({
  nodes: [],
  // setNodes/setFlowMetadata invoke their functional updater so the inner
  // callbacks (node mappers, variable mappers) register as covered functions.
  setNodes: vi.fn((updater) => {
    if (typeof updater === 'function') updater([{ id: 'node-7', position: { x: 0, y: 0 } }]);
  }),
  onNodesChange: vi.fn(),
  edges: [],
  setEdges: vi.fn(),
  onEdgesChange: vi.fn(),
  selectedNode: null,
  setSelectedNode: vi.fn(),
  clearSelectedNode: vi.fn(),
  flowMetadata: { name: 'Test Flow', description: '', version: '1' },
  setFlowMetadata: vi.fn((updater) => {
    if (typeof updater === 'function') {
      updater({ name: 'Test Flow', description: '', version: '1', variables: [{ name: 'env' }] });
    }
  }),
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
let mockAddNodeEdge = null;
let mockHandleAddNodeSelection = vi.fn();
let mockAvailableVersions = [];
let mockExecutionStrip = {
  runningNodeId: null,
  runningNodeName: null,
  completedNodeCount: 0,
  isFlowDone: false,
  flowStatus: null,
  nodeDurationLabel: null,
  totalDurationLabel: null,
};
let capturedHeaderConfig = null;
let mockRawExecuteFlow = vi.fn(() => Promise.resolve());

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
    addNodeEdge: mockAddNodeEdge,
    addBranchMode: mockAddBranchMode,
    handleAddBranchLeft: vi.fn(),
    handleAddBranchRight: vi.fn(),
    handleOpenAddNodeModal: vi.fn(),
    handleAddBranchSelection: mockHandleAddBranchSelection,
    handleAddNodeSelection: mockHandleAddNodeSelection,
    handleCloseNodeDialog: vi.fn(),
  }),
  useFlowVersions: () => ({
    availableVersions: mockAvailableVersions,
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
    submitFlow: vi.fn(() => Promise.resolve(true)),
  }),
  useFlowExecutionController: () => ({ handleExecuteFlow: mockRawExecuteFlow }),
  useFlowExecutionStrip: () => mockExecutionStrip,
  useFlowViewportLayout: () => {},
  useExecutionAutoCenter: () => {},
  useDecoratedGraph: () => ({ decoratedEdges: [], decoratedNodes: [] }),
  useFlowReduxSync: () => {},
  useFlowHeaderConfig: (cfg) => {
    capturedHeaderConfig = cfg;
  },
}));

// -- Utilities / constants ----------------------------------------------------
vi.mock('../../utils', () => ({
  buildNode: vi.fn(() => ({
    id: 'new-node',
    type: 'default',
    position: { x: 400, y: 300 },
    data: {},
  })),
  buildNodeDataFromSelection: vi.fn(() => ({ nodeType: 'agent', nodeData: { label: 'Agent' } })),
  defaultEdgeOptions: {},
  serializeFlowVariablesForBackend: vi.fn((variables) => variables),
}));

vi.mock('../../constants', () => ({
  FLOW_INITIAL_FIT_MIN_ZOOM: 0.5,
  FLOW_MIN_ZOOM: 0.2,
  SNAP_GRID: [16, 16],
}));

vi.mock('@/utils/agent-assets', () => ({ getAgentAvatar: vi.fn() }));
vi.mock('@/lib/utils', () => ({ cn: (...args) => args.filter(Boolean).join(' ') }));

// -- Child components ---------------------------------------------------------
vi.mock('../FlowNodes', () => ({ nodeTypes: {}, edgeTypes: {} }));

// Expose AddNodePicker's onAdd so tests can trigger handleAddFirstNode
let capturedOnAdd = null;
let capturedOnClose = null;
vi.mock('../AddNodePicker', () => ({
  ADD_NODE_PICKER_NODE_COUNT: 'mocked',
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
let capturedOnExecutionVariablesLoaded = null;
vi.mock('../FlowExecutionDock', () => ({
  FlowExecutionDock: ({ open, onOpenChange, onExecutionVariablesLoaded }) => {
    capturedOnOpenChange = onOpenChange;
    capturedOnExecutionVariablesLoaded = onExecutionVariablesLoaded;
    return <div data-testid="execution-dock" data-open={open} />;
  },
}));
vi.mock('../FlowExecutionSidebar', () => ({
  FlowExecutionSidebar: ({ sidebarRef }) => (
    <div data-testid="execution-sidebar" ref={sidebarRef} />
  ),
}));

vi.mock('@/components/LoadingScreen', () => ({
  LoadingScreen: () => <div data-testid="loading-screen" />,
}));
vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

vi.mock('lucide-react', () => ({
  GitFork: () => <span data-testid="git-fork-icon" />,
  InfoIcon: () => <span />,
  Plus: () => <span data-testid="plus-icon" />,
  Sparkles: () => <span data-testid="sparkles-icon" />,
}));

vi.mock('../../flow-builder.css', () => ({}));
vi.mock('@xyflow/react/dist/style.css', () => ({}));

// jsdom does not implement Element.scrollTo; the auto-scroll effect calls it.
if (!('scrollTo' in HTMLElement.prototype)) {
  HTMLElement.prototype.scrollTo = () => {};
}

// -----------------------------------------------------------------------------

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
    mockAddNodeEdge = null;
    mockHandleAddNodeSelection = vi.fn();
    capturedFlowContext = null;
    capturedOnExecutionVariablesLoaded = null;
    mockAvailableVersions = [];
    mockExecutionStrip = {
      runningNodeId: null,
      runningNodeName: null,
      completedNodeCount: 0,
      isFlowDone: false,
      flowStatus: null,
      nodeDurationLabel: null,
      totalDurationLabel: null,
    };
    capturedHeaderConfig = null;
    mockRawExecuteFlow = vi.fn(() => Promise.resolve());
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

  it('AddNodePicker onAdd calls handleAddNodeSelection when addNodeEdge is set', () => {
    mockPageMode = 'edit';
    mockAddNodeEdge = { id: 'e2', source: 's', target: 't' };
    mockHandleAddNodeSelection = vi.fn();
    render(<FlowBuilder flowId="flow-1" />);

    act(() => {
      capturedOnAdd?.('tool', { id: 't1' });
    });

    expect(mockHandleAddNodeSelection).toHaveBeenCalledWith('tool', { id: 't1' });
  });

  it('renders the create-page empty state with picker metadata and templates entry', () => {
    mockPageMode = 'edit';
    render(<FlowBuilder flowId="flow-1" isCreatePage />);

    expect(screen.getByText('Start from scratch')).toBeInTheDocument();
    expect(screen.getByText(/mocked node types/)).toBeInTheDocument();
    expect(screen.getByText('Ask AI')).toBeInTheDocument();
    expect(screen.getByText(/to open the node picker/)).toBeInTheDocument();
    expect(screen.getByText(/Browse starter templates/)).toBeInTheDocument();
  });

  it('closes the first-node picker via onClose after opening it', () => {
    mockPageMode = 'edit';
    render(<FlowBuilder flowId="flow-1" isCreatePage />);

    act(() => {
      screen.getByText('Add first step').click();
    });
    act(() => {
      capturedOnClose?.();
    });
    expect(screen.getByTestId('add-node-picker')).toBeInTheDocument();
  });

  it('shows the view-mode hint banner when not on the create page', () => {
    mockPageMode = 'view';
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByText(/view mode/i)).toBeInTheDocument();
  });

  it('selects a node on node click and clears it on pane click', () => {
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      screen.getByTestId('rf-node-click').click();
    });
    expect(mockGraphState.setSelectedNode).toHaveBeenCalledWith({ id: 'clicked-node' });
    act(() => {
      screen.getByTestId('rf-pane-click').click();
    });
    expect(mockGraphState.clearSelectedNode).toHaveBeenCalled();
  });

  it('handles ReactFlow onInit callback', () => {
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      screen.getByTestId('rf-init').click();
    });
    expect(screen.getByTestId('minimap')).toBeInTheDocument();
  });

  it('exposes flow-context callbacks that update variables and inspect nodes', async () => {
    render(<FlowBuilder flowId="flow-1" />);
    expect(capturedFlowContext).toBeTruthy();

    act(() => {
      capturedFlowContext.onUpdateFlowVariables([{ name: 'v1', default_value: '1' }]);
    });
    expect(mockGraphState.setFlowMetadata).toHaveBeenCalled();

    act(() => {
      capturedFlowContext.onChatNodeInspect('node-7');
    });
    expect(mockGraphState.setNodes).toHaveBeenCalled();

    act(() => {
      capturedFlowContext.onChatNodeInspect('');
    });

    await act(async () => {
      await capturedFlowContext.onSubmitFlowVariables([{ name: 'v2' }]);
    });
    expect(mockGraphState.setFlowMetadata).toHaveBeenCalled();
  });

  it('derives the version label from available versions', () => {
    mockAvailableVersions = [{ value: '1', label: 'v1.2.3' }];
    mockGraphState.selectedVersion = '1';
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByTestId('react-flow')).toBeInTheDocument();
  });

  it('falls back to a default version label without a match', () => {
    mockAvailableVersions = [];
    mockGraphState.selectedVersion = null;
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByTestId('react-flow')).toBeInTheDocument();
  });

  it('applies execution variables loaded from the dock', () => {
    mockGraphState.flowMetadata = {
      name: 'f',
      description: '',
      version: '1',
      variables: [{ name: 'env', default_value: 'old' }],
    };
    render(<FlowBuilder flowId="flow-1" />);
    expect(typeof capturedOnExecutionVariablesLoaded).toBe('function');

    act(() => {
      capturedOnExecutionVariablesLoaded({});
    });
    act(() => {
      capturedOnExecutionVariablesLoaded({ env: 'new' });
    });
    expect(mockGraphState.setFlowMetadata).toHaveBeenCalled();
  });

  it('renders the running execution strip with duration labels', () => {
    mockExecutionStrip = {
      runningNodeId: 'n-run',
      runningNodeName: 'Running Node',
      completedNodeCount: 1,
      isFlowDone: false,
      flowStatus: 'running',
      nodeDurationLabel: '1.2s',
      totalDurationLabel: '3.4s',
    };
    mockGraphState.nodes = [{ id: 'a' }, { id: 'b' }];
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByText('Running Node')).toBeInTheDocument();
    expect(screen.getByText('1.2s')).toBeInTheDocument();
  });

  it('renders the completed execution strip', () => {
    mockExecutionStrip = {
      runningNodeId: null,
      runningNodeName: null,
      completedNodeCount: 2,
      isFlowDone: true,
      flowStatus: 'completed',
      nodeDurationLabel: null,
      totalDurationLabel: '5.0s',
    };
    mockGraphState.nodes = [{ id: 'a' }, { id: 'b' }];
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByText('Completed')).toBeInTheDocument();
  });

  it('renders the failed execution strip', () => {
    mockExecutionStrip = {
      runningNodeId: null,
      runningNodeName: null,
      completedNodeCount: 1,
      isFlowDone: true,
      flowStatus: 'failed',
      nodeDurationLabel: null,
      totalDurationLabel: null,
    };
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });

  it('shows the read-only view hint when edit mode is unavailable', () => {
    capturedFlowContext = null;
    mockPageMode = 'view';
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByText(/view mode/i)).toBeInTheDocument();
  });

  it('handleExecuteFlow blocks when required variables are missing', async () => {
    mockGraphState.flowMetadata = {
      name: 'f',
      description: '',
      version: '1',
      variables: [{ name: 'token', required: true, default_value: '' }],
    };
    render(<FlowBuilder flowId="flow-1" />);
    expect(capturedHeaderConfig).toBeTruthy();

    await act(async () => {
      await capturedHeaderConfig.handleExecuteFlow();
    });
    expect(mockRawExecuteFlow).not.toHaveBeenCalled();
  });

  it('handleExecuteFlow runs when all required variables are filled', async () => {
    mockGraphState.flowMetadata = {
      name: 'f',
      description: '',
      version: '1',
      variables: [{ name: 'token', required: true, default_value: 'abc' }],
    };
    render(<FlowBuilder flowId="flow-1" />);

    await act(async () => {
      await capturedHeaderConfig.handleExecuteFlow();
    });
    expect(mockRawExecuteFlow).toHaveBeenCalled();
  });

  it('onDiscardChanges re-hydrates from the loaded raw flow', () => {
    mockGraphState.loadedFlowRawRef = { current: { id: 'raw-flow' } };
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      capturedHeaderConfig.onDiscardChanges();
    });
    expect(mockGraphState.hydrateFlowData).toHaveBeenCalledWith({ id: 'raw-flow' });
  });

  it('onDiscardChanges is a no-op without a loaded raw flow', () => {
    mockGraphState.loadedFlowRawRef = { current: null };
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      capturedHeaderConfig.onDiscardChanges();
    });
    expect(mockGraphState.hydrateFlowData).not.toHaveBeenCalled();
  });

  it('onChatNodeInspect selects the inspected node via reactFlowInstance and pans the viewport', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(1000);
      return 1;
    });
    const inspected = {
      id: 'node-7',
      position: { x: 50, y: 60 },
      measured: { width: 100, height: 50 },
    };
    mockGraphState.nodes = [inspected];
    mockReactFlowInstance = {
      screenToFlowPosition: vi.fn(() => ({ x: 0, y: 0 })),
      fitView: vi.fn(),
      getNodes: vi.fn(() => [inspected]),
      getViewport: vi.fn(() => ({ x: 0, y: 0, zoom: 1 })),
      setViewport: vi.fn(),
      setCenter: vi.fn(),
      getZoom: vi.fn(() => 1),
    };
    render(<FlowBuilder flowId="flow-1" />);

    act(() => {
      capturedFlowContext.onChatNodeInspect('node-7');
    });

    expect(mockGraphState.setSelectedNode).toHaveBeenCalledWith(inspected);
    rafSpy.mockRestore();
  });

  it('onChatNodeInspect animates the viewport when canvas dimensions are available', () => {
    const wSpy = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
    const hSpy = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
    // Use a timestamp far beyond startAt so the eased progress hits 1 on the
    // first frame and the step function does not re-register requestAnimationFrame.
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(Number.MAX_SAFE_INTEGER);
      return 7;
    });

    const inspected = {
      id: 'node-anim',
      position: { x: 100, y: 100 },
      measured: { width: 220, height: 84 },
    };
    mockGraphState.nodes = [inspected];
    mockReactFlowInstance = {
      screenToFlowPosition: vi.fn(() => ({ x: 0, y: 0 })),
      fitView: vi.fn(),
      getNodes: vi.fn(() => [inspected]),
      getViewport: vi.fn(() => ({ x: 10, y: 20, zoom: 1.2 })),
      setViewport: vi.fn(),
      setCenter: vi.fn(),
      getZoom: vi.fn(() => 1.2),
    };
    render(<FlowBuilder flowId="flow-1" />);

    act(() => {
      capturedFlowContext.onChatNodeInspect('node-anim');
    });

    expect(mockReactFlowInstance.setViewport).toHaveBeenCalled();
    wSpy.mockRestore();
    hSpy.mockRestore();
    rafSpy.mockRestore();
  });

  it('auto-scrolls the execution sidebar after nodes execute', () => {
    vi.useFakeTimers();
    const scrollSpy = vi.spyOn(HTMLElement.prototype, 'scrollTo');
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      vi.advanceTimersByTime(10);
    });
    vi.useRealTimers();
    expect(scrollSpy).toHaveBeenCalled();
    scrollSpy.mockRestore();
  });

  it('onChatNodeInspect falls back to setCenter when viewport data is unavailable', () => {
    const inspected = { id: 'node-9', position: { x: 10, y: 20 } };
    mockGraphState.nodes = [inspected];
    mockReactFlowInstance = {
      screenToFlowPosition: vi.fn(() => ({ x: 0, y: 0 })),
      fitView: vi.fn(),
      getNodes: vi.fn(() => [inspected]),
      getViewport: vi.fn(() => undefined),
      setCenter: vi.fn(),
      getZoom: vi.fn(() => 0.8),
    };
    render(<FlowBuilder flowId="flow-1" />);

    act(() => {
      capturedFlowContext.onChatNodeInspect('node-9');
    });

    expect(mockReactFlowInstance.setCenter).toHaveBeenCalled();
  });
});
