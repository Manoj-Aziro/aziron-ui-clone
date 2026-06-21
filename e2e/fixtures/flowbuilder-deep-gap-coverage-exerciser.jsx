/* global Element, Event, HTMLCanvasElement, KeyboardEvent, MouseEvent, document, localStorage, requestAnimationFrame, sessionStorage, window */

import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactFlowProvider } from '@xyflow/react';
import { act, cleanup, renderHook } from '@testing-library/react';
import {
  fireEvent,
  getAllByRole,
  getByLabelText,
  getByRole,
  getByText,
  queryByRole,
  queryByText,
  waitFor,
} from '@testing-library/dom';

import rootReducer from '/src/redux/reducer.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import { AgentSidebarContext } from '/src/components/app-layout/useAgentSidebar.jsx';
import { SidebarProvider } from '/src/components/ui/sidebar.jsx';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';
import { FlowBuilderContext } from '/src/components/flow-builder/FlowBuilderContext.js';
import FlowBuilder from '/src/components/flow-builder/comp/FlowBuilder.jsx';
import { ExecutionLogsPanel } from '/src/components/flow-builder/comp/ExecutionLogsPanel.jsx';
import FlowOverview from '/src/components/flow-builder/comp/FlowOverview.jsx';
import { FlowModeProvider } from '/src/components/flow-builder/FlowModeProvider.jsx';
import { PeopleVariableInput } from '/src/components/flow-builder/people/PeopleVariableInput.jsx';
import {
  useExecutionAutoCenter,
  useFlowExecutionStrip,
  useFlowNodeInsertion,
  useFlowNodeSync,
  useFlowViewportLayout,
} from '/src/components/flow-builder/hooks/index.js';
import { useFlowsPage } from '/src/components/flow-builder/hooks/useFlowsPage.js';
import { setFlowExecutionSnapshot } from '/src/redux/slices/flowChatSlice.js';

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const noop = () => {};
const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));

const sampleNodes = [
  {
    id: 'trigger',
    type: 'base-node',
    position: { x: 0, y: 0 },
    measured: { width: 220, height: 80 },
    data: {
      label: 'Start chat',
      nodeType: 'chat_trigger',
      isStarter: true,
      showSourceHandle: true,
      showTargetHandle: false,
      status: 'Idle',
      inputs: {},
      outputs: { message: { type: 'string', value: 'hello' } },
    },
  },
  {
    id: 'approval',
    type: 'base-node',
    position: { x: 340, y: 0 },
    measured: { width: 240, height: 92 },
    data: {
      label: 'Approval',
      nodeType: 'human_approval',
      showSourceHandle: true,
      showTargetHandle: true,
      status: 'Idle',
      inputs: { request: { type: 'string', value: null } },
      outputs: { approved: { type: 'boolean', value: null } },
    },
  },
  {
    id: 'notify',
    type: 'base-node',
    position: { x: 680, y: 140 },
    measured: { width: 220, height: 80 },
    data: {
      label: 'Notify team',
      nodeType: 'notification',
      isTerminal: true,
      showSourceHandle: false,
      showTargetHandle: true,
      status: 'Idle',
      inputs: {},
      outputs: {},
    },
  },
];

const sampleEdges = [
  {
    id: 'edge-trigger-approval',
    source: 'trigger',
    target: 'approval',
    sourceHandle: 'source',
    targetHandle: 'target',
  },
  {
    id: 'edge-approval-notify',
    source: 'approval',
    target: 'notify',
    sourceHandle: 'approved',
    targetHandle: 'target',
  },
];

const baseFlow = {
  id: 'deep-flow',
  name: 'Deep Gap Flow',
  description: 'Deterministic deep gap flow',
  status: 'idle',
  version: '4',
  latest_version: '4',
  latestVersion: '4',
  visibility: 'private',
  user_id: 'deep-user',
  variables: [
    { name: 'required_value', type: 'string', required: true, default_value: 'ready' },
    { name: 'reviewers', type: 'people', default_value: ['lead@aziron.local'] },
  ],
  nodes: [
    {
      id: 'trigger',
      type: 'chat_trigger',
      name: 'Start chat',
      position: { x: 0, y: 0 },
      ui: { isStarter: true, showSourceHandle: true, showTargetHandle: false },
    },
    {
      id: 'approval',
      type: 'human_approval',
      name: 'Approval',
      position: { x: 340, y: 0 },
    },
    {
      id: 'notify',
      type: 'notification',
      name: 'Notify team',
      position: { x: 680, y: 140 },
      ui: { isTerminal: true },
    },
  ],
  connections: [
    {
      id: 'edge-trigger-approval',
      source_node: 'trigger',
      target_node: 'approval',
      source_port: 'source',
      target_port: 'target',
    },
    {
      id: 'edge-approval-notify',
      source_node: 'approval',
      target_node: 'notify',
      source_port: 'approved',
      target_port: 'target',
    },
  ],
};

function createSummary() {
  return {
    hookPasses: 0,
    componentPasses: 0,
    interactions: 0,
    sourceAreas: [],
    coverageKeys: [],
    errors: [],
  };
}

function addArea(summary, area) {
  if (!summary.sourceAreas.includes(area)) {
    summary.sourceAreas.push(area);
  }
}

function assertCondition(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function recordHook(summary, area, label, fn) {
  addArea(summary, area);
  try {
    await fn();
    summary.hookPasses += 1;
  } catch (error) {
    summary.errors.push(`${area}:${label}: ${error?.message || String(error)}`);
  } finally {
    cleanup();
  }
}

async function recordComponent(summary, area, label, fn) {
  addArea(summary, area);
  try {
    await fn();
    summary.componentPasses += 1;
  } catch (error) {
    summary.errors.push(`${area}:${label}: ${error?.message || String(error)}`);
  }
}

function clickElement(element, summary) {
  if (!element) return false;
  fireEvent.pointerDown(element);
  fireEvent.mouseDown(element);
  fireEvent.click(element);
  summary.interactions += 1;
  return true;
}

function setTextValue(element, value, summary) {
  if (!element) return false;
  fireEvent.focus(element);
  fireEvent.change(element, { target: { value } });
  summary.interactions += 1;
  return true;
}

function setCursorToEnd(element) {
  try {
    const end = String(element?.value || '').length;
    element.setSelectionRange(end, end);
  } catch {
    // Some input types do not support selection ranges.
  }
}

function createCoverageStore(preloaded = {}) {
  const flowBuilder = {
    activeFlowId: baseFlow.id,
    pageMode: 'view',
    selectedNode: sampleNodes[1],
    isFlowHydrationLoading: false,
    hasUnsavedChanges: false,
    flowMetadata: {
      name: baseFlow.name,
      description: baseFlow.description,
      variables: baseFlow.variables,
    },
    executionStartTime: null,
    panelDock: 'right',
    builderSidebarTab: 'node',
    executionHistory: [
      {
        id: 'exec-overview',
        status: 'completed',
        createdAt: '2026-06-19T07:00:00.000Z',
      },
    ],
    flowOverview: null,
    flowExecutionsRaw: null,
    ...(preloaded.flowBuilder || {}),
  };

  const auth = {
    isAuthenticated: true,
    token: 'e2e-flowbuilder-deep-gap-token',
    refreshToken: 'e2e-flowbuilder-deep-gap-refresh',
    expiresAt: futureExpiry,
    status: 'idle',
    loading: false,
    error: null,
    user: {
      id: 'deep-user',
      user_id: 'deep-user',
      email: 'deep.user@aziron.local',
      name: 'Deep User',
      role: 'admin',
      super_user: true,
      groups: ['admin', 'aziron_engineering', 'ar_admin'],
    },
    ...(preloaded.auth || {}),
  };

  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      ...preloaded,
      auth,
      flowBuilder,
      flowChat: preloaded.flowChat || { chats: {} },
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
  setApiClientStore(store);
  return store;
}

const defaultFlowContext = {
  flowId: baseFlow.id,
  flow: { ...baseFlow, nodes: sampleNodes, edges: sampleEdges },
  nodes: sampleNodes,
  edges: sampleEdges,
  selectedNode: sampleNodes[1],
  selectedFlowVersion: '4',
  flowHeaderConfig: null,
  setFlowHeaderConfig: noop,
  setSelectedFlowVersion: noop,
  updateNodes: noop,
  updateEdges: noop,
  onNodesChange: noop,
  onEdgesChange: noop,
  onConnect: noop,
  saveFlow: async () => ({ ok: true }),
  executeFlow: async () => ({ ok: true }),
  sendMessage: async () => ({ ok: true }),
  refreshFlow: async () => ({ ok: true }),
  selectNode: noop,
  setSelectedNode: noop,
};

class CoverageBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch() {}

  render() {
    if (this.state.error) {
      return <div data-deep-gap-error>{String(this.state.error?.message || this.state.error)}</div>;
    }
    return this.props.children;
  }
}

