import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { authFetch, getValidAccessToken } from '@/lib/apiClient';
import { joinBackendUrl } from '@/lib/backendUrl';
import { buildVoiceModeRequestMessage } from '@/lib/live-voice-config';
import { sanitizeFileName } from '@/utils';
import { mergeStreamText } from '@/utils/mergeStreamText';
import { convertVaultMentions } from '@/utils/vault-mentions';
import {
  buildFlowCompletionResponse,
  extractFlowEventState,
  FLOW_COMPLETION_MESSAGES,
} from '@/utils/flow-completion';
import { resolveFlowEventType } from '@/utils/flow-util';

import { fileRegistry } from './chat/fileRegistry';

const generateId = () =>
  typeof globalThis !== 'undefined' &&
  globalThis.crypto &&
  typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;

const PREVIEW_VIEW_TYPE = 'preview';
const DEFAULT_DOCUMENT_TYPE = 'application/pdf';
const DEFAULT_DOCUMENT_NAME = 'document.pdf';
const FLOW_GENERATION_ENDPOINT = '/api/v1/flows/generate-flow-dynamic';
const FLOW_GENERATION_PAYLOAD_TEMPLATE = {
  createOnly: true,
  execution_input: {
    agent_id: '6aad74db-11fa-4413-ad48-8d5eb89058ac',
  },
  variables: {
    agent_id: '6aad74db-11fa-4413-ad48-8d5eb89058ac',
  },
};

const FLOW_GENERATION_ERROR_MESSAGES = {
  PROMPT_INJECTION_DETECTED: 'Your prompt was flagged as unsafe. Please rephrase it and try again.',
  FLOW_CREATION_ESCALATED:
    'Flow creation could not be completed after multiple internal attempts. Please retry.',
  FLOW_GENERATION_FAILED:
    'The workflow draft could not be generated successfully. Please retry or adjust the prompt.',
};

const getFlowGenerationErrorDetails = (event) => {
  const errorCode = event?.event?.error?.code || event?.message?.metadata?.error_code || null;
  const eventType = event?.event?.type || event?.event_type || event?.type || '';
  const failedStatus = event?.status?.flow_status === 'failed';

  if (eventType !== 'error' && !failedStatus && !errorCode) {
    return null;
  }

  return {
    code: errorCode,
    retryable: event?.event?.error?.retryable === true,
    message:
      FLOW_GENERATION_ERROR_MESSAGES[errorCode] ||
      event?.message?.content ||
      event?.event?.error?.message ||
      'Flow generation failed. Please try again.',
  };
};

const extractCreatedFlowFromPayload = (payload) => {
  if (!payload || typeof payload !== 'object') {
    return { flowId: null, flowName: null };
  }

  const rootFlowId =
    payload.flow_id ?? payload.flowId ?? payload.created_flow_id ?? payload.createdFlowId ?? null;
  const rootFlowName = payload.name ?? payload.flow_name ?? payload.flowName ?? null;

  const details =
    payload?.event && typeof payload.event === 'object' ? payload.event.details || {} : {};
  const eventFlowId = details?.flow_id ?? details?.flowId ?? null;
  const eventFlowName = details?.name ?? details?.flow_name ?? details?.flowName ?? null;

  const dataBlock = payload?.data && typeof payload.data === 'object' ? payload.data : {};
  const dataFlowId = dataBlock?.id ?? dataBlock?.flow_id ?? dataBlock?.flowId ?? null;
  const dataFlowName = dataBlock?.name ?? dataBlock?.flow_name ?? dataBlock?.flowName ?? null;

  return {
    flowId: eventFlowId ?? rootFlowId ?? dataFlowId ?? null,
    flowName: eventFlowName ?? rootFlowName ?? dataFlowName ?? null,
  };
};

const safeParseJson = (value) => {
  if (typeof value !== 'string' || !value.trim()) {
    return null;
  }

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const FLOW_APPROVAL_ACTION_TYPES = new Set(['approve_flow', 'reject_flow']);
const activeExecutionConversationStreams = new Map();

const initialState = {
  agentChats: {}, // { [agentId]: { messages: [], currentQuery: '', status: 'idle', error: null, conversationId: null } }
};

const createInitialFlowExecutionState = () => ({
  executionId: null,
  flowStatus: 'idle',
  currentNode: '',
  progress: null,
  nodeStatuses: {},
  nodeDetails: {},
  events: [],
  lastEventType: null,
  updatedAt: null,
  awaitingApproval: null,
  flowGenerationEvents: [],
  approvalActionPending: null,
  resolvedApproval: null,
  createdFlowId: null,
  createdFlowName: null,
});

const isFlowApprovalActionType = (actionType) => FLOW_APPROVAL_ACTION_TYPES.has(actionType);

const normalizeApprovalActionType = ({ actionType = '', inputValue = '' }) => {
  const normalizedActionType = String(actionType || '')
    .trim()
    .toLowerCase();
  if (isFlowApprovalActionType(normalizedActionType)) {
    return normalizedActionType;
  }

  const normalizedInputValue = String(inputValue || '')
    .trim()
    .toLowerCase();
  if (!normalizedInputValue) {
    return '';
  }

  if (normalizedInputValue.includes('reject') || normalizedInputValue.includes('decline')) {
    return 'reject_flow';
  }

  if (normalizedInputValue.includes('approve')) {
    return 'approve_flow';
  }

  return '';
};

const buildApprovalActionMessage = ({ actionType = '', inputValue = '' }) => {
  const resolvedActionType = normalizeApprovalActionType({ actionType, inputValue });
  if (resolvedActionType === 'reject_flow') {
    return 'reject';
  }
  if (resolvedActionType === 'approve_flow') {
    return 'approve';
  }
  return String(inputValue || '').trim();
};

const toIsoTimestamp = (value) => {
  if (!value) {
    return new Date().toISOString();
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }

  return parsed.toISOString();
};

const toEpoch = (value) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
};

export const findMatchingFlowApprovalAgentId = (agentChats = {}, executionId, nodeId) => {
  const normalizedExecutionId = String(executionId || '').trim();
  const normalizedNodeId = String(nodeId || '').trim();

  if (!normalizedExecutionId || !normalizedNodeId) {
    return null;
  }

  return (
    Object.entries(agentChats).find(([, agentState]) => {
      const awaitingApproval = agentState?.flowExecution?.awaitingApproval;
      return (
        String(awaitingApproval?.executionId || '').trim() === normalizedExecutionId &&
        String(awaitingApproval?.nodeId || '').trim() === normalizedNodeId
      );
    })?.[0] || null
  );
};

const buildApprovalPendingState = ({
  executionId,
  nodeId,
  actionType,
  source,
  notificationId,
}) => ({
  executionId: String(executionId || '').trim(),
  nodeId: String(nodeId || '').trim(),
  actionType: String(actionType || '').trim(),
  source: String(source || '').trim() || 'inline',
  notificationId: notificationId ? String(notificationId) : null,
  startedAt: new Date().toISOString(),
});

const buildResolvedApprovalState = ({ executionId, nodeId, actionType, notificationId }) => ({
  executionId: String(executionId || '').trim(),
  nodeId: String(nodeId || '').trim(),
  actionType: String(actionType || '').trim(),
  notificationId: notificationId ? String(notificationId) : null,
  resolvedAt: new Date().toISOString(),
});

const buildAwaitingApprovalStateFromExecutionMessage = (message = {}) => {
  const metadata =
    message?.metadata && typeof message.metadata === 'object' ? message.metadata : {};

  return {
    executionId: message?.execution_id || message?.executionId || '',
    nodeId: message?.node_id || message?.nodeId || '',
    nodeType: metadata.node_type || '',
    nodeName: message?.node_name || message?.nodeName || '',
    inputRequest: {
      prompt: message?.message || '',
      input_type: metadata.input_type || 'text',
      custom_fields: metadata.custom_fields || null,
      default_value: metadata.default_value || null,
      options: Array.isArray(metadata.options) ? metadata.options : [],
    },
    capturedAt: Date.now(),
  };
};

const shouldIgnoreExecutionConversationMessage = (flowExecution, executionMessage) => {
  if (!flowExecution || !executionMessage) {
    return false;
  }

  const resolvedApproval = flowExecution.resolvedApproval;
  if (!resolvedApproval) {
    return false;
  }

  const messageNodeId = String(executionMessage?.node_id || executionMessage?.nodeId || '').trim();
  const messageExecutionId = String(
    executionMessage?.execution_id || executionMessage?.executionId || ''
  ).trim();

  if (
    messageNodeId !== String(resolvedApproval.nodeId || '').trim() ||
    messageExecutionId !== String(resolvedApproval.executionId || '').trim()
  ) {
    return false;
  }

  if (
    String(executionMessage?.event_type || executionMessage?.eventType || '').trim() !==
    'input_required'
  ) {
    return false;
  }

  return (
    toEpoch(executionMessage?.created_at || executionMessage?.createdAt) <=
    toEpoch(resolvedApproval.resolvedAt)
  );
};

export const watchExecutionConversationStream = createAsyncThunk(
  'chat/watchExecutionConversationStream',
  async ({ agentId, executionId }, { dispatch, rejectWithValue, signal }) => {
    const normalizedAgentId = String(agentId || '').trim();
    const normalizedExecutionId = String(executionId || '').trim();

    if (!normalizedAgentId || !normalizedExecutionId) {
      return rejectWithValue({
        agentId: normalizedAgentId,
        executionId: normalizedExecutionId,
        error: 'Execution stream requires agentId and executionId',
      });
    }

    const streamKey = `${normalizedAgentId}:${normalizedExecutionId}`;
    if (activeExecutionConversationStreams.has(streamKey)) {
      return { agentId: normalizedAgentId, executionId: normalizedExecutionId, reused: true };
    }

    const controller = new AbortController();
    activeExecutionConversationStreams.set(streamKey, controller);

    if (signal) {
      signal.addEventListener('abort', () => {
        controller.abort();
      });
    }

    try {
      const streamUrl = joinBackendUrl(`/api/v1/executions/${normalizedExecutionId}/stream`);
      const response = await authFetch(streamUrl, {
        method: 'GET',
        headers: {},
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Failed to watch execution: ${response.statusText}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEventType = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.trim()) {
            currentEventType = '';
            continue;
          }

          if (line.startsWith('event:')) {
            currentEventType = line.slice(6).trim();
            continue;
          }

          if (!line.startsWith('data:')) {
            continue;
          }

          const rawData = line.slice(5).trim();
          if (!rawData) {
            continue;
          }

          try {
            const parsed = JSON.parse(rawData);

            if (currentEventType === 'message') {
              const msgEventType = String(parsed?.event_type || parsed?.eventType || '').trim();
              if (msgEventType === 'agent_input') {
                // raw LLM prompt — never useful in chat UI
              } else if (msgEventType === 'notification') {
                dispatch(
                  addFlowNotification({
                    agentId: normalizedAgentId,
                    notification: {
                      id: parsed?.id,
                      event_id: parsed?.id,
                      type: 'notification',
                      message: { content: parsed?.message },
                      event: {
                        type: 'notification',
                        node_id: parsed?.node_id,
                        node_name: parsed?.node_name,
                        message: parsed?.message,
                      },
                      execution_id: parsed?.execution_id,
                      flow_id: parsed?.flow_id,
                      timestamp: parsed?.created_at,
                    },
                  })
                );
              } else {
                dispatch(
                  addExecutionConversationMessage({
                    agentId: normalizedAgentId,
                    message: parsed,
                  })
                );
              }
            }

            if (currentEventType === 'done') {
              dispatch(
                completeExecutionConversationStream({
                  agentId: normalizedAgentId,
                  executionId: normalizedExecutionId,
                  status: parsed?.status || 'completed',
                })
              );
            }
          } catch (parseError) {
            console.error('Failed to parse execution conversation event:', parseError, rawData);
          }
        }
      }

      return { agentId: normalizedAgentId, executionId: normalizedExecutionId, reused: false };
    } catch (error) {
      if (controller.signal.aborted || error?.name === 'AbortError') {
        return { agentId: normalizedAgentId, executionId: normalizedExecutionId, aborted: true };
      }

      console.error('Execution conversation stream error:', error);
      dispatch(
        completeExecutionConversationStream({
          agentId: normalizedAgentId,
          executionId: normalizedExecutionId,
          status: 'failed',
        })
      );
      return rejectWithValue({
        agentId: normalizedAgentId,
        executionId: normalizedExecutionId,
        error: error?.message || 'Execution conversation stream failed',
      });
    } finally {
      activeExecutionConversationStreams.delete(streamKey);
    }
  }
);

const buildAwaitingApprovalState = ({
  parsedEvent,
  executionId,
  fallbackNodeId = '',
  inputRequest = null,
}) => ({
  executionId,
  nodeId: parsedEvent?.node_id || fallbackNodeId,
  nodeType: parsedEvent?.node_type || '',
  nodeName: parsedEvent?.node_name || '',
  inputRequest: inputRequest
    ? {
        prompt: inputRequest.prompt,
        input_type: inputRequest.input_type,
        custom_fields: inputRequest.custom_fields,
        default_value: inputRequest.default_value,
        options: inputRequest.options,
      }
    : null,
  capturedAt: Date.now(),
});

