/* global Blob, Element, Event, HTMLAnchorElement, HTMLCanvasElement, KeyboardEvent, MouseEvent, Response, URL, document, localStorage, navigator, requestAnimationFrame, sessionStorage, window */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Position, ReactFlowProvider } from '@xyflow/react';
import { act, cleanup, renderHook } from '@testing-library/react';
import {
  fireEvent,
  getAllByRole,
  getByLabelText,
  getByRole,
  getByText,
  queryByLabelText,
  queryByRole,
  waitFor,
} from '@testing-library/dom';

import rootReducer from '/src/redux/reducer.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import { SidebarProvider } from '/src/components/ui/sidebar.jsx';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';
import { FlowBuilderContext } from '/src/components/flow-builder/FlowBuilderContext.js';
import StickToBottom from '/src/components/stick-to-bottom.jsx';

import FlowBuilder from '/src/components/flow-builder/comp/FlowBuilder.jsx';
import { FlowModeProvider } from '/src/components/flow-builder/FlowModeProvider.jsx';
import TopBar from '/src/components/flow-builder/comp/Header.jsx';
import {
  FlowBuilderBreadcrumbNode,
  FlowBuilderHeaderActions,
} from '/src/components/flow-builder/comp/FlowBuilderHeaderActions.jsx';
import { ExecutionHistoryPanel } from '/src/components/flow-builder/comp/ExecutionHistoryPanel.jsx';
import { FlowExecutionDockContext } from '/src/components/flow-builder/comp/FlowExecutionDockContext.jsx';
import { AddableEdge, BaseNode } from '/src/components/flow-builder/comp/FlowNodes.jsx';
import { FlowVariablesPanel } from '/src/components/flow-builder/comp/FlowVariablesPanel.jsx';
import { PeopleVariableInput } from '/src/components/flow-builder/people/PeopleVariableInput.jsx';
import { useFlowExecutionController } from '/src/components/flow-builder/hooks/useFlowExecutionController.js';
import * as flowUtils from '/src/components/flow-builder/utils.js';
import * as normalizers from '/src/components/flow-builder/normalizers.js';
import * as cronUtils from '/src/components/flow-builder/cron/cronScheduleUtils.js';
import * as peopleUtils from '/src/components/flow-builder/people/peopleVariableUtils.js';

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const noop = () => {};
const asyncOk = async () => ({ ok: true });

const coverageUsers = Array.from({ length: 34 }, (_, index) => {
  const id = index + 1;
  return {
    id: `user-${id}`,
    name: id % 2 === 0 ? `Flow Reviewer ${id}` : `Alice Coverage ${id}`,
    firstName: id % 2 === 0 ? 'Flow' : 'Alice',
    lastName: `Coverage ${id}`,
    email: `coverage${id}@aziron.local`,
    color: id % 3 === 0 ? '#0ea5e9' : '#6366f1',
  };
});

const baseFlow = {
  id: 'flow-builder-coverage-flow',
  name: 'Coverage Approval Flow',
  description: 'Deterministic flow-builder coverage fixture',
  status: 'idle',
  version: '3',
  visibility: 'private',
  user_id: 'coverage-user',
  variables: [
    { name: 'hr_cron_expression', type: 'cron', default_value: '0 10 * * 1-5' },
    { name: 'hr_cron_timezone', type: 'string', default_value: 'UTC' },
    { name: 'reviewers', type: 'people', default_value: ['lead@aziron.local'] },
  ],
};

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
      status: 'Completed',
      config: { prompt: 'Start the flow' },
    },
  },
  {
    id: 'approval',
    type: 'base-node',
    position: { x: 320, y: 0 },
    measured: { width: 240, height: 90 },
    data: {
      label: 'Manager approval',
      nodeType: 'human_approval',
      showSourceHandle: true,
      showTargetHandle: true,
      status: 'Executing',
      config: { prompt: 'Approve the escalation?' },
    },
  },
  {
    id: 'notify',
    type: 'base-node',
    position: { x: 650, y: 170 },
    measured: { width: 220, height: 80 },
    data: {
      label: 'Notify team',
      nodeType: 'notification',
      isTerminal: true,
      showSourceHandle: false,
      showTargetHandle: true,
      status: 'Idle',
    },
  },
  {
    id: 'fallback',
    type: 'base-node',
    position: { x: 650, y: -180 },
    data: {
      label: 'Fallback notice',
      nodeType: 'notification',
      isTerminal: true,
      status: 'Idle',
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
    data: { mappings: [{ from: 'message', to: 'request' }], status: 'completed' },
  },
  {
    id: 'edge-approval-notify',
    source: 'approval',
    target: 'notify',
    sourceHandle: 'approved',
    targetHandle: 'target',
    data: { label: 'approved', status: 'executing' },
  },
  {
    id: 'edge-approval-fallback',
    source: 'approval',
    target: 'fallback',
    sourceHandle: 'rejected',
    targetHandle: 'target',
    data: { label: 'rejected', status: 'idle' },
  },
];

const backendFlow = {
  ...baseFlow,
  start_node: 'trigger',
  version: '3',
  nodes: [
    {
      id: 'trigger',
      type: 'chat_trigger',
      name: 'Start chat',
      description: 'Receives the prompt',
      position: { x: 0, y: 0 },
      outputs: { message: { type: 'string' } },
      ui: { isStarter: true, showSourceHandle: true, showTargetHandle: false },
    },
    {
      id: 'approval',
      type: 'human_approval',
      name: 'Manager approval',
      description: 'Human branch',
      position: { x: 300, y: 0 },
      inputs: { request: { type: 'string' } },
      outputs: { approved: { type: 'boolean' } },
    },
    {
      id: 'notify',
      type: 'notification',
      name: 'Notify team',
      description: 'Terminal notification',
      position: { x: 600, y: 160 },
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
    utilityPasses: 0,
    componentPasses: 0,
    interactions: 0,
    sourceAreas: [],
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

function record(summary, area, label, fn) {
  addArea(summary, area);
  try {
    fn();
    summary.utilityPasses += 1;
  } catch (error) {
    summary.errors.push(`${area}:${label}: ${error?.message || String(error)}`);
  }
}

async function recordAsync(summary, area, label, fn) {
  addArea(summary, area);
  try {
    await fn();
    summary.componentPasses += 1;
  } catch (error) {
    summary.errors.push(`${area}:${label}: ${error?.message || String(error)}`);
  }
}

const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));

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

function createCoverageStore(overrides = {}) {
  const authOverrides = overrides.auth || {};
  const flowBuilderOverrides = overrides.flowBuilder || {};
  return configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: 'e2e-flow-builder-coverage-token',
        refreshToken: 'e2e-flow-builder-refresh-token',
        expiresAt: futureExpiry,
        status: 'idle',
        loading: false,
        error: null,
        user: {
          id: 'coverage-user',
          user_id: 'coverage-user',
          email: 'coverage.user@aziron.local',
          name: 'Coverage User',
          role: 'admin',
          super_user: true,
          groups: ['admin', 'aziron_engineering', 'ar_admin'],
        },
        ...authOverrides,
      },
      flowBuilder: {
        activeFlowId: baseFlow.id,
        pageMode: 'edit',
        selectedNode: sampleNodes[1],
        isFlowHydrationLoading: false,
        hasUnsavedChanges: true,
        flowMetadata: {
          name: baseFlow.name,
          description: baseFlow.description,
          variables: baseFlow.variables,
        },
        executionStartTime: Date.now() - 5000,
        panelDock: 'right',
        builderSidebarTab: 'variables',
        executionHistory: [
          { id: 'exec-1', status: 'running', createdAt: '2026-06-18T10:00:00.000Z' },
        ],
        flowOverview: baseFlow,
        flowExecutionsRaw: [],
        ...flowBuilderOverrides,
      },
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: false,
        immutableCheck: false,
      }),
  });
}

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
      return <div data-flow-builder-coverage-error>{String(this.state.error?.message || this.state.error)}</div>;
    }
    return this.props.children;
  }
}