function CoverageProviders({
  children,
  store,
  route = `/flows/${baseFlow.id}`,
  flowContext = defaultFlowContext,
  agentSidebarValue = null,
}) {
  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: 0, staleTime: 0 },
          mutations: { retry: false },
        },
      }),
    []
  );

  const agentValue = useMemo(
    () => ({
      selectedAgent: null,
      isAgentSidebarOpen: false,
      selectAgent: noop,
      clearAgentSelection: noop,
      openCreateAgentDialog: noop,
      rightSidebarContainerRef: { current: null },
      leftSidebarOpen: true,
      setLeftSidebarOpen: noop,
      ...(agentSidebarValue || {}),
    }),
    [agentSidebarValue]
  );

  useEffect(() => {
    setApiClientStore(store);
  }, [store]);

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <AgentSidebarContext.Provider value={agentValue}>
            <TooltipProvider delayDuration={0}>
              <SidebarProvider defaultOpen>
                <FlowBuilderContext.Provider value={flowContext}>
                  <CoverageBoundary>{children}</CoverageBoundary>
                </FlowBuilderContext.Provider>
              </SidebarProvider>
            </TooltipProvider>
          </AgentSidebarContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

async function mount(element, summary, area, label, interact, options = {}) {
  addArea(summary, area);
  const host = document.createElement('div');
  host.dataset.flowBuilderDeepGapHost = label;
  host.style.width = '1280px';
  host.style.minHeight = '720px';
  document.body.appendChild(host);

  const store = options.store || createCoverageStore(options.preloadedState || {});
  const root = createRoot(host);
  root.render(
    <CoverageProviders
      store={store}
      route={options.route}
      flowContext={options.flowContext}
      agentSidebarValue={options.agentSidebarValue}
    >
      {element}
    </CoverageProviders>
  );

  try {
    await waitFor(() => {
      const error = host.querySelector('[data-deep-gap-error]');
      assertCondition(!error, error?.textContent || 'React boundary rendered an error');
    });
    await wait(30);
    await interact(host, store);
  } finally {
    try {
      root.unmount();
    } catch {
      // Ignore cleanup errors after failed renders.
    }
    host.remove();
  }
}

function installBrowserMocks() {
  window.console = {
    ...window.console,
    error: () => {},
    warn: () => {},
  };

  window.scrollTo = window.scrollTo || (() => {});
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
  Element.prototype.setPointerCapture = Element.prototype.setPointerCapture || (() => {});
  Element.prototype.releasePointerCapture = Element.prototype.releasePointerCapture || (() => {});

  window.requestAnimationFrame =
    window.requestAnimationFrame ||
    ((callback) => window.setTimeout(() => callback(Date.now()), 0));
  window.cancelAnimationFrame = window.cancelAnimationFrame || ((id) => window.clearTimeout(id));

  if (!window.matchMedia) {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: noop,
      removeListener: noop,
      addEventListener: noop,
      removeEventListener: noop,
      dispatchEvent: () => false,
    });
  }

  window.IntersectionObserver = class IntersectionObserver {
    constructor(callback) {
      this.callback = callback;
    }
    observe(element) {
      this.element = element;
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  };

  if (!window.ResizeObserver) {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  HTMLCanvasElement.prototype.getContext =
    HTMLCanvasElement.prototype.getContext ||
    (() => ({
      clearRect: noop,
      fillRect: noop,
      getImageData: () => ({ data: [] }),
      putImageData: noop,
      createImageData: () => [],
      setTransform: noop,
      drawImage: noop,
      save: noop,
      fillText: noop,
      restore: noop,
      beginPath: noop,
      moveTo: noop,
      lineTo: noop,
      closePath: noop,
      stroke: noop,
      translate: noop,
      scale: noop,
      rotate: noop,
      arc: noop,
      fill: noop,
      measureText: () => ({ width: 0 }),
      transform: noop,
      rect: noop,
      clip: noop,
    }));

  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: 'e2e-flowbuilder-deep-gap-token',
      refreshToken: 'e2e-flowbuilder-deep-gap-refresh',
      expiresAt: futureExpiry,
      user: { id: 'deep-user', role: 'admin', super_user: true },
    })
  );
  sessionStorage.setItem('flowbuilder-deep-gap-coverage', 'true');
}