const ensureAgentState = (state, agentId) => {
  if (!state.agentChats[agentId]) {
    state.agentChats[agentId] = {
      messages: [],
      currentQuery: '',
      status: 'idle',
      error: null,
      conversationId: null,
      currentUploadMessageId: null,
      activeRequestId: null, // Track active request to prevent stale responses
      flowExecution: createInitialFlowExecutionState(),
      uploadedFiles: [], // Track uploaded files with metadata IDs
      fileUploadError: null,
      lastUploadedFilesSnapshot: [], // Snapshot for abort recovery
      voiceSummary: null, // Latest voice-mode spoken summary from backend
    };
  }
  if (!state.agentChats[agentId].flowExecution) {
    state.agentChats[agentId].flowExecution = createInitialFlowExecutionState();
  }
  if (!state.agentChats[agentId].uploadedFiles) {
    state.agentChats[agentId].uploadedFiles = [];
  }
  if (!state.agentChats[agentId].lastUploadedFilesSnapshot) {
    state.agentChats[agentId].lastUploadedFilesSnapshot = [];
  }
  return state.agentChats[agentId];
};

const mapFlowNodeStatusFromEventType = (eventType, existingStatus) => {
  switch (eventType) {
    case 'node_started':
      return 'Executing';
    case 'node_completed':
      return 'Completed';
    case 'node_failed':
    case 'node_error':
      return 'Failed';
    default:
      return existingStatus || 'Idle';
  }
};

const isActiveFlowNodeEvent = (eventType) =>
  ['node_started', 'input_required', 'execution_resumed'].includes(String(eventType || '').trim());

const resolveCurrentFlowNode = ({ status, eventType, nodeId, existingCurrentNode }) => {
  const currentNodeFromStatus = status?.current_node || status?.currentNode || '';
  if (currentNodeFromStatus) {
    return currentNodeFromStatus;
  }

  if (nodeId && isActiveFlowNodeEvent(eventType)) {
    return nodeId;
  }

  return existingCurrentNode || '';
};

const getFlowExecutionMessageContent = (rawMessage) => {
  if (typeof rawMessage === 'string') {
    return rawMessage;
  }

  if (rawMessage && typeof rawMessage === 'object' && typeof rawMessage.content === 'string') {
    return rawMessage.content;
  }

  return '';
};

const hasEventOwnProperty = (eventPayload, event, propertyName) =>
  Object.prototype.hasOwnProperty.call(eventPayload, propertyName) ||
  Object.prototype.hasOwnProperty.call(event, propertyName);

const getFlowExecutionNodeValue = ({ eventPayload, event, propertyName, hasValue }) =>
  hasValue ? (eventPayload?.[propertyName] ?? event?.[propertyName]) : undefined;

const getFlowExecutionEventDetails = (event, flowExecution) => {
  const eventPayload = event?.event && typeof event.event === 'object' ? event.event : {};
  const hasNodeInput = hasEventOwnProperty(eventPayload, event, 'node_input');
  const hasNodeOutput = hasEventOwnProperty(eventPayload, event, 'node_output');

  const eventType = eventPayload?.type || event?.type || '';
  const executionId = event?.execution_id || null;
  const timestamp = event?.timestamp || new Date().toISOString();
  const status = event?.status || {};

  return {
    event,
    eventType,
    executionId,
    timestamp,
    status,
    flowStatus: status?.flow_status || flowExecution.flowStatus || 'idle',
    nodeId: eventPayload?.node_id || event?.node_id || '',
    nodeName: eventPayload?.node_name || event?.node_name || '',
    nodeType: eventPayload?.node_type || event?.node_type || '',
    prevNodeId: eventPayload?.prev_node_id || event?.prev_node_id || eventPayload?.prevNodeId || '',
    priority: eventPayload?.priority || event?.priority || 'low',
    messageContent: getFlowExecutionMessageContent(event?.message),
    hasNodeInput,
    hasNodeOutput,
    nodeInput: getFlowExecutionNodeValue({
      eventPayload,
      event,
      propertyName: 'node_input',
      hasValue: hasNodeInput,
    }),
    nodeOutput: getFlowExecutionNodeValue({
      eventPayload,
      event,
      propertyName: 'node_output',
      hasValue: hasNodeOutput,
    }),
  };
};

const resetFlowExecutionForNewExecution = (flowExecution, executionId) => {
  if (!executionId || !flowExecution.executionId || flowExecution.executionId === executionId) {
    return;
  }

  flowExecution.nodeStatuses = {};
  flowExecution.nodeDetails = {};
  flowExecution.events = [];
};

const applyFlowExecutionEventSummary = (flowExecution, eventDetails) => {
  const { executionId, flowStatus, status, eventType, nodeId, timestamp } = eventDetails;

  flowExecution.executionId = executionId || flowExecution.executionId;
  flowExecution.flowStatus = flowStatus;
  flowExecution.currentNode = resolveCurrentFlowNode({
    status,
    eventType,
    nodeId,
    existingCurrentNode: flowExecution.currentNode,
  });
  flowExecution.progress = status?.progress || flowExecution.progress;
  flowExecution.lastEventType = eventType;
  flowExecution.updatedAt = timestamp;

  if (nodeId) {
    flowExecution.nodeStatuses[nodeId] = mapFlowNodeStatusFromEventType(
      eventType,
      flowExecution.nodeStatuses[nodeId]
    );
  }
};

const createFlowExecutionEventRecord = ({ eventDetails, eventId, flowExecution }) => ({
  id: eventId,
  executionId: eventDetails.executionId || flowExecution.executionId || null,
  eventType: eventDetails.eventType,
  prevNodeId: eventDetails.prevNodeId,
  nodeId: eventDetails.nodeId,
  nodeName: eventDetails.nodeName,
  nodeType: eventDetails.nodeType,
  priority: eventDetails.priority,
  flowStatus: eventDetails.flowStatus,
  timestamp: eventDetails.timestamp,
  message: eventDetails.messageContent,
  nodeInput: eventDetails.nodeInput,
  nodeOutput: eventDetails.nodeOutput,
});

const appendFlowExecutionEventRecord = (flowExecution, eventDetails) => {
  const eventId =
    eventDetails.event?.event_id ||
    eventDetails.event?.id ||
    `${eventDetails.timestamp}-${eventDetails.eventType}-${eventDetails.nodeId || 'flow'}`;

  flowExecution.events.push(
    createFlowExecutionEventRecord({ eventDetails, eventId, flowExecution })
  );

  if (flowExecution.events.length > 150) {
    flowExecution.events = flowExecution.events.slice(-150);
  }

  return eventId;
};

const updateFlowExecutionNodeDetails = ({ flowExecution, eventDetails, eventId }) => {
  const { nodeId } = eventDetails;
  if (!nodeId) {
    return;
  }

  const existingNodeDetails = flowExecution.nodeDetails?.[nodeId] || {};
  const nextNodeDetails = {
    ...existingNodeDetails,
    eventId,
    executionId: eventDetails.executionId || flowExecution.executionId || null,
    eventType: eventDetails.eventType,
    prevNodeId: eventDetails.prevNodeId,
    nodeId,
    nodeName: eventDetails.nodeName || existingNodeDetails.nodeName || '',
    nodeType: eventDetails.nodeType || existingNodeDetails.nodeType || '',
    priority: eventDetails.priority,
    flowStatus: eventDetails.flowStatus,
    timestamp: eventDetails.timestamp,
    message: eventDetails.messageContent || existingNodeDetails.message || '',
  };

  if (eventDetails.hasNodeInput) {
    nextNodeDetails.nodeInput = eventDetails.nodeInput;
  }

  if (eventDetails.hasNodeOutput) {
    nextNodeDetails.nodeOutput = eventDetails.nodeOutput;
  }

  flowExecution.nodeDetails[nodeId] = nextNodeDetails;
};