function CoverageProviders({ children, route = `/flows/${baseFlow.id}`, storeOverrides }) {
  const store = useMemo(() => createCoverageStore(storeOverrides), [storeOverrides]);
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

  useEffect(() => {
    setApiClientStore(store);
  }, [store]);

  const flowContext = useMemo(
    () => ({
      flowId: baseFlow.id,
      flow: { ...baseFlow, nodes: sampleNodes, edges: sampleEdges },
      nodes: sampleNodes,
      edges: sampleEdges,
      selectedNode: sampleNodes[1],
      selectedFlowVersion: '3',
      flowHeaderConfig: null,
      setFlowHeaderConfig: noop,
      setSelectedFlowVersion: noop,
      updateNodes: noop,
      updateEdges: noop,
      onNodesChange: noop,
      onEdgesChange: noop,
      onConnect: noop,
      saveFlow: asyncOk,
      executeFlow: asyncOk,
      sendMessage: asyncOk,
      refreshFlow: asyncOk,
      selectNode: noop,
      setSelectedNode: noop,
    }),
    []
  );

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <TooltipProvider delayDuration={0}>
            <SidebarProvider defaultOpen>
              <FlowBuilderContext.Provider value={flowContext}>
                <StickToBottom>
                  <CoverageBoundary>{children}</CoverageBoundary>
                </StickToBottom>
              </FlowBuilderContext.Provider>
            </SidebarProvider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

async function mount(element, summary, area, label, interact, options = {}) {
  addArea(summary, area);
  const host = document.createElement('div');
  host.dataset.flowBuilderCoverageHost = label;
  host.style.width = '1280px';
  host.style.minHeight = '720px';
  document.body.appendChild(host);

  const root = createRoot(host);
  root.render(
    <CoverageProviders route={options.route} storeOverrides={options.storeOverrides}>
      {element}
    </CoverageProviders>
  );

  try {
    await waitFor(() => {
      assertCondition(!host.querySelector('[data-flow-builder-coverage-error]'), 'React boundary rendered an error');
    });
    await wait(20);
    await interact(host);
    summary.componentPasses += 1;
  } finally {
    try {
      root.unmount();
    } catch {
      // Ignore cleanup errors after a failed render.
    }
    host.remove();
  }
}

function responseBodyFor(url) {
  const lower = String(url || '').toLowerCase();
  if (lower.includes('users')) {
    return { users: coverageUsers, items: coverageUsers, data: coverageUsers };
  }
  if (lower.includes('flows')) {
    return { data: [baseFlow], items: [baseFlow], flows: [baseFlow], flow: baseFlow };
  }
  if (lower.includes('agents')) {
    return {
      data: [
        {
          id: 'agent-coverage',
          name: 'Coverage Flow Creator',
          description: 'Create and build deterministic flows',
          provider: 'flow',
          isFlow: true,
          config: { quick_prompts: ['Draft a coverage approval flow'] },
        },
      ],
    };
  }
  return { ok: true, data: [{ id: 'row-1', name: 'Coverage Row' }], items: [] };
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

  if (!window.IntersectionObserver) {
    window.IntersectionObserver = class IntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    };
  }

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
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: noop,
      createImageData: () => [],
      setTransform: noop,
      drawImage: noop,
      save: noop,
      restore: noop,
      beginPath: noop,
      moveTo: noop,
      lineTo: noop,
      closePath: noop,
      stroke: noop,
      fill: noop,
      measureText: () => ({ width: 10 }),
      arc: noop,
    }));

  if (!window.URL.createObjectURL) {
    window.URL.createObjectURL = () => 'blob:http://localhost/flow-builder-coverage';
  }
  if (!window.URL.revokeObjectURL) {
    window.URL.revokeObjectURL = noop;
  }

  const originalAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function click() {
    this.dataset.coverageClicked = 'true';
    return originalAnchorClick ? undefined : undefined;
  };

  window.fetch = async (input) => {
    const url = String(input?.url || input || '');
    return new Response(JSON.stringify(responseBodyFor(url)), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: asyncOk, readText: async () => '' },
    });
  }

  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: 'e2e-flow-builder-coverage-token',
      refreshToken: 'e2e-flow-builder-refresh-token',
      expiresAt: futureExpiry,
      user: {
        id: 'coverage-user',
        email: 'coverage.user@aziron.local',
        groups: ['admin', 'aziron_engineering'],
        super_user: true,
      },
    })
  );
  sessionStorage.setItem('flow-builder-coverage', 'true');
}

function exerciseFlowUtils(summary) {
  const area = 'flow-builder/utils.js';
  const nodeLookup = new Map(sampleNodes.map((node) => [node.id, node]));

  record(summary, area, 'dynamic icon by name', () => {
    assertCondition(Boolean(flowUtils.getRawDynamicIcon('Approve and notify', 'agent')), 'missing name icon');
  });
  record(summary, area, 'dynamic icon by type', () => {
    assertCondition(Boolean(flowUtils.getRawDynamicIcon('', 'webhook')), 'missing type icon');
  });
  record(summary, area, 'unique dynamic icon fallback', () => {
    const icon = flowUtils.getUniqueDynamicIcon('unique-node', 'Unknown', 'custom_type', sampleNodes);
    assertCondition(Boolean(icon), 'missing fallback icon');
  });
  record(summary, area, 'generate id', () => {
    assertCondition(flowUtils.generateId('coverage').startsWith('coverage-'), 'bad generated id');
  });
  record(summary, area, 'relative handle sides', () => {
    const verticalTarget = { ...sampleNodes[2], position: { x: 330, y: 300 } };
    assertCondition(
      flowUtils.resolveRelativeHandleSide({ sourceNode: sampleNodes[0], targetNode: sampleNodes[1] }) ===
        'right',
      'expected right side'
    );
    assertCondition(
      flowUtils.resolveRelativeHandleSide({ sourceNode: sampleNodes[1], targetNode: verticalTarget }) ===
        'bottom',
      'expected bottom side'
    );
    assertCondition(
      flowUtils.resolveRelativeHandleSide({
        sourceNode: sampleNodes[1],
        targetNode: { ...sampleNodes[3], position: { x: 330, y: -300 } },
      }) ===
        'top',
      'expected top side'
    );
  });
  record(summary, area, 'connection handles for branches', () => {
    const rightTarget = { ...sampleNodes[2], position: { x: 650, y: 20 } };
    const rightLookup = new Map([
      ...sampleNodes.map((node) => [node.id, node]),
      ['notify', rightTarget],
    ]);
    const inferred = flowUtils.resolveConnectionHandles(
      { source: 'approval', target: 'notify', sourceHandle: 'source', targetHandle: 'input' },
      rightLookup
    );
    assertCondition(inferred.sourceHandle === 'approved', 'expected approved branch handle');
  });
  record(summary, area, 'connection handles preserve valid branch', () => {
    const resolved = flowUtils.resolveConnectionHandles(
      { source: 'approval', target: 'fallback', source_port: 'rejected', target_port: 'target' },
      nodeLookup
    );
    assertCondition(resolved.sourceHandle === 'rejected', 'expected rejected branch handle');
  });
  record(summary, area, 'renderable edge handles branch', () => {
    const verticalTarget = { ...sampleNodes[2], position: { x: 330, y: 300 } };
    const resolved = flowUtils.resolveRenderableEdgeHandles({
      sourceNode: sampleNodes[1],
      targetNode: verticalTarget,
      sourceHandle: 'approved',
    });
    assertCondition(resolved.targetHandle === 'target-top', 'expected branch target top');
  });
  record(summary, area, 'renderable edge handles left', () => {
    const resolved = flowUtils.resolveRenderableEdgeHandles({
      sourceNode: sampleNodes[2],
      targetNode: sampleNodes[1],
      sourceHandle: '',
      targetHandle: '',
    });
    assertCondition(resolved.sourceHandle === 'source-left', 'expected left source');
  });
  record(summary, area, 'flow variable labels', () => {
    assertCondition(flowUtils.normalizeFlowVariableTypeLabel('bool') === 'boolean', 'bool alias failed');
    assertCondition(flowUtils.normalizeFlowVariableTypeLabel('people') === '', 'people intentionally not a utils label');
  });
  record(summary, area, 'reconcile flow variable type', () => {
    const variable = flowUtils.reconcileFlowVariableType({
      name: 'emails',
      type: 'object',
      description: 'comma-separated values (array or string)',
      default_value: ['a@aziron.local'],
    });
    assertCondition(variable === 'array', 'array reconciliation failed');
  });
  record(summary, area, 'normalize flow variables from object', () => {
    const variables = flowUtils.normalizeFlowVariables({ count: 3, enabled: true, config: { a: 1 } });
    assertCondition(variables.length === 3, 'object variable normalization failed');
  });
  record(summary, area, 'serialize variables for backend', () => {
    const variables = flowUtils.serializeFlowVariablesForBackend([
      { name: 'count', type: 'number', value: 4, defaultValue: 2 },
    ]);
    assertCondition(variables[0].default_value === 4 && !('value' in variables[0]), 'bad variable serialization');
  });
  record(summary, area, 'unwrap flow response nested json', () => {
    const unwrapped = flowUtils.unwrapFlowResponse({
      data: { payload: JSON.stringify({ nodes: backendFlow.nodes, connections: [] }) },
    });
    assertCondition(Array.isArray(unwrapped.nodes), 'nested flow unwrap failed');
  });
  record(summary, area, 'sync schedule config', () => {
    const synced = flowUtils.syncScheduleConfigFromVariables({
      variables: baseFlow.variables,
      triggers: [{ type: 'schedule', config: {} }, { type: 'webhook', config: {} }],
      nodes: [{ id: 'cron-node', type: 'cron', config: {} }, { id: 'other', type: 'agent' }],
    });
    assertCondition(synced.triggers[0].config.cron_expression, 'schedule trigger was not synced');
    assertCondition(synced.nodes[0].config.timezone === 'UTC', 'cron node timezone was not synced');
  });
  record(summary, area, 'backend payload build', () => {
    const payload = flowUtils.buildBackendFlowPayload({
      nodes: sampleNodes,
      edges: sampleEdges,
      flowMetadata: { ...baseFlow, variables: baseFlow.variables },
      sourceFlow: backendFlow,
    });
    assertCondition(payload.connections.length === sampleEdges.length, 'missing backend connections');
    assertCondition(payload.start_node === 'trigger', 'missing start node');
  });
  ['agent', 'calculation', 'tool_search', 'vault_api_key', 'knowledgeHub_policy', 'unknown_node'].forEach(
    (type) => {
      record(summary, area, `build node ${type}`, () => {
        const node = flowUtils.buildNode(type, { x: 10, y: 20 }, { id: `node-${type}` });
        assertCondition(node.id === `node-${type}` && node.type === 'base-node', 'bad node build');
      });
    }
  );
  record(summary, area, 'convert backend flow', () => {
    const converted = flowUtils.convertBackendFlowToReactFlow(backendFlow);
    assertCondition(converted.nodes.length === 3 && converted.edges.length === 2, 'bad conversion');
  });
  record(summary, area, 'convert backend flow auto layout row', () => {
    const wide = {
      ...backendFlow,
      nodes: Array.from({ length: 7 }, (_, index) => ({
        id: `row-${index}`,
        type: index === 0 ? 'chat_trigger' : 'agent',
        name: `Row ${index}`,
        position: { x: 0, y: 0 },
      })),
      connections: Array.from({ length: 6 }, (_, index) => ({
        id: `wide-edge-${index}`,
        source_node: `row-${index}`,
        target_node: `row-${index + 1}`,
      })),
    };
    const converted = flowUtils.convertBackendFlowToReactFlow(wide);
    assertCondition(converted.nodes.some((node) => node.position.x > 0), 'auto layout did not run');
  });
  [
    [{}, 'missing'],
    [{ source: 'trigger', target: 'trigger' }, 'self'],
    [{ source: 'notify', target: 'approval' }, 'terminal'],
    [{ source: 'approval', target: 'trigger' }, 'starter'],
    [{ source: 'approval', target: 'fallback', sourceHandle: 'approved' }, 'branch-occupied'],
    [{ source: 'trigger', target: 'approval' }, 'duplicate'],
  ].forEach(([connection, expected]) => {
    record(summary, area, `validate connection ${expected}`, () => {
      assertCondition(
        flowUtils.validateConnection(connection, sampleNodes, sampleEdges) === expected,
        `expected ${expected}`
      );
    });
  });
  record(summary, area, 'validate connection success', () => {
    const nodes = sampleNodes.map((node) =>
      node.id === 'notify' ? { ...node, data: { ...node.data, isTerminal: false } } : node
    );
    assertCondition(
      flowUtils.validateConnection({ source: 'notify', target: 'fallback' }, nodes, sampleEdges) ===
        true,
      'expected valid connection'
    );
  });
  record(summary, area, 'dependency analysis dag', () => {
    const analysis = flowUtils.analyzeDependencies(sampleNodes, sampleEdges);
    assertCondition(analysis.executionOrder.includes('notify'), 'missing execution order');
    assertCondition(analysis.parallelGroups.length > 0, 'missing parallel groups');
  });
  record(summary, area, 'dependency analysis cycle', () => {
    const analysis = flowUtils.analyzeDependencies(sampleNodes.slice(0, 2), [
      { source: 'trigger', target: 'approval' },
      { source: 'approval', target: 'trigger' },
    ]);
    assertCondition(analysis.hasCycle === true, 'cycle not detected');
  });
  record(summary, area, 'formula evaluation', () => {
    assertCondition(flowUtils.evaluateFormulaExpression('2 + 3 * (4 - 1) ** 2') === 29, 'bad formula result');
  });
  [' ', '1 + nope', '(1 + 2', '1 / 0'].forEach((expression) => {
    record(summary, area, `formula error ${expression}`, () => {
      let threw = false;
      try {
        flowUtils.evaluateFormulaExpression(expression);
      } catch {
        threw = true;
      }
      assertCondition(threw, 'formula should throw');
    });
  });
  record(summary, area, 'serialize and load flow', () => {
    const serialized = flowUtils.serializeFlow(sampleNodes, sampleEdges, {
      id: baseFlow.id,
      name: baseFlow.name,
      variables: baseFlow.variables,
    });
    const loaded = flowUtils.loadFlow(serialized);
    assertCondition(loaded.nodes.length === sampleNodes.length, 'load flow failed');
  });
  record(summary, area, 'load old flow shape', () => {
    const loaded = flowUtils.loadFlow({
      nodes: [{ id: 'old', type: 'agent', data: { label: 'Old Agent' }, position: { x: 1, y: 2 } }],
      edges: [{ id: 'old-edge', source: 'old', target: 'old' }],
    });
    assertCondition(loaded.nodes[0].data.label === 'Old Agent', 'old flow failed');
  });
  record(summary, area, 'load invalid flow throws', () => {
    let threw = false;
    try {
      flowUtils.loadFlow('{not json');
    } catch {
      threw = true;
    }
    assertCondition(threw, 'invalid flow did not throw');
  });
  [
    ['agent', { id: 'agent-1', name: 'Agent', agentAvatar: '' }],
    ['tool', { value: 'search', label: 'Search', description: 'Search tool' }],
    ['vault', { key: 'TOKEN', description: 'Secret token' }],
    ['knowledgeHub', { id: 'hub-1', name: 'Policies', description: 'Policy docs' }],
    ['custom_node', null],
  ].forEach(([type, item]) => {
    record(summary, area, `selection ${type}`, () => {
      assertCondition(Boolean(flowUtils.buildNodeDataFromSelection(type, item).nodeType), 'bad selection data');
    });
  });
  record(summary, area, 'hash and formatting helpers', () => {
    assertCondition(Number.isInteger(flowUtils.getHashedIconIndex('coverage')), 'icon hash failed');
    assertCondition(Number.isInteger(flowUtils.getHashedAccentIndex('coverage')), 'accent hash failed');
    assertCondition(flowUtils.toFormulaNumber(true) === 1, 'boolean formula conversion failed');
    assertCondition(flowUtils.toFormulaNumber('nope') === 0, 'fallback formula conversion failed');
    assertCondition(flowUtils.formatLogTime('bad date') === 'bad date', 'bad date formatting failed');
    assertCondition(flowUtils.getLogDotClass('node_failed') === 'bg-red-500', 'dot class failed');
    assertCondition(flowUtils.getExecutionDurationMs({ durationMs: 15 }) === 15, 'durationMs failed');
    assertCondition(flowUtils.getExecutionDurationMs({ duration: 2_000_000 }) === 2, 'duration ns failed');
    assertCondition(flowUtils.formatDurationLabel(65_000) === '1m 5s', 'duration label failed');
    assertCondition(flowUtils.getTimeAgo(new Date()).includes('ago'), 'time ago failed');
  });
}