async function exerciseExecutionAutoCenter(summary) {
  const area = 'flow-builder/hooks/useExecutionAutoCenter.js';

  await recordHook(summary, area, 'setCenter visible and reset branches', async () => {
    const node = {
      id: 'approval',
      position: { x: 900, y: 700 },
      measured: { width: 240, height: 90 },
    };
    const canvasViewportRef = { current: { clientWidth: 420, clientHeight: 260 } };
    const lastCenteredNodeIdRef = { current: null };
    const autoCenterTimeoutRef = { current: null };
    let centerCalls = 0;
    const reactFlowInstance = {
      getViewport: () => ({ x: 0, y: 0, zoom: 1 }),
      getNode: (id) => (id === node.id ? node : null),
      setCenter: () => {
        centerCalls += 1;
      },
    };

    const rendered = renderHook((props) => useExecutionAutoCenter(props), {
      initialProps: {
        flowExecutionStatus: 'running',
        flowExecutionId: 'exec-1',
        reactFlowInstance,
        runningNodeId: 'approval',
        nodes: [node],
        canvasViewportRef,
        lastCenteredNodeIdRef,
        autoCenterTimeoutRef,
      },
    });

    await act(async () => {
      await wait(160);
    });
    assertCondition(centerCalls === 1, 'setCenter should run once');

    rendered.rerender({
      flowExecutionStatus: 'running',
      flowExecutionId: 'exec-1',
      reactFlowInstance,
      runningNodeId: 'approval',
      nodes: [node],
      canvasViewportRef,
      lastCenteredNodeIdRef,
      autoCenterTimeoutRef,
    });
    await act(async () => {
      await wait(160);
    });
    assertCondition(centerCalls === 1, 'duplicate running node should not recenter');
    rendered.unmount();

    renderHook(() =>
      useExecutionAutoCenter({
        flowExecutionStatus: 'completed',
        flowExecutionId: 'exec-2',
        reactFlowInstance: null,
        runningNodeId: '',
        nodes: [],
        canvasViewportRef,
        lastCenteredNodeIdRef,
        autoCenterTimeoutRef,
      })
    ).unmount();
    assertCondition(lastCenteredNodeIdRef.current === null, 'finished execution should reset ref');
  });

  await recordHook(summary, area, 'fitView fallback and early visibility exits', async () => {
    const visibleNode = { id: 'visible', position: { x: 40, y: 40 }, width: 100, height: 60 };
    const hiddenNode = { id: 'hidden', position: { x: 800, y: 500 }, width: 100, height: 60 };
    const canvasViewportRef = { current: { clientWidth: 800, clientHeight: 500 } };
    const lastCenteredNodeIdRef = { current: null };
    const autoCenterTimeoutRef = { current: null };
    let fitCalls = 0;
    let centerCalls = 0;

    const visibleInstance = {
      getViewport: () => ({ x: 0, y: 0, zoom: 1 }),
      getNode: () => visibleNode,
      setCenter: () => {
        centerCalls += 1;
      },
    };
    const visibleRender = renderHook(() =>
      useExecutionAutoCenter({
        flowExecutionStatus: 'running',
        flowExecutionId: 'exec-visible',
        reactFlowInstance: visibleInstance,
        runningNodeId: 'visible',
        nodes: [visibleNode],
        canvasViewportRef,
        lastCenteredNodeIdRef,
        autoCenterTimeoutRef,
      })
    );
    await act(async () => {
      await wait(160);
    });
    visibleRender.unmount();
    assertCondition(centerCalls === 0, 'all-visible nodes should not center');

    const fallbackRender = renderHook(() =>
      useExecutionAutoCenter({
        flowExecutionStatus: 'running',
        flowExecutionId: 'exec-fallback',
        reactFlowInstance: {
          getViewport: () => ({ x: 0, y: 0, zoom: 1 }),
          getNode: () => hiddenNode,
          fitView: () => {
            fitCalls += 1;
          },
        },
        runningNodeId: 'hidden',
        nodes: [hiddenNode],
        canvasViewportRef,
        lastCenteredNodeIdRef: { current: null },
        autoCenterTimeoutRef: { current: null },
      })
    );
    await act(async () => {
      await wait(160);
    });
    fallbackRender.unmount();
    assertCondition(fitCalls === 1, 'fitView fallback should run');

    const invalidViewportRender = renderHook(() =>
      useExecutionAutoCenter({
        flowExecutionStatus: 'running',
        flowExecutionId: 'exec-invalid',
        reactFlowInstance: { getViewport: () => ({ x: 0, y: 0, zoom: 0 }) },
        runningNodeId: 'missing',
        nodes: [],
        canvasViewportRef: { current: null },
        lastCenteredNodeIdRef: { current: null },
        autoCenterTimeoutRef: { current: null },
      })
    );
    await act(async () => {
      await wait(20);
    });
    invalidViewportRender.unmount();
  });
}

async function exerciseFlowExecutionStrip(summary) {
  const area = 'flow-builder/hooks/useFlowExecutionStrip.js';
  const isoAgo = (ms) => new Date(Date.now() - ms).toISOString();

  await recordHook(summary, area, 'running completed and approval pause states', async () => {
    const running = {
      flowStatus: 'running',
      currentNode: 'approval',
      nodeStatuses: { trigger: 'Completed', notify: 'done' },
      events: [
        {
          eventType: 'node_started',
          nodeId: 'approval',
          nodeName: 'Approval from event',
          timestamp: isoAgo(65000),
        },
        {
          eventType: 'node_completed',
          nodeId: 'trigger',
          timestamp: isoAgo(70000),
        },
      ],
    };

    const rendered = renderHook((props) => useFlowExecutionStrip(props), {
      initialProps: { flowExecution: running, nodes: sampleNodes },
    });
    assertCondition(rendered.result.current.runningNodeId === 'approval', 'running id missing');
    assertCondition(
      rendered.result.current.runningNodeName === 'Approval from event',
      'event node name missing'
    );
    assertCondition(rendered.result.current.completedNodeCount === 2, 'done count missing');
    assertCondition(rendered.result.current.totalDurationLabel.includes('m'), 'minute label missing');

    rendered.rerender({
      flowExecution: {
        ...running,
        currentNode: '',
        events: [...running.events, { eventType: 'node_started', nodeId: 'notify', timestamp: isoAgo(5000) }],
      },
      nodes: sampleNodes,
      awaitingApproval: { nodeId: 'approval', nodeType: 'human_approval' },
    });
    assertCondition(rendered.result.current.runningNodeId === 'notify', 'recent node fallback missing');

    rendered.rerender({
      flowExecution: {
        flowStatus: 'running',
        nodeStatuses: { trigger: 'Completed', approval: 'Completed' },
        events: [
          { eventType: 'node_started', nodeId: 'trigger', timestamp: isoAgo(9000) },
          { eventType: 'flow_completed', flowStatus: 'completed', timestamp: isoAgo(1000) },
        ],
      },
      nodes: sampleNodes,
    });
    assertCondition(rendered.result.current.isFlowDone, 'completion event should mark done');
    assertCondition(rendered.result.current.runningNodeId === '', 'done flow should clear running id');

    rendered.rerender({
      flowExecution: {
        flowStatus: 'failed',
        nodeStatuses: { approval: 'Failed' },
        events: [{ eventType: 'node_error', nodeId: 'approval', timestamp: 'bad timestamp' }],
      },
      nodes: sampleNodes,
    });
    assertCondition(rendered.result.current.flowStatus === 'failed', 'failed status missing');
    rendered.unmount();
  });
}

