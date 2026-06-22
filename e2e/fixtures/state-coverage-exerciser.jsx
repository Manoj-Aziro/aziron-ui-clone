/* global Blob, File, FormData, Headers, ReadableStream, Response, TextEncoder, document, indexedDB, localStorage, window */

import React, { useEffect, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { combineReducers, configureStore } from '@reduxjs/toolkit';

import { setApiClientStore } from '/src/lib/apiClient.js';
import authReducer from '/src/redux/slices/authSlice.js';
import agentChatReducer, * as agentChatSlice from '/src/redux/slices/agentChatSlice.js';
import chatReducer, * as chatSlice from '/src/redux/slices/chatSlice.js';
import flowChatReducer, * as flowChatSlice from '/src/redux/slices/flowChatSlice.js';
import { fileRegistry } from '/src/redux/slices/chat/fileRegistry.js';
import { executeSendAgentMessage } from '/src/redux/slices/chat/sendAgentMessageExecutor.js';
import * as agentMessageThunk from '/src/redux/thunks/agentMessageThunk.js';
import * as fileThunk from '/src/redux/thunks/fileThunk.js';
import * as flowChatThunk from '/src/redux/thunks/flowChatThunk.js';
import { parseSseResponseBuffer, useSSE } from '/src/hooks/useSSE.js';

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const AGENT_ID = 'state-agent';
const FLOW_ID = 'state-flow';
const LEGACY_FLOW_ID = 'legacy-flow';

const authState = {
  isAuthenticated: true,
  token: 'e2e-state-coverage-token',
  refreshToken: 'e2e-state-coverage-refresh',
  expiresAt: futureExpiry,
  status: 'idle',
  loading: false,
  error: null,
  user: {
    id: 'coverage-user',
    email: 'coverage@example.com',
    role: 'admin',
    groups: ['admin', 'aziron_engineering', 'ar_admin', 'az_pulse_admin'],
    super_user: true,
  },
};

const samplePanel = {
  kind: 'chart',
  title: 'Coverage Chart',
  data: [{ label: 'covered', value: 1 }],
};

const sampleNodeOutput = {
  metrics: { accuracy: 0.91 },
  artifact_path: '/tmp/state-coverage.json',
  panels: [samplePanel],
};

const sampleExecutionEvent = {
  type: 'event',
  execution_id: 'exec-flow',
  event_id: 'event-node-started',
  event: {
    type: 'node_started',
    node_id: 'node-1',
    node_name: 'Coverage Node',
    node_type: 'input',
    prev_node_id: 'node-0',
    priority: 'high',
    node_input: {
      node_config: {
        body: {
          prompt: 'Approve coverage?',
          attachments: [
            {
              contentType: 'application/vnd.microsoft.card.adaptive',
              content: { type: 'AdaptiveCard', body: [{ type: 'TextBlock', text: 'Approve' }] },
            },
          ],
        },
      },
    },
  },
  status: { flow_status: 'running', current_node: 'node-1', progress: { done: 1, total: 3 } },
  message: { content: 'Node started', show_in_conversation: true },
  timestamp: '2026-06-18T00:00:00.000Z',
};

const sampleInputMessage = {
  id: 'exec-message-input',
  event_type: 'input_required',
  execution_id: 'exec-flow',
  node_id: 'node-approval',
  node_name: 'Approval Node',
  message: 'Please approve the flow',
  content: 'Please approve the flow',
  metadata: {
    node_type: 'input',
    input_type: 'text',
    options: ['approve', 'reject'],
    content: 'Please approve the flow',
  },
  created_at: '2026-06-18T00:00:02.000Z',
};

const sampleCompletedMessage = {
  id: 'exec-message-completed',
  event_type: 'node_completed',
  execution_id: 'exec-flow',
  node_id: 'node-1',
  node_name: 'Coverage Node',
  message: 'Node completed',
  content: 'Node completed',
  node_output: sampleNodeOutput,
  metadata: {
    node_output: sampleNodeOutput,
    node_type: 'ml_notebook',
  },
  created_at: '2026-06-18T00:00:03.000Z',
};

const sampleProgressMessage = {
  id: 'exec-message-progress',
  event_type: 'node_progress',
  execution_id: 'exec-flow',
  node_id: 'node-1',
  node_name: 'Coverage Node',
  message: 'Node running',
  content: 'Node running',
  panel: samplePanel,
  created_at: '2026-06-18T00:00:03.500Z',
};

const createStore = () => {
  const store = configureStore({
    reducer: combineReducers({
      auth: authReducer,
      agentChat: agentChatReducer,
      chat: chatReducer,
      flowChat: flowChatReducer,
    }),
    preloadedState: {
      auth: authState,
      chat: { agentChats: {} },
      agentChat: { chats: {} },
      flowChat: { chats: {} },
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: false,
        immutableCheck: false,
      }),
  });

  setApiClientStore(store);
  return store;
};

const makeFile = (name = 'state-coverage.txt', type = 'text/plain', content = 'state coverage') =>
  new File([content], name, { type });

