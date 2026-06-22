/**
 * Mock SSE body builders for ChatStatusAccordion E2E tests.
 *
 * The agent stream endpoint returns newline-delimited JSON events prefixed with
 * "data: ". Each event has an `event_type` field that the Redux thunk inspects
 * to decide how to update state.
 *
 * Key constraints (from agentChatSlice.js addAgentStreamEvent):
 *   - `content` must be non-empty or the event is silently ignored
 *   - `tool_name` is read from event.tool_name directly
 *   - create_conversation sets the Redux conversationId
 *   - agent_response_complete finalises the assistant message
 */

const sseEvent = (obj) => `data: ${JSON.stringify(obj)}\n\n`;

export function buildReasoningSSE(convId = 'e2e-conv-r1') {
  return [
    sseEvent({ event_type: 'create_conversation', conversation_id: convId }),
    sseEvent({ event_type: 'thinking', content: 'Reasoning step one.', id: 'r1' }),
    sseEvent({ event_type: 'thinking', content: 'Reasoning step two.', id: 'r2' }),
    sseEvent({ event_type: 'agent_response_complete', content: 'Done reasoning.' }),
  ].join('');
}

export function buildToolCallSSE(convId = 'e2e-conv-t1') {
  return [
    sseEvent({ event_type: 'create_conversation', conversation_id: convId }),
    sseEvent({ event_type: 'tool_execution_start',    content: '{}', tool_name: 'web_search', id: 'ts1' }),
    sseEvent({ event_type: 'tool_execution_complete', content: '{"result":"data found"}', tool_name: 'web_search', id: 'tc1' }),
    sseEvent({ event_type: 'agent_response_complete', content: 'Tool answer here.' }),
  ].join('');
}

export function buildCombinedSSE(convId = 'e2e-conv-c1') {
  return [
    sseEvent({ event_type: 'create_conversation', conversation_id: convId }),
    sseEvent({ event_type: 'thinking', content: 'Thinking first.', id: 'rt1' }),
    sseEvent({ event_type: 'tool_execution_start',    content: '{}', tool_name: 'search', id: 'ts1' }),
    sseEvent({ event_type: 'tool_execution_complete', content: '{"result":"ok"}', tool_name: 'search', id: 'tc1' }),
    sseEvent({ event_type: 'agent_response_complete', content: 'Combined answer.' }),
  ].join('');
}