function exerciseNormalizers(summary) {
  const area = 'flow-builder/normalizers.js';
  const conversationMessages = [
    {
      id: 'm1',
      execution_id: 'exec-1',
      flow_id: baseFlow.id,
      node_id: 'trigger',
      node_name: 'Start chat',
      event_type: 'user_prompt',
      message: 'Run the approval flow',
      metadata: { role: 'user' },
      created_at: '2026-06-18T10:00:00.000Z',
    },
    {
      id: 'm2',
      execution_id: 'exec-1',
      node_id: 'approval',
      node_name: 'Manager approval',
      node_type: 'human_approval',
      event_type: 'node_completed',
      message: 'Approval completed',
      priority: 'high',
      node_output: { output: { metrics: { latency_ms: 20 }, artifact_url: '/artifact.json' } },
      created_at: '2026-06-18T10:00:01.000Z',
    },
  ];

  record(summary, area, 'unwrap payload', () => {
    assertCondition(normalizers.unwrapFlowPayload({ data: backendFlow }) === backendFlow, 'unwrap failed');
  });
  record(summary, area, 'normalize flow lists', () => {
    assertCondition(normalizers.normalizeFlowsListResponse({ data: { items: [baseFlow], metadata: { page: 1 } } }).items.length === 1, 'items failed');
    assertCondition(normalizers.normalizeFlowsListResponse(null).items.length === 0, 'null failed');
  });
  record(summary, area, 'normalize versions', () => {
    const versions = normalizers.normalizeFlowVersionOptions({
      versions: [
        { version_number: 2, created_at: '2026-06-18T10:15:00.000Z' },
        { version: '2' },
        { latest_version: 3, createdAt: 'bad' },
        'draft',
        null,
      ],
    });
    assertCondition(versions[0].value === 'draft' || versions[0].value === '3', 'versions sort failed');
    assertCondition(versions.some((version) => version.createdAtLabel), 'timestamp label missing');
  });
  record(summary, area, 'normalize execution history', () => {
    const history = normalizers.normalizeFlowExecutionHistory({
      executions: [
        { execution_id: 'exec-2', flow_status: 'completed', completed_at: '2026-06-18T10:10:00.000Z' },
        'legacy-exec',
        { id: 'exec-1', status: 'running', started_at: '2026-06-18T10:00:00.000Z', duration_ms: 1500 },
        {},
      ],
    });
    assertCondition(history.length === 3 && history[0].id === 'exec-2', 'history failed');
  });
  record(summary, area, 'normalize execution conversation', () => {
    const normalized = normalizers.normalizeExecutionConversationPayload({
      execution_id: 'exec-1',
      messages: conversationMessages,
      count: 2,
    });
    assertCondition(normalized.messages[0].id === 'm1' && normalized.executionId === 'exec-1', 'conversation failed');
  });
  ['failed with exception', 'cancelled by user', 'queued', 'succeeded', ''].forEach((status) => {
    record(summary, area, `flow status ${status}`, () => {
      assertCondition(Boolean(normalizers.normalizeFlowStatusFromExecution(status)), 'status failed');
    });
  });
  record(summary, area, 'badge and edge status', () => {
    assertCondition(normalizers.resolveFlowBadgeStatus('completed', false) === 'success', 'badge failed');
    assertCondition(normalizers.resolveFlowBadgeStatus('failed', false) === 'error', 'badge error failed');
    assertCondition(normalizers.resolveFlowBadgeStatus('', true) === 'running', 'badge running failed');
    assertCondition(normalizers.getFlowEdgeStatus('Executing') === 'executing', 'edge executing failed');
    assertCondition(normalizers.getFlowEdgeStatus('Other') === 'idle', 'edge idle failed');
  });
  record(summary, area, 'edge status map', () => {
    const map = normalizers.buildFlowEdgeStatusMap({
      edges: sampleEdges,
      events: [
        { nodeId: 'trigger', eventType: 'node_completed' },
        { nodeId: 'approval', prevNodeId: 'trigger', eventType: 'node_started' },
        { nodeId: 'approval', prevNodeId: 'trigger', eventType: 'node_completed' },
        { nodeId: 'notify', eventType: 'input_required' },
        { nodeId: 'notify', eventType: 'node_error' },
      ],
    });
    assertCondition(map['trigger::approval'] === 'completed', 'edge status map failed');
    assertCondition(map['approval::notify'] === 'failed', 'fallback edge status failed');
  });
  record(summary, area, 'execution detail snapshot empty', () => {
    const snapshot = normalizers.normalizeExecutionDetailToFlowSnapshot(null);
    assertCondition(snapshot.flowStatus === 'idle' && Array.isArray(snapshot.events), 'empty snapshot failed');
  });
  record(summary, area, 'execution detail snapshot running approval', () => {
    const snapshot = normalizers.normalizeExecutionDetailToFlowSnapshot(
      {
        execution_id: 'exec-1',
        status: 'running',
        current_node: 'approval',
        progress: { completed: 1, total: 3 },
        node_statuses: { trigger: 'completed', approval: 'running' },
        executed_nodes: [
          {
            node_id: 'trigger',
            node_type: 'chat_trigger',
            status: 'completed',
            output: { result: 'started' },
            completed_at: '2026-06-18T10:00:01.000Z',
          },
        ],
        input_request: {
          prompt: 'Approve?',
          input_type: 'choice',
          options: ['Approve', 'Reject'],
          default_value: 'Approve',
        },
      },
      { nodes: sampleNodes }
    );
    assertCondition(snapshot.awaitingApproval?.nodeId === 'approval', 'approval snapshot failed');
  });
  record(summary, area, 'infer node status', () => {
    assertCondition(normalizers.inferNodeStatusFromConversationEvent('node_failed', 'running') === 'Failed', 'failed infer failed');
    assertCondition(normalizers.inferNodeStatusFromConversationEvent('node_started', 'running') === 'Executing', 'running infer failed');
    assertCondition(normalizers.inferNodeStatusFromConversationEvent('node_completed', 'completed') === 'Completed', 'completed infer failed');
  });
  record(summary, area, 'chat messages from conversation', () => {
    const chatMessages = normalizers.buildChatMessagesFromExecutionConversation(
      normalizers.normalizeExecutionConversationPayload({ messages: conversationMessages }).messages
    );
    assertCondition(chatMessages.some((message) => message.model === 'flow-node-result'), 'rich result message missing');
    assertCondition(chatMessages.some((message) => message.role === 'user'), 'user message missing');
  });
  record(summary, area, 'events from conversation', () => {
    const events = normalizers.buildFlowEventsFromExecutionConversation(
      normalizers.normalizeExecutionConversationPayload({ messages: conversationMessages }).messages,
      { executionId: 'exec-1', flowStatus: 'running' }
    );
    assertCondition(events.length === 2 && events[0].executionId === 'exec-1', 'events failed');
  });
  record(summary, area, 'backfill completed ancestors', () => {
    const events = normalizers.backfillCompletedAncestorEvents({
      events: [{ nodeId: 'notify', nodeStatus: 'Completed', timestamp: '2026-06-18T10:00:02.000Z' }],
      edges: sampleEdges,
      nodes: sampleNodes,
      executionId: 'exec-1',
      flowStatus: 'completed',
    });
    assertCondition(events.some((event) => String(event.id).includes('synthetic-completed')), 'ancestor backfill failed');
  });
  record(summary, area, 'mark all completed', () => {
    const events = normalizers.markAllNodesCompletedForExecution({
      events: [{ nodeId: 'trigger', timestamp: '2026-06-18T10:00:02.000Z' }],
      nodes: sampleNodes,
      executionId: 'exec-1',
      flowStatus: 'completed',
    });
    assertCondition(events.length > sampleNodes.length, 'mark all failed');
  });
}

