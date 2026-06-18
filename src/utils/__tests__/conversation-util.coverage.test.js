import { describe, expect, it } from 'vitest';

import {
  normalizeConversationMessages,
  getActiveConversationLabel,
  processConversationHistory,
} from '../conversation-util';

describe('normalizeConversationMessages - guards and content coercion', () => {
  it('returns [] for non-array messages', () => {
    expect(normalizeConversationMessages({ messages: 'nope' })).toEqual([]);
    expect(normalizeConversationMessages(undefined)).toEqual([]);
  });

  it('sorts by created_at when sequence is absent', () => {
    const result = normalizeConversationMessages({
      id: 'c',
      messages: [
        { id: 'b', role: 'assistant', content: 'second', created_at: '2026-01-02T00:00:00Z' },
        { id: 'a', role: 'user', message: 'first', created_at: '2026-01-01T00:00:00Z' },
      ],
    });
    expect(result.map((m) => m.id)).toEqual(['a', 'b']);
  });

  it('stringifies object content and drops empty/null array pieces', () => {
    const result = normalizeConversationMessages({
      id: 'c',
      messages: [{ id: 'm', role: 'assistant', content: [{ a: 1 }, '', null], sequence: 0 }],
    });
    expect(result).toHaveLength(1);
    expect(result[0].data).toBe('{"a":1}');
  });

  it('coerces non-string primitive content to a string', () => {
    const result = normalizeConversationMessages({
      id: 'c',
      messages: [{ id: 'm', role: 'assistant', content: 42, sequence: 0 }],
    });
    expect(result[0].data).toBe('42');
  });

  it('strips control markers and drops messages that become empty', () => {
    const result = normalizeConversationMessages({
      id: 'c',
      messages: [
        {
          id: 'm1',
          role: 'assistant',
          content: 'Done<FINAL_RESPONSE>STOP_TOOL_CALLS</FINAL_RESPONSE>   ',
          sequence: 0,
        },
        {
          id: 'm2',
          role: 'assistant',
          content: '<FINAL_RESPONSE>STOP_TOOL_CALLS</FINAL_RESPONSE>',
          sequence: 1,
        },
      ],
    });
    expect(result.map((m) => m.data)).toEqual(['Done']);
  });

  it('removes internal continuation_request user messages', () => {
    const result = normalizeConversationMessages({
      id: 'c',
      messages: [
        { id: 'u1', role: 'user', message: 'real', sequence: 0 },
        {
          id: 'u2',
          role: 'user',
          message: 'internal',
          sequence: 1,
          metadata: { continuation_request: true },
        },
      ],
    });
    expect(result.map((m) => m.data)).toEqual(['real']);
  });
});

describe('normalizeConversationMessages - reasoning extraction', () => {
  it('extracts reasoning from a fenced JSON block', () => {
    const result = normalizeConversationMessages({
      id: 'c',
      messages: [
        { id: 'u1', role: 'user', message: 'go', sequence: 0 },
        {
          id: 't1',
          role: 'agent',
          content: '```json\n{"reasoning":"because"}\n```',
          sequence: 1,
          metadata: { event_type: 'thinking', timestamp: 't' },
        },
      ],
    });
    const group = result.find((m) => m.type === 'REASONING-group');
    expect(group.eventGroupSteps[0].content).toBe('because');
  });

  it('extracts reasoning from a bare JSON object', () => {
    const result = normalizeConversationMessages({
      id: 'c',
      messages: [
        { id: 'u1', role: 'user', message: 'go', sequence: 0 },
        {
          id: 't1',
          role: 'agent',
          content: 'prefix {"reasoning":"deep"} suffix',
          sequence: 1,
          metadata: { eventType: 'thinking' },
        },
      ],
    });
    const group = result.find((m) => m.type === 'REASONING-group');
    expect(group.eventGroupSteps[0].content).toBe('deep');
  });

  it('falls back to original content when no reasoning JSON is present', () => {
    const result = normalizeConversationMessages({
      id: 'c',
      messages: [
        { id: 'u1', role: 'user', message: 'go', sequence: 0 },
        {
          id: 't1',
          role: 'agent',
          content: 'plain reasoning text',
          sequence: 1,
          metadata: { eventType: 'agent_thinking' },
        },
      ],
    });
    const group = result.find((m) => m.type === 'REASONING-group');
    expect(group.eventGroupSteps[0].content).toBe('plain reasoning text');
  });
});

