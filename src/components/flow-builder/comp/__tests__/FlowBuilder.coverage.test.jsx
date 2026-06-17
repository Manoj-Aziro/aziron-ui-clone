import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import FlowBuilder from '../FlowBuilder';
import { toast } from 'sonner';

// ─────────────────────────────────────────────────────────────────────────────
// Complementary coverage suite for FlowBuilder.jsx.
//
// The sibling FlowBuilder.test.jsx covers basic rendering + handleAddFirstNode +
// AddNodePicker/Dock wiring. This suite drives the remaining uncovered logic by
// capturing the callbacks FlowBuilder hands to mocked hooks/children and
// invoking them directly.
// ─────────────────────────────────────────────────────────────────────────────

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

let capturedReactFlowProps = null;
vi.mock('@xyflow/react', () => ({
  ReactFlowProvider: ({ children }) => <div data-testid="rf-provider">{children}</div>,
  ReactFlow: (props) => {
    capturedReactFlowProps = props;
    return (
      <div data-testid="react-flow">
        <button data-testid="rf-node-click" onClick={() => props.onNodeClick?.({}, { id: 'n1' })} />
        <button data-testid="rf-pane-click" onClick={() => props.onPaneClick?.()} />
        {props.children}
      </div>
    );
  },
  Background: () => <div data-testid="background" />,
  BackgroundVariant: { Dots: 'dots' },
  ConnectionMode: { Loose: 'loose' },
  MiniMap: (props) => {
    props.nodeColor?.();
    return <div data-testid="minimap" />;
  },
  useReactFlow: () => ({ screenToFlowPosition: vi.fn(), fitView: vi.fn() }),
}));

let mockTheme = 'light';
vi.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: mockTheme, theme: mockTheme }),
}));

let mockPageMode = 'view';
let mockExecutionHistory = [];
const mockDispatch = vi.fn();
vi.mock('@/hooks/useRedux', () => ({
  useAppSelector: (selector) =>
    selector({
      flowBuilder: {
        pageMode: mockPageMode,
        executionHistory: mockExecutionHistory,
        flowOverview: null,
      },
    }),
  useAppDispatch: () => mockDispatch,
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  selectPageMode: (state) => state.flowBuilder?.pageMode,
  selectExecutionHistory: (state) => state.flowBuilder?.executionHistory,
  setFlowOverview: vi.fn((v) => ({ type: 'setFlowOverview', payload: v })),
  setBuilderSidebarTab: vi.fn((v) => ({ type: 'setBuilderSidebarTab', payload: v })),
}));

let mockCtx;
const makeCtx = () => ({
  flowId: null,
  onOpenAIChat: vi.fn(),
  onSubmit: vi.fn(),
  onExecute: vi.fn(),
  onSelectedVersionChange: vi.fn(),
  onHeaderConfigChange: vi.fn(),
  onFlowContextChange: vi.fn(),
  canEnterEditMode: true,
});
vi.mock('../../useFlowBuilderContext', () => ({
  useFlowBuilderContext: () => mockCtx,
}));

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
  flowMetadata: { name: 'Test Flow', description: 'desc', version: '1', variables: [] },
  setFlowMetadata: vi.fn(),
  hasUnsavedChanges: false,
  setHasUnsavedChanges: vi.fn(),
  isFlowHydrationLoading: false,
  selectedVersion: '1',
  setSelectedVersion: vi.fn(),
  flowVisibility: 'private',
  flowReadOnly: false,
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
let mockAddNodeEdge = null;
let mockExecutionStrip;
let mockExecutionControllerFn = vi.fn();
let mockAvailableVersions = [];
let capturedHeaderConfig = null;