async function exerciseFlowNodeInsertion(summary) {
  const area = 'flow-builder/hooks/useFlowNodeInsertion.js';

  await recordHook(summary, area, 'branch and middle insertion paths', async () => {
    let nodes = sampleNodes.slice(0, 2);
    let edges = [sampleEdges[0]];
    let fitCalls = 0;
    const setNodes = (updater) => {
      nodes = typeof updater === 'function' ? updater(nodes) : updater;
      summary.interactions += 1;
    };
    const setEdges = (updater) => {
      edges = typeof updater === 'function' ? updater(edges) : updater;
      summary.interactions += 1;
    };
    const props = () => ({
      nodes,
      setNodes,
      setEdges,
      reactFlowInstance: {
        getNode: (id) => nodes.find((node) => node.id === id) || null,
        fitView: () => {
          fitCalls += 1;
        },
      },
    });

    const rendered = renderHook((p) => useFlowNodeInsertion(p), { initialProps: props() });

    act(() => {
      rendered.result.current.handleOpenAddNodeModal(null);
      rendered.result.current.handleAddBranchSelection('agent', { id: 'noop', name: 'Noop' });
    });
    assertCondition(nodes.length === 2, 'guards should not add nodes');

    act(() => {
      rendered.result.current.handleAddBranchLeft('approval');
    });
    act(() => {
      rendered.result.current.handleAddBranchSelection('agent', {
        id: 'agent-left',
        name: 'Left Agent',
        description: 'Agent without avatar',
      });
    });
    await act(async () => {
      await wait(20);
    });
    assertCondition(nodes.length === 3 && edges.length === 2, 'left branch insertion failed');

    rendered.rerender(props());
    act(() => {
      rendered.result.current.handleAddBranchRight('approval');
    });
    act(() => {
      rendered.result.current.handleAddBranchSelection('vault', {
        key: 'SECRET_KEY',
        description: 'Secret',
      });
    });
    await act(async () => {
      await wait(20);
    });
    assertCondition(nodes.length === 4 && edges.length === 3, 'right branch insertion failed');

    rendered.rerender(props());
    act(() => {
      rendered.result.current.handleOpenAddNodeModal({
        id: 'edge-trigger-approval',
        source: 'trigger',
        target: 'approval',
      });
    });
    act(() => {
      rendered.result.current.handleAddNodeSelection('tool', {
        value: 'slack_notify',
        label: 'Slack Notify',
        description: 'Notify a channel',
      });
    });
    await act(async () => {
      await wait(20);
    });
    assertCondition(nodes.length === 5, 'middle insertion node missing');
    assertCondition(!edges.some((edge) => edge.id === 'edge-trigger-approval'), 'old edge not removed');
    assertCondition(fitCalls >= 3, 'fitView should run after insertions');

    act(() => {
      rendered.result.current.setAgentSearch('coverage');
      rendered.result.current.handleCloseNodeDialog();
    });
    assertCondition(rendered.result.current.agentSearch === 'coverage', 'agent search setter failed');
    rendered.unmount();
  });
}

async function exerciseFlowViewportLayout(summary) {
  const area = 'flow-builder/hooks/useFlowViewportLayout.js';

  await recordHook(summary, area, 'wide flow wrap and initial fit', async () => {
    let nodes = Array.from({ length: 8 }, (_, index) => ({
      id: `n${index}`,
      position: { x: index * 460, y: 0 },
      data: { label: `Node ${index}` },
    }));
    const edges = nodes.slice(1).map((node, index) => ({
      id: `e${index}`,
      source: `n${index}`,
      target: node.id,
    }));
    let fitCalls = 0;
    let setNodeCalls = 0;
    const hasAppliedInitialFitRef = { current: false };
    const hasAppliedWideFlowWrapRef = { current: false };
    const setNodes = (updater) => {
      nodes = typeof updater === 'function' ? updater(nodes) : updater;
      setNodeCalls += 1;
    };

    const rendered = renderHook((props) => useFlowViewportLayout(props), {
      initialProps: {
        flowId: 'layout-a',
        nodes,
        edges,
        runningNodeId: '',
        reactFlowInstance: {
          fitView: () => {
            fitCalls += 1;
          },
        },
        setNodes,
        hasAppliedInitialFitRef,
        hasAppliedWideFlowWrapRef,
      },
    });
    await act(async () => {
      await wait(340);
    });
    assertCondition(setNodeCalls >= 1, 'wide single row should wrap');
    assertCondition(fitCalls >= 1, 'initial fit should run');
    assertCondition(hasAppliedWideFlowWrapRef.current, 'wide wrap ref should be set');

    const tallNodes = nodes.map((node, index) => ({
      ...node,
      position: { x: index * 80, y: index % 2 === 0 ? 0 : 120 },
    }));
    rendered.rerender({
      flowId: 'layout-b',
      nodes: tallNodes,
      edges: [],
      runningNodeId: '',
      reactFlowInstance: null,
      setNodes,
      hasAppliedInitialFitRef,
      hasAppliedWideFlowWrapRef,
    });
    await act(async () => {
      await wait(20);
    });
    assertCondition(hasAppliedWideFlowWrapRef.current, 'non-single-row branch should settle wrap ref');
    rendered.unmount();
  });

  await recordHook(summary, area, 'running node skips layout work', async () => {
    const hasAppliedInitialFitRef = { current: false };
    const hasAppliedWideFlowWrapRef = { current: false };
    let setNodeCalls = 0;
    const rendered = renderHook(() =>
      useFlowViewportLayout({
        flowId: 'layout-running',
        nodes: sampleNodes,
        edges: sampleEdges,
        runningNodeId: 'approval',
        reactFlowInstance: { fitView: () => {} },
        setNodes: () => {
          setNodeCalls += 1;
        },
        hasAppliedInitialFitRef,
        hasAppliedWideFlowWrapRef,
      })
    );
    await act(async () => {
      await wait(120);
    });
    rendered.unmount();
    assertCondition(setNodeCalls === 0, 'running node should skip wrap updates');
  });
}

async function exerciseFlowNodeSync(summary) {
  const area = 'flow-builder/hooks/useFlowNodeSync.js';

  await recordHook(summary, area, 'status sync reset and chat highlight', async () => {
    let nodes = sampleNodes.map((node) => ({
      ...node,
      data: { ...node.data, status: 'Executing', chatHighlightedFromChat: false },
    }));
    let selectedNode = nodes[1];
    const setNodes = (updater) => {
      nodes = typeof updater === 'function' ? updater(nodes) : updater;
      summary.interactions += 1;
    };
    const setSelectedNode = (updater) => {
      selectedNode = typeof updater === 'function' ? updater(selectedNode) : updater;
      summary.interactions += 1;
    };

    const runningExecution = {
      executionId: 'sync-exec-1',
      flowStatus: 'running',
      currentNode: 'approval',
      nodeStatuses: { trigger: 'Completed' },
      nodeDetails: {
        approval: {
          eventId: 'detail-1',
          message: 'Approval running',
          nodeName: 'Approval',
        },
      },
    };

    const rendered = renderHook((props) => useFlowNodeSync(props), {
      initialProps: {
        flowExecution: null,
        setNodes,
        setSelectedNode,
        chatInspectedNodeId: null,
      },
    });

    rendered.rerender({
      flowExecution: runningExecution,
      setNodes,
      setSelectedNode,
      chatInspectedNodeId: null,
    });
    await act(async () => {
      await wait(180);
    });
    assertCondition(nodes.every((node) => node.data.status), 'nodes should retain statuses');
    assertCondition(
      nodes.find((node) => node.id === 'trigger')?.data.status === 'Completed',
      'node status sync missing'
    );
    assertCondition(selectedNode?.data.executionDetails?.eventId === 'detail-1', 'selected details missing');
    await act(async () => {
      await wait(10);
    });
    assertCondition(rendered.result.current.isExecuting, 'running flow should set isExecuting');

    rendered.rerender({
      flowExecution: runningExecution,
      setNodes,
      setSelectedNode,
      chatInspectedNodeId: '  approval  ',
    });
    await act(async () => {
      await wait(20);
    });
    assertCondition(
      nodes.find((node) => node.id === 'approval')?.data.chatHighlightedFromChat,
      'chat inspected highlight missing'
    );

    rendered.rerender({
      flowExecution: { ...runningExecution, flowStatus: 'completed', currentNode: '' },
      setNodes,
      setSelectedNode,
      chatInspectedNodeId: '',
    });
    await act(async () => {
      await wait(20);
    });
    assertCondition(!rendered.result.current.isExecuting, 'completed flow should stop executing');

    rendered.rerender({
      flowExecution: null,
      setNodes,
      setSelectedNode,
      chatInspectedNodeId: null,
    });
    await act(async () => {
      await wait(20);
    });
    assertCondition(nodes.every((node) => node.data.status === 'Idle'), 'null execution should reset nodes');
    rendered.unmount();
  });
}