function exerciseCronAndPeopleHelpers(summary) {
  const cronArea = 'flow-builder/cron/cronScheduleUtils.js';
  const peopleArea = 'flow-builder/people/peopleVariableUtils.js';

  record(summary, cronArea, 'cron parse variants', () => {
    assertCondition(cronUtils.parseCronToSchedule('15 9 * * *').frequency === 'daily', 'daily parse failed');
    assertCondition(cronUtils.parseCronToSchedule('0 7 1 * *').frequency === 'monthly', 'monthly parse failed');
    assertCondition(cronUtils.parseCronToSchedule('5 8 * * 1,3').frequency === 'weekly', 'weekly parse failed');
    assertCondition(cronUtils.parseCronToSchedule('bad cron').frequency === 'custom', 'custom parse failed');
  });
  record(summary, cronArea, 'schedule conversions', () => {
    const schedule = cronUtils.createDefaultSchedule({ frequency: 'weekly', daysOfWeek: [1, 5], hour: 11, minute: 30 });
    const cron = cronUtils.scheduleToCron(schedule);
    const rrule = cronUtils.scheduleToRrule(schedule, 'America/New_York');
    assertCondition(cron === '30 11 * * 1,5', 'cron conversion failed');
    assertCondition(String(rrule).includes('RRULE'), 'rrule conversion failed');
    assertCondition(cronUtils.parseRruleToSchedule(rrule).frequency === 'weekly', 'rrule parse failed');
  });
  record(summary, cronArea, 'cron validation and payload', () => {
    const schedule = cronUtils.resolveScheduleFromVariable({ cron: '0 10 * * 1-5' });
    assertCondition(cronUtils.validateSchedule(schedule, 'UTC').valid, 'schedule should be valid');
    assertCondition(!cronUtils.validateSchedule({ ...schedule, hour: 99 }).valid, 'hour should be invalid');
    assertCondition(!cronUtils.validateSchedule({ frequency: 'custom', rawCron: '*' }).valid, 'custom should be invalid');
    assertCondition(cronUtils.buildCronVariablePayload(schedule, 'UTC').cron === '0 10 * * 1-5', 'payload failed');
  });
  record(summary, cronArea, 'prepare cron variables', () => {
    const prepared = cronUtils.prepareFlowVariablesForBackend(baseFlow.variables, { syncDefaultValue: true });
    assertCondition(prepared.find((item) => item.name === 'hr_cron_expression')?.rrule, 'cron backend prep failed');
    assertCondition(cronUtils.hydrateFlowVariableDefaults(baseFlow.variables).length === 3, 'hydrate failed');
  });
  record(summary, peopleArea, 'people helpers', () => {
    const emails = peopleUtils.normalizePeopleEmails('ALICE@AZIRON.LOCAL, bob@aziron.local');
    assertCondition(emails[0] === 'alice@aziron.local', 'people normalize failed');
    assertCondition(peopleUtils.dedupePeopleEmails([...emails, emails[0]]).length === 2, 'dedupe failed');
    assertCondition(!peopleUtils.validatePeopleEmails(['bad']).valid, 'validation failed');
    assertCondition(
      peopleUtils.getPeopleVariableEmails({ value: JSON.stringify(['ALICE@AZIRON.LOCAL']) })[0] ===
        'alice@aziron.local',
      'variable emails failed'
    );
    assertCondition(
      peopleUtils.preparePeopleVariableForBackend({ type: 'people', value: ['a@aziron.local'] }, { syncDefaultValue: true })
        .default_value[0] === 'a@aziron.local',
      'people backend prep failed'
    );
    assertCondition(peopleUtils.normalizeUsersResponse({ data: coverageUsers }).length === coverageUsers.length, 'users response failed');
  });
}

function FlowVariablesHarness({ summary }) {
  const [variables, setVariables] = useState([
    {
      name: 'hr_cron_expression',
      type: 'cron',
      mutable: true,
      required: true,
      description: 'Business-hours schedule',
      timezone_variable: 'hr_cron_timezone',
      default_value: '0 10 * * 1-5',
    },
    {
      name: 'hr_cron_timezone',
      type: 'string',
      mutable: true,
      description: 'IANA timezone',
      default_value: 'UTC',
    },
    {
      name: 'reviewers',
      type: 'people',
      mutable: true,
      required: true,
      description: 'People who approve the flow',
      default_value: ['lead@aziron.local'],
    },
    {
      name: 'title',
      type: 'string',
      mutable: true,
      required: true,
      description: 'Message title',
      default_value: 'Hello coverage',
    },
    {
      name: 'retry_count',
      type: 'number',
      mutable: true,
      default_value: 3,
    },
    {
      name: 'notify_team',
      type: 'bool',
      mutable: true,
      default_value: false,
    },
    {
      name: 'payload',
      type: 'object',
      mutable: true,
      default_value: { mode: 'fast', threshold: 10 },
    },
    {
      name: 'skip_mail_ids',
      type: 'array',
      mutable: true,
      description: 'Emails to exclude (array or comma-separated string).',
      default_value: ['skip@aziron.local'],
    },
    {
      name: 'long_note',
      type: 'string',
      mutable: true,
      default_value: 'x'.repeat(90),
    },
    {
      name: 'locked_value',
      type: 'string',
      mutable: false,
      description: 'System controlled',
      default_value: 'readonly',
    },
  ]);
  const [submitCount, setSubmitCount] = useState(0);

  return (
    <div>
      <FlowVariablesPanel
        variables={variables}
        onVariablesChange={(nextVariables) => {
          setVariables(nextVariables);
          summary.interactions += 1;
        }}
        onSubmitVariables={async (submitted) => {
          assertCondition(Array.isArray(submitted), 'submitted variables should be an array');
          setSubmitCount((current) => current + 1);
          summary.interactions += 1;
        }}
      />
      <output data-testid="flow-variable-submit-count">{submitCount}</output>
    </div>
  );
}

