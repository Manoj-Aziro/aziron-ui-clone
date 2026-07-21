import {
  resolveAgentStreamContent,
  resolveAgentStreamEventType,
  resolveAgentStreamPayload,
} from './agent-util';
import { resolveFlowEventType } from './flow-util';
import { findRawSources } from './source-citations';

export const AGENT_STREAM_EVENT_TYPES = new Set([
  'thinking',
  'agent_thinking',
  'tool_execution_start',
  'tool_execution_complete',
  'vector_search_start',
  'vector_search_progress',
  'vector_search_complete',
]);

export const AGENT_FINAL_EVENT_TYPES = new Set(['agent_response_complete', 'final_response']);

// Metadata-only lifecycle events. They carry the conversation id but have no
// user-facing content — they must never be rendered as agent text.
export const CONVERSATION_META_EVENT_TYPES = new Set(['create_conversation', 'stream_complete']);

export const FLOW_EXECUTION_EVENT_TYPES = new Set([
  'node_started',
  'node_progress',
  'node_completed',
  'node_failed',
  'node_error',
  'flow_started',
  'flow_progress',
  'flow_completed',
  'flow_failed',
  'flow_error',
  'input_required',
  'notification',
  'resume_json_preview',
]);

/**
 * Extract the SSE `data:` payload from a raw line.
 * Returns `null` for empty, comment, or [DONE] lines.
 */
export const parseSseDataLine = (line) => {
  if (!line || !line.trim() || line.startsWith(':')) {
    return null;
  }

  const trimmed = line.trim();
  if (trimmed === '[DONE]') {
    return null;
  }

  if (trimmed.startsWith('data:')) {
    return trimmed.substring(5).trim();
  }

  if (!trimmed.startsWith('{')) {
    return null;
  }

  return trimmed;
};

/**
 * Decode a chunk of the response body and split it into complete SSE lines.
 * Returns `{ lines, buffer }` where `buffer` is the incomplete trailing data.
 */
export const splitSseLines = (chunk, decoder, buffer = '') => {
  const text = decoder.decode(chunk, { stream: true });
  const combined = buffer + text;
  const lines = combined.split('\n');
  const nextBuffer = lines.pop() || '';
  return { lines, buffer: nextBuffer };
};

/**
 * Parse a single SSE data payload into a structured event.
 * Returns `null` when the payload cannot be parsed.
 */
export const parseStreamEvent = (data) => {
  if (!data) return null;

  try {
    const parsed = JSON.parse(data);
    const payload = resolveAgentStreamPayload(parsed);
    const eventType = resolveAgentStreamEventType(parsed, payload);
    const flowEventType = resolveFlowEventType(parsed);
    const content = resolveAgentStreamContent(parsed, payload);

    return {
      raw: parsed,
      payload,
      eventType,
      flowEventType,
      content,
      conversationId:
        payload?.conversation_id ||
        parsed?.conversation_id ||
        parsed?.metadata?.conversation_id ||
        null,
      messageId: payload?.id || parsed?.id || null,
      model: payload?.model || parsed?.model || null,
      usage: payload?.usage || parsed?.usage || null,
      generatedImage:
        parsed?.metadata?.generated_image || payload?.metadata?.generated_image || null,
      sources:
        findRawSources(parsed?.metadata) ||
        findRawSources(payload?.metadata) ||
        findRawSources(parsed) ||
        findRawSources(payload),
      executionId: parsed?.execution_id || parsed?.event?.execution_id || null,
      status: parsed?.status || parsed?.event?.status || null,
    };
  } catch (error) {
    return { parseError: error, rawData: data };
  }
};

/**
 * Classify a parsed stream event into the high-level category used by the UI.
 */
export const classifyStreamEvent = (event) => {
  if (!event || event.parseError) {
    return 'unknown';
  }

  if (event.eventType === 'voice_summary') {
    return 'voice_summary';
  }

  // Conversation lifecycle metadata (create_conversation / stream_complete):
  // capture the id, never display. Checked before the agent_final / agent_chunk
  // fallbacks so a `done: true` or content-bearing payload can't leak as text.
  if (CONVERSATION_META_EVENT_TYPES.has(event.eventType)) {
    return 'conversation_meta';
  }

  if (AGENT_STREAM_EVENT_TYPES.has(event.eventType)) {
    return 'agent_stream_event';
  }

  if (AGENT_FINAL_EVENT_TYPES.has(event.eventType) || event.raw?.done === true) {
    return 'agent_final';
  }

  if (event.eventType === 'error' || event.raw?.error) {
    return 'error';
  }

  if (event.flowEventType && FLOW_EXECUTION_EVENT_TYPES.has(event.flowEventType)) {
    return 'flow_execution_event';
  }

  if (event.raw?.type === 'notification') {
    return 'flow_notification';
  }

  if (event.content) {
    return 'agent_chunk';
  }

  return 'unknown';
};

/**
 * Build a stream-event message block from an agent streaming event.
 */
export const buildAgentStreamBlock = (event, requestId) => {
  const metadata = {
    eventType: event.eventType,
    visualStatus: event.raw?.visual_status,
    progressPct: event.raw?.progress_pct,
    eventContext: event.raw?.event_context,
    timestamp: event.raw?.timestamp || new Date().toISOString(),
    requestId,
  };

  if (event.eventType === 'tool_execution_start' || event.eventType === 'tool_execution_complete') {
    metadata.tool_name =
      event.raw?.metadata?.tool_name || event.raw?.tool_name || extractToolName(event.content);
  }

  return {
    id: event.raw?.card_id || event.raw?.id || `${event.eventType}-${Date.now()}`,
    sender: 'agent',
    data: event.content || '',
    model: 'stream-event',
    error: false,
    metadata,
  };
};

function extractToolName(content) {
  if (typeof content !== 'string') return undefined;

  try {
    let contentToParse = content;
    if (contentToParse.includes('```')) {
      const jsonMatch = contentToParse.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (jsonMatch && jsonMatch[1]) {
        contentToParse = jsonMatch[1].trim();
      }
    }

    const parsed = JSON.parse(contentToParse);
    return (
      parsed.tool_name ||
      parsed.metadata?.tool_name ||
      parsed.result?.tool_name ||
      parsed.result?.metadata?.tool_name
    );
  } catch {
    return undefined;
  }
}

/**
 * Normalize a flow progress event for the `upsertFlowProgressEvent` reducer.
 */
export const parseNodeOutputPayload = (value) => {
  if (!value) return null;
  if (typeof value === 'object') return value;
  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!(trimmed.startsWith('{') || trimmed.startsWith('['))) return null;

  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
};

export const buildFlowProgressDisplayEvent = (event) => {
  const raw = event.raw || {};
  const eventData = raw.event || raw;

  const nodeId = eventData.node_id || '';
  const nodeName = eventData.node_name || '';
  const nodeType = eventData.node_type || '';
  const status =
    eventData.status ||
    (event.flowEventType === 'node_completed' || event.flowEventType === 'flow_completed'
      ? 'completed'
      : 'running');

  return {
    id: `${nodeId || raw.execution_id || 'flow'}-${event.flowEventType || 'progress'}`,
    nodeId,
    nodeName,
    nodeType,
    title: nodeName || nodeType || event.flowEventType,
    status,
    timestamp: raw.timestamp || new Date().toISOString(),
    progress: raw.status?.progress || event.status?.progress || null,
    raw,
  };
};