const dispatchPlain = (store, actionCreator, payload, stats) => {
  if (typeof actionCreator !== 'function') return null;
  try {
    const action = actionCreator(payload);
    store.dispatch(action);
    stats.plainActions += 1;
    return action;
  } catch (error) {
    stats.unexpectedErrors.push(`plain action: ${error?.message || String(error)}`);
    return null;
  }
};

const timeout = (label, timeoutMs = 8000) =>
  new Promise((resolve) => {
    window.setTimeout(() => resolve({ type: `${label}/timeout`, timeout: true }), timeoutMs);
  });

const dispatchThunk = async (store, thunkAction, stats, label) => {
  try {
    const result = await Promise.race([store.dispatch(thunkAction), timeout(label)]);
    stats.thunksSettled += 1;
    if (result?.type?.endsWith('/fulfilled')) stats.thunksFulfilled += 1;
    if (result?.type?.endsWith('/rejected')) stats.thunksRejected += 1;
    if (result?.timeout) stats.unexpectedErrors.push(`${label}: timed out`);
    return result;
  } catch (error) {
    stats.unexpectedErrors.push(`${label}: ${error?.message || String(error)}`);
    return null;
  }
};

const callExecutor = async (args, store, stats, label) => {
  try {
    const result = await Promise.race([
      executeSendAgentMessage(
        args,
        { getState: store.getState, signal: new AbortController().signal },
        {
          notifyFlowNotification: (payload) =>
            store.dispatch(flowChatSlice.addFlowNotification(payload)),
          notifyAgentStreamEvent: (payload) =>
            store.dispatch(agentChatSlice.addAgentStreamEvent(payload)),
        }
      ),
      timeout(`executor:${label}`),
    ]);

    stats.executorResults += 1;
    if (result?.timeout) stats.unexpectedErrors.push(`executor ${label}: timed out`);
    return result;
  } catch (error) {
    stats.unexpectedErrors.push(`executor ${label}: ${error?.message || String(error)}`);
    return null;
  }
};

const registerUploadedFile = ({ moduleName, store, rootKey, collectionKey, agentId, stats }) => {
  const file = makeFile(`${moduleName}-registered.txt`);
  const fileRefId = fileRegistry.register(file, `${moduleName}-file`);
  const entry = {
    id: `${moduleName}-file`,
    name: file.name,
    size: file.size,
    type: file.type,
    status: 'uploaded',
    progress: 100,
    fileMetadataId: 'file-meta-state',
    error: null,
    fileRefId,
    preview: 'registered preview',
  };

  if (rootKey === 'chat') {
    dispatchPlain(store, chatSlice.setUploadingFiles, { agentId, files: [entry] }, stats);
    return entry;
  }

  const slice = rootKey === 'flowChat' ? flowChatSlice : agentChatSlice;
  dispatchPlain(store, slice.setUploadingFiles, { agentId, files: [entry] }, stats);
  const stateRoot = store.getState()[rootKey]?.[collectionKey]?.[agentId];
  if (!stateRoot?.uploadedFiles?.some((fileEntry) => fileEntry.fileRefId === fileRefId)) {
    stats.unexpectedErrors.push(`${moduleName}: uploaded file was not registered in state`);
  }
  return entry;
};

