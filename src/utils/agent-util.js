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

export function formatCreatedDate(value) {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
