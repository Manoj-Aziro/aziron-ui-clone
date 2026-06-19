/* global document, window */

import React from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { act, cleanup, renderHook } from '@testing-library/react';

import apiClient from '/src/lib/apiClient.js';
import rootReducer from '/src/redux/reducer.js';
import { useFlowExecutionHistory } from '/src/components/flow-builder/hooks/useFlowExecutionHistory.js';

const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function waitUntil(predicate, label, timeoutMs = 6000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return true;
    await wait(15);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function createStore() {
  return configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        token: 'e2e-flow-history-token',
        user: {
          id: 'flow-history-user',
          email: 'flow-history@aziron.local',
          role: 'admin',
          super_user: true,
          groups: ['aziron_engineering'],
        },
      },
    },
  });
}

function wrapper() {
  const store = createStore();
  return function FlowHistoryWrapper({ children }) {
    return <Provider store={store}>{children}</Provider>;
  };
}

const nodes = [
  {
    id: 'trigger',
    data: { label: 'Trigger', nodeType: 'chat_trigger' },
  },
  {
    id: 'approval',
    data: { label: 'Approval', nodeType: 'human_approval' },
  },
  {
    id: 'notify',
    data: { label: 'Notify', nodeType: 'notification' },
  },
];

const executionRows = [
  {
    id: 'exec-running',
    label: 'Running execution',
    status: 'running',
    started_at: '2026-06-18T10:00:00.000Z',
    duration_ms: 1200,
  },
  {
    execution_id: 'exec-completed',
    name: 'Completed execution',
    flow_status: 'completed',
    created_at: '2026-06-18T09:30:00.000Z',
  },
  'exec-string',
  { id: '', status: 'ignored' },
];

const moreRows = [
  {
    id: 'exec-running',
    label: 'Duplicate running execution',
    status: 'running',
    created_at: '2026-06-18T10:00:00.000Z',
  },
  {
    run_id: 'exec-failed',
    description: 'Failed execution',
    state: 'failed',
    completed_at: '2026-06-18T08:00:00.000Z',
  },
];

function executionDetail(executionId, status = 'running') {
  return {
    data: {
      id: executionId,
      execution_id: executionId,
      status,
      current_node: status === 'running' ? 'approval' : '',
      progress: { completed: status === 'completed' ? 3 : 1, total: 3 },
      variables: { approver: 'coverage.lead@aziron.local' },
      node_statuses: {
        trigger: 'completed',
        approval: status,
        notify: status === 'completed' ? 'completed' : 'pending',
      },
      executed_nodes: [
        {
          node_id: 'trigger',
          status: 'completed',
          started_at: '2026-06-18T10:00:00.000Z',
          completed_at: '2026-06-18T10:00:01.000Z',
          output: { message: 'Start' },
        },
        {
          nodeId: 'approval',
          nodeType: 'human_approval',
          status,
          startedAt: '2026-06-18T10:00:02.000Z',
          output: { approved: true },
        },
      ],
      events: [
        {
          id: `${executionId}-event-1`,
          event_type: 'node_started',
          node_id: 'approval',
          timestamp: '2026-06-18T10:00:02.000Z',
        },
      ],
    },
  };
}

function conversationPayload(executionId) {
  return {
    data: {
      execution_id: executionId,
      messages: [
        {
          id: `${executionId}-prompt`,
          execution_id: executionId,
          node_id: 'trigger',
          event_type: 'user_prompt',
          message: 'Run the approval flow',
          created_at: '2026-06-18T10:00:00.000Z',
        },
        {
          id: `${executionId}-node`,
          execution_id: executionId,
          node_id: 'approval',
          node_name: 'Approval',
          node_type: 'human_approval',
          event_type: 'node_completed',
          message: 'Approved',
          node_output: { approved: true },
          created_at: '2026-06-18T10:00:03.000Z',
        },
      ],
    },
  };
}