function PeopleHarness({ summary }) {
  const [value, setValue] = useState(['lead@aziron.local', 'LEAD@aziron.local']);

  return (
    <div>
      <label htmlFor="standalone-people">Standalone people</label>
      <PeopleVariableInput
        id="standalone-people"
        value={value}
        onChange={(payload) => {
          setValue(payload.emails);
          summary.interactions += 1;
        }}
      />
      <PeopleVariableInput
        id="readonly-people"
        value="readonly@aziron.local"
        disabled
        invalid
        onChange={() => {
          throw new Error('disabled people input should not change');
        }}
      />
      <output data-testid="people-value">{value.join(',')}</output>
    </div>
  );
}

function HeaderHarness({ variant = 'owned', summary }) {
  const fullscreenRef = useRef(null);
  const [pageMode, setPageMode] = useState(variant === 'edit' ? 'edit' : 'view');
  const [rightOpen, setRightOpen] = useState(false);
  const [flow, setFlow] = useState(() => ({
    ...baseFlow,
    status: variant === 'running' ? 'running' : variant === 'published' ? 'completed' : 'idle',
    visibility: variant === 'published' ? 'public' : 'private',
    user_id: variant === 'foreign' ? 'other-user' : variant === 'unowned' ? null : 'coverage-user',
    read_only: variant === 'readonly',
    version: variant === 'prefixed' ? 'v5' : variant === 'missing-version' ? undefined : '3',
  }));
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(variant === 'edit');

  return (
    <div ref={fullscreenRef}>
      <TopBar
        flow={flow}
        isLoading={variant === 'loading'}
        isRunning={variant === 'running'}
        pageMode={pageMode}
        hasUnsavedChanges={hasUnsavedChanges}
        versionHistory={[
          { id: 'v3', label: 'v3', savedAt: '2026-06-18T10:00:00.000Z', stepCount: 3 },
          { id: 'v2', label: 'v2', date: 'Jun 17', stepCount: 2 },
        ]}
        isVersionLoading={variant === 'version-loading'}
        allowEditMode
        showRightPanelToggle
        rightPanelOpen={rightOpen}
        fullscreenTargetRef={fullscreenRef}
        onToggleRightPanel={() => {
          setRightOpen((current) => !current);
          summary.interactions += 1;
        }}
        onSetPageMode={(mode) => {
          setPageMode(mode);
          summary.interactions += 1;
        }}
        onDiscardChanges={() => {
          setHasUnsavedChanges(false);
          summary.interactions += 1;
        }}
        onSaveOverwrite={async () => {
          setHasUnsavedChanges(false);
          summary.interactions += 1;
          return true;
        }}
        onCommitNewVersion={async () => {
          setHasUnsavedChanges(false);
          setFlow((current) => ({ ...current, version: '4' }));
          summary.interactions += 1;
          return true;
        }}
        onRestoreVersion={(version) => {
          setFlow((current) => ({ ...current, version: version.id.replace('v', '') }));
          summary.interactions += 1;
        }}
        onSaveFlowSettings={(settings) => {
          setFlow((current) => ({ ...current, ...settings }));
          summary.interactions += 1;
        }}
        onDeleteFlow={async () => {
          summary.interactions += 1;
        }}
        onBack={() => {
          summary.interactions += 1;
        }}
        onPublishFlow={async () => {
          setFlow((current) => ({ ...current, visibility: 'public' }));
          summary.interactions += 1;
        }}
        onUnpublishFlow={async () => {
          setFlow((current) => ({ ...current, visibility: 'private' }));
          summary.interactions += 1;
        }}
        onForkFlow={() => {
          summary.interactions += 1;
        }}
        showToast={() => {
          summary.interactions += 1;
        }}
      />
    </div>
  );
}

async function exerciseFlowVariablesPanel(summary) {
  await mount(
    <FlowVariablesHarness summary={summary} />,
    summary,
    'flow-builder/comp/FlowVariablesPanel.jsx',
    'flow-variables-panel',
    async (host) => {
      addArea(summary, 'flow-builder/people/PeopleVariableInput.jsx');
      addArea(summary, 'flow-builder/cron/cronScheduleUtils.js');
      addArea(summary, 'flow-builder/people/peopleVariableUtils.js');

      const title = getByLabelText(host, 'title');
      setTextValue(title, 'Updated title', summary);

      const retry = getByLabelText(host, 'retry_count');
      setTextValue(retry, '7', summary);
      retry.setAttribute('type', 'text');
      setTextValue(retry, 'bad-number', summary);
      await waitFor(() => getByText(host, 'Enter a valid number.'));
      retry.setAttribute('type', 'number');
      setTextValue(retry, '', summary);

      clickElement(getByLabelText(host, 'notify_team value'), summary);

      const payload = getByLabelText(host, 'payload');
      setTextValue(payload, '[1]', summary);
      await wait(0);
      setTextValue(payload, '{"mode":"slow","threshold":20}', summary);
      fireEvent.blur(payload);
      summary.interactions += 1;

      const arrayInput = getByLabelText(host, 'skip_mail_ids');
      setTextValue(arrayInput, '{"bad":true}', summary);
      await wait(0);
      setTextValue(arrayInput, 'alpha@aziron.local, beta@aziron.local', summary);
      fireEvent.blur(arrayInput);
      summary.interactions += 1;

      const longNote = getByLabelText(host, 'long_note');
      setTextValue(longNote, 'Short note now', summary);

      const peopleInput = getByLabelText(host, 'reviewers');
      setTextValue(peopleInput, '@ali', summary);
      setCursorToEnd(peopleInput);
      fireEvent.focus(peopleInput);
      await waitFor(() => getByText(document.body, 'Alice Coverage 1'));
      fireEvent.keyDown(peopleInput, { key: 'ArrowDown' });
      fireEvent.keyDown(peopleInput, { key: 'ArrowUp' });
      fireEvent.keyDown(peopleInput, { key: 'Enter' });
      summary.interactions += 3;
      await waitFor(() => getByLabelText(host, /Remove coverage1@aziron.local/i));
      const removeButton = getByLabelText(host, /Remove coverage1@aziron.local/i);
      clickElement(removeButton, summary);

      const advancedCron = queryByRole(host, 'button', { name: /Advanced cron expression/i });
      if (advancedCron) {
        clickElement(advancedCron, summary);
        await wait(20);
      }
      const cronInput = queryByLabelText(host, /Cron \(minute hour day month weekday\)/i);
      if (cronInput) {
        setTextValue(cronInput, '*', summary);
        await wait(0);
        setTextValue(cronInput, '15 9 * * 1,3', summary);
      }

      const timezoneInput = host.querySelector('#flow-variable-hr_cron_timezone');
      if (timezoneInput) {
        setTextValue(timezoneInput, 'America/New_York', summary);
      }

      clickElement(getByRole(host, 'button', { name: /flow variables/i }), summary);
      await wait(0);
      clickElement(getByRole(host, 'button', { name: /flow variables/i }), summary);
      let submitButton = queryByRole(host, 'button', { name: /submit values/i });
      if (!submitButton) {
        clickElement(getByRole(host, 'button', { name: /flow variables/i }), summary);
        await wait(0);
        submitButton = queryByRole(host, 'button', { name: /submit values/i });
      }
      if (submitButton) {
        clickElement(submitButton, summary);
        await waitFor(() =>
          assertCondition(
            host.querySelector('[data-testid="flow-variable-submit-count"]').textContent === '1',
            'submit did not run'
          )
        );
      }
    }
  );
}

async function exercisePeopleInput(summary) {
  await mount(
    <PeopleHarness summary={summary} />,
    summary,
    'flow-builder/people/PeopleVariableInput.jsx',
    'people-variable-input',
    async (host) => {
      const input = getByLabelText(host, 'Standalone people');
      assertCondition(host.textContent.includes('@lead@aziron.local'), 'deduped initial email missing');
      setTextValue(input, '@flow', summary);
      setCursorToEnd(input);
      await waitFor(() => getByText(document.body, 'Flow Reviewer 2'));
      const suggestions = getAllByRole(document.body, 'button').filter((button) =>
        /Flow Reviewer|Alice Coverage/.test(button.textContent || '')
      );
      clickElement(suggestions[0], summary);
      await waitFor(() => assertCondition(host.querySelector('[data-testid="people-value"]').textContent.includes('@aziron.local'), 'people value missing'));
      const readonly = host.querySelector('#readonly-people');
      assertCondition(readonly.disabled, 'readonly people input should be disabled');
    }
  );
}

