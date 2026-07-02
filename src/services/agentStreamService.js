import { authFetch, getValidAccessToken } from '@/lib/apiClient';
import { joinBackendUrl } from '@/lib/backendUrl';
import { mergeStreamText } from '@/utils/mergeStreamText';
import {
  resolveAgentStreamContent,
  resolveAgentStreamEventType,
  resolveAgentStreamPayload,
} from '@/utils/agent-util';

const AGENT_STATUS_EVENT_TYPES = new Set([
  'thinking',
  'agent_thinking',
  'tool_execution_start',
  'tool_start',
  'tool_execution_complete',
  'tool_complete',
  'vector_search_start',
  'vector_search_progress',
  'vector_search_complete',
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

const createAgentStreamUrl = (agentId, conversationId) => {
  const basePath = `/api/v1/agents/${encodeURIComponent(agentId)}/stream`;
  return joinBackendUrl(
    conversationId ? `${basePath}/${encodeURIComponent(conversationId)}` : basePath
  );
};

const normalizeAgentEventType = (eventType) => {
  if (eventType === 'agent_thinking') return 'thinking';
  if (eventType === 'tool_start') return 'tool_execution_start';
  if (eventType === 'tool_complete') return 'tool_execution_complete';
  return eventType;
};

const toErrorMessage = (status, responseText) => {
  const parsed = parseJsonSafe(responseText);
  return (
    parsed?.message ||
    parsed?.error ||
    `Agent streaming failed with status ${status}. Please try again.`
  );
};

export async function sendAgentStreamMessage(
  {
    agentId,
    message,
    conversationId = null,
    webSearchEnabled,
    databaseIds = [],
    vectordbCollections = [],
    voiceMode = false,
    source = '',
  },
  options = {}
) {
  const authToken = options?.token || (await getValidAccessToken());

  if (!authToken) {
    throw new Error('Missing authentication token');
  }

  if (!agentId) {
    throw new Error('Missing agent id');
  }

  const requestBody = {
    message,
    stream: true,
    ...(source && { source }),
    ...(voiceMode && { voice_mode: true }),
    ...(typeof webSearchEnabled === 'boolean' && {
      web_search_enabled: webSearchEnabled,
    }),
    ...(Array.isArray(databaseIds) && databaseIds.length > 0 && { database_ids: databaseIds }),
    ...(Array.isArray(vectordbCollections) &&
      vectordbCollections.length > 0 && {
        vectordb_collections: vectordbCollections,
      }),
  };

  const response = await authFetch(createAgentStreamUrl(agentId, conversationId), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify(requestBody),
    signal: options?.signal,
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
  let sawStreamData = false;
  let fullContent = '';
  let messageId = null;
  let model = null;
  let agentConversationId = conversationId || null;
  let usage = null;
  let metadata = null;

  const emitChunk = (chunk) => {
    if (typeof options?.onChunk === 'function') {
      options.onChunk(chunk);
    }
  };

  const processLine = (line) => {
    const trimmedLine = line.trim();
    if (!trimmedLine || trimmedLine.startsWith(':')) {
      return;
    }

    let dataStr = trimmedLine;
    if (trimmedLine.startsWith('data:')) {
      dataStr = trimmedLine.slice(5).trim();
    } else if (trimmedLine === '[DONE]') {
      return;
    } else if (!trimmedLine.startsWith('{')) {
      return;
    }

    sawStreamData = true;
    if (!dataStr || dataStr === '[DONE]') {
      return;
    }

    const parsedEvent = parseJsonSafe(dataStr);
    if (!parsedEvent) {
      return;
    }

    const chunkPayload = resolveAgentStreamPayload(parsedEvent);
    const rawEventType = resolveAgentStreamEventType(parsedEvent, chunkPayload);
    const eventType = normalizeAgentEventType(rawEventType);
    const streamConversationId =
      chunkPayload?.conversation_id ||
      parsedEvent?.conversation_id ||
      parsedEvent?.metadata?.conversation_id ||
      null;

    if (streamConversationId) {
      agentConversationId = streamConversationId;
    }

    if (eventType === 'create_conversation' || eventType === 'stream_complete') {
      return;
    }

    if (eventType === 'error' || parsedEvent.error) {
      throw new Error(parsedEvent.error || resolveAgentStreamContent(parsedEvent, chunkPayload));
    }

    if (chunkPayload?.id || parsedEvent?.id) {
      messageId = chunkPayload?.id || parsedEvent.id;
    }
    if (chunkPayload?.model || parsedEvent?.model) {
      model = chunkPayload?.model || parsedEvent.model;
    }
    if (chunkPayload?.usage || parsedEvent?.usage) {
      usage = chunkPayload?.usage || parsedEvent.usage;
    }
    if (chunkPayload?.metadata || parsedEvent?.metadata) {
      metadata = chunkPayload?.metadata || parsedEvent.metadata;
    }

    const chunkContent = resolveAgentStreamContent(parsedEvent, chunkPayload);

    if (eventType === 'voice_summary') {
      emitChunk({
        id: messageId,
        eventType,
        content: chunkContent,
        model,
        conversationId: agentConversationId,
        usage,
        metadata,
        raw: parsedEvent,
      });
      return;
    }

    if (AGENT_STATUS_EVENT_TYPES.has(rawEventType) || AGENT_STATUS_EVENT_TYPES.has(eventType)) {
      emitChunk({
        isStreamEvent: true,
        eventType,
        id: messageId || parsedEvent?.id,
        content: chunkContent,
        metadata: metadata || {},
        timestamp: parsedEvent?.timestamp,
        raw: parsedEvent,
      });
      return;
    }

    fullContent = mergeStreamText(fullContent, chunkContent);

    emitChunk({
      id: messageId,
      delta: chunkContent,
      content: fullContent,
      model,
      conversationId: agentConversationId,
      usage,
      metadata,
      raw: parsedEvent,
    });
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

  if (!sawStreamData) {
    return parseJsonSafe(rawBody.trim()) ?? { content: rawBody };
  }

  return {
    id: messageId,
    content: fullContent || '',
    model,
    usage,
    metadata,
    conversation_id: agentConversationId,
    streaming: true,
  };
}

export default { sendAgentStreamMessage };