const tryParseJson = (value) => {
  if (typeof value !== 'string') return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const extractJsonSubstring = (content) => {
  if (typeof content !== 'string') return null;
  const start = content.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let end = -1;
  for (let i = start; i < content.length; i += 1) {
    const char = content[i];
    if (char === '{') depth += 1;
    if (char === '}') depth -= 1;
    if (depth === 0) {
      end = i;
      break;
    }
  }
  if (end === -1) return null;
  return content.slice(start, end + 1);
};

const addParsedPreviewCandidate = (candidates, value) => {
  const parsed = tryParseJson(value);
  if (parsed) {
    candidates.push(parsed);
  }
  return parsed;
};

const collectPreviewCodeBlockCandidates = (rawContent) => {
  const candidates = [];
  const codeBlockRegex = /```json\s*([\s\S]*?)```/gi;
  let match = codeBlockRegex.exec(rawContent);

  while (match) {
    addParsedPreviewCandidate(candidates, match[1]?.trim());
    match = codeBlockRegex.exec(rawContent);
  }

  return candidates;
};

const recoverPreviewCandidate = (rawContent, containsPreviewFlag) => {
  if (!containsPreviewFlag) {
    return null;
  }

  const stripped = rawContent
    .replace(/```json\s*/gi, '')
    .replace(/```\s*$/g, '')
    .replace(/\\"/g, '"')
    .replace(/\\n/g, '\n')
    .trim();

  return tryParseJson(stripped);
};

const resolveAgentStreamPayload = (event) =>
  event?.chunk && typeof event.chunk === 'object' ? event.chunk : event;

const resolveAgentStreamEventType = (event, payload = resolveAgentStreamPayload(event)) =>
  payload?.event_type || payload?.type || event?.event_type || event?.type || '';

const resolveAgentStreamContent = (event, payload = resolveAgentStreamPayload(event)) => {
  if (typeof payload?.content === 'string') {
    return payload.content;
  }
  if (typeof event?.content === 'string') {
    return event.content;
  }
  if (typeof payload?.message === 'string') {
    return payload.message;
  }
  if (typeof event?.message === 'string') {
    return event.message;
  }
  return '';
};

const normalizePreviewContent = (rawContent) => {
  if (!rawContent) return { documentData: null, cleanedContent: '' };
  const candidates = [];
  const trimmed = rawContent.trim();
  const containsPreviewFlag =
    typeof rawContent === 'string' &&
    rawContent.includes('"viewType"') &&
    rawContent.includes('"preview"');

  const parsedFull = addParsedPreviewCandidate(candidates, trimmed);

  candidates.push(...collectPreviewCodeBlockCandidates(rawContent));

  const braceSubstring = extractJsonSubstring(rawContent);
  const parsedSubstring = addParsedPreviewCandidate(candidates, braceSubstring);

  if (!parsedFull && !parsedSubstring && candidates.length === 0) {
    const cleaned = trimmed.replace(/^```json\s*/i, '').replace(/\s*```$/, '');
    addParsedPreviewCandidate(candidates, cleaned);
  }

  if (!candidates.length) {
    const recovered = recoverPreviewCandidate(rawContent, containsPreviewFlag);
    if (recovered) {
      candidates.push(recovered);
    }
  }

  if (!candidates.length) {
    return { documentData: null, cleanedContent: rawContent };
  }

  const previewCandidate = candidates.find((c) => c?.metadata?.viewType === 'preview');
  if (previewCandidate) {
    return { documentData: previewCandidate, cleanedContent: rawContent };
  }

  return { documentData: null, cleanedContent: rawContent };
};

const EMPTY_RESPONSE_FALLBACK =
  '⚠️ The agent did not return any content. Please try again or adjust your request.';

const getDocumentPreviewSize = (fileSize, documentData, metadata) => {
  if (Number.isFinite(fileSize) && fileSize > 0) {
    return fileSize;
  }
  if (Number.isFinite(documentData?.size) && documentData.size > 0) {
    return documentData.size;
  }
  if (Number.isFinite(metadata?.size) && metadata.size > 0) {
    return metadata.size;
  }
  return 0;
};

const buildDocumentPreviewPayload = ({
  documentData,
  metadata = {},
  fileName,
  fileType,
  fileSize,
}) => {
  const resolvedName = sanitizeFileName(
    fileName || documentData?.name || metadata?.title || DEFAULT_DOCUMENT_NAME
  );
  const resolvedType = fileType || documentData?.type || DEFAULT_DOCUMENT_TYPE;
  const resolvedSize = getDocumentPreviewSize(fileSize, documentData, metadata);

  const resolvedMetadata = {
    ...metadata,
    ...(documentData?.metadata || {}),
    viewType: PREVIEW_VIEW_TYPE,
    title: metadata?.title || documentData?.metadata?.title || resolvedName,
    size: metadata?.size || documentData?.metadata?.size || resolvedSize,
    type: metadata?.type || documentData?.metadata?.type || 'resume',
  };

  return {
    ...(documentData && typeof documentData === 'object' ? documentData : {}),
    name: resolvedName,
    type: resolvedType,
    size: resolvedSize,
    data: documentData?.data ?? documentData,
    metadata: resolvedMetadata,
  };
};

export const buildFlowExecuteStreamUrl = (flowId, flowVersion) => {
  const versionValue =
    flowVersion === null || flowVersion === undefined ? '' : String(flowVersion).trim();
  const query = versionValue ? `?version=${encodeURIComponent(versionValue)}` : '';
  return joinBackendUrl(`/api/v1/flows/${flowId}/execute/stream${query}`);
};

export const buildGenerateFlowDynamicUrl = () => joinBackendUrl(FLOW_GENERATION_ENDPOINT);

// Helper function to convert File to base64
const fileToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

const convertUploadedFileToBase64 = async (fileMetadata) => {
  const file = fileRegistry.get(fileMetadata.fileRefId);
  if (!file) {
    return {
      ...fileMetadata,
      data: null,
      error: 'File not found in registry',
    };
  }

  try {
    const base64Data = await fileToBase64(file);
    return {
      name: fileMetadata.name,
      size: fileMetadata.size,
      type: fileMetadata.type,
      fileMetadataId: fileMetadata.fileMetadataId,
      data: base64Data,
      uploadStatus: 'completed',
      uploadProgress: 100,
      fileRefId: fileMetadata.fileRefId,
    };
  } catch {
    return {
      ...fileMetadata,
      data: null,
      error: 'Failed to convert file',
    };
  }
};

// Convert uploaded files to base64 for storage in messages
export const convertFilesToBase64 = createAsyncThunk(
  'chat/convertFilesToBase64',
  async ({ agentId, fileMetadataIds }, { getState }) => {
    const state = getState();
    const agentState = state.chat?.agentChats?.[agentId];

    if (!agentState) {
      return { agentId, convertedFiles: [] };
    }

    const filesToConvert = agentState.uploadedFiles.filter((f) =>
      fileMetadataIds.includes(f.fileMetadataId)
    );

    const convertedFiles = await Promise.all(filesToConvert.map(convertUploadedFileToBase64));

    return { agentId, convertedFiles };
  }
);

// File upload thunk - uploads files immediately when selected
export const uploadAgentFiles = createAsyncThunk(
  'chat/uploadAgentFiles',
  async ({ agentId, files, onProgress }, { rejectWithValue, getState, dispatch }) => {
    try {
      const state = getState();
      const agentState = state.chat?.agentChats?.[agentId];

      if (!agentState) {
        return rejectWithValue({ agentId, error: 'Agent not found' });
      }

      // Import file upload service and preview generator dynamically
      const fileUploadService = await import('@/services/fileUploadService');
      const { generateFilePreview } = await import('@/lib/filePreviewGenerator');

      // Generate previews for all files before upload
      const previewPromises = files.map((file) => generateFilePreview(file));
      const previews = await Promise.all(previewPromises);

      // Create simple file info for result mapping (files already registered in pending reducer)
      const fileEntries = files.map((file, index) => ({
        name: file.name,
        size: file.size,
        type: file.type,
        index,
        preview: previews[index], // Store preview data
      }));

      // Real-time upload progress tracking using axios onUploadProgress
      const progressCallback = (loaded, total) => {
        // Guard against invalid total (undefined/0) when Content-Length is not computable
        if (!Number.isFinite(total) || total <= 0) {
          return; // Skip update for indeterminate progress
        }
        const percentage = Math.round((loaded / total) * 100);
        // Dispatch progress update for all files being uploaded together
        dispatch(
          updateFilesUploadProgress({
            agentId,
            fileIds: fileEntries.map((f) => f.id),
            progress: percentage,
          })
        );
      };

      const response = await fileUploadService.uploadFiles(
        agentId,
        files,
        onProgress || progressCallback
      );

      // Response structure: { files: [{ file_metadata_id, job_id, file_name, status }] }
      // Extract the files array from response
      const uploadResults = response?.files
        ? response.files
        : Array.isArray(response)
          ? response
          : [response];

      // Map results to file entries - mark as 'uploaded' initially
      const uploadedFiles = fileEntries.map((entry, index) => {
        const result =
          uploadResults[index] || uploadResults.find((r) => r.file_name === entry.name);

        if (!result || !result.file_metadata_id) {
          return {
            ...entry,
            status: 'error',
            fileMetadataId: null,
            progress: 100,
            error: 'Upload failed - no metadata returned',
          };
        }

        return {
          ...entry,
          status: result?.status === 'uploaded' ? 'uploaded' : 'error',
          fileMetadataId: result.file_metadata_id,
          progress: 100,
          error: result?.status !== 'uploaded' ? 'Upload failed' : null,
          preview: entry.preview, // Include preview data from generation
        };
      });

      return { agentId, files: uploadedFiles };
    } catch (error) {
      const errorMessage = error?.response?.data?.message ?? error?.message ?? 'File upload failed';
      return rejectWithValue({ agentId, error: errorMessage });
    }
  }
);

// Check status of uploaded files
export const checkFilesStatus = createAsyncThunk(
  'chat/checkFilesStatus',
  async ({ agentId, fileMetadataIds }, { rejectWithValue }) => {
    try {
      const fileUploadService = await import('@/services/fileUploadService');
      const statusResults = await fileUploadService.checkMultipleFileStatus(
        agentId,
        fileMetadataIds
      );

      return { agentId, statusResults };
    } catch (error) {
      const errorMessage =
        error?.response?.data?.message ?? error?.message ?? 'Status check failed';
      return rejectWithValue({ agentId, error: errorMessage });
    }
  }
);

const getResumeStreamLineData = (line) => {
  if (!line.trim() || !line.startsWith('data:')) {
    return { shouldSkip: true, isDone: false, data: '' };
  }

  const data = line.substring(5).trim();
  if (data === '[DONE]') {
    return { shouldSkip: true, isDone: true, data };
  }

  return {
    shouldSkip: !data || data === '{}',
    isDone: false,
    data,
  };
};

const dispatchResumeNodeEvent = ({ dispatch, agentId, parsed }) => {
  if (!parsed.event?.node_id) {
    return;
  }

  dispatch(
    recordFlowExecutionEvent({
      agentId,
      event: parsed,
    })
  );
};

const handleResumeInputRequiredEvent = ({
  dispatch,
  agentId,
  parsed,
  executionId,
  fallbackNodeId,
}) => {
  const inputReq = parsed.event?.input_request;
  const awaitingApproval = buildAwaitingApprovalState({
    parsedEvent: parsed.event,
    executionId: parsed.execution_id || executionId,
    fallbackNodeId,
    inputRequest: inputReq,
  });

  if (inputReq?.prompt) {
    dispatch(
      addAgentMessage({
        agentId,
        response: { id: generateId(), content: inputReq.prompt, model: 'flow' },
      })
    );
  }

  return awaitingApproval;
};

const handleResumeEventPayload = ({ dispatch, agentId, parsed, executionId, fallbackNodeId }) => {
  const awaitingApproval =
    parsed.event?.type === 'input_required'
      ? handleResumeInputRequiredEvent({
          dispatch,
          agentId,
          parsed,
          executionId,
          fallbackNodeId,
        })
      : null;

  dispatchResumeNodeEvent({ dispatch, agentId, parsed });
  return awaitingApproval;
};

const shouldShowResumeNotification = (parsed) => {
  const priority = parsed.event?.priority || '';
  return (
    priority === 'high' ||
    priority === 'medium' ||
    parsed.message?.show_in_conversation === true ||
    parsed.event?.show_in_conversation === true
  );
};

const handleResumeNotificationPayload = ({ dispatch, agentId, parsed }) => {
  if (shouldShowResumeNotification(parsed)) {
    dispatch(addFlowNotification({ agentId, notification: parsed }));
  }

  dispatchResumeNodeEvent({ dispatch, agentId, parsed });
};

const handleResumeStreamData = ({ dispatch, agentId, data, executionId, fallbackNodeId }) => {
  try {
    const parsed = JSON.parse(data);

    if (parsed.type === 'event') {
      return handleResumeEventPayload({
        dispatch,
        agentId,
        parsed,
        executionId,
        fallbackNodeId,
      });
    }

    if (parsed.type === 'notification') {
      handleResumeNotificationPayload({ dispatch, agentId, parsed });
    }
  } catch {
    // ignore parse errors
  }

  return null;
};

const readResumeFlowContinuationStream = async ({
  streamResp,
  dispatch,
  agentId,
  executionId,
  nodeId,
}) => {
  const reader = streamResp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let awaitingApproval = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    let shouldStop = false;

    for (const line of lines) {
      const { shouldSkip, isDone, data } = getResumeStreamLineData(line);
      if (isDone) {
        shouldStop = true;
        break;
      }
      if (shouldSkip) {
        continue;
      }

      const nextAwaitingApproval = handleResumeStreamData({
        dispatch,
        agentId,
        data,
        executionId,
        fallbackNodeId: nodeId,
      });
      awaitingApproval = nextAwaitingApproval || awaitingApproval;
    }

    if (shouldStop) {
      break;
    }
  }

  return awaitingApproval;
};

export const resumeFlowExecution = createAsyncThunk(
  'chat/resumeFlowExecution',
  async ({ agentId, executionId, nodeId, inputValue }, { dispatch, signal }) => {
    // Single SSE request: POSTing input + streaming continuation in one connection.
    // Backend endpoint: POST /api/v1/executions/{executionId}/resume/{nodeId}/stream
    // Response is an SSE stream in the unified notification format (same as ExecuteFlowStream).
    // The stream closes when the flow hits the next input_required gate, completes, or fails.
    const resumeStreamUrl = joinBackendUrl(
      `/api/v1/executions/${executionId}/resume/${nodeId}/stream`
    );

    const streamResp = await authFetch(resumeStreamUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ input_value: inputValue }),
      signal,
    });

    if (!streamResp.ok) {
      throw new Error(`Failed to resume execution: ${streamResp.statusText}`);
    }

    try {
      const awaitingApproval = await readResumeFlowContinuationStream({
        streamResp,
        dispatch,
        agentId,
        executionId,
        nodeId,
      });
      return { agentId, awaitingApproval };
    } catch (streamError) {
      if (signal.aborted || streamError?.name === 'AbortError') {
        throw streamError;
      }
      console.error('Resume stream error:', streamError);
    }

    return { agentId, awaitingApproval: null };
  }
);