async function exerciseUseFlowsPage(summary) {
  const area = 'flow-builder/hooks/useFlowsPage.js';

  await recordHook(summary, area, 'list handlers and state machines', async () => {
    const store = createCoverageStore();
    const agentEvents = { cleared: 0 };
    const wrapper = ({ children }) => (
      <Provider store={store}>
        <MemoryRouter initialEntries={['/flows']}>
          <AgentSidebarContext.Provider
            value={{
              selectedAgent: { id: 'old-flow-agent', isFlow: true },
              clearAgentSelection: () => {
                agentEvents.cleared += 1;
              },
              selectAgent: noop,
              isAgentSidebarOpen: false,
              setLeftSidebarOpen: noop,
              rightSidebarContainerRef: { current: null },
            }}
          >
            {children}
          </AgentSidebarContext.Provider>
        </MemoryRouter>
      </Provider>
    );

    const rendered = renderHook(() => useFlowsPage(), { wrapper });
    await waitFor(() => assertCondition(rendered.result.current.loading === false, 'flows did not load'));
    assertCondition(rendered.result.current.hasFlows, 'flows should load');
    assertCondition(agentEvents.cleared >= 1, 'stale flow agent should clear');

    act(() => {
      rendered.result.current.setSearchQuery('public');
      rendered.result.current.toggleStatFilter('public');
    });
    assertCondition(rendered.result.current.filteredFlows.length >= 1, 'public filter missing');
    act(() => {
      rendered.result.current.toggleStatFilter('public');
      rendered.result.current.toggleStatFilter('error');
    });
    assertCondition(rendered.result.current.errorN >= 1, 'error count missing');
    rendered.result.current.statChipClass('error');

    act(() => {
      rendered.result.current.handleCreateFlow();
      rendered.result.current.handleOpenFlow({
        id: 'flow-private',
        name: 'Private Deep Flow',
        description: 'Open',
        latest_version: 4,
      });
      rendered.result.current.handleEditFlow({
        id: 'flow-public',
        name: 'Public Deep Flow',
        description: 'Edit',
        latestVersion: 4,
      });
      rendered.result.current.handleForkFlow({ name: 'Fork Me' });
    });
    summary.interactions += 4;

    act(() => rendered.result.current.handleDeleteFlow({ id: 'flow-private', name: 'Private Deep Flow' }));
    await act(async () => {
      await rendered.result.current.handleConfirmDeleteFlow();
    });
    act(() => rendered.result.current.handleDeleteDialogOpenChange(false));

    act(() =>
      rendered.result.current.handleDeleteFlow({ id: 'flow-delete-fail', name: 'Delete Failure Flow' })
    );
    await act(async () => {
      await rendered.result.current.handleConfirmDeleteFlow();
    });
    act(() => rendered.result.current.handleDeleteDialogOpenChange(false));

    act(() => rendered.result.current.handlePublishFlow({ id: 'flow-public', name: 'Public Deep Flow' }));
    await act(async () => {
      await rendered.result.current.handleConfirmPublishFlow('4');
    });
    act(() => rendered.result.current.handlePublishDialogOpenChange(false));

    act(() =>
      rendered.result.current.handlePublishFlow({
        id: 'flow-publish-fail',
        name: 'Publish Failure Flow',
      })
    );
    await act(async () => {
      try {
        await rendered.result.current.handleConfirmPublishFlow('4');
      } catch {
        summary.interactions += 1;
      }
    });
    act(() => rendered.result.current.handlePublishDialogOpenChange(false));

    act(() =>
      rendered.result.current.handleUnpublishFlow({ id: 'flow-public', name: 'Public Deep Flow' })
    );
    await act(async () => {
      await rendered.result.current.handleConfirmUnpublishFlow();
    });
    act(() => rendered.result.current.handleUnpublishDialogOpenChange(false));

    act(() =>
      rendered.result.current.handleUnpublishFlow({
        id: 'flow-unpublish-fail',
        name: 'Unpublish Failure Flow',
      })
    );
    await act(async () => {
      try {
        await rendered.result.current.handleConfirmUnpublishFlow();
      } catch {
        summary.interactions += 1;
      }
    });
    act(() => rendered.result.current.handleUnpublishDialogOpenChange(false));

    await act(async () => {
      await rendered.result.current.handleConfirmDeleteFlow();
      await rendered.result.current.handleConfirmPublishFlow('4');
      await rendered.result.current.handleConfirmUnpublishFlow();
    });

    rendered.unmount();
  });
}

function LogsHarness({ summary }) {
  const [flowId, setFlowId] = useState('logs-a');
  return (
    <FlowBuilderContext.Provider value={{ ...defaultFlowContext, flowId }}>
      <button type="button" onClick={() => setFlowId('logs-b')}>
        Switch logs
      </button>
      <ExecutionLogsPanel />
      <output data-testid="active-log-flow">{flowId}</output>
    </FlowBuilderContext.Provider>
  );
}

async function exerciseExecutionLogsPanel(summary) {
  const area = 'flow-builder/comp/ExecutionLogsPanel.jsx';
  const store = createCoverageStore({
    flowChat: {
      chats: {
        'logs-a': {
          flowExecution: {
            executionId: 'exec-logs-a',
            flowStatus: 'running',
            currentNode: 'approval',
            nodeStatuses: {},
            nodeDetails: {},
            events: [
              {
                id: 'event-1',
                executionId: 'exec-logs-a',
                eventType: 'node_started',
                nodeId: 'approval',
                nodeName: 'Approval',
                timestamp: '2026-06-19T07:00:00.000Z',
                message: 'started approval',
              },
              {
                executionId: 'exec-logs-a',
                eventType: 'node_completed',
                nodeId: 'trigger',
                nodeName: '',
                timestamp: 'bad-date',
                nodeOutput: { message: 'trigger output' },
              },
            ],
          },
        },
      },
    },
  });

  await recordComponent(summary, area, 'empty accumulating and flow switch logs', async () => {
    await mount(
      <LogsHarness summary={summary} />,
      summary,
      area,
      'execution-logs-panel',
      async (host, mountedStore) => {
        await waitFor(() => getByText(host, /\[Approval\] started approval/i));
        mountedStore.dispatch(
          setFlowExecutionSnapshot({
            agentId: 'logs-a',
            executionId: 'exec-logs-a',
            flowStatus: 'running',
            currentNode: 'approval',
            events: [
              {
                id: 'event-1',
                executionId: 'exec-logs-a',
                eventType: 'node_started',
                nodeId: 'approval',
                nodeName: 'Approval',
                timestamp: '2026-06-19T07:00:00.000Z',
                message: 'started approval',
              },
              {
                id: 'event-2',
                executionId: 'exec-logs-a',
                eventType: 'node_error',
                nodeId: 'notify',
                nodeName: 'Notify team',
                timestamp: '2026-06-19T07:00:04.000Z',
                message: 'failed branch',
              },
            ],
          })
        );
        await waitFor(() => getByText(host, /\[Notify team\] failed branch/i));
        clickElement(getByText(host, 'Switch logs'), summary);
        mountedStore.dispatch(
          setFlowExecutionSnapshot({
            agentId: 'logs-b',
            executionId: 'exec-logs-b-00000000',
            flowStatus: 'completed',
            currentNode: '',
            events: [
              {
                id: 'event-b',
                executionId: 'exec-logs-b-00000000',
                eventType: 'flow_completed',
                nodeId: '',
                nodeName: '',
                timestamp: '2026-06-19T07:01:00.000Z',
                message: '',
              },
            ],
          })
        );
        await waitFor(() => getByText(host, /\[flow\]/i));
      },
      { store }
    );
  });

  await recordComponent(summary, area, 'empty state', async () => {
    await mount(
      <FlowBuilderContext.Provider value={{ ...defaultFlowContext, flowId: 'logs-empty' }}>
        <ExecutionLogsPanel />
      </FlowBuilderContext.Provider>,
      summary,
      area,
      'execution-logs-empty',
      async (host) => {
        await waitFor(() => getByText(host, 'No logs yet'));
      }
    );
  });
}