function installApiMocks(stats) {
  const originals = {
    get: apiClient.get,
    post: apiClient.post,
  };
  const state = {
    failHistoryOnce: false,
    failConversationOnce: false,
    failDetailOnce: false,
    failStopOnce: false,
  };

  apiClient.get = async (url, options = {}) => {
    stats.getCalls += 1;
    const path = String(url || '');

    if (path.includes('/flows/') && path.endsWith('/executions')) {
      if (state.failHistoryOnce) {
        state.failHistoryOnce = false;
        throw new Error('history failed');
      }
      const offset = Number(options?.params?.offset || 0);
      return {
        data: {
          items: offset > 0 ? moreRows : executionRows,
          has_more: offset === 0,
        },
      };
    }

    if (path.includes('/conversation')) {
      if (state.failConversationOnce) {
        state.failConversationOnce = false;
        throw new Error('conversation failed');
      }
      const executionId = path.split('/').at(-2) || 'exec-unknown';
      return conversationPayload(executionId);
    }

    if (path.includes('/executions/')) {
      if (state.failDetailOnce) {
        state.failDetailOnce = false;
        throw new Error('detail failed');
      }
      const executionId = path.split('/').at(-1) || 'exec-unknown';
      const status = executionId.includes('failed') ? 'failed' : 'running';
      return executionDetail(executionId, status);
    }

    return { data: {} };
  };

  apiClient.post = async (url) => {
    stats.postCalls += 1;
    if (state.failStopOnce) {
      state.failStopOnce = false;
      throw new Error(`stop failed: ${url}`);
    }
    return { data: { stopped: true } };
  };

  return {
    state,
    restore() {
      apiClient.get = originals.get;
      apiClient.post = originals.post;
    },
  };
}

function renderHistory(props = {}) {
  const onExecutionVariablesLoaded = (variables) => {
    renderHistory.loadedVariables.push(variables);
  };
  return renderHook((nextProps) => useFlowExecutionHistory(nextProps), {
    wrapper: wrapper(),
    initialProps: {
      flowId: 'flow-1',
      nodes,
      enabled: true,
      flowExecution: null,
      onExecutionVariablesLoaded,
      ...props,
    },
  });
}

renderHistory.loadedVariables = [];

async function runCase(name, stats, fn) {
  try {
    await fn();
    stats.cases += 1;
  } catch (error) {
    stats.failures.push(`${name}: ${error?.message || String(error)}`);
  } finally {
    cleanup();
    await wait();
  }
}