describe('normalizeConversationMessages - tool grouping', () => {
  it('groups consecutive same-named tool events and formats combined JSON', () => {
    const result = normalizeConversationMessages({
      id: 'c',
      messages: [
        { id: 'u1', role: 'user', message: 'go', sequence: 0 },
        {
          id: 'tool1',
          role: 'tool',
          content: '{"result": {"ok": true}}',
          sequence: 1,
          metadata: { tool_name: 'search', timestamp: 't1' },
        },
        {
          id: 'tool2',
          role: 'tool',
          content: '```json\n{"value": 2}\n```',
          sequence: 2,
          metadata: { tool_name: 'search', timestamp: 't2' },
        },
      ],
    });
    const group = result.find((m) => m.type === 'TOOL_CALL-group');
    expect(group.eventGroupSteps).toHaveLength(1);
    expect(group.eventGroupSteps[0].title).toBe('search executed');
    expect(group.eventGroupSteps[0].content).toContain('```json');
  });

  it('joins non-JSON tool content as raw text', () => {
    const result = normalizeConversationMessages({
      id: 'c',
      messages: [
        { id: 'u1', role: 'user', message: 'go', sequence: 0 },
        {
          id: 'tool1',
          role: 'tool',
          content: 'plain tool output',
          sequence: 1,
          metadata: { tool_name: 'shell' },
        },
      ],
    });
    const group = result.find((m) => m.type === 'TOOL_CALL-group');
    expect(group.eventGroupSteps[0].content).toBe('plain tool output');
    expect(group.eventGroupSteps[0].title).toBe('shell executed');
  });

  it('splits tool events with different names into separate steps and defaults tool name', () => {
    const result = normalizeConversationMessages({
      id: 'c',
      messages: [
        { id: 'u1', role: 'user', message: 'go', sequence: 0 },
        { id: 'tool1', role: 'tool', content: '{"a":1}', sequence: 1, metadata: {} },
        {
          id: 'tool2',
          role: 'tool',
          content: '{"b":2}',
          sequence: 2,
          metadata: { tool_name: 'second' },
        },
      ],
    });
    const group = result.find((m) => m.type === 'TOOL_CALL-group');
    expect(group.eventGroupSteps.map((s) => s.title)).toEqual([
      'tool executed',
      'second executed',
    ]);
  });

  it('keeps a plain agent answer in place (AGENT_ANSWER branch)', () => {
    const result = normalizeConversationMessages({
      id: 'c',
      messages: [
        { id: 'u1', role: 'user', message: 'go', sequence: 0 },
        { id: 'a1', role: 'assistant', content: 'plain answer', sequence: 1 },
      ],
    });
    expect(result.map((m) => m.id)).toEqual(['u1', 'a1']);
  });
});

describe('getActiveConversationLabel and processConversationHistory edges', () => {
  it('returns null without a conversation id', () => {
    expect(getActiveConversationLabel(null, [])).toBeNull();
  });

  it('falls back to truncated id when no matching history text', () => {
    expect(getActiveConversationLabel('abcdef123456', [{ id: 'other', text: 'x' }])).toBe(
      'Conversation abcdef...'
    );
  });

  it('handles missing user filter and respects limit', () => {
    const conversations = [
      { id: '1', agent_id: 7, title: 'A', updated_at: '2026-01-02T00:00:00Z' },
      { id: '2', agent_id: 7, title: 'B', updated_at: '2026-01-03T00:00:00Z' },
      { id: '3', agent_id: 8, title: 'C', updated_at: '2026-01-04T00:00:00Z' },
    ];
    const result = processConversationHistory(conversations, '7', null, 1);
    expect(result).toEqual([{ id: '2', agent_id: 7, text: 'B' }]);
  });
});