async function exerciseFlowOverview(summary) {
  const area = 'flow-builder/comp/FlowOverview.jsx';

  await recordComponent(summary, area, 'loading virgin and metrics states', async () => {
    await mount(
      <FlowOverview />,
      summary,
      area,
      'overview-loading',
      async (host) => {
        assertCondition(Boolean(host.querySelector('.animate-pulse, [data-slot="skeleton"]')), 'loading skeleton missing');
      },
      { preloadedState: { flowBuilder: { isFlowHydrationLoading: true } } }
    );

    await mount(
      <FlowOverview />,
      summary,
      area,
      'overview-virgin',
      async (host) => {
        await waitFor(() => getByText(host, 'No run data yet'));
        clickElement(getByRole(host, 'button', { name: /Details/i }), summary);
        await wait(10);
        clickElement(getByRole(host, 'button', { name: /Details/i }), summary);
      },
      {
        preloadedState: {
          flowBuilder: {
            flowOverview: {
              id: 'virgin-flow',
              status: 'draft',
              runs: 0,
              version: '',
              visibility: '',
              name: '',
              description: '',
              steps: [],
            },
          },
        },
      }
    );

    const executions = {
      executions: [
        {
          id: 'exec-ok',
          status: 'completed',
          flow_status: 'completed',
          started_at: '2026-06-19T07:00:00.000Z',
          completed_at: '2026-06-19T07:00:02.000Z',
          duration_ms: 2000,
        },
        {
          id: 'exec-bad',
          status: 'failed',
          flow_status: 'failed',
          started_at: '2026-06-19T07:05:00.000Z',
          completed_at: '2026-06-19T07:05:08.000Z',
          duration_ms: 8000,
        },
        {
          id: 'exec-cancelled',
          status: 'cancelled',
          started_at: 'bad-date',
          duration_ms: 4000,
        },
      ],
    };

    for (const status of ['completed', 'error', 'inprogress', 'unknown']) {
      await mount(
        <FlowOverview />,
        summary,
        area,
        `overview-${status}`,
        async (host) => {
          assertCondition(Boolean(host.firstElementChild), `${status} overview did not render`);
          const detailsButton = queryByRole(host, 'button', { name: /Details/i });
          if (detailsButton) clickElement(detailsButton, summary);
        },
        {
          preloadedState: {
            flowBuilder: {
              flowOverview: {
                ...baseFlow,
                id: `overview-${status}`,
                status,
                runs: 3,
                steps: sampleNodes,
                createdAt: '2026-06-18T07:00:00.000Z',
                lastRun: '2026-06-19T07:05:08.000Z',
                visibility: status === 'unknown' ? '' : 'public',
              },
              flowExecutionsRaw: executions,
            },
          },
        }
      );
    }
  });
}

function PeopleDeepHarness({ summary }) {
  const [value, setValue] = useState(['lead@aziron.local', 'LEAD@aziron.local']);
  return (
    <div>
      <label htmlFor="deep-people-input">Deep people</label>
      <PeopleVariableInput
        id="deep-people-input"
        value={value}
        invalid={value.length === 0}
        onChange={(payload) => {
          setValue(payload.emails);
          summary.interactions += 1;
        }}
      />
      <PeopleVariableInput
        id="deep-people-disabled"
        value="disabled@aziron.local"
        disabled
        invalid
        onChange={() => {
          throw new Error('disabled input changed');
        }}
      />
      <output data-testid="deep-people-value">{value.join(',')}</output>
    </div>
  );
}

async function exercisePeopleVariableInput(summary) {
  const area = 'flow-builder/people/PeopleVariableInput.jsx';

  await recordComponent(summary, area, 'mention detection search load more and duplicate guards', async () => {
    await mount(
      <PeopleDeepHarness summary={summary} />,
      summary,
      area,
      'people-variable-deep',
      async (host) => {
        const input = getByLabelText(host, 'Deep people');
        assertCondition(host.textContent.includes('@lead@aziron.local'), 'deduped email missing');

        setTextValue(input, 'prefix@flow', summary);
        setCursorToEnd(input);
        fireEvent.focus(input);
        await wait(40);
        assertCondition(!document.body.textContent.includes('Suggestions'), 'inline @ should not open');

        setTextValue(input, '@', summary);
        setCursorToEnd(input);
        await waitFor(() => getByText(document.body, 'Suggestions'));
        const scrollRoot = document.body.querySelector('.fixed .overflow-y-auto');
        if (scrollRoot) {
          Object.defineProperty(scrollRoot, 'scrollHeight', { configurable: true, value: 620 });
          Object.defineProperty(scrollRoot, 'clientHeight', { configurable: true, value: 260 });
          await wait(40);
          scrollRoot.scrollTop = 360;
          fireEvent.scroll(scrollRoot);
          await wait(180);
        }

        fireEvent.keyDown(input, { key: 'Escape' });
        summary.interactions += 1;
        await wait(20);

        setTextValue(input, '@none', summary);
        setCursorToEnd(input);
        await waitFor(() => getByText(document.body, 'No users found'));

        setTextValue(input, '@ali', summary);
        setCursorToEnd(input);
        await wait(650);
        await waitFor(() =>
          assertCondition(
            getAllByRole(document.body, 'button').some((button) =>
              /Alice Coverage/i.test(button.textContent || '')
            ),
            'Alice suggestions missing'
          )
        );
        fireEvent.keyDown(input, { key: 'ArrowDown' });
        fireEvent.keyDown(input, { key: 'ArrowUp' });
        fireEvent.keyDown(input, { key: 'Enter' });
        summary.interactions += 3;
        await waitFor(() =>
          assertCondition(
            host.querySelector('[data-testid="deep-people-value"]').textContent.includes('coverage'),
            'selected user missing'
          )
        );

        setTextValue(input, '@lead', summary);
        setCursorToEnd(input);
        await wait(650);
        await waitFor(() => getByText(document.body, 'Lead Coverage'));
        clickElement(getByText(document.body, 'Lead Coverage').closest('button'), summary);
        await wait(20);

        const removeButtons = Array.from(host.querySelectorAll('button[aria-label^="Remove"]'));
        clickElement(removeButtons.at(-1), summary);
        const disabled = host.querySelector('#deep-people-disabled');
        assertCondition(disabled.disabled, 'disabled people input should stay disabled');
      }
    );
  });
}

