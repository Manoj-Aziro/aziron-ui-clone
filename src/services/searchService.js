import apiClient, { authFetch, getValidAccessToken } from '@/lib/apiClient';
import { joinBackendUrl } from '@/lib/backendUrl';
import { API_ENDPOINTS } from '@/constants';
import { mergeStreamText } from '@/utils/mergeStreamText';

const DEFAULT_SEARCH_PAYLOAD = {
  stream_direct_response: true,
};

const FLOW_STREAM_EVENT_TYPES = new Set([
  'subscription_started',
  'flow_event',
  'flow_execution_started',
  'flow_started',
  'flow_completed',
  'flow_failed',
  'flow_error',
  'node_started',
  'node_completed',
  'node_failed',
  'node_error',
  'node_skipped',
  'input_required',
  'approval_requested',
]);

const parseJsonSafe = (value) => {
  if (typeof value !== 'string') {
    return null;
  }
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const createSearchUrl = () => joinBackendUrl(API_ENDPOINTS.SEARCH.MESSAGE);

const resolveChunkPayload = (event) =>
  event?.chunk && typeof event.chunk === 'object' ? event.chunk : event;

const resolveEventType = (event, chunkPayload) =>
  chunkPayload?.event_type || chunkPayload?.type || event?.event_type || event?.type || '';

const resolveDeltaContent = (event, chunkPayload) => {
  if (typeof chunkPayload?.content === 'string') {
    return chunkPayload.content;
  }
  if (typeof event?.content === 'string') {
    return event.content;
  }
  return '';
};

const resolveFlowEventPayload = (event, eventType) => {
  const nestedFlowEvent = event?.metadata?.flow_event;
  if (nestedFlowEvent && typeof nestedFlowEvent === 'object') {
    return nestedFlowEvent;
  }

  if (FLOW_STREAM_EVENT_TYPES.has(eventType)) {
    return event;
  }

  return null;
};

const toErrorMessage = (status, responseText) => {
  const parsed = parseJsonSafe(responseText);
  return (
    parsed?.message ||
    parsed?.error ||
    `Search request failed with status ${status}. Please try again.`
  );
};

const postMessageWithStreaming = async ({ payload, token, signal, onChunk }) => {
  const authToken = token || (await getValidAccessToken());

  if (!authToken) {
    throw new Error('Missing authentication token');
  }

  const requestPayload = {
    ...payload,
    debugToken: authToken,
  };

  const response = await authFetch(createSearchUrl(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify(requestPayload),
    signal,
  });

  if (!response.ok) {
    const responseText = await response.text();
    throw new Error(toErrorMessage(response.status, responseText));
  }

  if (!response.body || typeof response.body.getReader !== 'function') {
    const fallback = await response.text();
    return parseJsonSafe(fallback) ?? { content: fallback };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let rawBody = '';
  let sawSseData = false;
  let fullContent = '';
  let messageId = null;
  let model = null;
  let conversationId = null;
  let usage = null;
  let metadata = null;

  const processLine = (line) => {
    const trimmedLine = line.trim();
    if (!trimmedLine || trimmedLine.startsWith(':')) {
      return;
    }

    if (!trimmedLine.startsWith('data:')) {
      return;
    }

    sawSseData = true;
    const dataStr = trimmedLine.slice(5).trim();
    if (!dataStr || dataStr === '[DONE]') {
      return;
    }

    const parsedEvent = parseJsonSafe(dataStr);
    if (!parsedEvent) {
      return;
    }

    const chunkPayload = resolveChunkPayload(parsedEvent);
    const eventType = resolveEventType(parsedEvent, chunkPayload);
    const flowEventPayload = resolveFlowEventPayload(parsedEvent, eventType);

    // Route thinking and tool events to onChunk as stream events — do not accumulate their content
    if (
      eventType === 'thinking' ||
      eventType === 'tool_execution_start' ||
      eventType === 'tool_execution_complete'
    ) {
      if (typeof onChunk === 'function') {
        onChunk({
          isStreamEvent: true,
          eventType,
          id: parsedEvent.id,
          content: parsedEvent.content || '',
          metadata: parsedEvent.metadata || {},
          timestamp: parsedEvent.timestamp,
          raw: parsedEvent,
        });
      }
      return;
    }

    // Embedded flow execution events are structured progress metadata. Surface them
    // separately so callers can render flow progress without creating empty bubbles.
    if (flowEventPayload) {
      if (typeof onChunk === 'function') {
        onChunk({
          isFlowEvent: true,
          eventType,
          id: parsedEvent.id,
          metadata: parsedEvent.metadata || {},
          timestamp: parsedEvent.timestamp,
          raw: parsedEvent,
          flowEvent: flowEventPayload,
        });
      }
      return;
    }

    // voice_summary is meant for talk-back/TTS only and should not pollute the
    // accumulated final assistant response content.
    if (eventType === 'voice_summary') {
      if (typeof onChunk === 'function') {
        onChunk({
          id: chunkPayload?.id || parsedEvent?.id || messageId,
          delta: resolveDeltaContent(parsedEvent, chunkPayload),
          content: resolveDeltaContent(parsedEvent, chunkPayload),
          model: chunkPayload?.model || parsedEvent?.model || model,
          conversationId:
            chunkPayload?.conversation_id || parsedEvent?.conversation_id || conversationId,
          usage: chunkPayload?.usage || parsedEvent?.usage || usage,
          metadata: chunkPayload?.metadata || parsedEvent?.metadata || metadata,
          eventType,
          raw: parsedEvent,
        });
      }
      return;
    }

    // stream_complete is metadata-only — capture conversationId but don't emit a chunk
    if (eventType === 'stream_complete') {
      messageId = parsedEvent?.id || messageId;
      conversationId =
        parsedEvent?.metadata?.conversation_id || parsedEvent?.conversation_id || conversationId;
      return;
    }

    const delta = resolveDeltaContent(parsedEvent, chunkPayload);

    fullContent = mergeStreamText(fullContent, delta);

    messageId = chunkPayload?.id || parsedEvent?.id || messageId;
    model = chunkPayload?.model || parsedEvent?.model || model;
    conversationId =
      chunkPayload?.conversation_id || parsedEvent?.conversation_id || conversationId;
    usage = chunkPayload?.usage || parsedEvent?.usage || usage;
    metadata = chunkPayload?.metadata || parsedEvent?.metadata || metadata;

    if (typeof onChunk === 'function') {
      onChunk({
        id: messageId,
        delta,
        content: fullContent,
        model,
        conversationId,
        usage,
        metadata,
        raw: parsedEvent,
      });
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    const decoded = decoder.decode(value, { stream: true });
    rawBody += decoded;
    buffer += decoded;

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    lines.forEach(processLine);
  }

  const finalDecoded = decoder.decode();
  if (finalDecoded) {
    rawBody += finalDecoded;
    buffer += finalDecoded;
  }
  if (buffer.trim()) {
    processLine(buffer);
  }

  if (!sawSseData) {
    return parseJsonSafe(rawBody.trim()) ?? { content: rawBody };
  }

  return {
    id: messageId,
    content: fullContent || '',
    model,
    usage,
    metadata,
    conversation_id: conversationId,
    streaming: true,
  };
};

export async function sendMessage(payload, options = {}) {
  const requestBody = {
    ...DEFAULT_SEARCH_PAYLOAD,
    ...(payload ?? {}),
  };

  if (!requestBody.stream_direct_response) {
    const response = await apiClient.post(API_ENDPOINTS.SEARCH.MESSAGE, requestBody);
    return response?.data ?? response;
  }

  return postMessageWithStreaming({
    payload: requestBody,
    token: options?.token,
    signal: options?.signal,
    onChunk: options?.onChunk,
  });
}

export default { sendMessage };