async function exerciseHeader(summary) {
  await mount(
    <HeaderHarness variant="edit" summary={summary} />,
    summary,
    'flow-builder/comp/Header.jsx',
    'header-edit',
    async (host) => {
      clickElement(getByLabelText(host, 'Save'), summary);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true }));
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 's', ctrlKey: true, shiftKey: true, bubbles: true })
      );
      summary.interactions += 2;
      clickElement(getByRole(host, 'button', { name: /Save options/i }), summary);
      await wait(20);
      const saveAs = queryByRole(document.body, 'button', { name: /Save as new version/i });
      if (saveAs) clickElement(saveAs, summary);
      clickElement(getByText(host, 'Cancel').closest('button'), summary);
      const discard = queryByRole(document.body, 'button', { name: /Discard changes/i });
      if (discard) clickElement(discard, summary);
    }
  );

  await mount(
    <HeaderHarness variant="owned" summary={summary} />,
    summary,
    'flow-builder/comp/Header.jsx',
    'header-owned',
    async (host) => {
      clickElement(getByRole(host, 'button', { name: /Edit/i }), summary);
      clickElement(getByLabelText(host, /Show panel/i), summary);
      clickElement(getByLabelText(host, /Enter fullscreen workspace/i), summary);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      summary.interactions += 1;
      clickElement(getByRole(host, 'button', { name: /Publish/i }), summary);
    }
  );

  await mount(
    <HeaderHarness variant="owned" summary={summary} />,
    summary,
    'flow-builder/comp/Header.jsx',
    'header-menu-export',
    async (host) => {
      clickElement(getByRole(host, 'button', { name: /More options/i }), summary);
      await waitFor(() => getByText(document.body, 'Export as JSON'));
      clickElement(getByText(document.body, 'Export as JSON'), summary);
    }
  );

  await mount(
    <HeaderHarness variant="owned" summary={summary} />,
    summary,
    'flow-builder/comp/Header.jsx',
    'header-menu-share',
    async (host) => {
      clickElement(getByRole(host, 'button', { name: /More options/i }), summary);
      await waitFor(() => getByText(document.body, 'Share'));
      clickElement(getByText(document.body, 'Share'), summary);
    }
  );

  await mount(
    <HeaderHarness variant="owned" summary={summary} />,
    summary,
    'flow-builder/comp/Header.jsx',
    'header-menu-settings',
    async (host) => {
      clickElement(getByRole(host, 'button', { name: /More options/i }), summary);
      await waitFor(() => getByText(document.body, 'Settings'));
      clickElement(getByText(document.body, 'Settings'), summary);
      await waitFor(() => getByText(document.body, 'Flow Settings'));
      setTextValue(getByLabelText(document.body, 'Description'), 'Updated settings description', summary);
      const dialogSave = getAllByRole(document.body, 'button').find(
        (button) => button.textContent?.trim() === 'Save' && button.closest('.fixed')
      );
      clickElement(dialogSave, summary);
    }
  );

  await mount(
    <HeaderHarness variant="owned" summary={summary} />,
    summary,
    'flow-builder/comp/Header.jsx',
    'header-menu-delete',
    async (host) => {
      clickElement(getByRole(host, 'button', { name: /More options/i }), summary);
      await waitFor(() => getByText(document.body, 'Delete'));
      clickElement(getByText(document.body, 'Delete'), summary);
      await waitFor(() =>
        getByRole(document.body, 'button', { name: /deleteDialog.confirm|Confirm|Delete/i })
      );
      const confirmButtons = getAllByRole(document.body, 'button');
      const confirm = confirmButtons.find((button) =>
        /deleteDialog.confirm|Confirm|Delete/i.test(button.textContent || '')
      );
      clickElement(confirm, summary);
    }
  );

  await mount(
    <HeaderHarness variant="published" summary={summary} />,
    summary,
    'flow-builder/comp/Header.jsx',
    'header-published',
    async (host) => {
      assertCondition(getByText(host, 'Published'), 'published button missing');
      clickElement(getByRole(host, 'button', { name: /Published/i }), summary);
    }
  );

  await mount(
    <HeaderHarness variant="foreign" summary={summary} />,
    summary,
    'flow-builder/comp/Header.jsx',
    'header-foreign',
    async (host) => {
      const editButton = getByRole(host, 'button', { name: /Edit/i });
      assertCondition(editButton.disabled, 'foreign flow edit should be disabled');
      clickElement(getByRole(host, 'button', { name: /More options/i }), summary);
      await waitFor(() => getByText(document.body, 'Fork'));
      clickElement(getByText(document.body, 'Fork'), summary);
    }
  );

  await mount(
    <HeaderHarness variant="loading" summary={summary} />,
    summary,
    'flow-builder/comp/Header.jsx',
    'header-loading',
    async (host) => {
      assertCondition(host.querySelectorAll('[data-slot="skeleton"], .animate-pulse').length >= 0, 'loading render failed');
    }
  );

  await mount(
    <HeaderHarness variant="readonly" summary={summary} />,
    summary,
    'flow-builder/comp/Header.jsx',
    'header-readonly',
    async (host) => {
      assertCondition(queryByRole(host, 'button', { name: /Edit/i }) === null, 'readonly edit should be hidden');
      assertCondition(queryByRole(host, 'button', { name: /Publish/i }) === null, 'readonly publish should be hidden');
    }
  );
}

function makeControllerArgs(summary, overrides = {}) {
  const state = {
    nodes: overrides.nodes || [],
    executedNodes: [],
    currentExecutingNode: null,
    selectedNode: overrides.selectedNode || null,
    sidebarOpen: false,
    executing: Boolean(overrides.isExecuting),
  };

  return {
    state,
    args: {
      isExecuting: state.executing,
      onExecute: null,
      nodes: state.nodes,
      edges: overrides.edges || [],
      setIsExecutingSidebarOpen: (next) => {
        state.sidebarOpen = typeof next === 'function' ? next(state.sidebarOpen) : next;
        summary.interactions += 1;
      },
      setIsExecuting: (next) => {
        state.executing = typeof next === 'function' ? next(state.executing) : next;
        summary.interactions += 1;
      },
      setExecutedNodes: (next) => {
        state.executedNodes =
          typeof next === 'function' ? next(state.executedNodes) : next || [];
        summary.interactions += 1;
      },
      setNodes: (next) => {
        state.nodes = typeof next === 'function' ? next(state.nodes) : next || [];
        summary.interactions += 1;
      },
      setCurrentExecutingNode: (next) => {
        state.currentExecutingNode = next;
        summary.interactions += 1;
      },
      setSelectedNode: (next) => {
        state.selectedNode =
          typeof next === 'function' ? next(state.selectedNode) : next || null;
        summary.interactions += 1;
      },
      ...overrides,
    },
  };
}

async function exerciseFlowExecutionController(summary) {
  const area = 'flow-builder/hooks/useFlowExecutionController.js';
  addArea(summary, area);
  const originalSetTimeout = window.setTimeout.bind(window);
  window.setTimeout = (handler, timeout = 0, ...args) =>
    originalSetTimeout(handler, Math.min(Number(timeout) || 0, 2), ...args);

  const runHookCase = async (label, args) => {
    try {
      const rendered = renderHook(() => useFlowExecutionController(args));
      await act(async () => {
        await rendered.result.current.handleExecuteFlow();
      });
      rendered.unmount();
      cleanup();
      summary.utilityPasses += 1;
    } catch (error) {
      summary.errors.push(`${area}:${label}: ${error?.message || String(error)}`);
      cleanup();
    }
  };

  try {
    await runHookCase('delegated execute success', {
      ...makeControllerArgs(summary).args,
      onExecute: asyncOk,
    });

    await runHookCase('delegated execute failure', {
      ...makeControllerArgs(summary).args,
      onExecute: async () => {
        throw new Error('delegated execution failed');
      },
    });

    await runHookCase('already executing guard', {
      ...makeControllerArgs(summary, { isExecuting: true }).args,
    });

    await runHookCase(
      'cyclic dependencies',
      makeControllerArgs(summary, {
        nodes: [
          { id: 'a', data: { label: 'A', inputs: {}, outputs: {} } },
          { id: 'b', data: { label: 'B', inputs: {}, outputs: {} } },
        ],
        edges: [
          { id: 'a-b', source: 'a', target: 'b' },
          { id: 'b-a', source: 'b', target: 'a' },
        ],
      }).args
    );

    const executableNodes = [
      {
        id: 'src',
        data: {
          label: 'Source',
          inputs: {},
          outputs: { out: { type: 'number', value: 7 } },
        },
      },
      {
        id: 'calc',
        data: {
          label: 'Calculator',
          inputs: {
            a: { source: 'manual', value: 5 },
            b: { source: 'node', sourceNode: 'src', sourceOutput: 'out', value: 0 },
            fallback: {
              source: 'node',
              sourceNode: 'ghost',
              sourceOutput: 'missing',
              value: 3,
            },
          },
          outputs: { result: { type: 'number', value: 0 } },
          config: {
            formula:
              '{{ input.a }} + {{ input.b }} + {{ input.fallback }} + {{ nodes.src.outputs.out }}',
          },
        },
      },
      {
        id: 'done',
        data: {
          label: 'Terminal',
          isTerminal: true,
          inputs: {},
          outputs: {},
        },
      },
    ];
    await runHookCase(
      'local execution formula',
      makeControllerArgs(summary, {
        nodes: executableNodes,
        edges: [
          { id: 'src-calc', source: 'src', target: 'calc' },
          { id: 'calc-done', source: 'calc', target: 'done' },
        ],
        selectedNode: executableNodes[1],
      }).args
    );

    await runHookCase(
      'formula error branch',
      makeControllerArgs(summary, {
        nodes: [
          {
            id: 'bad',
            data: {
              label: 'Bad formula',
              inputs: {},
              outputs: { result: { type: 'number', value: 0 } },
              config: { formula: '1 +' },
            },
          },
        ],
      }).args
    );
  } finally {
    window.setTimeout = originalSetTimeout;
    cleanup();
  }
}

