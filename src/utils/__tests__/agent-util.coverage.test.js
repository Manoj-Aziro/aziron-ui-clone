import { describe, expect, it } from 'vitest';

import {
  formatCreatedDate,
  resolveAgentStreamContent,
  resolveAgentStreamEventType,
  resolveAgentStreamPayload,
} from '../agent-util';

describe('agent-util resolveAgentStreamPayload', () => {
  it.each([
    [{ chunk: { a: 1 } }, { a: 1 }],
    [{ chunk: 'string-not-object' }, { chunk: 'string-not-object' }],
    [
      { chunk: null, foo: 'bar' },
      { chunk: null, foo: 'bar' },
    ],
    [{ foo: 'bar' }, { foo: 'bar' }],
    [null, null],
    [undefined, undefined],
  ])('returns the chunk only when it is an object (%#)', (event, expected) => {
    expect(resolveAgentStreamPayload(event)).toEqual(expected);
  });
});

describe('agent-util resolveAgentStreamEventType', () => {
  it('prefers payload.event_type', () => {
    expect(resolveAgentStreamEventType({ chunk: { event_type: 'evt' } })).toBe('evt');
  });

  it('falls back to payload.type', () => {
    expect(resolveAgentStreamEventType({ chunk: { type: 'typ' } })).toBe('typ');
  });

  it('falls back to event.event_type when payload has none', () => {
    expect(resolveAgentStreamEventType({ event_type: 'top-evt' }, { other: 1 })).toBe('top-evt');
  });

  it('falls back to event.type when payload and event_type missing', () => {
    expect(resolveAgentStreamEventType({ type: 'top-type' }, {})).toBe('top-type');
  });

  it('returns empty string when nothing resolves', () => {
    expect(resolveAgentStreamEventType({}, {})).toBe('');
    expect(resolveAgentStreamEventType(undefined)).toBe('');
  });
});

describe('agent-util resolveAgentStreamContent', () => {
  it('prefers payload.content string', () => {
    expect(resolveAgentStreamContent({ chunk: { content: 'payload-content' } })).toBe(
      'payload-content'
    );
  });

  it('falls back to event.content when payload.content is not a string', () => {
    expect(resolveAgentStreamContent({ content: 'event-content' }, { content: 99 })).toBe(
      'event-content'
    );
  });

  it('falls back to payload.message', () => {
    expect(resolveAgentStreamContent({ chunk: { message: 'payload-message' } })).toBe(
      'payload-message'
    );
  });

  it('falls back to event.message', () => {
    expect(resolveAgentStreamContent({ message: 'event-message' }, { message: 12 })).toBe(
      'event-message'
    );
  });

  it('returns empty string when nothing resolves', () => {
    expect(resolveAgentStreamContent({})).toBe('');
    expect(resolveAgentStreamContent(undefined)).toBe('');
  });
});

describe('agent-util formatCreatedDate', () => {
  it('returns null for falsy values', () => {
    expect(formatCreatedDate(null)).toBeNull();
    expect(formatCreatedDate(undefined)).toBeNull();
    expect(formatCreatedDate('')).toBeNull();
    expect(formatCreatedDate(0)).toBeNull();
  });

  it('returns null for invalid date strings', () => {
    expect(formatCreatedDate('not-a-date')).toBeNull();
    expect(formatCreatedDate('hello world')).toBeNull();
  });

  it('formats a valid ISO date string into en-GB format', () => {
    const result = formatCreatedDate('2024-01-15T10:00:00Z');
    expect(result).toMatch(/15/);
    expect(result).toMatch(/Jan/);
    expect(result).toMatch(/2024/);
  });

  it('formats a valid Date timestamp number', () => {
    const result = formatCreatedDate(Date.UTC(2023, 11, 25, 12));
    expect(result).toMatch(/Dec/);
    expect(result).toMatch(/2023/);
  });
});
