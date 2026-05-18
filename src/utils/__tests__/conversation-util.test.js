import { describe, expect, it } from 'vitest';

import {
  getActiveConversationLabel,
  normalizeConversationMessages,
  processConversationHistory,
} from '../conversation-util';

describe('conversation-util', () => {
  it('normalizes messages, deduplicates consecutive user entries, and groups events as accordions', () => {
    const payload = {
      id: 'conv-1',
      messages: [
        {
          id: 'm3',
          role: 'assistant',
          content: 'final A',
          sequence: 3,
          metadata: { event_type: 'final_response', model: 'x' },
        },
        {
          id: 'm1',
          role: 'user',
          message: 'hello {{name}}',
          sequence: 1,
        },
        {
          id: 'm2',
          role: 'user',
          message: 'hello {{name}}',
          sequence: 2,
        },
        {
          id: 'm4',
          role: 'assistant',
          content: 'intermediate',
          sequence: 4,
          metadata: { event_type: 'thinking' },
        },
        {
          id: 'm5',
          role: 'user',
          message: ['next question', { nested: true }],
          sequence: 5,
        },
        {
          id: 'm6',
          role: 'assistant',
          content: 'final B',
          sequence: 6,
          metadata: { event_type: 'final_response' },
        },
      ],
    };

    const result = normalizeConversationMessages(payload);

    // m1: original user message (m2 deduped as consecutive duplicate)
    // REASONING-group: m4 thinking event grouped as accordion under m1
    // m3: final_response associated with m1
    // m5-0: first content piece of m5's array message
    // m5-1: second content piece of m5's array message
    // m6: final_response associated with m5-1 (last user message before it)
    expect(result).toEqual([
      expect.objectContaining({ id: 'm1', sender: 'user', data: 'hello /name' }),
      expect.objectContaining({ type: 'REASONING-group', eventType: 'REASONING' }),
      expect.objectContaining({ id: 'm3', sender: 'agent', role: 'assistant', data: 'final A' }),
      expect.objectContaining({ id: 'm5-0', sender: 'user', data: 'next question' }),
      expect.objectContaining({ id: 'm5-1', sender: 'user', data: '{"nested":true}' }),
      expect.objectContaining({ id: 'm6', sender: 'agent', role: 'assistant', data: 'final B' }),
    ]);
  });

  it('returns empty array when conversation payload is invalid', () => {
    expect(normalizeConversationMessages(null)).toEqual([]);
    expect(normalizeConversationMessages({ messages: null })).toEqual([]);
  });

  it('builds active conversation labels from history text or id fallback', () => {
    const history = [{ id: 'conv-1234567', text: 'Quarterly review' }];

    expect(getActiveConversationLabel('conv-1234567', history)).toBe('Quarterly review');
    expect(getActiveConversationLabel('abcdef123456', history)).toBe('Conversation abcdef...');
    expect(getActiveConversationLabel('', history)).toBeNull();
  });

  it('filters, sorts, limits, and maps conversation history', () => {
    const conversations = [
      {
        id: '1',
        agent_id: 'agent-a',
        user_id: 'u-1',
        title: 'Newest',
        updated_at: '2026-04-20T10:00:00Z',
      },
      {
        id: '2',
        agent_id: 'agent-a',
        user_id: 'u-1',
        created_at: '2026-04-19T10:00:00Z',
      },
      {
        id: '3',
        agent_id: 'agent-a',
        user_id: 'u-2',
        title: 'Other user',
        updated_at: '2026-04-21T10:00:00Z',
      },
      {
        id: '4',
        agent_id: 'agent-b',
        user_id: 'u-1',
        title: 'Other agent',
      },
    ];

    expect(processConversationHistory(conversations, 'agent-a', 'u-1', 2)).toEqual([
      { id: '1', agent_id: 'agent-a', text: 'Newest' },
      { id: '2', agent_id: 'agent-a', text: 'New Chat' },
    ]);

    expect(processConversationHistory(conversations, 'agent-a', null, 5)).toEqual([
      { id: '3', agent_id: 'agent-a', text: 'Other user' },
      { id: '1', agent_id: 'agent-a', text: 'Newest' },
      { id: '2', agent_id: 'agent-a', text: 'New Chat' },
    ]);
  });
});