const exerciseLegacyChatActions = (store, stats) => {
  const fileEntry = registerUploadedFile({
    moduleName: 'legacy-chat',
    store,
    rootKey: 'chat',
    collectionKey: 'agentChats',
    agentId: AGENT_ID,
    stats,
  });

  dispatchPlain(store, chatSlice.addUserMessage, { agentId: AGENT_ID, message: 'hello' }, stats);
  dispatchPlain(
    store,
    chatSlice.addAgentMessage,
    {
      agentId: AGENT_ID,
      response: {
        id: 'legacy-agent-message',
        content: 'agent response',
        model: 'coverage-model',
        conversationId: 'legacy-conversation',
        metadata: { usage: { total_tokens: 3 } },
      },
    },
    stats
  );
  dispatchPlain(store, chatSlice.setCurrentQuery, { agentId: AGENT_ID, query: 'coverage' }, stats);
  dispatchPlain(
    store,
    chatSlice.updateFilesUploadProgress,
    { agentId: AGENT_ID, fileIds: [fileEntry.id], progress: 55 },
    stats
  );
  dispatchPlain(
    store,
    chatSlice.updateFileUploadProgress,
    {
      agentId: AGENT_ID,
      fileAttachments: [{ name: fileEntry.name, uploadProgress: 75 }],
    },
    stats
  );
  dispatchPlain(
    store,
    chatSlice.addAgentStreamEvent,
    {
      agentId: AGENT_ID,
      event: {
        event_type: 'thinking',
        content:
          '```json\n{"tool_calls":[{"name":"lookup"}],"reasoning":"Reasoning only"}\n```',
        visual_status: 'thinking',
      },
    },
    stats
  );
  dispatchPlain(
    store,
    chatSlice.addAgentStreamEvent,
    {
      agentId: AGENT_ID,
      event: {
        event_type: 'tool_execution_complete',
        content: '{"result":{"metadata":{"tool_name":"coverage_tool"}}}',
      },
    },
    stats
  );
  dispatchPlain(
    store,
    chatSlice.updateAgentStreamingMessage,
    { agentId: AGENT_ID, id: 'streaming-legacy', content: 'partial', model: 'streaming' },
    stats
  );
  dispatchPlain(
    store,
    chatSlice.updateAgentStreamingMessage,
    { agentId: AGENT_ID, id: 'streaming-legacy', content: 'complete', model: 'streaming' },
    stats
  );
  dispatchPlain(store, chatSlice.recordFlowExecutionEvent, { agentId: LEGACY_FLOW_ID, event: sampleExecutionEvent }, stats);
  dispatchPlain(
    store,
    chatSlice.recordFlowExecutionEvent,
    {
      agentId: LEGACY_FLOW_ID,
      event: {
        ...sampleExecutionEvent,
        event_id: 'event-node-completed',
        event: {
          type: 'node_completed',
          node_id: 'node-1',
          node_name: 'Coverage Node',
          node_type: 'ml_notebook',
          node_output: sampleNodeOutput,
        },
        status: { flow_status: 'completed' },
      },
    },
    stats
  );
  dispatchPlain(store, chatSlice.addExecutionConversationMessage, { agentId: LEGACY_FLOW_ID, message: sampleProgressMessage }, stats);
  dispatchPlain(store, chatSlice.addExecutionConversationMessage, { agentId: LEGACY_FLOW_ID, message: sampleCompletedMessage }, stats);
  dispatchPlain(store, chatSlice.addExecutionConversationMessage, { agentId: LEGACY_FLOW_ID, message: sampleInputMessage }, stats);
  dispatchPlain(store, chatSlice.addExecutionConversationMessage, { agentId: LEGACY_FLOW_ID, message: sampleInputMessage }, stats);
  dispatchPlain(
    store,
    chatSlice.setFlowApprovalActionPending,
    {
      agentId: LEGACY_FLOW_ID,
      executionId: 'exec-flow',
      nodeId: 'node-approval',
      actionType: 'approve_flow',
      source: 'notification',
      notificationId: 'notification-1',
    },
    stats
  );
  dispatchPlain(
    store,
    chatSlice.clearFlowApprovalActionPending,
    { agentId: LEGACY_FLOW_ID, executionId: 'different-exec', nodeId: 'node-approval' },
    stats
  );
  dispatchPlain(
    store,
    chatSlice.syncFlowApprovalFromNotification,
    {
      agentId: LEGACY_FLOW_ID,
      executionId: 'exec-flow',
      nodeId: 'node-approval',
      actionType: 'approve_flow',
      notificationId: 'notification-1',
    },
    stats
  );
  dispatchPlain(
    store,
    chatSlice.clearFlowApprovalActionPending,
    { agentId: LEGACY_FLOW_ID, executionId: 'exec-flow', nodeId: 'node-approval' },
    stats
  );
  dispatchPlain(
    store,
    chatSlice.addFlowNotification,
    {
      agentId: LEGACY_FLOW_ID,
      notification: {
        id: 'legacy-notification',
        type: 'notification',
        event: { type: 'notification', node_id: 'node-2', node_name: 'Node 2' },
        message: { content: 'Legacy flow notification', show_in_conversation: true },
        execution_id: 'exec-flow',
      },
    },
    stats
  );
  dispatchPlain(
    store,
    chatSlice.appendNodePanel,
    {
      agentId: LEGACY_FLOW_ID,
      nodeId: 'node-panel',
      nodeName: 'Panel Node',
      nodeType: 'ml_notebook',
      panel: samplePanel,
      executionId: 'exec-flow',
    },
    stats
  );
  dispatchPlain(
    store,
    chatSlice.addFlowNodeResult,
    {
      agentId: LEGACY_FLOW_ID,
      nodeId: 'node-panel',
      nodeName: 'Panel Node',
      nodeType: 'ml_notebook',
      nodeOutput: sampleNodeOutput,
      executionId: 'exec-flow',
    },
    stats
  );
  dispatchPlain(
    store,
    chatSlice.completeExecutionConversationStream,
    { agentId: LEGACY_FLOW_ID, executionId: 'exec-flow', status: 'completed' },
    stats
  );
  dispatchPlain(
    store,
    chatSlice.setFlowExecutionSnapshot,
    {
      agentId: LEGACY_FLOW_ID,
      executionId: 'exec-flow-snapshot',
      flowStatus: 'running',
      currentNode: 'node-snapshot',
      progress: { completed: 1, total: 2 },
      nodeStatuses: { 'node-snapshot': 'Executing' },
      nodeDetails: { 'node-snapshot': { nodeName: 'Snapshot Node' } },
      events: [{ id: 'snapshot-event', eventType: 'node_started' }],
    },
    stats
  );
  dispatchPlain(store, chatSlice.setVoiceSummary, { agentId: AGENT_ID, summary: 'summary' }, stats);
  dispatchPlain(store, chatSlice.stopMessage, { agentId: AGENT_ID }, stats);
  dispatchPlain(store, chatSlice.setAgentConversationId, { agentId: AGENT_ID, conversationId: 'legacy-conversation-2' }, stats);
  dispatchPlain(store, chatSlice.removeUploadedFile, { agentId: AGENT_ID, fileId: fileEntry.id }, stats);
  dispatchPlain(store, chatSlice.clearUploadedFiles, { agentId: AGENT_ID }, stats);

  stats.helperCalls += chatSlice.findMatchingFlowApprovalAgentId(
    store.getState().chat.agentChats,
    'exec-flow',
    'node-approval'
  )
    ? 1
    : 0;
  chatSlice.buildFlowExecuteStreamUrl(LEGACY_FLOW_ID, '2');
  chatSlice.buildGenerateFlowDynamicUrl();
  stats.helperCalls += 2;
};