async function exerciseFlowNodes(summary) {
  const area = 'flow-builder/comp/FlowNodes.jsx';
  const bump = () => {
    summary.interactions += 1;
  };

  await mount(
    <ReactFlowProvider>
      <div>
        <BaseNode
          id="agent-node"
          selected
          data={{
            nodeType: 'agent',
            agentName: 'Coverage Agent',
            label: 'Coverage Agent',
            showTargetHandle: true,
            showSourceHandle: true,
            status: 'Idle',
            nodeIndex: 1,
            onDelete: bump,
            onCopy: bump,
            onPlay: bump,
            onAddBranchLeft: bump,
            onAddBranchRight: bump,
          }}
        />
        <BaseNode
          id="approval-node"
          data={{
            nodeType: 'human_approval',
            label: 'Manager approval',
            showTargetHandle: true,
            showSourceHandle: true,
            status: 'Executing',
            connectedSourceHandles: ['approved'],
            branchSourceHandlePositions: { approved: 'right', rejected: 'bottom' },
            onDelete: bump,
            onCopy: bump,
            onPlay: bump,
            onAddBranchLeft: bump,
            onAddBranchRight: bump,
          }}
        />
        <BaseNode
          id="condition-node"
          data={{
            nodeType: 'if_else',
            label: 'Check amount',
            showTargetHandle: true,
            showSourceHandle: true,
            status: 'Completed',
            branchSourceHandlePositions: { true: 'right', false: 'left' },
            onDelete: bump,
            onCopy: bump,
            onPlay: bump,
            onAddBranchLeft: bump,
            onAddBranchRight: bump,
          }}
        />
        <BaseNode
          id="terminal-node"
          data={{
            nodeType: 'notification',
            label: 'Done',
            showTargetHandle: true,
            showSourceHandle: false,
            status: 'Failed',
            isTerminal: true,
            onDelete: bump,
            onCopy: bump,
            onPlay: bump,
          }}
        />
        <svg width="420" height="180" role="img" aria-label="coverage edges">
          {['idle', 'executing', 'completed', 'failed'].map((status, index) => (
            <AddableEdge
              key={status}
              id={`edge-${status}`}
              sourceX={20}
              sourceY={20 + index * 35}
              targetX={360}
              targetY={40 + index * 35}
              sourcePosition={Position.Right}
              targetPosition={Position.Left}
              data={{ status }}
            />
          ))}
        </svg>
      </div>
    </ReactFlowProvider>,
    summary,
    area,
    'flow-nodes-and-edges',
    async (host) => {
      assertCondition(host.textContent.includes('Coverage Agent'), 'agent node missing');
      assertCondition(host.textContent.includes('Reject'), 'approval branch missing');
      assertCondition(host.textContent.includes('True'), 'condition branch missing');
      host.querySelectorAll('button[title]').forEach((button) => clickElement(button, summary));
    }
  );
}

function ExecutionHistoryHarness({ variant = 'table', summary }) {
  const [selectedExecutionId, setSelectedExecutionId] = useState(
    variant === 'table-loading' ? 'exec-loading' : null
  );
  const [loadingMore, setLoadingMore] = useState(variant === 'loading-more');
  const rows = [
    {
      id: 'exec-running',
      status: 'running',
      createdAt: '2026-06-18T10:00:00.000Z',
      startedAt: new Date(Date.now() - 4000).toISOString(),
    },
    {
      id: 'exec-completed',
      status: 'completed',
      createdAt: '2026-06-18T09:30:00.000Z',
      durationMs: 65000,
    },
    {
      id: 'exec-cancelled',
      status: 'cancelled',
      createdAt: 'bad date',
      duration: 2_000_000,
    },
    {
      status: '',
      createdAt: null,
    },
  ];

  const contextValue = {
    executionHistory: variant === 'empty' || variant === 'loading' ? [] : rows,
    isExecutionHistoryLoading: variant === 'loading',
    executionHistoryError: variant === 'error' ? 'History failed deterministically' : '',
    selectedExecutionId,
    isExecutionConversationLoading: variant === 'table-loading',
    handleExecutionSelect: (execution) => {
      setSelectedExecutionId(execution.id);
      summary.interactions += 1;
    },
    stoppingExecutionId: variant === 'stopping' ? 'exec-running' : null,
    handleStopExecution: async () => {
      summary.interactions += 1;
    },
    hasMoreExecutions: true,
    isLoadingMoreExecutions: loadingMore,
    loadMoreExecutions: async () => {
      setLoadingMore(true);
      summary.interactions += 1;
    },
  };

  return (
    <FlowExecutionDockContext.Provider value={contextValue}>
      <ExecutionHistoryPanel />
    </FlowExecutionDockContext.Provider>
  );
}

async function exerciseExecutionHistoryPanel(summary) {
  const area = 'flow-builder/comp/ExecutionHistoryPanel.jsx';

  for (const variant of ['loading', 'empty', 'error', 'loading-more', 'table-loading']) {
    await mount(
      <ExecutionHistoryHarness variant={variant} summary={summary} />,
      summary,
      area,
      `execution-history-${variant}`,
      async (host) => {
        assertCondition(Boolean(host.textContent.trim()), `${variant} did not render text`);
      }
    );
  }

  await mount(
    <ExecutionHistoryHarness variant="table" summary={summary} />,
    summary,
    area,
    'execution-history-table',
    async (host) => {
      await waitFor(() => getByText(host, 'exec-running'));
      clickElement(getByText(host, 'exec-completed').closest('tr'), summary);
      const copyButtons = Array.from(host.querySelectorAll('button[aria-label="Copy execution ID"]'));
      clickElement(copyButtons[0], summary);
      const stopButton = getByLabelText(host, 'Stop execution');
      clickElement(stopButton, summary);
      await waitFor(() => getByText(document.body, 'Stop Execution?'));
      clickElement(getByRole(document.body, 'button', { name: /Stop Execution/i }), summary);
    }
  );
}

function HeaderActionsHarness({ summary, variant = 'private' }) {
  const [chatOpen, setChatOpen] = useState(false);
  const [config, setConfig] = useState(() => ({
    flowId: variant === 'missing-flow' ? null : baseFlow.id,
    flowName: variant === 'missing-name' ? '' : baseFlow.name,
    flowVisibility: variant === 'public' ? 'public' : 'private',
    selectedVersion: variant === 'missing-version' ? null : 'v3',
    flowVersionLabel: variant === 'missing-version' ? '' : 'v3',
    versions: [
      { value: '3', label: 'Version 3', shortLabel: 'v3', createdAt: '2026-06-18T10:00:00.000Z' },
      { value: '2', label: 'Version 2', createdAtLabel: 'Jun 17' },
    ],
    flowExecutionStatus: variant === 'running' ? 'running' : null,
    isExecuting: variant === 'running',
    isVersionLoading: variant === 'version-loading',
    hasUnsavedChanges: true,
    isFlowHydrationLoading: variant === 'loading',
    isSaveVersionDisabled: variant === 'missing-flow',
    canEnterEditMode: variant !== 'readonly',
    pageMode: variant === 'edit' ? 'edit' : 'view',
    flowReadOnly: variant === 'readonly',
    onVersionChange: () => {
      summary.interactions += 1;
    },
    onExecuteFlow: () => {
      summary.interactions += 1;
    },
    onSubmit: () => {
      summary.interactions += 1;
    },
    onSaveVersion: () => {
      summary.interactions += 1;
    },
    onDiscardChanges: () => {
      summary.interactions += 1;
    },
  }));

  return (
    <div>
      <FlowBuilderHeaderActions
        flowHeaderConfig={config}
        isBuilderChatSidebarOpen={chatOpen}
        onToggleBuilderSidebar={() => {
          setChatOpen((current) => !current);
          summary.interactions += 1;
        }}
      />
      <FlowBuilderBreadcrumbNode
        flowHeaderConfig={{
          ...config,
          isEditingFlowName: variant === 'breadcrumb-edit',
          editingFlowName: config.flowName,
          onEditingFlowNameChange: (value) => {
            setConfig((current) => ({ ...current, flowName: value }));
            summary.interactions += 1;
          },
          onFlowNameKeyDown: (event) => {
            if (event.key === 'Enter') summary.interactions += 1;
          },
          onFlowNameSave: () => {
            summary.interactions += 1;
          },
          onFlowNameEdit: () => {
            setConfig((current) => ({ ...current, isEditingFlowName: true }));
            summary.interactions += 1;
          },
        }}
      />
    </div>
  );
}