function ModeProbe({ summary, label = 'probe' }) {
  const ctx = React.useContext(FlowBuilderContext);
  return (
    <div>
      <output data-testid={`${label}-mode-key`}>{ctx?.flowBuilderKey || 'missing'}</output>
      <output data-testid={`${label}-flow-id`}>{ctx?.flowId || 'draft'}</output>
      <output data-testid={`${label}-can-edit`}>{String(ctx?.canEnterEditMode)}</output>
      <button
        type="button"
        onClick={() => {
          ctx?.onSelectedVersionChange?.('');
          summary.interactions += 1;
        }}
      >
        Clear version
      </button>
      <button
        type="button"
        onClick={() => {
          ctx?.onSelectedVersionChange?.('7');
          summary.interactions += 1;
        }}
      >
        Select version seven
      </button>
      <button
        type="button"
        onClick={() => {
          void ctx?.onSubmit?.({ id: ctx?.flowId, name: 'Submitted deep flow', nodes: [], connections: [] });
          summary.interactions += 1;
        }}
      >
        Submit ok
      </button>
      <button
        type="button"
        onClick={() => {
          void ctx?.onSubmit?.({ id: ctx?.flowId, name: 'fail submit flow', nodes: [], connections: [] });
          summary.interactions += 1;
        }}
      >
        Submit fail
      </button>
      <button
        type="button"
        onClick={() => {
          ctx?.onExecute?.();
          summary.interactions += 1;
        }}
      >
        Execute flow
      </button>
      <button
        type="button"
        onClick={() => {
          ctx?.onHeaderConfigChange?.({ flowReadOnly: true });
          summary.interactions += 1;
        }}
      >
        Mark readonly
      </button>
      <button
        type="button"
        onClick={() => {
          ctx?.onFlowContextChange?.({ flowVariables: baseFlow.variables });
          summary.interactions += 1;
        }}
      >
        Update flow context
      </button>
      <button
        type="button"
        onClick={() => {
          ctx?.onOpenAIChat?.();
          summary.interactions += 1;
        }}
      >
        Open AI chat
      </button>
    </div>
  );
}

async function exerciseFlowModeProvider(summary) {
  const area = 'flow-builder/FlowModeProvider.jsx';
  const agentEvents = {
    selected: [],
    cleared: 0,
    leftOpen: [],
  };
  const agentValue = {
    selectedAgent: { id: 'stale-flow-agent', isFlow: true },
    selectAgent: (agent) => {
      agentEvents.selected.push(agent?.id || '');
    },
    clearAgentSelection: () => {
      agentEvents.cleared += 1;
    },
    setLeftSidebarOpen: (open) => {
      agentEvents.leftOpen.push(open);
    },
  };

  await recordComponent(summary, area, 'edit create execute-only branches', async () => {
    await mount(
      <Routes>
        <Route
          path="/flows/:flowId"
          element={
            <FlowModeProvider mode="edit">
              <ModeProbe summary={summary} label="edit" />
            </FlowModeProvider>
          }
        />
      </Routes>,
      summary,
      area,
      'flow-mode-edit-deep',
      async (host, store) => {
        await waitFor(() => getByText(host, /edit:deep-flow/i));
        clickElement(getByText(host, 'Clear version'), summary);
        clickElement(getByText(host, 'Select version seven'), summary);
        clickElement(getByText(host, 'Mark readonly'), summary);
        await waitFor(() => assertCondition(store.getState().flowBuilder.pageMode === 'view', 'readonly did not force view'));
        clickElement(getByText(host, 'Submit ok'), summary);
        clickElement(getByText(host, 'Submit fail'), summary);
        clickElement(getByText(host, 'Execute flow'), summary);
        await wait(120);
        assertCondition(agentEvents.cleared >= 1, 'stale selected flow agent not cleared');
      },
      {
        route: {
          pathname: `/flows/${baseFlow.id}`,
          state: {
            pageMode: 'edit',
            flowData: { ...baseFlow, id: baseFlow.id, latest_version: 6 },
          },
        },
        agentSidebarValue: agentValue,
      }
    );

    await mount(
      <Routes>
        <Route
          path="/flows/create"
          element={
            <FlowModeProvider mode="create">
              <ModeProbe summary={summary} label="create" />
            </FlowModeProvider>
          }
        />
      </Routes>,
      summary,
      area,
      'flow-mode-create-deep',
      async (host) => {
        await waitFor(() => getByText(host, /create:/i));
        clickElement(getByText(host, 'Execute flow'), summary);
        clickElement(getByText(host, 'Open AI chat'), summary);
        clickElement(getByText(host, 'Submit ok'), summary);
        await wait(160);
      },
      {
        route: '/flows/create',
        preloadedState: {
          flowChat: {
            chats: {
              'flow-creator-keyword': {
                flowExecution: {
                  generatedFlowId: 'generated-deep-flow',
                  executionId: 'gen-exec',
                  flowStatus: 'completed',
                  events: [],
                },
              },
            },
          },
        },
        agentSidebarValue: {
          ...agentValue,
          selectedAgent: null,
        },
      }
    );

    await mount(
      <Routes>
        <Route
          path="/flows/create-failure"
          element={
            <FlowModeProvider mode="create">
              <ModeProbe summary={summary} label="create-failure" />
            </FlowModeProvider>
          }
        />
      </Routes>,
      summary,
      area,
      'flow-mode-create-agent-failure',
      async (host) => {
        await waitFor(() => getByText(host, /create:draft/i));
        clickElement(getByText(host, 'Execute flow'), summary);
        clickElement(getByText(host, 'Open AI chat'), summary);
      },
      { route: '/flows/create-failure' }
    );

    await mount(
      <Routes>
        <Route
          path="/flows/:flowId/execute"
          element={
            <FlowModeProvider mode="execute_only">
              <ModeProbe summary={summary} label="execute-only" />
            </FlowModeProvider>
          }
        />
      </Routes>,
      summary,
      area,
      'flow-mode-execute-only-deep',
      async (host) => {
        await waitFor(() => getByText(host, /execute_only:deep-flow/i));
        assertCondition(getByText(host, 'false'), 'execute-only canEnterEditMode should be false');
        clickElement(getByText(host, 'Submit ok'), summary);
        clickElement(getByText(host, 'Execute flow'), summary);
      },
      { route: `/flows/${baseFlow.id}/execute` }
    );
  });
}