const exerciseFlowChatActions = (store, stats) => {
  const fileEntry = registerUploadedFile({
    moduleName: 'flow-chat',
    store,
    rootKey: 'flowChat',
    collectionKey: 'chats',
    agentId: FLOW_ID,
    stats,
  });

  dispatchPlain(store, flowChatSlice.addUserMessage, { agentId: FLOW_ID, message: 'flow hello' }, stats);
  dispatchPlain(
    store,
    flowChatSlice.addAgentMessage,
    {
      agentId: FLOW_ID,
      response: {
        id: 'flow-agent-message',
        content: 'flow response',
        model: 'flow',
        conversationId: 'flow-conversation',
      },
    },
    stats
  );
  dispatchPlain(store, flowChatSlice.setCurrentQuery, { agentId: FLOW_ID, query: 'flow query' }, stats);
  dispatchPlain(
    store,
    flowChatSlice.updateFilesUploadProgress,
    { agentId: FLOW_ID, fileIds: [fileEntry.id], progress: 60 },
    stats
  );
  dispatchPlain(
    store,
    flowChatSlice.addAgentStreamEvent,
    {
      agentId: FLOW_ID,
      event: {
        event_type: 'tool_execution_start',
        content: '{"tool_name":"flow_tool"}',
        visual_status: 'running',
      },
    },
    stats
  );
  dispatchPlain(
    store,
    flowChatSlice.updateAgentStreamingMessage,
    { agentId: FLOW_ID, id: 'flow-streaming', content: 'flow partial', model: 'streaming' },
    stats
  );
  dispatchPlain(
    store,
    flowChatSlice.updateAgentStreamingMessage,
    { agentId: FLOW_ID, id: 'flow-streaming', content: 'flow complete', model: 'streaming' },
    stats
  );
  dispatchPlain(store, flowChatSlice.recordFlowExecutionEvent, { agentId: FLOW_ID, event: sampleExecutionEvent }, stats);
  dispatchPlain(
    store,
    flowChatSlice.recordFlowExecutionEvent,
    {
      agentId: FLOW_ID,
      event: {
        ...sampleExecutionEvent,
        event_id: 'flow-event-completed',
        event: { type: 'flow_completed' },
        status: { flow_status: 'completed' },
      },
    },
    stats
  );
  dispatchPlain(
    store,
    flowChatSlice.upsertFlowProgressEvent,
    {
      agentId: FLOW_ID,
      executionId: 'exec-flow',
      flowStatus: 'running',
      progress: { completed: 2, total: 3 },
      displayEvent: {
        id: 'progress-step',
        title: 'Running',
        status: 'running',
        timestamp: '2026-06-18T00:00:04.000Z',
      },
    },
    stats
  );
  dispatchPlain(store, flowChatSlice.addExecutionConversationMessage, { agentId: FLOW_ID, message: sampleProgressMessage }, stats);
  dispatchPlain(store, flowChatSlice.addExecutionConversationMessage, { agentId: FLOW_ID, message: sampleCompletedMessage }, stats);
  dispatchPlain(store, flowChatSlice.addExecutionConversationMessage, { agentId: FLOW_ID, message: sampleInputMessage }, stats);
  dispatchPlain(
    store,
    flowChatSlice.setFlowApprovalActionPending,
    {
      agentId: FLOW_ID,
      executionId: 'exec-flow',
      nodeId: 'node-approval',
      actionType: 'reject_flow',
      source: 'inline',
    },
    stats
  );
  dispatchPlain(
    store,
    flowChatSlice.syncFlowApprovalFromNotification,
    {
      agentId: FLOW_ID,
      executionId: 'exec-flow',
      nodeId: 'node-approval',
      actionType: 'reject_flow',
      notificationId: 'flow-notification-1',
    },
    stats
  );
  dispatchPlain(
    store,
    flowChatSlice.addFlowNotification,
    {
      agentId: FLOW_ID,
      notification: {
        id: 'flow-notification-message',
        type: 'notification',
        event: { type: 'notification', node_id: 'node-flow', node_name: 'Flow Node' },
        message: { content: 'Flow notification', show_in_conversation: true },
        execution_id: 'exec-flow',
      },
    },
    stats
  );
  dispatchPlain(
    store,
    flowChatSlice.appendNodePanel,
    {
      agentId: FLOW_ID,
      nodeId: 'node-flow-panel',
      nodeName: 'Flow Panel',
      nodeType: 'ml_notebook',
      panel: samplePanel,
      executionId: 'exec-flow',
    },
    stats
  );
  dispatchPlain(
    store,
    flowChatSlice.addFlowNodeResult,
    {
      agentId: FLOW_ID,
      nodeId: 'node-flow-panel',
      nodeName: 'Flow Panel',
      nodeType: 'ml_notebook',
      nodeOutput: sampleNodeOutput,
      executionId: 'exec-flow',
    },
    stats
  );
  dispatchPlain(
    store,
    flowChatSlice.setFlowExecutionSnapshot,
    {
      agentId: FLOW_ID,
      executionId: 'exec-flow-snapshot',
      flowStatus: 'running',
      currentNode: 'node-snapshot',
      progress: { completed: 1, total: 2 },
      nodeStatuses: { 'node-snapshot': 'Executing' },
      nodeDetails: { 'node-snapshot': { nodeName: 'Snapshot Node' } },
      events: [{ id: 'snapshot-event', eventType: 'node_started' }],
      awaitingApproval: {
        executionId: 'exec-flow-snapshot',
        nodeId: 'node-snapshot',
        nodeName: 'Snapshot Node',
        nodeType: 'input',
        inputRequest: { prompt: 'Snapshot approval?', input_type: 'text', options: ['yes'] },
      },
    },
    stats
  );
  dispatchPlain(
    store,
    flowChatSlice.completeExecutionConversationStream,
    { agentId: FLOW_ID, executionId: 'exec-flow-snapshot', status: 'cancelled' },
    stats
  );
  dispatchPlain(store, flowChatSlice.setVoiceSummary, { agentId: FLOW_ID, summary: 'flow summary' }, stats);
  dispatchPlain(store, flowChatSlice.stopMessage, { agentId: FLOW_ID }, stats);
  dispatchPlain(store, flowChatSlice.setAgentConversationId, { agentId: FLOW_ID, conversationId: 'flow-conversation-2' }, stats);
  dispatchPlain(store, flowChatSlice.removeUploadedFile, { agentId: FLOW_ID, fileId: fileEntry.id }, stats);
  dispatchPlain(store, flowChatSlice.clearUploadedFiles, { agentId: FLOW_ID }, stats);

  const draft = { chats: {} };
  flowChatSlice.ensureFlowChatState(draft, 'helper-flow');
  stats.helperCalls += flowChatSlice.findMatchingFlowApprovalAgentId(
    store.getState().flowChat.chats,
    'exec-flow',
    'node-approval'
  )
    ? 1
    : 0;
  stats.helperCalls += draft.chats['helper-flow'] ? 1 : 0;
};