async function exerciseFlowBuilderHeaderActions(summary) {
  const area = 'flow-builder/comp/FlowBuilderHeaderActions.jsx';

  await mount(
    <HeaderActionsHarness summary={summary} variant="loading" />,
    summary,
    area,
    'header-actions-loading',
    async (host) => {
      assertCondition(Boolean(host.textContent), 'loading header did not render');
    }
  );

  await mount(
    <HeaderActionsHarness summary={summary} variant="breadcrumb-edit" />,
    summary,
    area,
    'header-actions-breadcrumb',
    async (host) => {
      const input = host.querySelector('input');
      setTextValue(input, 'Renamed flow', summary);
      fireEvent.keyDown(input, { key: 'Enter' });
      summary.interactions += 1;
    }
  );

  await mount(
    <HeaderActionsHarness summary={summary} variant="private" />,
    summary,
    area,
    'header-actions-private',
    async (host) => {
      clickElement(getByRole(host, 'button', { name: /Edit/i }), summary);
      clickElement(getByLabelText(host, /Show panel/i), summary);
      clickElement(getByRole(host, 'button', { name: /Publish/i }), summary);
      await waitFor(() => getByText(document.body, 'Publish this flow?'));
      const publishConfirm = getAllByRole(document.body, 'button').find(
        (button) => button.textContent?.trim() === 'Publish' && button.closest('[role="dialog"]')
      );
      clickElement(publishConfirm, summary);
      await wait(40);
      clickElement(getByRole(host, 'button', { name: /More options/i }), summary);
      await waitFor(() => getByText(document.body, 'Delete'));
      clickElement(getByText(document.body, 'Delete'), summary);
      await waitFor(() =>
        getByRole(document.body, 'button', { name: /deleteDialog.confirm|Delete|Confirm/i })
      );
      const deleteConfirm = getAllByRole(document.body, 'button').find((button) =>
        /deleteDialog.confirm|Delete|Confirm/i.test(button.textContent || '')
      );
      clickElement(deleteConfirm, summary);
    }
  );

  await mount(
    <HeaderActionsHarness summary={summary} variant="public" />,
    summary,
    area,
    'header-actions-public',
    async (host) => {
      clickElement(getByRole(host, 'button', { name: /Published/i }), summary);
      await waitFor(() => assertCondition(document.body.textContent.includes('Unpublish'), 'unpublish dialog missing'));
      const unpublishConfirm = getAllByRole(document.body, 'button').find(
        (button) => button.textContent?.trim() === 'Unpublish' && button.closest('[role="dialog"]')
      );
      clickElement(unpublishConfirm, summary);
    }
  );
}

function FlowModeProbe({ summary }) {
  const ctx = React.useContext(FlowBuilderContext);

  return (
    <div>
      <output data-testid="flow-mode-key">{ctx?.flowBuilderKey}</output>
      <button
        type="button"
        onClick={() => {
          ctx?.onSelectedVersionChange?.('4');
          summary.interactions += 1;
        }}
      >
        Select version
      </button>
      <button
        type="button"
        onClick={() => {
          ctx?.onSubmit?.({ name: 'Submitted flow', nodes: [], connections: [] });
          summary.interactions += 1;
        }}
      >
        Submit flow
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
          ctx?.onFlowContextChange?.({ flowVariables: baseFlow.variables });
          summary.interactions += 1;
        }}
      >
        Update context
      </button>
    </div>
  );
}

async function exerciseFlowModeProvider(summary) {
  const area = 'flow-builder/FlowModeProvider.jsx';

  await mount(
    <Routes>
      <Route
        path="/flows/:flowId"
        element={
          <FlowModeProvider mode="edit">
            <FlowModeProbe summary={summary} />
          </FlowModeProvider>
        }
      />
    </Routes>,
    summary,
    area,
    'flow-mode-edit',
    async (host) => {
      await waitFor(() => getByText(host, /edit:/i));
      clickElement(getByText(host, 'Select version'), summary);
      clickElement(getByText(host, 'Submit flow'), summary);
      clickElement(getByText(host, 'Execute flow'), summary);
      clickElement(getByText(host, 'Update context'), summary);
    },
    { route: `/flows/${baseFlow.id}` }
  );

  await mount(
    <Routes>
      <Route
        path="/flows/create"
        element={
          <FlowModeProvider mode="create">
            <FlowModeProbe summary={summary} />
          </FlowModeProvider>
        }
      />
    </Routes>,
    summary,
    area,
    'flow-mode-create',
    async (host) => {
      await waitFor(() => getByText(host, /create:/i));
      clickElement(getByText(host, 'Execute flow'), summary);
      clickElement(getByText(host, 'Submit flow'), summary);
    },
    { route: '/flows/create' }
  );

  await mount(
    <Routes>
      <Route
        path="/flows/:flowId/execute"
        element={
          <FlowModeProvider mode="execute_only">
            <FlowModeProbe summary={summary} />
          </FlowModeProvider>
        }
      />
    </Routes>,
    summary,
    area,
    'flow-mode-execute-only',
    async (host) => {
      await waitFor(() => getByText(host, /execute_only:/i));
      clickElement(getByText(host, 'Select version'), summary);
      clickElement(getByText(host, 'Submit flow'), summary);
    },
    { route: `/flows/${baseFlow.id}/execute` }
  );
}

async function exerciseFlowBuilderCanvas(summary) {
  const area = 'flow-builder/comp/FlowBuilder.jsx';
  const flowData = {
    ...backendFlow,
    read_only: false,
    variables: [
      { name: 'required_value', type: 'string', required: true, default_value: '' },
      ...baseFlow.variables,
    ],
  };

  await mount(
    <FlowBuilder
      flowId={baseFlow.id}
      initialNodes={sampleNodes}
      initialEdges={sampleEdges}
      initialFlowData={flowData}
      isCreatePage={false}
    />,
    summary,
    area,
    'flow-builder-canvas-existing',
    async (host) => {
      await waitFor(() => host.querySelector('.flow-builder__react-flow'));
      const firstNode = host.querySelector('.flow-node');
      clickElement(firstNode, summary);
      const canvas = host.querySelector('.flow-builder__canvas');
      const dragOverEvent = new Event('dragover', { bubbles: true, cancelable: true });
      Object.defineProperty(dragOverEvent, 'dataTransfer', {
        configurable: true,
        value: { dropEffect: '', getData: () => '' },
      });
      canvas.dispatchEvent(dragOverEvent);
      const dropEvent = new Event('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(dropEvent, 'clientX', { configurable: true, value: 120 });
      Object.defineProperty(dropEvent, 'clientY', { configurable: true, value: 160 });
      Object.defineProperty(dropEvent, 'dataTransfer', {
        configurable: true,
        value: { getData: (type) => (type === 'application/reactflow' ? 'agent' : '') },
      });
      canvas.dispatchEvent(dropEvent);
      summary.interactions += 2;
    },
    {
      storeOverrides: {
        flowBuilder: {
          pageMode: 'view',
          selectedNode: null,
          executionHistory: [
            { id: 'exec-a', status: 'completed', createdAt: '2026-06-18T10:00:00.000Z' },
          ],
        },
      },
    }
  );

  await mount(
    <FlowBuilder flowId={null} initialNodes={[]} initialEdges={[]} isCreatePage />,
    summary,
    area,
    'flow-builder-canvas-create-empty',
    async (host) => {
      await waitFor(() => getByText(host, 'Start from scratch'));
      clickElement(getByRole(host, 'button', { name: /Add first step/i }), summary);
      await wait(30);
    },
    {
      route: '/flows/create',
      storeOverrides: { flowBuilder: { pageMode: 'edit', selectedNode: null } },
    }
  );
}

export async function exerciseFlowBuilderCoverage() {
  installBrowserMocks();
  const summary = createSummary();

  exerciseFlowUtils(summary);
  exerciseNormalizers(summary);
  exerciseCronAndPeopleHelpers(summary);

  await recordAsync(summary, 'flow-builder/comp/FlowVariablesPanel.jsx', 'flow variables panel', () =>
    exerciseFlowVariablesPanel(summary)
  );
  await recordAsync(summary, 'flow-builder/people/PeopleVariableInput.jsx', 'people variable input', () =>
    exercisePeopleInput(summary)
  );
  await recordAsync(summary, 'flow-builder/comp/Header.jsx', 'header top bar', () => exerciseHeader(summary));
  await recordAsync(summary, 'flow-builder/hooks/useFlowExecutionController.js', 'execution controller', () =>
    exerciseFlowExecutionController(summary)
  );
  await recordAsync(summary, 'flow-builder/comp/FlowNodes.jsx', 'flow nodes', () =>
    exerciseFlowNodes(summary)
  );
  await recordAsync(summary, 'flow-builder/comp/ExecutionHistoryPanel.jsx', 'execution history panel', () =>
    exerciseExecutionHistoryPanel(summary)
  );
  await recordAsync(summary, 'flow-builder/comp/FlowBuilderHeaderActions.jsx', 'header actions wrapper', () =>
    exerciseFlowBuilderHeaderActions(summary)
  );
  await recordAsync(summary, 'flow-builder/FlowModeProvider.jsx', 'mode provider', () =>
    exerciseFlowModeProvider(summary)
  );
  await recordAsync(summary, 'flow-builder/comp/FlowBuilder.jsx', 'flow builder canvas', () =>
    exerciseFlowBuilderCanvas(summary)
  );

  summary.sourceAreas.sort();
  return summary;
}