export const sendAgentMessage = createAsyncThunk(
  'chat/sendAgentMessage',
  async (
    {
      agentId,
      message,
      agent,
      files = null,
      fileAttachments: _fileAttachments = null,
      fileMetadataIds = null,
      vaultKeys = null,
      voiceMode = false,
    },
    { rejectWithValue, dispatch, getState, signal }
  ) => {
    try {
      const rawApiMessage = convertVaultMentions(message, vaultKeys);
      const apiMessage = voiceMode ? buildVoiceModeRequestMessage(rawApiMessage) : rawApiMessage;
      const state = getState();
      const existingConversationId = state.chat?.agentChats?.[agentId]?.conversationId ?? null;
      const activeRequestId = state.chat?.agentChats?.[agentId]?.activeRequestId ?? null;
      const isFlowAgent = agent?.isFlow === true;
      const isCreateFlowAgent = isFlowAgent && agent?.flowChatMode === 'create';
      const flowVersion = agent?.flowVersion ?? null;
      const flowExecuteStreamUrl = buildFlowExecuteStreamUrl(agentId, flowVersion);
      const firstFile = files && files.length > 0 ? files[0] : null;

      if (isCreateFlowAgent) {
        const genResponse = await authFetch(buildGenerateFlowDynamicUrl(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            ...FLOW_GENERATION_PAYLOAD_TEMPLATE,
            prompt: apiMessage,
          }),
          signal,
        });

        const genReader = genResponse.body?.getReader?.();
        const genDecoder = new TextDecoder();
        let genBuffer = '';
        let createdFlowId = null;
        let createdFlowName = null;
        let flowGenerationError = null;
        let genRawResponse = '';

        if (!genReader) {
          return rejectWithValue({
            agentId,
            error: `Flow generation failed: ${genResponse.statusText || 'Unable to read response'}`,
          });
        }

        while (true) {
          const { done, value } = await genReader.read();
          if (done) break;
          const decodedChunk = genDecoder.decode(value, { stream: true });
          genRawResponse += decodedChunk;
          genBuffer += decodedChunk;
          const lines = genBuffer.split('\n');
          genBuffer = lines.pop() || '';

          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const raw = line.slice(5).trim();
            try {
              const parsed = JSON.parse(raw);
              dispatch(recordFlowGenerationEvent({ agentId, event: parsed }));
              const parsedError = getFlowGenerationErrorDetails(parsed);
              if (parsedError && !flowGenerationError) {
                flowGenerationError = parsedError;
              }
              const extractedFlow = extractCreatedFlowFromPayload(parsed);
              if (extractedFlow.flowId && !createdFlowId) {
                createdFlowId = extractedFlow.flowId;
              }
              if (extractedFlow.flowName && !createdFlowName) {
                createdFlowName = extractedFlow.flowName;
              }
            } catch {
              // skip malformed lines
            }
          }
        }

        if (!createdFlowId || !createdFlowName) {
          const parsedBody = safeParseJson(genRawResponse);
          const extractedFlow = extractCreatedFlowFromPayload(parsedBody);
          if (extractedFlow.flowId && !createdFlowId) {
            createdFlowId = extractedFlow.flowId;
          }
          if (extractedFlow.flowName && !createdFlowName) {
            createdFlowName = extractedFlow.flowName;
          }
        }

        if (flowGenerationError) {
          return rejectWithValue({
            error: flowGenerationError.message,
            code: flowGenerationError.code,
            retryable: flowGenerationError.retryable,
            isFlowGenerationError: true,
          });
        }

        if (!genResponse.ok) {
          let fallbackMessage = genResponse.statusText || 'Request failed';
          try {
            const parsedBody = JSON.parse(genRawResponse);
            fallbackMessage = parsedBody?.message || parsedBody?.error?.message || fallbackMessage;
          } catch {
            // Ignore JSON parse failures and keep the HTTP status text fallback.
          }

          return rejectWithValue({
            agentId,
            error: `Flow generation failed: ${fallbackMessage}`,
          });
        }

        return {
          agentId,
          response: {
            content: null,
            model: 'flow-generation-done',
            flowId: createdFlowId,
            flowName: createdFlowName,
          },
          conversationId: existingConversationId,
        };
      }

      // Handle file uploads through flow execution API
      if (isFlowAgent && files && files.length > 0) {
        let documentData = null;

        // Call the flow execution API to get document data
        try {
          const token = await getValidAccessToken();

          // Prepare FormData with the required parameters
          const apiFormData = new FormData();
          apiFormData.append('embedding_provider', 'openai');
          apiFormData.append('embedding_model', 'text-embedding-3-large');
          apiFormData.append('user_request', apiMessage || '');

          // For inputs, append as Blob without filename
          const inputsBlob = new Blob(['{}'], { type: 'application/json' });
          apiFormData.append('inputs', inputsBlob, '');

          // Append all files
          files.forEach((fileItem) => {
            apiFormData.append('files', fileItem, sanitizeFileName(fileItem.name));
          });

          // Use XMLHttpRequest for upload progress tracking and streaming response
          const xhrResponse = await new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            let streamedData = '';

            // Listen to abort signal from thunk
            if (signal) {
              signal.addEventListener('abort', () => {
                xhr.abort();
              });
            }

            // Handle streaming response data as it arrives
            xhr.addEventListener('progress', () => {
              streamedData = xhr.responseText;
            });

            // Handle completion - return the accumulated response
            xhr.addEventListener('load', () => {
              if (xhr.status >= 200 && xhr.status < 300) {
                resolve({ body: streamedData || xhr.responseText, status: xhr.status });
              } else {
                reject(new Error(`Upload failed with status ${xhr.status}`));
              }
            });

            xhr.addEventListener('error', () => reject(new Error('Network error during upload')));
            xhr.addEventListener('abort', () => reject(new Error('Upload aborted')));

            xhr.open('POST', flowExecuteStreamUrl);
            xhr.setRequestHeader('Authorization', `Bearer ${token}`);
            xhr.send(apiFormData);
          });

          // Process the XHR response as SSE stream
          if (xhrResponse.status >= 200 && xhrResponse.status < 300) {
            // Process the XHR response text directly
            const lines = xhrResponse.body.split('\n');

            for (const line of lines) {
              if (!line.trim() || line.startsWith(':')) continue;

              if (line.startsWith('data:')) {
                const data = line.substring(5).trim();

                if (data === '[DONE]') {
                  break;
                }

                try {
                  const parsed = JSON.parse(data);
                  dispatch(recordFlowExecutionEvent({ agentId, event: parsed }));

                  // Handle resume_json_preview event specifically
                  if (parsed.event?.type === 'resume_json_preview') {
                    dispatch(addFlowNotification({ agentId, notification: parsed }));

                    // Extract document data from resume_json_preview notification
                    if (parsed.message?.content) {
                      try {
                        documentData = JSON.parse(parsed.message.content);
                      } catch (contentParseError) {
                        console.error('Failed to parse message content:', contentParseError);
                      }
                    }
                  }
                  // Handle other notifications with priority
                  else if (parsed.type === 'notification') {
                    const priority = parsed.event?.priority || parsed.priority || '';
                    const showInConversation =
                      parsed.message?.show_in_conversation === true ||
                      parsed.event?.show_in_conversation === true;
                    if (priority === 'high' || priority === 'medium' || showInConversation) {
                      dispatch(addFlowNotification({ agentId, notification: parsed }));
                    }
                  }
                } catch (parseError) {
                  console.error('Failed to parse SSE data:', parseError, data);
                }
              }
            }

            if (!documentData) {
              console.warn('No document data received from API stream');
            }
          } else {
            const errorMessage = `Flow execution failed with status ${xhrResponse.status}`;
            console.error(errorMessage);
            // Set documentData to special error state to distinguish from empty response
            documentData = { error: errorMessage, statusCode: xhrResponse.status };
          }
        } catch (error) {
          const errorMessage = `Error calling flow execution API: ${error.message}`;
          console.error(errorMessage, error);
          // Set documentData to special error state for network/fetch errors
          documentData = { error: errorMessage, isNetworkError: true };
        }

        // Handle missing or error document data by creating error response
        const rawFileName = firstFile?.name || 'document.pdf';
        const fileType = firstFile?.type || 'application/pdf';
        const fileSize = firstFile?.size || 0;

        const fileName = sanitizeFileName(rawFileName);
        if (!documentData || documentData.error) {
          const errorDetails = documentData?.error || 'No document data received from API';
          const isNetworkError = documentData?.isNetworkError || false;
          console.error('Document processing failed:', errorDetails);

          // Determine appropriate error message based on error type
          let errorMessage;
          let helpText;

          const docFailureMsg = `Failed to process "${fileName}".`;
          if (isNetworkError) {
            errorMessage = `${docFailureMsg} Network error occurred while communicating with the server.`;
            helpText = 'Please check your internet connection and try again.';
          } else if (documentData?.statusCode) {
            errorMessage = `${docFailureMsg} Something went wrong!`;
            helpText = 'Please try again or contact support if the issue persists.';
          } else {
            errorMessage = `${docFailureMsg} The document could not be parsed or no data was returned from the server.`;
            helpText =
              'Please try uploading the document again or contact support if the issue persists.';
          }

          return {
            agentId,
            response: {
              content: `⚠️ Document Processing Failed\n\n${errorMessage}\n${helpText}`,
              model: 'document-processor-error',
            },
            conversationId: existingConversationId,
          };
        }
        const previewPayload = buildDocumentPreviewPayload({
          documentData,
          metadata: documentData?.metadata || {},
          fileName,
          fileType,
          fileSize,
        });

        return {
          agentId,
          response: {
            content: JSON.stringify(previewPayload),
            model: 'document-processor',
          },
          conversationId: existingConversationId,
        };
      }

      // Flow agent without file upload
      if (isFlowAgent) {
        // Execute flow with SSE streaming using fetch
        const response = await authFetch(flowExecuteStreamUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ variables: { user_prompt: apiMessage } }),
          signal, // Pass abort signal to fetch for proper cancellation
        });

        if (!response.ok) {
          throw new Error(`Flow execution failed: ${response.statusText}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let hasReceivedData = false;
        let buffer = '';

        const processStream = async () => {
          try {
            let awaitingApprovalState = null;
            let pendingInputNodeConfig = null; // saved from node_started when node_type === 'input'
            let lastFlowStatus = null;
            let lastFlowError = null;
            const pendingNodeInputs = {}; // node_id -> node_input from node_started
            while (true) {
              const { done, value } = await reader.read();

              if (done) break;

              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() || ''; // Keep incomplete line in buffer

              for (const line of lines) {
                if (!line.trim() || line.startsWith(':')) continue;

                if (line.startsWith('event:')) {
                  continue;
                }

                if (line.startsWith('data:')) {
                  const data = line.substring(5).trim();

                  if (data === '[DONE]') {
                    // Stream completed
                    break;
                  }

                  try {
                    const parsed = JSON.parse(data);
                    hasReceivedData = true;
                    dispatch(recordFlowExecutionEvent({ agentId, event: parsed }));
                    const flowEventType = resolveFlowEventType(parsed);
                    const flowEventState = extractFlowEventState(parsed, flowEventType);
                    if (flowEventState.flowStatus) {
                      lastFlowStatus = flowEventState.flowStatus;
                    }
                    if (flowEventState.errorMessage) {
                      lastFlowError = flowEventState.errorMessage;
                    }

                    if (
                      flowEventType === 'flow_failed' ||
                      flowEventType === 'flow_error' ||
                      parsed.status?.flow_status === 'failed'
                    ) {
                      return {
                        agentId,
                        response: buildFlowCompletionResponse({
                          flowStatus: 'failed',
                          errorMessage: lastFlowError,
                          data: parsed,
                        }),
                        conversationId: existingConversationId,
                      };
                    }

                    // Handle resume_json_preview event specifically
                    if (parsed.event?.type === 'resume_json_preview') {
                      dispatch(addFlowNotification({ agentId, notification: parsed }));
                    }
                    // Only show notifications with type === 'notification' and priority 'high' or 'medium'
                    else if (parsed.type === 'notification') {
                      const priority = parsed.event?.priority || parsed.priority || '';
                      const showInConversation =
                        parsed.message?.show_in_conversation === true ||
                        parsed.event?.show_in_conversation === true;
                      if (priority === 'high' || priority === 'medium' || showInConversation) {
                        dispatch(addFlowNotification({ agentId, notification: parsed }));
                      }
                      // Save input node config when an input node starts (prompt arrives here)
                      if (
                        parsed.event?.type === 'node_started' &&
                        parsed.event?.node_type === 'input'
                      ) {
                        pendingInputNodeConfig = {
                          nodeId: parsed.event.node_id,
                          config: parsed.event.node_input?.node_config,
                        };
                      }
                      if (parsed.event?.type === 'node_started') {
                        const startedNodeId = parsed.event.node_id;
                        if (startedNodeId && parsed.event.node_input) {
                          pendingNodeInputs[startedNodeId] = parsed.event.node_input;
                        }
                      }
                      if (parsed.event?.type === 'node_progress' && parsed.event?.panel) {
                        dispatch(
                          appendNodePanel({
                            agentId,
                            nodeId: parsed.event?.node_id || '',
                            nodeName: parsed.event?.node_name || '',
                            nodeType: parsed.event?.node_type || '',
                            panel: parsed.event.panel,
                            executionId: parsed.execution_id || null,
                          })
                        );
                      }
                      if (parsed.event?.type === 'node_completed') {
                        const nodeOutput = parsed.event?.node_output;
                        const effectiveOutput =
                          nodeOutput?.output && typeof nodeOutput.output === 'object'
                            ? nodeOutput.output
                            : nodeOutput;
                        const resolvedNodeInput =
                          pendingNodeInputs[parsed.event?.node_id] ||
                          parsed.event?.node_input ||
                          null;
                        const inputAttachments = resolvedNodeInput?.node_config?.body?.attachments;
                        const adaptiveCard =
                          Array.isArray(inputAttachments) && inputAttachments.length > 0
                            ? (inputAttachments.find(
                                (a) =>
                                  a?.content?.type === 'AdaptiveCard' ||
                                  a?.contentType === 'application/vnd.microsoft.card.adaptive'
                              )?.content ?? null)
                            : null;
                        const enrichedOutput = adaptiveCard
                          ? { ...effectiveOutput, adaptive_card: adaptiveCard }
                          : effectiveOutput;
                        const hasRichOutput =
                          enrichedOutput &&
                          (enrichedOutput.inference_metrics ||
                            enrichedOutput.metrics ||
                            enrichedOutput.artifact_path ||
                            enrichedOutput.training_metrics ||
                            enrichedOutput.result ||
                            enrichedOutput.adaptive_card ||
                            enrichedOutput.uploaded_count ||
                            enrichedOutput.upload_summary ||
                            enrichedOutput.batch_id ||
                            enrichedOutput.image_data_dir ||
                            enrichedOutput.image_data_dir_relative ||
                            (Array.isArray(enrichedOutput.panels) && enrichedOutput.panels.length));
                        if (hasRichOutput) {
                          dispatch(
                            addFlowNodeResult({
                              agentId,
                              nodeId: parsed.event?.node_id || '',
                              nodeName: parsed.event?.node_name || '',
                              nodeType: parsed.event?.node_type || '',
                              nodeOutput: enrichedOutput,
                              executionId: parsed.execution_id || null,
                            })
                          );
                        }
                      }
                    } else if (parsed.type === 'event') {
                      if (parsed.event?.type === 'node_started') {
                        const startedNodeId = parsed.event.node_id;
                        if (startedNodeId && parsed.event.node_input) {
                          pendingNodeInputs[startedNodeId] = parsed.event.node_input;
                        }
                      }
                      if (parsed.event?.type === 'node_progress' && parsed.event?.panel) {
                        dispatch(
                          appendNodePanel({
                            agentId,
                            nodeId: parsed.event?.node_id || '',
                            nodeName: parsed.event?.node_name || '',
                            nodeType: parsed.event?.node_type || '',
                            panel: parsed.event.panel,
                            executionId: parsed.execution_id || null,
                          })
                        );
                      }
                      if (parsed.event?.type === 'node_completed') {
                        const nodeOutput = parsed.event?.node_output;
                        const effectiveOutput =
                          nodeOutput?.output && typeof nodeOutput.output === 'object'
                            ? nodeOutput.output
                            : nodeOutput;
                        const resolvedNodeInput =
                          pendingNodeInputs[parsed.event?.node_id] ||
                          parsed.event?.node_input ||
                          null;
                        const inputAttachments = resolvedNodeInput?.node_config?.body?.attachments;
                        const adaptiveCard =
                          Array.isArray(inputAttachments) && inputAttachments.length > 0
                            ? (inputAttachments.find(
                                (a) =>
                                  a?.content?.type === 'AdaptiveCard' ||
                                  a?.contentType === 'application/vnd.microsoft.card.adaptive'
                              )?.content ?? null)
                            : null;
                        const enrichedOutput = adaptiveCard
                          ? { ...effectiveOutput, adaptive_card: adaptiveCard }
                          : effectiveOutput;
                        const hasRichOutput =
                          enrichedOutput &&
                          (enrichedOutput.inference_metrics ||
                            enrichedOutput.metrics ||
                            enrichedOutput.artifact_path ||
                            enrichedOutput.training_metrics ||
                            enrichedOutput.result ||
                            enrichedOutput.adaptive_card ||
                            enrichedOutput.uploaded_count ||
                            enrichedOutput.upload_summary ||
                            enrichedOutput.batch_id ||
                            enrichedOutput.image_data_dir ||
                            enrichedOutput.image_data_dir_relative ||
                            (Array.isArray(enrichedOutput.panels) && enrichedOutput.panels.length));
                        if (hasRichOutput) {
                          dispatch(
                            addFlowNodeResult({
                              agentId,
                              nodeId: parsed.event?.node_id || '',
                              nodeName: parsed.event?.node_name || '',
                              nodeType: parsed.event?.node_type || '',
                              nodeOutput: enrichedOutput,
                              executionId: parsed.execution_id || null,
                            })
                          );
                        }
                      }
                      // Detect input_required — the flow is now paused waiting for user input
                      if (parsed.event?.type === 'input_required') {
                        const nodeId = parsed.event.node_id;
                        // Prefer rendered input_request from SSE event payload (backend already rendered templates)
                        // Fall back to node_started config only if missing
                        const inputReqFromEvent = parsed.event?.input_request;
                        const nodeConfig =
                          inputReqFromEvent ||
                          (pendingInputNodeConfig?.nodeId === nodeId
                            ? pendingInputNodeConfig.config
                            : null);
                        awaitingApprovalState = buildAwaitingApprovalState({
                          parsedEvent: parsed.event,
                          executionId: parsed.execution_id,
                          fallbackNodeId: nodeId,
                          inputRequest: nodeConfig,
                        });
                        if (nodeConfig?.prompt) {
                          dispatch(
                            addAgentMessage({
                              agentId,
                              response: {
                                id: generateId(),
                                content: nodeConfig.prompt,
                                model: 'flow',
                              },
                            })
                          );
                        }
                      }
                    } else if (parsed.type === 'complete' || parsed.status === 'completed') {
                      return {
                        agentId,
                        response: buildFlowCompletionResponse({
                          flowStatus: lastFlowStatus || 'completed',
                          data: parsed,
                        }),
                        conversationId: existingConversationId,
                      };
                    } else if (parsed.type === 'error') {
                      throw new Error(parsed.error || 'Flow execution failed');
                    }
                    // Silently ignore other event types (progress, status updates, low priority notifications, etc.)
                  } catch (parseError) {
                    console.error('Failed to parse SSE data:', parseError, data);
                  }
                }
              }
            }

            // Stream ended
            if (awaitingApprovalState) {
              return {
                agentId,
                response: {
                  content: null,
                  awaitingApproval: awaitingApprovalState,
                  model: 'flow-pending',
                },
                conversationId: existingConversationId,
              };
            }
            return {
              agentId,
              response: buildFlowCompletionResponse({
                flowStatus: lastFlowStatus,
                hasReceivedData,
                errorMessage: lastFlowError,
              }),
              conversationId: existingConversationId,
            };
          } catch (error) {
            console.error('Stream processing error:', error);
            if (!hasReceivedData) {
              throw error;
            }
            return {
              agentId,
              response: {
                ...buildFlowCompletionResponse({ flowStatus: 'error' }),
                content: FLOW_COMPLETION_MESSAGES.withErrors,
                metadata: { flowStatus: 'error' },
              },
              conversationId: existingConversationId,
            };
          }
        };

        return await processStream();
      } else {
        // Regular agent message

        const baseStreamPath = `/api/v1/agents/${agentId}/stream`;
        const streamEndpoint = existingConversationId
          ? joinBackendUrl(`${baseStreamPath}/${existingConversationId}`)
          : joinBackendUrl(baseStreamPath);

        // Build request payload with file_metadata_ids if provided
        const hasFileMetadata = Boolean(fileMetadataIds && fileMetadataIds.length > 0);

        const headers = {
          'Content-Type': 'application/json',
        };

        const requestBody = JSON.stringify({
          message: apiMessage,
          ...(hasFileMetadata && { file_metadata_ids: fileMetadataIds }),
          stream: true,
          ...(voiceMode && { voice_mode: true }),
        });

        // Use fetch for streaming responses (supports SSE)
        {
          const response = await authFetch(streamEndpoint, {
            method: 'POST',
            headers,
            body: requestBody,
            signal, // Pass abort signal to fetch for proper cancellation
          });

          if (!response.ok) {
            throw new Error(`Agent streaming failed: ${response.statusText}`);
          }

          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let fullResponse = '';
          let lastMessageId = null;
          let lastModel = null;
          let usageData = null;
          let newConversationId = existingConversationId;

          const processAgentStream = async () => {
            try {
              while (true) {
                const { done, value } = await reader.read();

                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || ''; // Keep incomplete line in buffer

                for (const line of lines) {
                  if (!line.trim() || line.startsWith(':')) continue;

                  // Handle both SSE format (data: {...}) and raw JSON format ({...})
                  let data = line.trim();
                  if (line.startsWith('data:')) {
                    data = line.substring(5).trim();
                  } else if (data === '[DONE]') {
                    break;
                  } else if (!data.startsWith('{')) {
                    // Not a JSON line - skip (could be a comment or malformed line)
                    console.warn('Skipping non-JSON line in agent stream:', data);
                    continue;
                  }

                  try {
                    const parsed = JSON.parse(data);
                    const chunkPayload = resolveAgentStreamPayload(parsed);
                    const eventType = resolveAgentStreamEventType(parsed, chunkPayload);

                    // Capture conversation_id from metadata events (create_conversation, stream_complete)
                    const streamConversationId =
                      chunkPayload?.conversation_id ||
                      parsed?.conversation_id ||
                      parsed?.metadata?.conversation_id ||
                      null;

                    if (streamConversationId) {
                      newConversationId = streamConversationId;
                    }

                    if (eventType === 'create_conversation' && streamConversationId) {
                      continue; // Skip displaying metadata events
                    }
                    if (eventType === 'stream_complete' && streamConversationId) {
                      continue; // Skip displaying metadata events
                    }

                    if (chunkPayload?.id || parsed?.id) {
                      lastMessageId = chunkPayload?.id || parsed.id;
                    }
                    if (chunkPayload?.model || parsed?.model) {
                      lastModel = chunkPayload?.model || parsed.model;
                    }
                    if (chunkPayload?.usage || parsed?.usage) {
                      usageData = chunkPayload?.usage || parsed.usage;
                    }

                    // Capture voice summary and store in agent state
                    const chunkContent = resolveAgentStreamContent(parsed, chunkPayload);

                    if (eventType === 'voice_summary' && chunkContent) {
                      dispatch(setVoiceSummary({ agentId, summary: chunkContent }));
                      continue;
                    }

                    // Handle thinking and tool events by dispatching to reducer
                    if (
                      eventType === 'thinking' ||
                      eventType === 'agent_thinking' ||
                      eventType === 'tool_execution_start' ||
                      eventType === 'tool_start' ||
                      eventType === 'tool_complete' ||
                      eventType === 'tool_execution_complete' ||
                      eventType === 'vector_search_start' ||
                      eventType === 'vector_search_progress' ||
                      eventType === 'vector_search_complete'
                    ) {
                      dispatch(
                        addAgentStreamEvent({
                          agentId,
                          requestId: activeRequestId,
                          event: {
                            ...parsed,
                            eventType,
                          },
                        })
                      );
                      // Don't add these events to fullResponse - they're handled by the reducer
                      continue;
                    }

                    fullResponse = mergeStreamText(fullResponse, chunkContent);

                    if (
                      eventType === 'agent_response_complete' ||
                      eventType === 'final_response' ||
                      parsed.done === true
                    ) {
                      fullResponse = fullResponse
                        .replace(/<FINAL_RESPONSE>[\s\S]*?<\/FINAL_RESPONSE>/gi, '')
                        .trim();
                      const { documentData } = normalizePreviewContent(fullResponse);
                      if (documentData?.metadata?.viewType === 'preview') {
                        const metadata = documentData?.metadata || {};
                        const previewPayload = buildDocumentPreviewPayload({
                          documentData,
                          metadata,
                          fileName: metadata?.title,
                          fileType: metadata?.type,
                          fileSize: metadata?.size,
                        });

                        return {
                          agentId,
                          response: {
                            id: lastMessageId ?? generateId(),
                            content: JSON.stringify(previewPayload),
                            model: lastModel || 'document-processor',
                            usage: usageData,
                          },
                          conversationId: newConversationId,
                        };
                      }

                      return {
                        agentId,
                        response: {
                          id: lastMessageId ?? generateId(),
                          content:
                            fullResponse ||
                            chunkContent ||
                            resolveAgentStreamContent(parsed, chunkPayload) ||
                            EMPTY_RESPONSE_FALLBACK,
                          model: lastModel,
                          usage: usageData,
                        },
                        conversationId: newConversationId,
                      };
                    }

                    if (eventType === 'error' || parsed.error) {
                      throw new Error(parsed.error || chunkContent || 'Agent streaming failed');
                    }
                  } catch (parseError) {
                    console.error('Failed to parse agent stream data:', parseError, data);
                  }
                }
              }

              // Stream ended normally
              fullResponse = fullResponse
                .replace(/<FINAL_RESPONSE>[\s\S]*?<\/FINAL_RESPONSE>/gi, '')
                .trim();
              const { documentData } = normalizePreviewContent(fullResponse);
              if (documentData?.metadata?.viewType === 'preview') {
                const metadata = documentData?.metadata || {};
                const previewPayload = buildDocumentPreviewPayload({
                  documentData,
                  metadata,
                  fileName: metadata?.title,
                  fileType: metadata?.type,
                  fileSize: metadata?.size,
                });

                return {
                  agentId,
                  response: {
                    id: lastMessageId ?? generateId(),
                    content: JSON.stringify(previewPayload),
                    model: lastModel || 'document-processor',
                    usage: usageData,
                  },
                  conversationId: newConversationId,
                };
              }

              return {
                agentId,
                response: {
                  id: lastMessageId ?? generateId(),
                  content: fullResponse || EMPTY_RESPONSE_FALLBACK,
                  model: lastModel,
                  usage: usageData,
                },
                conversationId: newConversationId,
              };
            } catch (error) {
              console.error('Agent stream processing error:', error);
              throw error;
            }
          };

          return await processAgentStream();
        }
      }
    } catch (error) {
      const messageText =
        error?.response?.data?.message ??
        error?.message ??
        'Unable to send message. Please try again.';
      return rejectWithValue({ agentId, error: messageText });
    }
  }
);

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    addUserMessage(state, action) {
      const { agentId, message, fileAttachments } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: generateId(),
        sender: 'user',
        data: message,
        model: null,
        error: false,
        fileAttachments: fileAttachments || [],
      });
    },
    addAgentMessage(state, action) {
      const { agentId, response } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: response?.id ?? generateId(),
        sender: 'agent',
        data: response?.content ?? '',
        model: response?.model ?? undefined,
        error: false,
        metadata: response?.metadata ?? undefined,
      });
      agentState.currentQuery = '';
      agentState.status = 'succeeded';
      agentState.error = null;

      const nextConversationId = response?.conversation_id ?? response?.conversationId;
      if (nextConversationId) {
        agentState.conversationId = nextConversationId;
      }
    },
    addExecutionConversationMessage(state, action) {
      const { agentId, message } = action.payload ?? {};
      if (!agentId || !message || typeof message !== 'object') {
        return;
      }

      const agentState = ensureAgentState(state, agentId);
      const flowExecution = agentState.flowExecution || createInitialFlowExecutionState();

      if (shouldIgnoreExecutionConversationMessage(flowExecution, message)) {
        return;
      }

      const executionMessageId = String(message?.id || '').trim();
      const messageContent = String(message?.message || '').trim();
      const executionMessageTimestamp = toIsoTimestamp(message?.created_at || message?.createdAt);
      const messageNodeId = String(message?.node_id || message?.nodeId || '').trim();
      const messageExecutionId = String(message?.execution_id || message?.executionId || '').trim();

      const alreadyExists = agentState.messages.some((existingMessage) => {
        const metadata = existingMessage?.metadata || {};
        if (executionMessageId && metadata.executionMessageId === executionMessageId) {
          return true;
        }

        return (
          existingMessage.sender === 'agent' &&
          String(existingMessage.data || '').trim() === messageContent &&
          String(metadata.executionId || '').trim() === messageExecutionId &&
          String(metadata.nodeId || '').trim() === messageNodeId &&
          toIsoTimestamp(metadata.timestamp) === executionMessageTimestamp
        );
      });

      if (!alreadyExists) {
        agentState.messages.push({
          id: executionMessageId || generateId(),
          sender: 'agent',
          data: messageContent,
          model: 'flow',
          error: false,
          metadata: {
            eventType: message?.event_type || message?.eventType || 'message',
            executionId: messageExecutionId || null,
            nodeId: messageNodeId || null,
            nodeName: message?.node_name || message?.nodeName || '',
            executionMessageId: executionMessageId || null,
            timestamp: executionMessageTimestamp,
          },
        });
      }

      const executionEventType = String(message?.event_type || message?.eventType || '').trim();
      const rawNodeOutput = message?.node_output || message?.nodeOutput || null;
      const effectiveOutput =
        rawNodeOutput?.output && typeof rawNodeOutput.output === 'object'
          ? rawNodeOutput.output
          : rawNodeOutput;
      const hasRichOutput =
        effectiveOutput &&
        (effectiveOutput.inference_metrics ||
          effectiveOutput.metrics ||
          effectiveOutput.artifact_path ||
          effectiveOutput.training_metrics ||
          effectiveOutput.result ||
          effectiveOutput.adaptive_card ||
          effectiveOutput.uploaded_count ||
          effectiveOutput.upload_summary ||
          effectiveOutput.batch_id ||
          effectiveOutput.image_data_dir ||
          effectiveOutput.image_data_dir_relative ||
          (Array.isArray(effectiveOutput.panels) && effectiveOutput.panels.length));

      if (messageNodeId && executionEventType === 'node_progress' && message?.panel) {
        const existingIdx = (agentState.messages || []).findIndex(
          (m) =>
            m?.model === 'flow-node-result' &&
            m?.metadata?.nodeId === messageNodeId &&
            String(m?.metadata?.executionId || '').trim() === messageExecutionId
        );
        if (existingIdx === -1) {
          agentState.messages.push({
            id: generateId(),
            sender: 'agent',
            data: `Node **${message?.node_name || messageNodeId}** running…`,
            model: 'flow-node-result',
            error: false,
            metadata: {
              eventType: 'node_progress',
              nodeId: messageNodeId,
              nodeName: message?.node_name || message?.nodeName || '',
              nodeType: message?.node_type || message?.nodeType || '',
              executionId: messageExecutionId || null,
              timestamp: executionMessageTimestamp,
              nodeOutput: {
                status: 'running',
                panels: [message.panel],
              },
            },
          });
        } else {
          const existing = agentState.messages[existingIdx];
          const prevPanels = Array.isArray(existing?.metadata?.nodeOutput?.panels)
            ? existing.metadata.nodeOutput.panels
            : [];
          agentState.messages[existingIdx] = {
            ...existing,
            metadata: {
              ...existing.metadata,
              nodeOutput: {
                ...(existing.metadata?.nodeOutput || {}),
                panels: [...prevPanels, message.panel],
              },
            },
          };
        }
      }

      if (messageNodeId && executionEventType === 'node_completed' && hasRichOutput) {
        const existingIdx = (agentState.messages || []).findIndex(
          (m) =>
            m?.model === 'flow-node-result' &&
            m?.metadata?.nodeId === messageNodeId &&
            String(m?.metadata?.executionId || '').trim() === messageExecutionId
        );
        if (existingIdx !== -1) {
          const existing = agentState.messages[existingIdx];
          const livePanels = existing?.metadata?.nodeOutput?.panels;
          const finalPanels = effectiveOutput?.panels;
          const mergedPanels =
            Array.isArray(livePanels) && livePanels.length ? livePanels : finalPanels;
          agentState.messages[existingIdx] = {
            ...existing,
            metadata: {
              ...existing.metadata,
              eventType: 'node_completed',
              nodeName: message?.node_name || message?.nodeName || existing.metadata?.nodeName,
              nodeType: message?.node_type || message?.nodeType || existing.metadata?.nodeType,
              nodeOutput: {
                ...(effectiveOutput || {}),
                ...(mergedPanels ? { panels: mergedPanels } : {}),
              },
            },
          };
        } else {
          agentState.messages.push({
            id: generateId(),
            sender: 'agent',
            data: `Node **${message?.node_name || messageNodeId}** completed`,
            model: 'flow-node-result',
            error: false,
            metadata: {
              eventType: 'node_completed',
              nodeId: messageNodeId,
              nodeName: message?.node_name || message?.nodeName || '',
              nodeType: message?.node_type || message?.nodeType || '',
              nodeOutput: effectiveOutput || {},
              executionId: messageExecutionId || null,
              timestamp: executionMessageTimestamp,
            },
          });
        }
      }

      if (String(message?.event_type || message?.eventType || '').trim() === 'input_required') {
        const nextAwaitingApproval = buildAwaitingApprovalStateFromExecutionMessage(message);
        flowExecution.awaitingApproval = nextAwaitingApproval;
        flowExecution.currentNode = nextAwaitingApproval.nodeId || flowExecution.currentNode;
        flowExecution.nodeStatuses[nextAwaitingApproval.nodeId] = 'Executing';
        flowExecution.nodeDetails[nextAwaitingApproval.nodeId] = {
          ...(flowExecution.nodeDetails[nextAwaitingApproval.nodeId] || {}),
          executionId: nextAwaitingApproval.executionId || flowExecution.executionId,
          nodeId: nextAwaitingApproval.nodeId,
          nodeName: nextAwaitingApproval.nodeName,
          nodeType: nextAwaitingApproval.nodeType,
          eventType: 'input_required',
          flowStatus: flowExecution.flowStatus || 'running',
          timestamp: executionMessageTimestamp,
          message: messageContent,
        };
        flowExecution.lastEventType = 'input_required';
        flowExecution.updatedAt = executionMessageTimestamp;
        agentState.status = 'idle';
      }

      agentState.flowExecution = flowExecution;
    },
    recordFlowExecutionEvent(state, action) {
      const { agentId, event } = action.payload ?? {};
      if (!agentId || !event || typeof event !== 'object') {
        return;
      }

      const agentState = ensureAgentState(state, agentId);
      const flowExecution = agentState.flowExecution || createInitialFlowExecutionState();

      const eventDetails = getFlowExecutionEventDetails(event, flowExecution);
      resetFlowExecutionForNewExecution(flowExecution, eventDetails.executionId);
      applyFlowExecutionEventSummary(flowExecution, eventDetails);
      const eventId = appendFlowExecutionEventRecord(flowExecution, eventDetails);
      updateFlowExecutionNodeDetails({ flowExecution, eventDetails, eventId });

      agentState.flowExecution = flowExecution;
    },
    recordFlowGenerationEvent(state, action) {
      const { agentId, event } = action.payload ?? {};
      if (!agentId || !event || typeof event !== 'object') return;
      const agentState = ensureAgentState(state, agentId);
      if (!agentState.flowExecution) {
        agentState.flowExecution = createInitialFlowExecutionState();
      }
      if (!Array.isArray(agentState.flowExecution.flowGenerationEvents)) {
        agentState.flowExecution.flowGenerationEvents = [];
      }
      agentState.flowExecution.flowGenerationEvents.push(event);
    },
    setFlowApprovalActionPending(state, action) {
      const { agentId, executionId, nodeId, actionType, source, notificationId } =
        action.payload ?? {};
      if (!agentId || !executionId || !nodeId || !isFlowApprovalActionType(actionType)) {
        return;
      }

      const agentState = ensureAgentState(state, agentId);
      const flowExecution = agentState.flowExecution || createInitialFlowExecutionState();
      flowExecution.approvalActionPending = buildApprovalPendingState({
        executionId,
        nodeId,
        actionType,
        source,
        notificationId,
      });
      agentState.flowExecution = flowExecution;
    },
    clearFlowApprovalActionPending(state, action) {
      const { agentId, executionId, nodeId } = action.payload ?? {};
      if (!agentId) {
        return;
      }

      const agentState = ensureAgentState(state, agentId);
      const flowExecution = agentState.flowExecution || createInitialFlowExecutionState();
      const pendingApproval = flowExecution.approvalActionPending;

      if (!pendingApproval) {
        return;
      }

      if (
        executionId &&
        String(pendingApproval.executionId || '').trim() !== String(executionId || '').trim()
      ) {
        return;
      }

      if (nodeId && String(pendingApproval.nodeId || '').trim() !== String(nodeId || '').trim()) {
        return;
      }

      flowExecution.approvalActionPending = null;
      agentState.flowExecution = flowExecution;
    },
    syncFlowApprovalFromNotification(state, action) {
      const { agentId, executionId, nodeId, actionType, notificationId } = action.payload ?? {};
      if (!agentId || !executionId || !nodeId || !isFlowApprovalActionType(actionType)) {
        return;
      }

      const agentState = ensureAgentState(state, agentId);
      const flowExecution = agentState.flowExecution || createInitialFlowExecutionState();
      const approvalMessage = buildApprovalActionMessage({ actionType });
      const approvalMessageId = `notification-action:${executionId}:${nodeId}:${actionType}`;
      const hasApprovalMessage = agentState.messages.some(
        (message) => message.id === approvalMessageId
      );

      if (!hasApprovalMessage) {
        agentState.messages.push({
          id: approvalMessageId,
          sender: 'user',
          data: approvalMessage,
          model: null,
          error: false,
          metadata: {
            notificationId: notificationId ? String(notificationId) : null,
            executionId,
            nodeId,
            approvalActionType: actionType,
            timestamp: new Date().toISOString(),
          },
        });
      }

      if (
        String(flowExecution.awaitingApproval?.executionId || '').trim() ===
          String(executionId).trim() &&
        String(flowExecution.awaitingApproval?.nodeId || '').trim() === String(nodeId).trim()
      ) {
        flowExecution.awaitingApproval = null;
      }

      flowExecution.executionId = String(executionId).trim() || flowExecution.executionId;
      flowExecution.currentNode = String(nodeId).trim() || flowExecution.currentNode;
      flowExecution.nodeStatuses[nodeId] = 'Completed';
      flowExecution.approvalActionPending = null;
      flowExecution.resolvedApproval = buildResolvedApprovalState({
        executionId,
        nodeId,
        actionType,
        notificationId,
      });
      flowExecution.lastEventType = actionType;
      flowExecution.updatedAt = flowExecution.resolvedApproval.resolvedAt;
      agentState.flowExecution = flowExecution;
      agentState.status = 'loading';
      agentState.error = null;
    },
    completeExecutionConversationStream(state, action) {
      const { agentId, executionId, status } = action.payload ?? {};
      if (!agentId) {
        return;
      }

      const agentState = ensureAgentState(state, agentId);
      const flowExecution = agentState.flowExecution || createInitialFlowExecutionState();

      if (
        executionId &&
        String(flowExecution.executionId || '').trim() !== String(executionId || '').trim()
      ) {
        return;
      }

      flowExecution.approvalActionPending = null;
      flowExecution.updatedAt = new Date().toISOString();
      if (status) {
        flowExecution.flowStatus = String(status).trim() || flowExecution.flowStatus;
      }
      agentState.flowExecution = flowExecution;

      if (status === 'failed' || status === 'cancelled') {
        agentState.status = 'failed';
      } else if (!flowExecution.awaitingApproval) {
        agentState.status = 'succeeded';
      } else {
        agentState.status = 'idle';
      }
    },
    addFlowNotification(state, action) {
      const { agentId, notification } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Extract event type
      const eventType = notification?.event?.type || notification?.type || 'notification';

      if (eventType === 'resume_json_preview' || eventType === 'agent_input') {
        return;
      }

      // Extract message content from notification
      const messageContent =
        notification?.message?.content ||
        notification?.event?.message ||
        'Flow notification received';
      const nodeId = notification?.event?.node_id || notification?.node_id || '';
      const nodeName = notification?.event?.node_name || notification?.node_name || '';

      const messageId = notification?.event_id || notification?.id;
      if (messageId && agentState.messages.some((m) => m.id === messageId)) {
        return;
      }

      agentState.messages.push({
        id: messageId || generateId(),
        sender: 'agent',
        data: messageContent,
        model: 'flow-notification',
        error: false,
        metadata: {
          eventType,
          nodeId,
          nodeName,
          timestamp: notification?.timestamp || new Date().toISOString(),
          flowId: notification?.flow_id,
          executionId: notification?.execution_id,
        },
      });
    },
    addFlowNodeResult(state, action) {
      const { agentId, nodeId, nodeName, nodeType, nodeOutput, executionId } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      const existingIdx = (agentState.messages || []).findIndex(
        (m) =>
          m?.model === 'flow-node-result' &&
          m?.metadata?.nodeId === nodeId &&
          (executionId == null || m?.metadata?.executionId === executionId)
      );
      if (existingIdx !== -1) {
        const existing = agentState.messages[existingIdx];
        const livePanels = existing?.metadata?.nodeOutput?.panels;
        const finalPanels = nodeOutput?.panels;
        const mergedPanels =
          Array.isArray(livePanels) && livePanels.length ? livePanels : finalPanels;
        agentState.messages[existingIdx] = {
          ...existing,
          metadata: {
            ...existing.metadata,
            eventType: 'node_completed',
            nodeName: nodeName || existing.metadata?.nodeName || '',
            nodeType: nodeType || existing.metadata?.nodeType || '',
            nodeOutput: {
              ...(nodeOutput || {}),
              ...(mergedPanels ? { panels: mergedPanels } : {}),
            },
          },
        };
        return;
      }

      agentState.messages.push({
        id: generateId(),
        sender: 'agent',
        data: `Node **${nodeName || nodeId}** completed`,
        model: 'flow-node-result',
        error: false,
        metadata: {
          eventType: 'node_completed',
          nodeId: nodeId || '',
          nodeName: nodeName || '',
          nodeType: nodeType || '',
          nodeOutput: nodeOutput || {},
          executionId: executionId || null,
          timestamp: new Date().toISOString(),
        },
      });
    },
    appendNodePanel(state, action) {
      const { agentId, nodeId, nodeName, nodeType, panel, executionId } = action.payload || {};
      if (!agentId || !nodeId || !panel || typeof panel !== 'object') return;
      const agentState = ensureAgentState(state, agentId);

      const idx = (agentState.messages || []).findIndex(
        (m) =>
          m?.model === 'flow-node-result' &&
          m?.metadata?.nodeId === nodeId &&
          (executionId == null || m?.metadata?.executionId === executionId)
      );

      if (idx === -1) {
        agentState.messages.push({
          id: generateId(),
          sender: 'agent',
          data: `Node **${nodeName || nodeId}** running…`,
          model: 'flow-node-result',
          error: false,
          metadata: {
            eventType: 'node_progress',
            nodeId,
            nodeName: nodeName || '',
            nodeType: nodeType || '',
            executionId: executionId || null,
            timestamp: new Date().toISOString(),
            nodeOutput: {
              status: 'running',
              panels: [panel],
            },
          },
        });
        return;
      }

      const existing = agentState.messages[idx];
      const prevPanels = Array.isArray(existing?.metadata?.nodeOutput?.panels)
        ? existing.metadata.nodeOutput.panels
        : [];
      agentState.messages[idx] = {
        ...existing,
        metadata: {
          ...existing.metadata,
          nodeOutput: {
            ...(existing.metadata?.nodeOutput || {}),
            panels: [...prevPanels, panel],
          },
        },
      };
    },
    addAgentStreamEvent(state, action) {
      const { agentId, requestId, event } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Reject updates from old/cancelled requests (prevents stale responses in new chats)
      if (requestId && agentState.activeRequestId !== requestId) {
        return;
      }

      // Extract event details
      const eventType = event?.event_type || '';
      let content = event?.content || '';
      const visualStatus = event?.visual_status || '';

      // For thinking events, extract only the reasoning text (not tool_calls JSON)
      if (eventType === 'thinking' || eventType === 'agent_thinking') {
        if (content) {
          // Try to parse the JSON block to extract reasoning field
          const jsonMatch = content.match(/```json\n([\s\S]*?)\n```/);
          if (jsonMatch) {
            try {
              const thinkingData = JSON.parse(jsonMatch[1]);
              // If tool_calls and reasoning exist, show only reasoning
              if (thinkingData.tool_calls && thinkingData.reasoning) {
                content = thinkingData.reasoning;
              }
              // If no tool_calls, keep full content as is
            } catch {
              // Failed to parse JSON, keep the full content
            }
          }
          // If no JSON block found, keep entire content as is
        }
      }

      // Only add messages for important events
      const importantEvents = [
        'thinking',
        'agent_thinking',
        'tool_execution_start',
        'tool_execution_complete',
        'vector_search_complete',
      ];

      if (importantEvents.includes(eventType) && content) {
        // Extract metadata from the event, including tool_name if present
        const metadata = {
          eventType,
          visualStatus,
          progressPct: event?.progress_pct,
          eventContext: event?.event_context,
          timestamp: event?.timestamp || new Date().toISOString(),
        };

        // For tool execution events, try to extract tool_name from event metadata
        if (eventType === 'tool_execution_start' || eventType === 'tool_execution_complete') {
          // First check if tool_name exists in event metadata
          if (event?.metadata?.tool_name) {
            metadata.tool_name = event.metadata.tool_name;
          } else if (event?.tool_name) {
            metadata.tool_name = event.tool_name;
          } else {
            // Try to extract from content if it's JSON
            try {
              let contentToParse = content;
              // If content is wrapped in markdown code blocks, extract the JSON
              if (typeof contentToParse === 'string' && contentToParse.includes('```')) {
                const jsonMatch = contentToParse.match(/```(?:json)?\s*([\s\S]*?)```/);
                if (jsonMatch && jsonMatch[1]) {
                  contentToParse = jsonMatch[1].trim();
                }
              }
              const parsed = JSON.parse(contentToParse);
              metadata.tool_name =
                parsed.tool_name ||
                parsed.metadata?.tool_name ||
                parsed.result?.tool_name ||
                parsed.result?.metadata?.tool_name;
            } catch {
              // If parsing fails, tool_name will remain undefined
            }
          }
        }

        agentState.messages.push({
          id: event?.card_id || event?.id || generateId(),
          sender: 'agent',
          data: content,
          model: 'stream-event',
          error: false,
          metadata,
        });
      }
    },
    updateAgentStreamingMessage(state, action) {
      const { agentId, requestId, content, id, model } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Reject updates from old/cancelled requests (prevents stale responses in new chats)
      if (requestId && agentState.activeRequestId !== requestId) {
        return;
      }

      // Find existing streaming message or create new one
      const streamingMessage = agentState.messages.find(
        (msg) => msg.sender === 'agent' && msg.id === id
      );

      if (streamingMessage) {
        // Update existing message
        streamingMessage.data = content;
        streamingMessage.model = model;
      } else {
        // Create new streaming message
        agentState.messages.push({
          id: id || generateId(),
          sender: 'agent',
          data: content,
          model: model || 'streaming',
          error: false,
          metadata: {
            streaming: true,
            timestamp: new Date().toISOString(),
          },
        });
      }
    },
    updateFileUploadProgress(state, action) {
      const { agentId, fileAttachments } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Prefer the tracked upload message ID; fallback to latest user message with files.
      const currentUploadMessageId = agentState.currentUploadMessageId;
      let targetMessage = null;
      if (currentUploadMessageId) {
        targetMessage =
          agentState.messages.find((msg) => msg.id === currentUploadMessageId) || null;
      }

      if (!targetMessage) {
        targetMessage =
          [...agentState.messages]
            .reverse()
            .find(
              (msg) =>
                msg.sender === 'user' &&
                Array.isArray(msg.fileAttachments) &&
                msg.fileAttachments.length > 0
            ) || null;
      }

      if (targetMessage && targetMessage.fileAttachments) {
        targetMessage.fileAttachments = fileAttachments;
      }
    },
    addErrorMessage(state, action) {
      const { agentId, error } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: generateId(),
        sender: 'agent',
        data: error ?? 'Something went wrong. Please try again.',
        model: undefined,
        error: true,
      });
      agentState.status = 'failed';
      agentState.error = error ?? 'Something went wrong. Please try again.';
    },
    setCurrentQuery(state, action) {
      const { agentId, query } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      agentState.currentQuery = query;
    },
    setUploadingFiles(state, action) {
      const { agentId, files } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      // Append new files instead of replacing
      agentState.uploadedFiles = [...agentState.uploadedFiles, ...files];
    },
    updateFilesUploadProgress(state, action) {
      const { agentId, fileIds, progress } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      // Update progress for specific files by ID
      agentState.uploadedFiles = agentState.uploadedFiles.map((file) =>
        fileIds.includes(file.id) ? { ...file, progress } : file
      );
    },
    clearUploadedFiles(state, action) {
      const { agentId, preserveRegistry = false } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Only clean up registry if explicitly requested (not preserving for abort recovery)
      if (!preserveRegistry) {
        agentState.uploadedFiles.forEach((file) => {
          if (file.fileRefId) {
            fileRegistry.remove(file.fileRefId);
          }
        });
      }

      agentState.uploadedFiles = [];
      agentState.fileUploadError = null;
    },
    removeUploadedFile(state, action) {
      const { agentId, fileId } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Find the file to get its fileRefId before removing
      const fileToRemove = agentState.uploadedFiles.find((f) => f.id === fileId);
      if (fileToRemove?.fileRefId) {
        // Clean up from file registry (safe to do here - file hasn't been sent in a message yet)
        fileRegistry.remove(fileToRemove.fileRefId);
      }

      agentState.uploadedFiles = agentState.uploadedFiles.filter((f) => f.id !== fileId);
    },
    setFileUploadError(state, action) {
      const { agentId, error } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.fileUploadError = error;
    },
    setAgentConversationHistory(state, action) {
      const { agentId, messages = [], conversationId = null } = action.payload ?? {};
      if (!agentId) {
        return;
      }
      const agentState = ensureAgentState(state, agentId);
      agentState.messages = Array.isArray(messages) ? messages : [];
      agentState.currentQuery = '';
      agentState.status = 'idle';
      agentState.error = null;
      agentState.conversationId = conversationId;
    },
    setFlowExecutionSnapshot(state, action) {
      const {
        agentId,
        executionId = null,
        flowStatus = 'idle',
        currentNode = '',
        progress = null,
        nodeStatuses = {},
        nodeDetails = {},
        events = [],
        lastEventType = null,
        updatedAt = null,
      } = action.payload ?? {};
      if (!agentId) {
        return;
      }

      const agentState = ensureAgentState(state, agentId);
      const nowIso = new Date().toISOString();
      const safeEvents = Array.isArray(events) ? events.slice(-150) : [];

      agentState.flowExecution = {
        ...createInitialFlowExecutionState(),
        executionId,
        flowStatus,
        currentNode: currentNode ? String(currentNode) : '',
        progress: progress && typeof progress === 'object' ? progress : null,
        nodeStatuses: nodeStatuses && typeof nodeStatuses === 'object' ? nodeStatuses : {},
        nodeDetails: nodeDetails && typeof nodeDetails === 'object' ? nodeDetails : {},
        events: safeEvents,
        lastEventType: lastEventType || safeEvents.at(-1)?.eventType || null,
        updatedAt: updatedAt || nowIso,
        awaitingApproval: null,
      };
    },
    resetChat(state, action) {
      const { agentId } = action.payload;
      const agentState = state.agentChats[agentId];

      // Clean up files from registry (including snapshot)
      if (agentState?.uploadedFiles) {
        agentState.uploadedFiles.forEach((file) => {
          if (file.fileRefId) {
            fileRegistry.remove(file.fileRefId);
          }
        });
      }
      if (agentState?.lastUploadedFilesSnapshot) {
        agentState.lastUploadedFilesSnapshot.forEach((file) => {
          if (file.fileRefId) {
            fileRegistry.remove(file.fileRefId);
          }
        });
      }

      state.agentChats[agentId] = {
        messages: [],
        currentQuery: '',
        status: 'idle',
        error: null,
        conversationId: null,
        currentUploadMessageId: null,
        activeRequestId: null, // Clear active request to reject pending responses
        flowExecution: createInitialFlowExecutionState(),
        uploadedFiles: [],
        fileUploadError: null,
        lastUploadedFilesSnapshot: [],
      };
    },
    stopMessage(state, action) {
      const { agentId } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.status = 'idle';
      agentState.voiceSummary = null;
    },
    setVoiceSummary(state, action) {
      const { agentId, summary } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.voiceSummary = summary;
    },
    setAgentConversationId(state, action) {
      const { agentId, conversationId = null } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.conversationId = conversationId;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(sendAgentMessage.pending, (state, action) => {
        const { agentId, message, fileAttachments, fileMetadataIds, agent } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);
        const isFlowAgent = agent?.isFlow === true;
        // Set active request ID to track this specific request
        agentState.activeRequestId = action.meta.requestId;

        if (isFlowAgent) {
          agentState.flowExecution = createInitialFlowExecutionState();
        }
        const isCreateFlow = agent?.isFlow === true && agent?.flowChatMode === 'create';
        if (isCreateFlow) {
          if (!agentState.flowExecution)
            agentState.flowExecution = createInitialFlowExecutionState();
          agentState.flowExecution.flowGenerationEvents = [];
        }

        // Store a snapshot of uploadedFiles before clearing (for abort recovery)
        // This preserves fileRefIds so files can still be previewed after abort
        agentState.lastUploadedFilesSnapshot = [...agentState.uploadedFiles];

        // Create file attachments from uploaded files if using new strategy
        // If fileAttachments are already provided (with base64 data), use them directly
        let messageFileAttachments = fileAttachments;

        // Only build from uploadedFiles if fileAttachments not provided (backward compatibility)
        if (!messageFileAttachments && fileMetadataIds && fileMetadataIds.length > 0) {
          // Fallback: Get file info from uploadedFiles state
          messageFileAttachments = agentState.uploadedFiles
            .filter((f) => fileMetadataIds.includes(f.fileMetadataId))
            .map((f) => ({
              name: f.name,
              size: f.size,
              type: f.type,
              fileMetadataId: f.fileMetadataId,
              uploadStatus: 'completed',
              uploadProgress: 100,
              fileRefId: f.fileRefId, // Keep fileRefId for lazy loading
              preview: f.preview, // Include preview data for sent messages
            }));
        }

        if (message?.trim() || messageFileAttachments) {
          const messageId = generateId();
          agentState.messages.push({
            id: messageId,
            sender: 'user',
            data: message || '',
            model: null,
            error: false,
            fileAttachments: messageFileAttachments || undefined,
          });
          // Track the current message ID for file upload progress updates
          agentState.currentUploadMessageId = messageId;
        }

        agentState.status = 'loading';
        agentState.error = null;
        agentState.voiceSummary = null;
      })
      .addCase(sendAgentMessage.fulfilled, (state, action) => {
        const { agentId, response, conversationId } = action.payload;
        const agentState = ensureAgentState(state, agentId);
        const requestedConversationId = action.meta?.arg?.conversationId ?? null;
        const targetConversationId = conversationId ?? requestedConversationId ?? null;

        // Clear the upload message ID tracking
        agentState.currentUploadMessageId = null;

        // Keep files in registry for preview in sent messages
        // Files will be automatically cleaned up when needed (e.g., on page refresh)
        // This allows FilePreviewThumbnail to work for sent messages
        // if (
        //   agentState.lastUploadedFilesSnapshot &&
        //   agentState.lastUploadedFilesSnapshot.length > 0
        // ) {
        //   agentState.lastUploadedFilesSnapshot.forEach((file) => {
        //     if (file.fileRefId) {
        //       fileRegistry.remove(file.fileRefId);
        //     }
        //   });
        // }

        // Clear the snapshot since message was successful
        agentState.lastUploadedFilesSnapshot = [];

        // Reject response if this request was cancelled/superseded by a new chat
        if (action.meta.requestId !== agentState.activeRequestId) {
          return;
        }

        // Clear active request ID
        agentState.activeRequestId = null;

        const currentConversationId = agentState.conversationId ?? null;

        // Reject response if conversation ID mismatch (prevents race conditions)
        if (
          currentConversationId &&
          targetConversationId &&
          currentConversationId !== targetConversationId
        ) {
          return;
        }

        if (response?.awaitingApproval) {
          // Flow is paused awaiting human approval — activate input without pushing a message
          agentState.flowExecution = agentState.flowExecution || createInitialFlowExecutionState();
          agentState.flowExecution.awaitingApproval = response.awaitingApproval;
          agentState.status = 'idle';
          agentState.error = null;
        } else if (response?.model === 'flow-generation-done') {
          // Flow generation stream complete — progress was dispatched per-event, no chat message needed
          if (!agentState.flowExecution) {
            agentState.flowExecution = createInitialFlowExecutionState();
          }
          agentState.flowExecution.createdFlowId = response?.flowId ?? null;
          agentState.flowExecution.createdFlowName = response?.flowName ?? null;
          agentState.status = 'succeeded';
          agentState.error = null;
        } else {
          const resolvedFlowStatus = String(response?.metadata?.flowStatus || '').trim();
          if (agentState.flowExecution && resolvedFlowStatus) {
            agentState.flowExecution.flowStatus = resolvedFlowStatus;
            if (resolvedFlowStatus !== 'running') {
              agentState.flowExecution.currentNode = '';
            }
          }
          agentState.messages.push({
            id: response?.id ?? generateId(),
            sender: 'agent',
            data: response?.content ?? '',
            model: response?.model ?? undefined,
            error: false,
            metadata: response?.metadata ?? undefined,
          });
          agentState.status = resolvedFlowStatus === 'failed' ? 'failed' : 'succeeded';
          agentState.error = null;
        }

        // Update conversationId when present to enable successive requests
        if (targetConversationId !== null) {
          agentState.conversationId = targetConversationId;
        }
      })
      .addCase(sendAgentMessage.rejected, (state, action) => {
        const {
          payload,
          meta: {
            arg: { agentId, message },
            aborted,
            requestId,
          },
          error,
        } = action;
        const agentState = ensureAgentState(state, agentId);

        // Only process if this is the active request
        if (requestId !== agentState.activeRequestId) {
          return;
        }

        // Clear active request ID
        agentState.activeRequestId = null;

        // If aborted, restore the message to currentQuery but keep the user message in chat
        if (aborted) {
          agentState.status = 'idle';
          agentState.currentQuery = message || '';
          agentState.currentUploadMessageId = null; // Clear upload tracking
          agentState.voiceSummary = null;

          // Mark any in-progress flow execution as cancelled so the
          // flow canvas stops showing nodes as still running.
          const flowExecution = agentState.flowExecution;
          if (flowExecution) {
            flowExecution.flowStatus = 'cancelled';
            flowExecution.currentNode = '';

            if (flowExecution.nodeStatuses && typeof flowExecution.nodeStatuses === 'object') {
              Object.keys(flowExecution.nodeStatuses).forEach((nodeId) => {
                if (flowExecution.nodeStatuses[nodeId] === 'Executing') {
                  flowExecution.nodeStatuses[nodeId] = 'Stopped';
                }
              });
            }
          }

          // Restore uploaded files from snapshot (preserves fileRefIds for preview)
          if (
            agentState.lastUploadedFilesSnapshot &&
            agentState.lastUploadedFilesSnapshot.length > 0
          ) {
            agentState.uploadedFiles = agentState.lastUploadedFilesSnapshot;
            agentState.lastUploadedFilesSnapshot = []; // Clear snapshot after restoration
          }

          // Mark the last user message as aborted
          if (agentState.messages.length > 0) {
            const lastMessage = agentState.messages[agentState.messages.length - 1];
            if (lastMessage.sender === 'user') {
              lastMessage.aborted = true;
            }
          }
          return;
        }

        const errorMessage =
          payload?.error ?? error?.message ?? 'Something went wrong. Please try again.';
        const isCreateFlowGenerationError =
          action.meta?.arg?.agent?.isFlow === true &&
          action.meta?.arg?.agent?.flowChatMode === 'create' &&
          payload?.isFlowGenerationError === true;

        agentState.currentUploadMessageId = null; // Clear upload tracking
        agentState.status = 'failed';
        agentState.error = errorMessage;

        if (!isCreateFlowGenerationError) {
          agentState.messages.push({
            id: generateId(),
            sender: 'agent',
            data: errorMessage,
            model: undefined,
            error: true,
          });
        }
      })
      .addCase(resumeFlowExecution.pending, (state, action) => {
        const { agentId, inputValue } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);
        const flowExecution = agentState.flowExecution || createInitialFlowExecutionState();

        flowExecution.approvalActionPending = buildApprovalPendingState({
          executionId: action.meta.arg.executionId,
          nodeId: action.meta.arg.nodeId,
          actionType: normalizeApprovalActionType({ inputValue }),
          source: 'inline',
        });
        agentState.flowExecution = flowExecution;

        agentState.messages.push({
          id: generateId(),
          sender: 'user',
          data: inputValue || '',
          model: null,
          error: false,
        });
        agentState.status = 'loading';
        agentState.error = null;
      })
      .addCase(resumeFlowExecution.fulfilled, (state, action) => {
        const { agentId, awaitingApproval = null } = action.payload;
        const { nodeId } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);
        if (agentState.flowExecution) {
          agentState.flowExecution.awaitingApproval = awaitingApproval;
          agentState.flowExecution.approvalActionPending = null;
          agentState.flowExecution.resolvedApproval = buildResolvedApprovalState({
            executionId: action.meta.arg.executionId,
            nodeId,
            actionType: normalizeApprovalActionType({ inputValue: action.meta.arg.inputValue }),
          });
          if (nodeId && agentState.flowExecution.nodeStatuses?.[nodeId] === 'Executing') {
            agentState.flowExecution.nodeStatuses[nodeId] = 'Completed';
          }
        }
        agentState.status = awaitingApproval ? 'idle' : 'succeeded';
      })
      .addCase(resumeFlowExecution.rejected, (state, action) => {
        const { agentId } = action.meta.arg;
        const { aborted } = action.meta;
        const agentState = ensureAgentState(state, agentId);
        if (agentState.flowExecution) {
          agentState.flowExecution.approvalActionPending = null;
        }
        if (aborted) {
          agentState.status = 'idle';
          return;
        }
        agentState.status = 'failed';
        agentState.messages.push({
          id: generateId(),
          sender: 'agent',
          data: '⚠️ Failed to submit response. Please try again.',
          model: 'flow',
          error: true,
        });
      })
      .addCase(uploadAgentFiles.pending, (state, action) => {
        const { agentId, files } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);
        agentState.fileUploadError = null;

        // Add files with uploading status (register files in registry)
        const fileEntries = files.map((file, index) => {
          const fileId = `${action.meta.requestId}-${index}-${file.name}`;
          const fileRefId = fileRegistry.register(file, fileId);
          return {
            id: fileId,
            name: file.name,
            size: file.size,
            type: file.type,
            status: 'uploading',
            progress: 0,
            fileMetadataId: null,
            error: null,
            fileRefId, // Store file registry ID instead of File object
          };
        });

        agentState.uploadedFiles = [...agentState.uploadedFiles, ...fileEntries];
      })
      .addCase(uploadAgentFiles.fulfilled, (state, action) => {
        const { agentId, files } = action.payload;
        const agentState = ensureAgentState(state, agentId);

        // Update files that were just uploaded (match by requestId prefix and name)
        const requestId = action.meta.requestId;
        files.forEach((uploadedFile) => {
          const index = agentState.uploadedFiles.findIndex(
            (f) =>
              f.id.startsWith(requestId + '-') &&
              f.status === 'uploading' &&
              f.name === uploadedFile.name
          );
          if (index !== -1) {
            // Update the existing file entry with upload results (preserve fileRefId)
            agentState.uploadedFiles[index] = {
              ...agentState.uploadedFiles[index],
              status: uploadedFile.status,
              fileMetadataId: uploadedFile.fileMetadataId,
              progress: 100,
              error: uploadedFile.error,
              preview: uploadedFile.preview, // Store preview data
              // fileRefId is already set from pending reducer
            };
          }
        });
        agentState.fileUploadError = null;
      })
      .addCase(uploadAgentFiles.rejected, (state, action) => {
        const { agentId, error } = action.payload || {};
        const agentState = ensureAgentState(state, agentId);
        agentState.fileUploadError = error || 'File upload failed';
        // Mark all uploading files as error
        agentState.uploadedFiles = agentState.uploadedFiles.map((f) => ({
          ...f,
          status: f.status === 'uploading' ? 'error' : f.status,
          error: error || 'Upload failed',
        }));
      })
      .addCase(checkFilesStatus.fulfilled, (state, action) => {
        const { agentId, statusResults } = action.payload;
        const agentState = ensureAgentState(state, agentId);
        // Update file statuses based on API response
        agentState.uploadedFiles = agentState.uploadedFiles.map((file) => {
          const statusInfo = statusResults.find((s) => s.file_metadata_id === file.fileMetadataId);
          if (statusInfo) {
            return {
              ...file,
              status: statusInfo.status === 'completed' ? 'completed' : 'processing',
              error: statusInfo.error_message || null,
            };
          }
          return file;
        });
      });
  },
});

export const {
  addUserMessage,
  addAgentMessage,
  addExecutionConversationMessage,
  recordFlowExecutionEvent,
  recordFlowGenerationEvent,
  setFlowApprovalActionPending,
  clearFlowApprovalActionPending,
  syncFlowApprovalFromNotification,
  completeExecutionConversationStream,
  addFlowNotification,
  addFlowNodeResult,
  appendNodePanel,
  addAgentStreamEvent,
  updateAgentStreamingMessage,
  updateFileUploadProgress,
  addErrorMessage,
  setCurrentQuery,
  setUploadingFiles,
  updateFilesUploadProgress,
  clearUploadedFiles,
  removeUploadedFile,
  setFileUploadError,
  setAgentConversationHistory,
  setFlowExecutionSnapshot,
  resetChat,
  stopMessage,
  setAgentConversationId,
  setVoiceSummary,
} = chatSlice.actions;

export default chatSlice.reducer;