const exerciseAgentChatActions = (store, stats) => {
  const fileEntry = registerUploadedFile({
    moduleName: 'agent-chat',
    store,
    rootKey: 'agentChat',
    collectionKey: 'chats',
    agentId: AGENT_ID,
    stats,
  });

  dispatchPlain(store, agentChatSlice.addUserMessage, { agentId: AGENT_ID, message: 'modern hello' }, stats);
  dispatchPlain(
    store,
    agentChatSlice.addAgentMessage,
    {
      agentId: AGENT_ID,
      response: {
        id: 'modern-agent-message',
        content: 'modern response',
        model: 'modern-model',
        conversationId: 'modern-conversation',
      },
    },
    stats
  );
  dispatchPlain(store, agentChatSlice.setCurrentQuery, { agentId: AGENT_ID, query: 'modern query' }, stats);
  dispatchPlain(
    store,
    agentChatSlice.updateFilesUploadProgress,
    { agentId: AGENT_ID, fileIds: [fileEntry.id], progress: 70 },
    stats
  );
  dispatchPlain(
    store,
    agentChatSlice.addAgentStreamEvent,
    {
      agentId: AGENT_ID,
      event: {
        event_type: 'vector_search_complete',
        content: 'Vector search complete',
        event_context: { collection: 'collection-1' },
      },
    },
    stats
  );
  dispatchPlain(
    store,
    agentChatSlice.updateAgentStreamingMessage,
    { agentId: AGENT_ID, id: 'modern-streaming', content: 'modern partial', model: 'streaming' },
    stats
  );
  dispatchPlain(
    store,
    agentChatSlice.updateAgentStreamingMessage,
    { agentId: AGENT_ID, id: 'modern-streaming', content: 'modern complete', model: 'streaming' },
    stats
  );
  dispatchPlain(store, agentChatSlice.setActiveContextSource, { agentId: AGENT_ID, sourceId: 'ctx-1' }, stats);
  dispatchPlain(
    store,
    agentChatSlice.toggleContextFile,
    { agentId: AGENT_ID, file: { id: 'ctx-file-1', name: 'Context File' } },
    stats
  );
  dispatchPlain(store, agentChatSlice.removeContextFile, { agentId: AGENT_ID, fileId: 'missing-file' }, stats);
  dispatchPlain(store, agentChatSlice.clearSelectedContextFiles, { agentId: AGENT_ID }, stats);
  dispatchPlain(store, agentChatSlice.setVoiceSummary, { agentId: AGENT_ID, summary: 'modern summary' }, stats);
  dispatchPlain(store, agentChatSlice.stopMessage, { agentId: AGENT_ID }, stats);
  dispatchPlain(store, agentChatSlice.removeUploadedFile, { agentId: AGENT_ID, fileId: fileEntry.id }, stats);
  dispatchPlain(store, agentChatSlice.clearUploadedFiles, { agentId: AGENT_ID }, stats);

  const draft = { chats: {} };
  agentChatSlice.ensureAgentChatState(draft, 'helper-agent');
  stats.helperCalls += draft.chats['helper-agent'] ? 1 : 0;
};

