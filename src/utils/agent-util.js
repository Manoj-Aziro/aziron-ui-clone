export const resolveAgentStreamPayload = (event) =>
  event?.chunk && typeof event.chunk === 'object' ? event.chunk : event;

export const resolveAgentStreamEventType = (event, payload = resolveAgentStreamPayload(event)) =>
  payload?.event_type || payload?.type || event?.event_type || event?.type || '';

export const resolveAgentStreamContent = (event, payload = resolveAgentStreamPayload(event)) => {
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