export async function exerciseFlowHistoryDeepCoverage() {
  const stats = {
    failures: [],
    cases: 0,
    getCalls: 0,
    postCalls: 0,
    loadedVariables: 0,
  };
  renderHistory.loadedVariables = [];
  const apiMocks = installApiMocks(stats);
  const originalSetInterval = window.setInterval.bind(window);
  const originalClearInterval = window.clearInterval.bind(window);

  window.setInterval = (handler, timeout = 0, ...args) =>
    originalSetInterval(handler, timeout >= 1000 ? 10 : timeout, ...args);
  window.clearInterval = (id) => originalClearInterval(id);

  try {
    await runCase('initial fetch and load more', stats, async () => {
      const rendered = renderHistory();
      await waitUntil(() => rendered.result.current.executionHistory.length >= 3, 'initial history');
      assert(rendered.result.current.hasMoreExecutions === true, 'initial response should expose more rows');
      await act(async () => {
        await rendered.result.current.loadMoreExecutions();
      });
      await waitUntil(
        () => rendered.result.current.executionHistory.some((execution) => execution.id === 'exec-failed'),
        'appended execution'
      );
      const ids = rendered.result.current.executionHistory.map((execution) => execution.id);
      assert(ids.filter((id) => id === 'exec-running').length === 1, 'append should dedupe duplicate rows');
    });

    await runCase('disabled fetch gate flips on when enabled changes', stats, async () => {
      const rendered = renderHistory({ enabled: false });
      await wait(25);
      assert(rendered.result.current.executionHistory.length === 0, 'disabled hook should not fetch initially');
      rendered.rerender({
        flowId: 'flow-1',
        nodes,
        enabled: true,
        flowExecution: null,
        onExecutionVariablesLoaded: (variables) => renderHistory.loadedVariables.push(variables),
      });
      await waitUntil(() => rendered.result.current.executionHistory.length >= 3, 'enabled history');
    });

    await runCase('null flow id clears state and direct fetch returns', stats, async () => {
      const rendered = renderHistory({ flowId: null });
      await act(async () => {
        await rendered.result.current.fetchExecutionHistory();
      });
      assert(rendered.result.current.executionHistory.length === 0, 'null flow id should keep history empty');
      assert(rendered.result.current.selectedExecutionId === null, 'null flow id should clear selection');
    });

    await runCase('history fetch error populates error state', stats, async () => {
      const rendered = renderHistory({ enabled: false });
      apiMocks.state.failHistoryOnce = true;
      await act(async () => {
        await rendered.result.current.fetchExecutionHistory();
      });
      await waitUntil(() => rendered.result.current.executionHistoryError === 'history failed', 'history error');
    });

    await runCase('selection loads detail, conversation and variables', stats, async () => {
      const rendered = renderHistory();
      await waitUntil(() => rendered.result.current.executionHistory.length >= 3, 'selection history');
      await act(async () => {
        await rendered.result.current.handleExecutionSelect({ id: 'exec-running' });
      });
      await waitUntil(
        () => rendered.result.current.selectedExecutionId === 'exec-running',
        'selected execution id'
      );
      await waitUntil(() => renderHistory.loadedVariables.length > 0, 'execution variables callback');
    });

    await runCase('selection handles conversation and detail failures', stats, async () => {
      const rendered = renderHistory();
      await waitUntil(() => rendered.result.current.executionHistory.length >= 3, 'failure selection history');
      apiMocks.state.failConversationOnce = true;
      await act(async () => {
        await rendered.result.current.handleExecutionSelect({ id: 'exec-completed' });
      });
      apiMocks.state.failDetailOnce = true;
      await act(async () => {
        await rendered.result.current.handleExecutionSelect({ id: 'exec-failed' });
      });
      assert(rendered.result.current.selectedExecutionId === 'exec-failed', 'failed selection should still be stored');
    });

    await runCase('stop execution success refreshes selected execution', stats, async () => {
      const rendered = renderHistory();
      await waitUntil(() => rendered.result.current.executionHistory.length >= 3, 'stop history');
      await act(async () => {
        await rendered.result.current.handleExecutionSelect({ id: 'exec-running' });
      });
      await act(async () => {
        await rendered.result.current.handleStopExecution('exec-running');
      });
      assert(rendered.result.current.stoppingExecutionId === null, 'successful stop should clear loading id');
    });

    await runCase('stop execution failure clears loading id', stats, async () => {
      const rendered = renderHistory();
      await waitUntil(() => rendered.result.current.executionHistory.length >= 3, 'stop failure history');
      apiMocks.state.failStopOnce = true;
      await act(async () => {
        await rendered.result.current.handleStopExecution('exec-running');
      });
      assert(rendered.result.current.stoppingExecutionId === null, 'failed stop should clear loading id');
    });

    await runCase('active flow execution upserts a row and flow id changes reset state', stats, async () => {
      const rendered = renderHistory({ enabled: false });
      rendered.rerender({
        flowId: 'flow-1',
        nodes,
        enabled: false,
        flowExecution: {
          executionId: 'exec-live',
          flowStatus: 'running',
          updatedAt: '2026-06-18T11:00:00.000Z',
          events: [{ timestamp: '2026-06-18T10:59:00.000Z' }],
        },
        onExecutionVariablesLoaded: (variables) => renderHistory.loadedVariables.push(variables),
      });
      await waitUntil(
        () => rendered.result.current.executionHistory.some((execution) => execution.id === 'exec-live'),
        'live execution upsert'
      );
      rendered.rerender({
        flowId: 'flow-2',
        nodes,
        enabled: false,
        flowExecution: null,
        onExecutionVariablesLoaded: (variables) => renderHistory.loadedVariables.push(variables),
      });
      await waitUntil(() => rendered.result.current.executionHistory.length === 0, 'flow id reset');
    });

    stats.loadedVariables = renderHistory.loadedVariables.length;
  } finally {
    apiMocks.restore();
    window.setInterval = originalSetInterval;
    window.clearInterval = originalClearInterval;
    cleanup();
  }

  if (stats.failures.length) {
    throw new Error(stats.failures.join('\n'));
  }

  return stats;
}