const exerciseManualAsyncThunkReducers = (store, stats) => {
  const file = makeFile('manual-upload.txt');

  store.dispatch(
    chatSlice.sendAgentMessage.pending('manual-chat-request', {
      agentId: 'manual-chat',
      message: 'manual message',
      agent: { id: 'manual-chat' },
      fileMetadataIds: ['file-meta-state'],
    })
  );
  stats.plainActions += 1;
  store.dispatch(
    chatSlice.sendAgentMessage.rejected(
      new Error('aborted'),
      'manual-chat-request',
      {
        agentId: 'manual-chat',
        message: 'manual message',
        agent: { id: 'manual-chat' },
      },
      undefined,
      { aborted: true }
    )
  );
  stats.plainActions += 1;
  store.dispatch(
    chatSlice.uploadAgentFiles.pending('manual-upload-request', {
      agentId: 'manual-chat',
      files: [file],
    })
  );
  stats.plainActions += 1;
  store.dispatch(
    chatSlice.uploadAgentFiles.rejected(
      new Error('upload failed'),
      'manual-upload-request',
      { agentId: 'manual-chat', files: [file] },
      { agentId: 'manual-chat', error: 'upload failed' }
    )
  );
  stats.plainActions += 1;
  store.dispatch(
    chatSlice.checkFilesStatus.fulfilled(
      {
        agentId: 'manual-chat',
        statusResults: [{ file_metadata_id: 'file-meta-state', status: 'processing' }],
      },
      'manual-status-request',
      { agentId: 'manual-chat', fileMetadataIds: ['file-meta-state'] }
    )
  );
  stats.plainActions += 1;

  store.dispatch(
    flowChatThunk.sendFlowMessage.pending('manual-flow-request', {
      agentId: 'manual-flow',
      message: 'manual flow',
      agent: { id: 'manual-flow' },
    })
  );
  stats.plainActions += 1;
  store.dispatch(
    flowChatThunk.sendFlowMessage.rejected(
      new Error('manual flow failed'),
      'manual-flow-request',
      {
        agentId: 'manual-flow',
        message: 'manual flow',
        agent: { id: 'manual-flow', flowChatMode: 'create' },
      },
      { agentId: 'manual-flow', error: 'manual flow failed', isFlowGenerationError: true }
    )
  );
  stats.plainActions += 1;

  store.dispatch(
    fileThunk.uploadAgentFiles.pending('manual-file-request', {
      agentId: FLOW_ID,
      files: [file],
      agent: { isFlow: true },
    })
  );
  stats.plainActions += 1;
  store.dispatch(
    fileThunk.checkFilesStatus.rejected(
      new Error('status failed'),
      'manual-file-status',
      { agentId: FLOW_ID, fileMetadataIds: ['file-meta-state'], agent: { isFlow: true } },
      { agentId: FLOW_ID, error: 'status failed' }
    )
  );
  stats.plainActions += 1;
};