function FlowBuilderDeepHarness({ summary, variant = 'required-missing' }) {
  const [headerConfig, setHeaderConfig] = useState(null);
  const [flowContext, setFlowContext] = useState(null);
  const flowId = variant === 'create-empty' ? null : `builder-${variant}`;
  const flowData = useMemo(
    () => ({
      ...baseFlow,
      id: flowId || 'draft-flow',
      read_only: variant === 'locked-view',
      variables:
        variant === 'required-missing'
          ? [{ name: 'required_value', type: 'string', required: true, default_value: '' }]
          : baseFlow.variables,
    }),
    [flowId, variant]
  );

  const ctx = useMemo(
    () => ({
      mode: flowId ? 'edit' : 'create',
      canEnterEditMode: variant !== 'locked-view',
      flowId,
      isCreatePage: !flowId,
      initialFlowData: flowData,
      onHeaderConfigChange: setHeaderConfig,
      onFlowContextChange: setFlowContext,
      onSelectedVersionChange: () => {
        summary.interactions += 1;
      },
      onSubmit: async () => {
        summary.interactions += 1;
        return { ok: true };
      },
      onExecute: async () => {
        summary.interactions += 1;
        return { ok: true };
      },
      onOpenAIChat: () => {
        summary.interactions += 1;
      },
      onCloseSidebar: noop,
    }),
    [flowData, flowId, summary, variant]
  );

  return (
    <FlowBuilderContext.Provider value={ctx}>
      <div>
        <button
          type="button"
          onClick={() => {
            headerConfig?.onExecuteFlow?.();
            summary.interactions += 1;
          }}
        >
          Header execute
        </button>
        <button
          type="button"
          onClick={() => {
            headerConfig?.onSubmit?.();
            summary.interactions += 1;
          }}
        >
          Header save
        </button>
        <button
          type="button"
          onClick={() => {
            headerConfig?.onSaveVersion?.();
            summary.interactions += 1;
          }}
        >
          Header save version
        </button>
        <button
          type="button"
          onClick={() => {
            headerConfig?.onFlowNameEdit?.();
            headerConfig?.onEditingFlowNameChange?.('Renamed deep flow');
            headerConfig?.onFlowNameKeyDown?.({ key: 'Enter' });
            summary.interactions += 1;
          }}
        >
          Rename header
        </button>
        <button
          type="button"
          onClick={() => {
            flowContext?.onUpdateFlowVariables?.(baseFlow.variables);
            flowContext?.onSubmitFlowVariables?.(baseFlow.variables);
            flowContext?.onChatNodeInspect?.('approval');
            summary.interactions += 1;
          }}
        >
          Use flow context
        </button>
        <output data-testid="builder-header-ready">{String(Boolean(headerConfig))}</output>
        <FlowBuilder
          flowId={flowId}
          initialNodes={variant === 'create-empty' ? [] : sampleNodes}
          initialEdges={variant === 'create-empty' ? [] : sampleEdges}
          initialFlowData={flowData}
          isCreatePage={variant === 'create-empty'}
        />
      </div>
    </FlowBuilderContext.Provider>
  );
}

async function exerciseFlowBuilderCanvas(summary) {
  const area = 'flow-builder/comp/FlowBuilder.jsx';

  await recordComponent(summary, area, 'required value and context callbacks', async () => {
    await mount(
      <FlowBuilderDeepHarness summary={summary} variant="required-missing" />,
      summary,
      area,
      'flow-builder-required-missing',
      async (host) => {
        await waitFor(() => getByText(host, 'true'));
        clickElement(getByText(host, 'Header execute'), summary);
        clickElement(getByText(host, 'Header save'), summary);
        clickElement(getByText(host, 'Header save version'), summary);
        clickElement(getByText(host, 'Rename header'), summary);
        clickElement(getByText(host, 'Use flow context'), summary);
        await wait(120);
      },
      {
        preloadedState: {
          flowBuilder: {
            pageMode: 'edit',
            selectedNode: sampleNodes[1],
          },
        },
      }
    );

    await mount(
      <FlowBuilderDeepHarness summary={summary} variant="locked-view" />,
      summary,
      area,
      'flow-builder-locked-view',
      async (host) => {
        await waitFor(() =>
          assertCondition((host.textContent || '').includes('view mode'), 'view mode nudge missing')
        );
      },
      {
        preloadedState: {
          flowBuilder: {
            pageMode: 'view',
            selectedNode: null,
          },
        },
      }
    );

    await mount(
      <FlowBuilderDeepHarness summary={summary} variant="create-empty" />,
      summary,
      area,
      'flow-builder-create-empty',
      async (host) => {
        await waitFor(() => getByText(host, 'Start from scratch'));
        clickElement(getByRole(host, 'button', { name: /Add first step/i }), summary);
        await wait(40);
        const apiCall = queryByText(document.body, 'API Call');
        if (apiCall) {
          clickElement(apiCall.closest('button'), summary);
        }
      },
      {
        route: '/flows/create',
        preloadedState: {
          flowBuilder: {
            activeFlowId: null,
            pageMode: 'edit',
            selectedNode: null,
          },
        },
      }
    );
  });

  await recordComponent(summary, area, 'running and done execution strips', async () => {
    for (const status of ['running', 'completed', 'failed']) {
      await mount(
        <FlowBuilderDeepHarness summary={summary} variant={`strip-${status}`} />,
        summary,
        area,
        `flow-builder-strip-${status}`,
        async (host) => {
          await waitFor(() => {
            if (status === 'running') {
              return getByText(host, /Running:/i);
            }
            assertCondition(
              status === 'completed'
                ? (host.textContent || '').includes('Completed')
                : (host.textContent || '').includes('Failed'),
              `${status} strip missing`
            );
            return true;
          });
        },
        {
          preloadedState: {
            flowBuilder: {
              pageMode: 'view',
              selectedNode: null,
            },
            flowChat: {
              chats: {
                [`builder-strip-${status}`]: {
                  flowExecution: {
                    executionId: `exec-strip-${status}`,
                    flowStatus: status,
                    currentNode: status === 'running' ? 'approval' : '',
                    nodeStatuses: {
                      trigger: 'Completed',
                      approval: status === 'running' ? 'Executing' : 'Completed',
                    },
                    nodeDetails: {},
                    events: [
                      {
                        eventType: 'node_started',
                        nodeId: 'approval',
                        nodeName: 'Approval',
                        timestamp: new Date(Date.now() - 3000).toISOString(),
                      },
                      {
                        eventType: status === 'completed' ? 'flow_completed' : 'node_error',
                        nodeId: 'approval',
                        nodeName: 'Approval',
                        flowStatus: status,
                        timestamp: new Date().toISOString(),
                      },
                    ],
                  },
                },
              },
            },
          },
        }
      );
    }
  });
}

function collectCoverageKeys() {
  const coverage = window.__coverage__ || {};
  return Object.keys(coverage)
    .filter((key) => key.includes('/flow-builder/'))
    .sort();
}

export async function exerciseFlowBuilderDeepGapCoverage() {
  installBrowserMocks();
  const summary = createSummary();

  await exerciseExecutionAutoCenter(summary);
  await exerciseFlowExecutionStrip(summary);
  await exerciseFlowNodeInsertion(summary);
  await exerciseFlowViewportLayout(summary);
  await exerciseFlowNodeSync(summary);
  await exerciseUseFlowsPage(summary);
  await exerciseExecutionLogsPanel(summary);
  await exerciseFlowOverview(summary);
  await exercisePeopleVariableInput(summary);
  await exerciseFlowModeProvider(summary);
  await exerciseFlowBuilderCanvas(summary);

  summary.coverageKeys = collectCoverageKeys();
  summary.sourceAreas.sort();
  return summary;
}