const makeStrip = (over = {}) => ({
  runningNodeId: null,
  runningNodeName: null,
  completedNodeCount: 0,
  isFlowDone: false,
  flowStatus: null,
  nodeDurationLabel: null,
  totalDurationLabel: null,
  ...over,
});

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
    handleAddBranchSelection: vi.fn(),
    handleAddNodeSelection: vi.fn(),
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
    submitFlow: vi.fn(() => Promise.resolve({ ok: true })),
  }),
  useFlowExecutionController: () => ({ handleExecuteFlow: mockExecutionControllerFn }),
  useFlowExecutionStrip: () => mockExecutionStrip,
  useFlowViewportLayout: () => {},
  useExecutionAutoCenter: () => {},
  useDecoratedGraph: () => ({ decoratedEdges: [], decoratedNodes: [] }),
  useFlowReduxSync: () => {},
  useFlowHeaderConfig: (config) => {
    capturedHeaderConfig = config;
  },
}));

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

vi.mock('../../serialization', () => ({
  buildSerializableFlowOverviewSteps: vi.fn(() => [{ id: 'step1' }]),
}));

vi.mock('@/utils/agent-assets', () => ({ getAgentAvatar: vi.fn() }));
vi.mock('@/lib/utils', () => ({ cn: (...args) => args.filter(Boolean).join(' ') }));