const exerciseThunks = async (store, stats) => {
  const textFile = makeFile('state-coverage.txt', 'text/plain', 'hello from state coverage');
  const pdfFile = makeFile('state-coverage.pdf', 'application/pdf', '%PDF-1.4');

  await dispatchThunk(
    store,
    chatSlice.uploadAgentFiles({ agentId: AGENT_ID, files: [textFile] }),
    stats,
    'chatSlice.uploadAgentFiles'
  );
  await dispatchThunk(
    store,
    chatSlice.checkFilesStatus({ agentId: AGENT_ID, fileMetadataIds: ['file-meta-state'] }),
    stats,
    'chatSlice.checkFilesStatus'
  );
  await dispatchThunk(
    store,
    chatSlice.convertFilesToBase64({ agentId: AGENT_ID, fileMetadataIds: ['file-meta-state'] }),
    stats,
    'chatSlice.convertFilesToBase64'
  );
  await dispatchThunk(
    store,
    chatSlice.sendAgentMessage({
      agentId: AGENT_ID,
      message: 'hello /SECRET',
      agent: { id: AGENT_ID, isFlow: false },
      fileMetadataIds: ['file-meta-state'],
      vaultKeys: [{ key: 'SECRET', value: 'secret-value' }],
      voiceMode: true,
    }),
    stats,
    'chatSlice.sendAgentMessage.agent'
  );
  await dispatchThunk(
    store,
    chatSlice.sendAgentMessage({
      agentId: LEGACY_FLOW_ID,
      message: 'approval-flow',
      agent: { id: LEGACY_FLOW_ID, isFlow: true, flowChatMode: 'execute', flowVersion: '2' },
    }),
    stats,
    'chatSlice.sendAgentMessage.flow'
  );
  await dispatchThunk(
    store,
    chatSlice.sendAgentMessage({
      agentId: 'legacy-create-flow',
      message: 'create a coverage flow',
      agent: { id: 'legacy-create-flow', isFlow: true, flowChatMode: 'create' },
    }),
    stats,
    'chatSlice.sendAgentMessage.createFlow'
  );
  await dispatchThunk(
    store,
    chatSlice.resumeFlowExecution({
      agentId: LEGACY_FLOW_ID,
      executionId: 'exec-flow',
      nodeId: 'node-approval',
      inputValue: 'approve',
    }),
    stats,
    'chatSlice.resumeFlowExecution'
  );
  await dispatchThunk(
    store,
    chatSlice.watchExecutionConversationStream({
      agentId: LEGACY_FLOW_ID,
      executionId: 'exec-watch',
    }),
    stats,
    'chatSlice.watchExecutionConversationStream'
  );

  await dispatchThunk(
    store,
    fileThunk.uploadAgentFiles({ agentId: AGENT_ID, files: [textFile] }),
    stats,
    'fileThunk.uploadAgentFiles.agent'
  );
  await dispatchThunk(
    store,
    fileThunk.uploadAgentFiles({ agentId: FLOW_ID, files: [textFile] }),
    stats,
    'fileThunk.uploadAgentFiles.flow'
  );
  await dispatchThunk(
    store,
    fileThunk.checkFilesStatus({ agentId: FLOW_ID, fileMetadataIds: ['file-meta-state'] }),
    stats,
    'fileThunk.checkFilesStatus'
  );
  await dispatchThunk(
    store,
    fileThunk.convertFilesToBase64({ agentId: FLOW_ID, fileMetadataIds: ['file-meta-state'] }),
    stats,
    'fileThunk.convertFilesToBase64'
  );

  await dispatchThunk(
    store,
    agentMessageThunk.sendAgentMessage({
      agentId: AGENT_ID,
      message: 'modern agent /SECRET',
      agent: { id: AGENT_ID },
      fileMetadataIds: ['file-meta-state'],
      vaultKeys: [{ key: 'SECRET', value: 'secret-value' }],
      voiceMode: true,
      webSearchEnabled: true,
      databaseIds: ['database-1'],
    }),
    stats,
    'agentMessageThunk.sendAgentMessage'
  );
  await dispatchThunk(
    store,
    agentMessageThunk.sendAgentMessage({
      agentId: 'knowledge-agent',
      message: 'knowledge hub chat',
      agent: { id: 'knowledge-agent', isKnowledgeHub: true, collectionId: 'collection-1', fileId: 'file-1' },
    }),
    stats,
    'agentMessageThunk.sendKnowledgeHubMessage'
  );

  await dispatchThunk(
    store,
    flowChatThunk.sendFlowMessage({
      agentId: FLOW_ID,
      message: 'approval-flow',
      agent: { id: FLOW_ID, flowChatMode: 'execute', flowVersion: '3' },
      fileMetadataIds: ['file-meta-state'],
      selectedNode: { data: { label: 'Selected Node' } },
      flowVariables: [{ name: 'region', value: 'us' }],
      webSearchEnabled: true,
      databaseIds: ['database-1'],
    }),
    stats,
    'flowChatThunk.sendFlowMessage.approval'
  );
  await dispatchThunk(
    store,
    flowChatThunk.sendFlowMessage({
      agentId: 'complete-flow',
      message: 'complete-flow',
      agent: { id: 'complete-flow', flowChatMode: 'execute' },
    }),
    stats,
    'flowChatThunk.sendFlowMessage.complete'
  );
  await dispatchThunk(
    store,
    flowChatThunk.sendFlowMessage({
      agentId: 'final-flow',
      message: 'final-flow-response',
      agent: { id: 'final-flow', flowChatMode: 'execute' },
    }),
    stats,
    'flowChatThunk.sendFlowMessage.final'
  );
  await dispatchThunk(
    store,
    flowChatThunk.sendFlowMessage({
      agentId: 'create-flow',
      message: 'generate flow',
      agent: { id: 'create-flow', flowChatMode: 'create' },
    }),
    stats,
    'flowChatThunk.sendFlowMessage.create'
  );
  await dispatchThunk(
    store,
    flowChatThunk.sendFlowMessage({
      agentId: 'file-flow',
      message: 'upload document',
      agent: { id: 'file-flow', flowChatMode: 'execute' },
      files: [pdfFile],
    }),
    stats,
    'flowChatThunk.sendFlowMessage.file'
  );
  await dispatchThunk(
    store,
    flowChatSlice.resumeFlowExecution({
      agentId: FLOW_ID,
      executionId: 'exec-flow',
      nodeId: 'node-approval',
      inputValue: 'approve',
    }),
    stats,
    'flowChatSlice.resumeFlowExecution'
  );
  await dispatchThunk(
    store,
    flowChatSlice.watchExecutionConversationStream({
      agentId: FLOW_ID,
      executionId: 'exec-watch',
    }),
    stats,
    'flowChatSlice.watchExecutionConversationStream'
  );

  await callExecutor(
    {
      agentId: AGENT_ID,
      message: 'executor agent',
      agent: { id: AGENT_ID, isFlow: false },
      vaultKeys: [{ key: 'SECRET', value: 'secret-value' }],
    },
    store,
    stats,
    'agent'
  );
  await callExecutor(
    {
      agentId: 'executor-agent-file',
      message: 'executor file',
      agent: { id: 'executor-agent-file', isFlow: false },
      files: [textFile],
      onUploadProgress: () => {
        stats.executorProgressEvents += 1;
      },
    },
    store,
    stats,
    'agent-file'
  );
  await callExecutor(
    {
      agentId: FLOW_ID,
      message: 'executor flow complete-flow',
      agent: { id: FLOW_ID, isFlow: true },
    },
    store,
    stats,
    'flow'
  );
  await callExecutor(
    {
      agentId: 'executor-flow-file',
      message: 'executor flow file',
      agent: { id: 'executor-flow-file', isFlow: true },
      files: [pdfFile],
      onUploadProgress: () => {
        stats.executorProgressEvents += 1;
      },
    },
    store,
    stats,
    'flow-file'
  );
};

const makeSseFetch = () => async () => {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(
        encoder.encode(
          [
            'id: hook-1',
            'event: connected',
            'data: ready',
            '',
            'id: hook-2',
            'event: custom',
            'data: payload',
            '',
          ].join('\n')
        )
      );
      controller.close();
    },
  });

  return new Response(body, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
};

const exerciseSseHook = async (stats) => {
  const parsed = parseSseResponseBuffer(
    'id: one\nevent: custom\ndata: first\n\n: comment\n\ndata: second\n\n',
    window.location.origin
  );
  stats.sseEvents += parsed.events.length;

  const host = document.createElement('div');
  document.body.appendChild(host);

  await new Promise((resolve) => {
    const root = createRoot(host);
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.setTimeout(() => {
        root.unmount();
        host.remove();
        resolve();
      }, 0);
    };
    const timer = window.setTimeout(() => {
      stats.unexpectedErrors.push('useSSE hook timed out');
      finish();
    }, 2500);

    function Probe() {
      const fetchImpl = useMemo(() => makeSseFetch(), []);
      const sse = useSSE('/api/v1/state-coverage/sse', {
        transport: 'fetch',
        fetchImpl,
        headers: new Headers({ 'X-State-Coverage': 'true' }),
        withCredentials: true,
      });

      useEffect(() => {
        if (sse.data) {
          stats.sseEvents += 1;
        }
        if (sse.data?.type === 'custom') {
          sse.reconnect();
          sse.close();
          finish();
        }
      }, [sse]);

      return React.createElement(
        'div',
        { 'data-state-coverage-sse': sse.isConnected ? 'connected' : 'pending' },
        sse.data?.data || sse.error?.message || ''
      );
    }

    root.render(React.createElement(Probe));
  });
};

const installBrowserState = () => {
  localStorage.setItem('aziron_backend_url', window.location.origin);
  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: authState.token,
      refreshToken: authState.refreshToken,
      expiresAt: authState.expiresAt,
      user: authState.user,
    })
  );

  if (typeof indexedDB === 'undefined') {
    window.indexedDB = {
      open: () => {
        throw new Error('indexedDB unavailable in coverage mock');
      },
    };
  }
};

export async function exerciseReduxStateAndThunkCoverage() {
  installBrowserState();

  const store = createStore();
  const stats = {
    modulesLoaded: 10,
    plainActions: 0,
    helperCalls: 0,
    thunksSettled: 0,
    thunksFulfilled: 0,
    thunksRejected: 0,
    executorResults: 0,
    executorProgressEvents: 0,
    sseEvents: 0,
    coveredTargetFiles: [],
    finalMessageCounts: {},
    unexpectedErrors: [],
  };

  exerciseLegacyChatActions(store, stats);
  exerciseFlowChatActions(store, stats);
  exerciseAgentChatActions(store, stats);
  exerciseManualAsyncThunkReducers(store, stats);
  await exerciseThunks(store, stats);
  await exerciseSseHook(stats);

  const state = store.getState();
  stats.finalMessageCounts = {
    chat: Object.values(state.chat.agentChats).reduce(
      (count, chatState) => count + (chatState.messages?.length || 0),
      0
    ),
    flowChat: Object.values(state.flowChat.chats).reduce(
      (count, chatState) => count + (chatState.messages?.length || 0),
      0
    ),
    agentChat: Object.values(state.agentChat.chats).reduce(
      (count, chatState) => count + (chatState.messages?.length || 0),
      0
    ),
  };

  const targetFragments = [
    '/src/redux/slices/chatSlice.js',
    '/src/redux/slices/flowChatSlice.js',
    '/src/redux/thunks/flowChatThunk.js',
    '/src/redux/thunks/agentMessageThunk.js',
    '/src/redux/thunks/fileThunk.js',
    '/src/redux/slices/chat/sendAgentMessageExecutor.js',
    '/src/hooks/useSSE.js',
  ];
  const coverageKeys = Object.keys(window.__coverage__ || {});
  stats.coveredTargetFiles = targetFragments.filter((fragment) =>
    coverageKeys.some((key) => key.endsWith(fragment) || key.includes(fragment))
  );

  return stats;
}