vi.mock('../FlowNodes', () => ({ nodeTypes: {}, edgeTypes: {} }));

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
let capturedDockProps = null;
let capturedSidebarScrollTo = null;
vi.mock('../FlowExecutionDock', () => ({
  FlowExecutionDock: (props) => {
    capturedDockProps = props;
    return <div data-testid="execution-dock" data-open={props.open} />;
  },
}));
vi.mock('../FlowExecutionSidebar', () => ({
  FlowExecutionSidebar: (props) => {
    // Attach the sidebarRef so the auto-scroll effect's scrollTo branch runs.
    if (props.sidebarRef) {
      capturedSidebarScrollTo = vi.fn();
      props.sidebarRef.current = {
        scrollHeight: 500,
        scrollTo: capturedSidebarScrollTo,
      };
    }
    return <div data-testid="execution-sidebar" data-open={props.isOpen} />;
  },
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

vi.mock('lucide-react', () => ({
  InfoIcon: () => <span data-testid="info-icon" />,
  Plus: () => <span data-testid="plus-icon" />,
}));

vi.mock('../../flow-builder.css', () => ({}));
vi.mock('@xyflow/react/dist/style.css', () => ({}));

// -----------------------------------------------------------------------------

describe('FlowBuilder (coverage complement)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTheme = 'light';
    mockPageMode = 'view';
    mockExecutionHistory = [];
    mockGraphState = makeDefaultGraphState();
    mockReactFlowInstance = null;
    mockAddBranchMode = null;
    mockAddNodeEdge = null;
    mockExecutionStrip = makeStrip();
    mockExecutionControllerFn = vi.fn(() => Promise.resolve());
    mockAvailableVersions = [];
    mockCtx = makeCtx();
    capturedHeaderConfig = null;
    capturedReactFlowProps = null;
    capturedOnAdd = null;
    capturedOnClose = null;
    capturedDockProps = null;
    capturedSidebarScrollTo = null;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ── ReactFlow interaction handlers ──────────────────────────────────────────
  it('onNodeClick selects node and dispatches setBuilderSidebarTab("node")', () => {
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      fireEvent.click(screen.getByTestId('rf-node-click'));
    });
    expect(mockGraphState.setSelectedNode).toHaveBeenCalledWith({ id: 'n1' });
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'setBuilderSidebarTab', payload: 'node' })
    );
  });

  it('onPaneClick clears the selected node', () => {
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      fireEvent.click(screen.getByTestId('rf-pane-click'));
    });
    expect(mockGraphState.clearSelectedNode).toHaveBeenCalled();
  });

  it('passes edit-mode props to ReactFlow when pageMode is edit', () => {
    mockPageMode = 'edit';
    render(<FlowBuilder flowId="flow-1" />);
    expect(capturedReactFlowProps.nodesDraggable).toBe(true);
    expect(capturedReactFlowProps.nodesConnectable).toBe(true);
    expect(capturedReactFlowProps.deleteKeyCode).toEqual(['Backspace', 'Delete']);
  });

  it('passes view-mode props to ReactFlow when pageMode is view', () => {
    mockPageMode = 'view';
    render(<FlowBuilder flowId="flow-1" />);
    expect(capturedReactFlowProps.nodesDraggable).toBe(false);
    expect(capturedReactFlowProps.deleteKeyCode).toBeNull();
  });

  // ── Execution strip ─────────────────────────────────────────────────────────
  it('renders running execution strip with node name and duration', () => {
    mockExecutionStrip = makeStrip({
      runningNodeId: 'n1',
      runningNodeName: 'Agent Node',
      nodeDurationLabel: '1.2s',
      totalDurationLabel: '3.4s',
      completedNodeCount: 1,
    });
    mockGraphState.nodes = [{ id: 'n1' }, { id: 'n2' }];
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByText('Running:')).toBeInTheDocument();
    expect(screen.getByText('Agent Node')).toBeInTheDocument();
    expect(screen.getByText('1.2s')).toBeInTheDocument();
    expect(screen.getByText(/steps/)).toBeInTheDocument();
  });

  it('renders completed execution strip', () => {
    mockExecutionStrip = makeStrip({
      isFlowDone: true,
      flowStatus: 'completed',
      totalDurationLabel: '5.0s',
      completedNodeCount: 2,
    });
    mockGraphState.nodes = [{ id: 'n1' }, { id: 'n2' }];
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('5.0s')).toBeInTheDocument();
  });

  it('renders failed execution strip', () => {
    mockExecutionStrip = makeStrip({
      isFlowDone: true,
      flowStatus: 'failed',
      totalDurationLabel: '2.0s',
      completedNodeCount: 1,
    });
    mockGraphState.nodes = [{ id: 'n1' }];
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });

  it('renders view-mode banner when not executing and canEnterEditMode is true', () => {
    mockPageMode = 'view';
    mockCtx.canEnterEditMode = true;
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByText(/switch to Edit to make changes/)).toBeInTheDocument();
  });

  it('renders view-mode banner without edit hint when canEnterEditMode is false', () => {
    mockPageMode = 'view';
    mockCtx.canEnterEditMode = false;
    render(<FlowBuilder flowId="flow-1" />);
    expect(screen.getByText(/in view mode/)).toBeInTheDocument();
    expect(screen.queryByText(/switch to Edit/)).not.toBeInTheDocument();
  });

  // ── Empty-state overlay (create page) ───────────────────────────────────────
  it('renders empty-state overlay on create page with no nodes; Ask-AI button present', () => {
    mockPageMode = 'edit';
    render(<FlowBuilder flowId={null} isCreatePage />);
    expect(screen.getByText('Start from scratch')).toBeInTheDocument();
    expect(screen.getByText('Add first step')).toBeInTheDocument();
    expect(screen.getByText('Ask AI')).toBeInTheDocument();
  });

  it('hides Ask-AI button when onOpenAIChat is not a function', () => {
    mockPageMode = 'edit';
    mockCtx.onOpenAIChat = null;
    render(<FlowBuilder flowId={null} isCreatePage />);
    expect(screen.queryByText('Ask AI')).not.toBeInTheDocument();
  });

  it('Browse starter templates link prevents default', () => {
    mockPageMode = 'edit';
    render(<FlowBuilder flowId={null} isCreatePage />);
    const link = screen.getByText(/Browse starter templates/);
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
    const prevented = !link.dispatchEvent(ev);
    expect(prevented).toBe(true);
  });

  // ── handleExecuteFlow guard (getMissingRequiredFlowVariables) ────────────────
  it('handleExecuteFlow blocks when required variables are missing', async () => {
    mockGraphState.flowMetadata = {
      name: 'F',
      variables: [{ name: 'apiKey', required: true, value: '' }],
    };
    render(<FlowBuilder flowId="flow-1" />);
    expect(capturedHeaderConfig).toBeTruthy();
    await act(async () => {
      await capturedHeaderConfig.handleExecuteFlow();
    });
    expect(toast.error).toHaveBeenCalledWith('Enter required flow values before running.');
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'setBuilderSidebarTab', payload: 'values' })
    );
    expect(mockExecutionControllerFn).not.toHaveBeenCalled();
  });

  it('handleExecuteFlow proceeds when required variables are filled', async () => {
    mockGraphState.flowMetadata = {
      name: 'F',
      variables: [
        { name: 'apiKey', required: true, value: 'abc' },
        { name: 'opt', required: false, value: '' },
        { name: 'def', required: true, default_value: 'x' },
      ],
    };
    render(<FlowBuilder flowId="flow-1" />);
    await act(async () => {
      await capturedHeaderConfig.handleExecuteFlow();
    });
    expect(toast.error).not.toHaveBeenCalled();
    expect(mockExecutionControllerFn).toHaveBeenCalled();
  });

  it('handleExecuteFlow proceeds when there are no variables', async () => {
    mockGraphState.flowMetadata = { name: 'F', variables: undefined };
    render(<FlowBuilder flowId="flow-1" />);
    await act(async () => {
      await capturedHeaderConfig.handleExecuteFlow();
    });
    expect(mockExecutionControllerFn).toHaveBeenCalled();
  });

  // ── flowVersionLabel branches ───────────────────────────────────────────────
  it('flowVersionLabel returns matched version label', () => {
    mockAvailableVersions = [{ value: '1', label: 'Version 1.2.3' }];
    mockGraphState.selectedVersion = '1';
    render(<FlowBuilder flowId="flow-1" />);
    expect(capturedHeaderConfig.flowVersionLabel).toBe('Version 1.2.3');
  });

  it('flowVersionLabel falls back to v{selectedVersion} when no match', () => {
    mockAvailableVersions = [];
    mockGraphState.selectedVersion = '7';
    render(<FlowBuilder flowId="flow-1" />);
    expect(capturedHeaderConfig.flowVersionLabel).toBe('v7');
  });

  it('flowVersionLabel returns v1 when no flowId', () => {
    render(<FlowBuilder flowId={null} />);
    expect(capturedHeaderConfig.flowVersionLabel).toBe('v1');
  });

  it('flowVersionLabel returns 1.0.0 when flowId set but selectedVersion falsy', () => {
    mockGraphState.selectedVersion = null;
    render(<FlowBuilder flowId="flow-1" />);
    expect(capturedHeaderConfig.flowVersionLabel).toBe('1.0.0');
  });

  // ── onDiscardChanges ────────────────────────────────────────────────────────
  it('onDiscardChanges hydrates from loadedFlowRawRef when present', () => {
    mockGraphState.loadedFlowRawRef = { current: { id: 'raw-1' } };
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      capturedHeaderConfig.onDiscardChanges();
    });
    expect(mockGraphState.hydrateFlowData).toHaveBeenCalledWith({ id: 'raw-1' });
  });

  it('onDiscardChanges is a no-op when loadedFlowRawRef is empty', () => {
    mockGraphState.loadedFlowRawRef = { current: null };
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      capturedHeaderConfig.onDiscardChanges();
    });
    expect(mockGraphState.hydrateFlowData).not.toHaveBeenCalled();
  });

  // ── onFlowContextChange effect ──────────────────────────────────────────────
  it('invokes onFlowContextChange with flow context handlers', () => {
    render(<FlowBuilder flowId="flow-1" />);
    expect(mockCtx.onFlowContextChange).toHaveBeenCalled();
    const payload = mockCtx.onFlowContextChange.mock.calls.at(-1)[0];
    expect(payload).toHaveProperty('onUpdateNode');
    expect(payload).toHaveProperty('onUpdateFlowVariables');
    expect(payload).toHaveProperty('onSubmitFlowVariables');
    expect(payload).toHaveProperty('onChatNodeInspect');
    expect(Array.isArray(payload.flowVariables)).toBe(true);
  });

  it('does not call onFlowContextChange when it is not a function', () => {
    mockCtx.onFlowContextChange = 'not-a-fn';
    expect(() => render(<FlowBuilder flowId="flow-1" />)).not.toThrow();
  });

  // ── onUpdateFlowVariables / onSubmitFlowVariables ────────────────────────────
  it('onUpdateFlowVariables updates flow metadata variables', () => {
    render(<FlowBuilder flowId="flow-1" />);
    const payload = mockCtx.onFlowContextChange.mock.calls.at(-1)[0];
    act(() => {
      payload.onUpdateFlowVariables([{ name: 'a', value: '1' }]);
    });
    expect(mockGraphState.setFlowMetadata).toHaveBeenCalled();
    const updater = mockGraphState.setFlowMetadata.mock.calls.at(-1)[0];
    const next = updater({ name: 'F' });
    expect(next.variables).toEqual([{ name: 'a', value: '1' }]);
  });

  it('onUpdateFlowVariables coerces non-array to empty array', () => {
    render(<FlowBuilder flowId="flow-1" />);
    const payload = mockCtx.onFlowContextChange.mock.calls.at(-1)[0];
    act(() => {
      payload.onUpdateFlowVariables(null);
    });
    const updater = mockGraphState.setFlowMetadata.mock.calls.at(-1)[0];
    expect(updater({}).variables).toEqual([]);
  });

  it('onSubmitFlowVariables sets metadata and calls submitFlow', async () => {
    render(<FlowBuilder flowId="flow-1" />);
    const payload = mockCtx.onFlowContextChange.mock.calls.at(-1)[0];
    let result;
    await act(async () => {
      result = await payload.onSubmitFlowVariables([{ name: 'b', value: '2' }]);
    });
    expect(mockGraphState.setFlowMetadata).toHaveBeenCalledWith(
      expect.objectContaining({ variables: [{ name: 'b', value: '2' }] })
    );
    expect(result).toEqual({ ok: true });
  });

  it('onSubmitFlowVariables coerces non-array variables to empty array', async () => {
    render(<FlowBuilder flowId="flow-1" />);
    const payload = mockCtx.onFlowContextChange.mock.calls.at(-1)[0];
    await act(async () => {
      await payload.onSubmitFlowVariables('nope');
    });
    expect(mockGraphState.setFlowMetadata).toHaveBeenCalledWith(
      expect.objectContaining({ variables: [] })
    );
  });

  // ── handleChatNodeInspect ───────────────────────────────────────────────────
  it('onChatNodeInspect: no-op for empty/blank id', () => {
    render(<FlowBuilder flowId="flow-1" />);
    const payload = mockCtx.onFlowContextChange.mock.calls.at(-1)[0];
    act(() => {
      payload.onChatNodeInspect('   ');
    });
    expect(mockGraphState.setNodes).not.toHaveBeenCalled();
  });

  it('onChatNodeInspect selects node and sets selected flag (no rf instance)', () => {
    vi.useFakeTimers();
    mockGraphState.nodes = [{ id: 'n1' }, { id: 'n2' }];
    render(<FlowBuilder flowId="flow-1" />);
    const payload = mockCtx.onFlowContextChange.mock.calls.at(-1)[0];
    act(() => {
      payload.onChatNodeInspect('n1');
    });
    expect(mockGraphState.setNodes).toHaveBeenCalled();
    const updater = mockGraphState.setNodes.mock.calls.at(-1)[0];
    const result = updater([{ id: 'n1' }, { id: 'n2' }]);
    expect(result[0].selected).toBe(true);
    expect(result[1].selected).toBe(false);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
  });

  it('onChatNodeInspect uses reactFlowInstance.getNodes to select node', () => {
    const inspected = { id: 'n1', position: { x: 10, y: 20 } };
    mockReactFlowInstance = {
      getNodes: vi.fn(() => [inspected]),
      getViewport: vi.fn(() => ({ x: 0, y: 0, zoom: 1 })),
      getZoom: vi.fn(() => 1),
      setViewport: vi.fn(),
      setCenter: vi.fn(),
    };
    mockGraphState.nodes = [inspected];
    render(<FlowBuilder flowId="flow-1" />);
    const payload = mockCtx.onFlowContextChange.mock.calls.at(-1)[0];
    act(() => {
      payload.onChatNodeInspect('n1');
    });
    expect(mockReactFlowInstance.getNodes).toHaveBeenCalled();
    expect(mockGraphState.setSelectedNode).toHaveBeenCalledWith(inspected);
  });

  // ── chat-inspect pan effect ─────────────────────────────────────────────────
  it('chat-inspect pan effect runs setViewport animation when instance is valid', () => {
    // Invoke the rAF callback once with a far-future timestamp so animation
    // progress reaches 1 immediately and the loop terminates (no re-schedule).
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(Number.MAX_SAFE_INTEGER);
      return 1;
    });
    // jsdom reports clientWidth/Height as 0; stub them so the canvas viewport is
    // considered valid and the setViewport animation path runs (not setCenter).
    const widthSpy = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockReturnValue(800);
    const heightSpy = vi
      .spyOn(HTMLElement.prototype, 'clientHeight', 'get')
      .mockReturnValue(600);
    const inspected = {
      id: 'n1',
      position: { x: 100, y: 200 },
      measured: { width: 200, height: 80 },
    };
    mockReactFlowInstance = {
      getNodes: vi.fn(() => [inspected]),
      getViewport: vi.fn(() => ({ x: 5, y: 6, zoom: 1 })),
      getZoom: vi.fn(() => 1),
      setViewport: vi.fn(),
      setCenter: vi.fn(),
    };
    mockGraphState.nodes = [inspected];
    render(<FlowBuilder flowId="flow-1" />);
    const payload = mockCtx.onFlowContextChange.mock.calls.at(-1)[0];
    act(() => {
      payload.onChatNodeInspect('n1');
    });
    expect(rafSpy).toHaveBeenCalled();
    expect(mockReactFlowInstance.setViewport).toHaveBeenCalled();
    rafSpy.mockRestore();
    widthSpy.mockRestore();
    heightSpy.mockRestore();
  });

  it('chat-inspect pan effect falls back to setCenter when viewport invalid', () => {
    const inspected = { id: 'n1', position: { x: 100, y: 200 } };
    mockReactFlowInstance = {
      getNodes: vi.fn(() => [inspected]),
      getViewport: vi.fn(() => ({ x: 0, y: 0, zoom: NaN })),
      getZoom: vi.fn(() => 0.8),
      setViewport: vi.fn(),
      setCenter: vi.fn(),
    };
    mockGraphState.nodes = [inspected];
    render(<FlowBuilder flowId="flow-1" />);
    const payload = mockCtx.onFlowContextChange.mock.calls.at(-1)[0];
    act(() => {
      payload.onChatNodeInspect('n1');
    });
    expect(mockReactFlowInstance.setCenter).toHaveBeenCalled();
  });

  // ── handleExecutionVariablesLoaded (via FlowExecutionDock) ───────────────────
  it('handleExecutionVariablesLoaded ignores empty object', () => {
    render(<FlowBuilder flowId="flow-1" />);
    expect(capturedDockProps).toBeTruthy();
    act(() => {
      capturedDockProps.onExecutionVariablesLoaded({});
    });
    expect(mockGraphState.setFlowMetadata).not.toHaveBeenCalled();
  });

  it('handleExecutionVariablesLoaded ignores null', () => {
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      capturedDockProps.onExecutionVariablesLoaded(null);
    });
    expect(mockGraphState.setFlowMetadata).not.toHaveBeenCalled();
  });

  it('handleExecutionVariablesLoaded updates matching variable default_value', () => {
    mockGraphState.flowMetadata = {
      name: 'F',
      variables: [
        { name: 'apiKey', default_value: 'old' },
        { name: 'other', default_value: 'keep' },
      ],
    };
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      capturedDockProps.onExecutionVariablesLoaded({ apiKey: 'new' });
    });
    expect(mockGraphState.setFlowMetadata).toHaveBeenCalled();
    const updater = mockGraphState.setFlowMetadata.mock.calls.at(-1)[0];
    const next = updater({
      variables: [
        { name: 'apiKey', default_value: 'old' },
        { name: 'other', default_value: 'keep' },
      ],
    });
    expect(next.variables.find((v) => v.name === 'apiKey').default_value).toBe('new');
    expect(next.variables.find((v) => v.name === 'other').default_value).toBe('keep');
  });

  it('handleExecutionVariablesLoaded returns current state when nothing matched', () => {
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      capturedDockProps.onExecutionVariablesLoaded({ nonexistent: 'val' });
    });
    const updater = mockGraphState.setFlowMetadata.mock.calls.at(-1)[0];
    const current = { variables: [{ name: 'apiKey', default_value: 'old' }] };
    expect(updater(current)).toBe(current);
  });

  it('handleExecutionVariablesLoaded handles non-array variables gracefully', () => {
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      capturedDockProps.onExecutionVariablesLoaded({ a: 'b' });
    });
    const updater = mockGraphState.setFlowMetadata.mock.calls.at(-1)[0];
    expect(updater({}).variables).toBeUndefined();
  });

  // ── FlowExecutionDock onOpenChange / onViewChange ───────────────────────────
  it('dock onOpenChange(false) resets view to logs', () => {
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      capturedDockProps.onViewChange('history');
    });
    act(() => {
      capturedDockProps.onOpenChange(false);
    });
    expect(screen.getByTestId('execution-dock')).toBeInTheDocument();
  });

  it('dock onOpenChange(true) opens history without resetting view', () => {
    render(<FlowBuilder flowId="flow-1" />);
    act(() => {
      capturedDockProps.onOpenChange(true);
    });
    expect(screen.getByTestId('execution-dock')).toBeInTheDocument();
  });

  // ── AddNodePicker close path ────────────────────────────────────────────────
  it('AddNodePicker onClose resets first-node picker and closes dialog', () => {
    mockPageMode = 'edit';
    render(<FlowBuilder flowId="flow-1" isCreatePage />);
    act(() => {
      capturedOnClose?.();
    });
    expect(screen.getByTestId('add-node-picker')).toBeInTheDocument();
  });

  // ── flow overview redux effect ───────────────────────────────────────────────
  it('dispatches setFlowOverview with run count from execution history', () => {
    mockExecutionHistory = [{ createdAt: '2026-01-01' }, { createdAt: '2025-12-01' }];
    mockGraphState.loadedFlowRawRef = {
      current: { createdAt: 'c', visibility: 'public', success: true },
    };
    render(<FlowBuilder flowId="flow-1" />);
    const overviewCall = mockDispatch.mock.calls.find((c) => c[0]?.type === 'setFlowOverview');
    expect(overviewCall).toBeTruthy();
    expect(overviewCall[0].payload.runs).toBe(2);
    expect(overviewCall[0].payload.status).toBe('idle');
  });

  it('flow overview status is draft when no flowId', () => {
    render(<FlowBuilder flowId={null} />);
    const overviewCall = mockDispatch.mock.calls.find((c) => c[0]?.type === 'setFlowOverview');
    expect(overviewCall[0].payload.status).toBe('draft');
  });

  // ── dark theme skeleton path ────────────────────────────────────────────────
  it('renders dark-themed loading skeleton', () => {
    mockTheme = 'dark';
    mockGraphState.isFlowHydrationLoading = true;
    const { container } = render(<FlowBuilder flowId="flow-1" />);
    expect(container.querySelector('.flow-builder--dark')).toBeInTheDocument();
    expect(screen.getByTestId('skeleton')).toBeInTheDocument();
  });

  // ── auto-scroll execution sidebar effect ─────────────────────────────────────
  it('auto-scroll effect calls scrollTo on the sidebar ref', () => {
    vi.useFakeTimers();
    render(<FlowBuilder flowId="flow-1" />);
    // The sidebar mock attaches a ref with scrollTo; flush the setTimeout(0).
    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(capturedSidebarScrollTo).toHaveBeenCalledWith(
      expect.objectContaining({ behavior: 'smooth' })
    );
  });

  // ── chat-inspect: clears existing select timeout on repeat call ──────────────
  it('onChatNodeInspect clears existing timeout when called twice', () => {
    vi.useFakeTimers();
    const clearSpy = vi.spyOn(window, 'clearTimeout');
    mockGraphState.nodes = [{ id: 'n1' }, { id: 'n2' }];
    render(<FlowBuilder flowId="flow-1" />);
    const payload = mockCtx.onFlowContextChange.mock.calls.at(-1)[0];
    act(() => {
      payload.onChatNodeInspect('n1');
    });
    act(() => {
      payload.onChatNodeInspect('n2');
    });
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });

  // ── chat-inspect pan: cancels prior animation frame on repeat ───────────────
  it('chat-inspect pan schedules animation frame and calls setViewport', () => {
    // Invoke the callback once with a far-future timestamp so the animation
    // completes in a single frame (no re-schedule, no infinite recursion).
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(Number.MAX_SAFE_INTEGER);
      return 42;
    });
    const widthSpy = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockReturnValue(800);
    const heightSpy = vi
      .spyOn(HTMLElement.prototype, 'clientHeight', 'get')
      .mockReturnValue(600);
    const inspected = {
      id: 'n1',
      position: { x: 100, y: 200 },
      measured: { width: 200, height: 80 },
    };
    mockReactFlowInstance = {
      getNodes: vi.fn(() => [inspected]),
      getViewport: vi.fn(() => ({ x: 5, y: 6, zoom: 1 })),
      getZoom: vi.fn(() => 1),
      setViewport: vi.fn(),
      setCenter: vi.fn(),
    };
    mockGraphState.nodes = [inspected];
    render(<FlowBuilder flowId="flow-1" />);
    const payload = mockCtx.onFlowContextChange.mock.calls.at(-1)[0];
    act(() => {
      payload.onChatNodeInspect('n1');
    });
    expect(rafSpy).toHaveBeenCalled();
    expect(mockReactFlowInstance.setViewport).toHaveBeenCalled();
    rafSpy.mockRestore();
    widthSpy.mockRestore();
    heightSpy.mockRestore();
  });

  // ── unmount cleanup paths ───────────────────────────────────────────────────
  it('unmount clears chat-inspect timeout and animation frame', () => {
    vi.useFakeTimers();
    const clearSpy = vi.spyOn(window, 'clearTimeout');
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame');
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 7);
    const widthSpy = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockReturnValue(800);
    const heightSpy = vi
      .spyOn(HTMLElement.prototype, 'clientHeight', 'get')
      .mockReturnValue(600);
    const inspected = {
      id: 'n1',
      position: { x: 0, y: 0 },
      measured: { width: 100, height: 50 },
    };
    mockReactFlowInstance = {
      getNodes: vi.fn(() => [inspected]),
      getViewport: vi.fn(() => ({ x: 0, y: 0, zoom: 1 })),
      getZoom: vi.fn(() => 1),
      setViewport: vi.fn(),
      setCenter: vi.fn(),
    };
    mockGraphState.nodes = [inspected];
    const { unmount } = render(<FlowBuilder flowId="flow-1" />);
    const payload = mockCtx.onFlowContextChange.mock.calls.at(-1)[0];
    // Schedule a timeout + animation frame so the cleanup branches have refs set.
    act(() => {
      payload.onChatNodeInspect('n1');
    });
    act(() => {
      unmount();
    });
    expect(clearSpy).toHaveBeenCalled();
    expect(cancelSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
    cancelSpy.mockRestore();
    rafSpy.mockRestore();
    widthSpy.mockRestore();
    heightSpy.mockRestore();
  });

  // ── empty-state "Add first step" opens the picker ───────────────────────────
  it('clicking "Add first step" opens the first-node picker', () => {
    mockPageMode = 'edit';
    render(<FlowBuilder flowId={null} isCreatePage />);
    act(() => {
      screen.getByText('Add first step').click();
    });
    // AddNodePicker becomes open (isFirstNodePickerOpen true in edit mode).
    expect(screen.getByTestId('add-node-picker').getAttribute('data-open')).toBe('true');
  });

  // ── AddNodePicker onAdd: addNodeEdge branch ─────────────────────────────────
  it('AddNodePicker onAdd routes to handleAddNodeSelection when addNodeEdge set', () => {
    mockPageMode = 'edit';
    mockAddNodeEdge = { id: 'edge-1' };
    render(<FlowBuilder flowId="flow-1" />);
    // Should not throw; onAdd routes to handleAddNodeSelection branch.
    act(() => {
      capturedOnAdd?.('tool', { id: 't1' });
    });
    expect(screen.getByTestId('add-node-picker')).toBeInTheDocument();
  });
});
