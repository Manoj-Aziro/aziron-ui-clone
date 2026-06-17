import { describe, expect, it, vi } from 'vitest';

import {
  getActiveConversationLabel,
  normalizeConversationMessages,
  processConversationHistory,
} from '../conversation-util';

/**
 * Complementary coverage cases for conversation-util.
 * These target branches NOT exercised by conversation-util.test.js:
 *  - extractReasoning (JSON code-fence, raw JSON object, parse-failure, non-string)
 *  - tool-call grouping (role:'tool') with JSON `result`, code fences, raw text,
 *    consecutive same-tool grouping and tool_name fallback
 *  - regular agent answer path (not thinking/tool/final)
 *  - thinking via metadata.eventType variants ('thinking' / 'agent_thinking')
 *  - stringify error path & non-string/non-object scalar content coercion
 *  - created_at sorting fallback, FINAL_RESPONSE marker stripping
 *  - continuation_request internal-message filtering
 *  - processConversationHistory created_at sort fallback & default args
 */
describe('conversation-util (complementary coverage)', () => {
  it('groups a thinking event and extracts reasoning from a JSON code fence', () => {
    const payload = {
      id: 'c-fence',
      messages: [
        { id: 'u1', role: 'user', message: 'do it', sequence: 1 },
        {
          id: 't1',
          role: 'assistant',
          sequence: 2,
          metadata: { event_type: 'thinking', timestamp: 't-100' },
          content: 'Some preamble\n```json\n{"reasoning":"because reasons"}\n```\ntail',
        },
      ],
    };

    const result = normalizeConversationMessages(payload);
    const group = result.find((m) => m.type === 'REASONING-group');
    expect(group).toBeTruthy();
    expect(group.eventGroupSteps).toHaveLength(1);
    expect(group.eventGroupSteps[0].content).toBe('because reasons');
    expect(group.eventGroupSteps[0].timestamp).toBe('t-100');
    expect(group.id).toBe('REASONING-group-0-t1');
  });

  it('extracts reasoning from a raw JSON object (no code fence)', () => {
    const payload = {
      id: 'c-raw',
      messages: [
        { id: 'u1', role: 'user', message: 'go', sequence: 1 },
        {
          id: 't1',
          role: 'assistant',
          sequence: 2,
          metadata: { eventType: 'agent_thinking' },
          content: 'prefix {"reasoning":"raw object reasoning"} suffix',
        },
      ],
    };

    const result = normalizeConversationMessages(payload);
    const group = result.find((m) => m.type === 'REASONING-group');
    expect(group.eventGroupSteps[0].content).toBe('raw object reasoning');
  });

  it('returns original content when reasoning extraction finds no usable JSON', () => {
    const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});
    const payload = {
      id: 'c-plain',
      messages: [
        { id: 'u1', role: 'user', message: 'go', sequence: 1 },
        {
          id: 't1',
          role: 'assistant',
          sequence: 2,
          metadata: { eventType: 'thinking' },
          content: 'thinking out loud {not: valid json}',
        },
      ],
    };

    const result = normalizeConversationMessages(payload);
    const group = result.find((m) => m.type === 'REASONING-group');
    expect(group.eventGroupSteps[0].content).toBe('thinking out loud {not: valid json}');
    expect(debugSpy).toHaveBeenCalled();
    debugSpy.mockRestore();
  });

  it('keeps content when a parsed JSON block/object lacks a reasoning key', () => {
    const payload = {
      id: 'c-noreason',
      messages: [
        { id: 'u1', role: 'user', message: 'go', sequence: 1 },
        {
          id: 't1',
          role: 'assistant',
          sequence: 2,
          metadata: { eventType: 'thinking' },
          content: '```json\n{"summary":"no reasoning here"}\n```',
        },
      ],
    };

    const result = normalizeConversationMessages(payload);
    const group = result.find((m) => m.type === 'REASONING-group');
    expect(group.eventGroupSteps[0].content).toBe('```json\n{"summary":"no reasoning here"}\n```');
  });

  it('groups tool events, parses JSON `result`, and groups consecutive same-tool steps', () => {
    const payload = {
      id: 'c-tool',
      messages: [
        { id: 'u1', role: 'user', message: 'search', sequence: 1 },
        {
          id: 'tool1',
          role: 'tool',
          sequence: 2,
          metadata: { tool_name: 'search', timestamp: 'ts-1' },
          content: '{"result": {"hits": 3}}',
        },
        {
          id: 'tool2',
          role: 'tool',
          sequence: 3,
          metadata: { tool_name: 'search', timestamp: 'ts-2' },
          content: '```json\n{"result": {"hits": 5}}\n```',
        },
        {
          id: 'tool3',
          role: 'tool',
          sequence: 4,
          metadata: { tool_name: 'calc' },
          content: '{"answer": 42}',
        },
      ],
    };

    const result = normalizeConversationMessages(payload);
    const toolGroup = result.find((m) => m.type === 'TOOL_CALL-group');
    expect(toolGroup).toBeTruthy();
    expect(toolGroup.eventType).toBe('TOOL_CALL');
    expect(toolGroup.id).toBe('TOOL_CALL-group-0-tool1');
    expect(toolGroup.eventGroupSteps).toHaveLength(2);

    const searchStep = toolGroup.eventGroupSteps[0];
    expect(searchStep.title).toBe('search executed');
    expect(searchStep.id).toBe('tool1');
    expect(searchStep.timestamp).toBe('ts-1');
    expect(searchStep.content).toContain('```json');
    expect(searchStep.content).toContain('"hits": 3');
    expect(searchStep.content).toContain('"hits": 5');

    const calcStep = toolGroup.eventGroupSteps[1];
    expect(calcStep.title).toBe('calc executed');
    expect(calcStep.content).toContain('"answer": 42');
  });

  it('joins non-JSON tool content as raw text and defaults missing tool_name to "tool"', () => {
    const payload = {
      id: 'c-tool-raw',
      messages: [
        { id: 'u1', role: 'user', message: 'run', sequence: 1 },
        {
          id: 'tool1',
          role: 'tool',
          sequence: 2,
          metadata: {},
          content: 'plain output one',
        },
        {
          id: 'tool2',
          role: 'tool',
          sequence: 3,
          metadata: {},
          content: 'plain output two',
        },
      ],
    };

    const result = normalizeConversationMessages(payload);
    const toolGroup = result.find((m) => m.type === 'TOOL_CALL-group');
    expect(toolGroup.eventGroupSteps).toHaveLength(1);
    const step = toolGroup.eventGroupSteps[0];
    expect(step.title).toBe('tool executed');
    expect(step.content).toBe('plain output one\n\n---\n\nplain output two');
  });

  it('keeps a regular agent answer (not thinking/tool/final) inline', () => {
    const payload = {
      id: 'c-answer',
      messages: [
        { id: 'u1', role: 'user', message: 'hi', sequence: 1 },
        {
          id: 'a1',
          role: 'assistant',
          sequence: 2,
          metadata: { model: 'gpt' },
          content: 'a normal answer',
        },
      ],
    };

    const result = normalizeConversationMessages(payload);
    expect(result).toEqual([
      expect.objectContaining({ id: 'u1', sender: 'user', data: 'hi' }),
      expect.objectContaining({
        id: 'a1',
        sender: 'agent',
        role: 'assistant',
        data: 'a normal answer',
        model: 'gpt',
      }),
    ]);
    expect(result.find((m) => m.type)).toBeUndefined();
  });

  it('stringifies object content and coerces non-string scalar content', () => {
    const payload = {
      id: 'c-types',
      messages: [
        { id: 'u1', role: 'user', message: { foo: 'bar' }, sequence: 1 },
        { id: 'a1', role: 'assistant', content: 12345, sequence: 2, metadata: {} },
      ],
    };

    const result = normalizeConversationMessages(payload);
    expect(result[0]).toEqual(
      expect.objectContaining({ id: 'u1', sender: 'user', data: '{"foo":"bar"}' })
    );
    expect(result[1]).toEqual(
      expect.objectContaining({ id: 'a1', sender: 'agent', data: '12345' })
    );
  });

  it('handles circular object content via the stringify error path (becomes empty -> filtered)', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const circular = {};
    circular.self = circular;
    const payload = {
      id: 'c-circular',
      messages: [
        { id: 'u1', role: 'user', message: 'valid', sequence: 1 },
        { id: 'a1', role: 'assistant', content: circular, sequence: 2, metadata: {} },
      ],
    };

    const result = normalizeConversationMessages(payload);
    expect(errorSpy).toHaveBeenCalledWith(
      'Failed to stringify conversation message content',
      expect.anything()
    );
    expect(result).toEqual([
      expect.objectContaining({ id: 'u1', sender: 'user', data: 'valid' }),
    ]);
    errorSpy.mockRestore();
  });

  it('strips FINAL_RESPONSE control markers and filters fully-empty content', () => {
    const payload = {
      id: 'c-marker',
      messages: [
        { id: 'u1', role: 'user', message: 'hi', sequence: 1 },
        {
          id: 'a1',
          role: 'assistant',
          sequence: 2,
          metadata: {},
          content: 'kept text<FINAL_RESPONSE>STOP_TOOL_CALLS</FINAL_RESPONSE>',
        },
        {
          id: 'a2',
          role: 'assistant',
          sequence: 3,
          metadata: {},
          content: '<FINAL_RESPONSE>STOP_TOOL_CALLS</FINAL_RESPONSE>',
        },
        { id: 'a3', role: 'assistant', sequence: 4, metadata: {}, content: '' },
      ],
    };

    const result = normalizeConversationMessages(payload);
    const ids = result.map((m) => m.id);
    expect(ids).toContain('a1');
    expect(ids).not.toContain('a2');
    expect(ids).not.toContain('a3');
    expect(result.find((m) => m.id === 'a1').data).toBe('kept text');
  });

  it('drops internal continuation_request user messages', () => {
    const payload = {
      id: 'c-cont',
      messages: [
        { id: 'u1', role: 'user', message: 'real question', sequence: 1 },
        {
          id: 'u2',
          role: 'user',
          message: 'tool results passed back',
          sequence: 2,
          metadata: { continuation_request: true },
        },
      ],
    };

    const result = normalizeConversationMessages(payload);
    const ids = result.map((m) => m.id);
    expect(ids).toContain('u1');
    expect(ids).not.toContain('u2');
  });

  it('sorts by created_at when sequence numbers are absent', () => {
    const payload = {
      id: 'c-time',
      messages: [
        { id: 'later', role: 'user', message: 'second', created_at: '2026-01-02T00:00:00Z' },
        { id: 'earlier', role: 'user', message: 'first', created_at: '2026-01-01T00:00:00Z' },
      ],
    };

    const result = normalizeConversationMessages(payload);
    expect(result.map((m) => m.id)).toEqual(['earlier', 'later']);
  });

  it('builds fallback ids for multi-piece messages missing an id', () => {
    const payload = {
      id: 'conv-x',
      messages: [
        { role: 'user', message: ['piece one', 'piece two'], sequence: 1 },
      ],
    };

    const result = normalizeConversationMessages(payload);
    expect(result.map((m) => m.id)).toEqual(['conv-x-0', 'conv-x-1']);
    expect(result.map((m) => m.data)).toEqual(['piece one', 'piece two']);
  });

  it('processConversationHistory uses created_at when updated_at is missing and respects default limit', () => {
    const conversations = [
      { id: 'a', agent_id: 'g', created_at: '2026-01-01T00:00:00Z', title: 'A' },
      { id: 'b', agent_id: 'g', created_at: '2026-03-01T00:00:00Z', title: 'B' },
      { id: 'c', agent_id: 'g', created_at: '2026-02-01T00:00:00Z', title: 'C' },
      { id: 'd', agent_id: 'g', created_at: '2026-04-01T00:00:00Z', title: 'D' },
    ];

    const result = processConversationHistory(conversations, 'g');
    expect(result.map((c) => c.id)).toEqual(['d', 'b', 'c']);
    expect(result).toHaveLength(3);
  });

  it('processConversationHistory normalizes numeric/string agent_id mismatches', () => {
    const conversations = [
      { id: '1', agent_id: 7, title: 'numeric agent' },
      { id: '2', agent_id: '7', title: 'string agent' },
      { id: '3', agent_id: 9, title: 'other' },
    ];

    const result = processConversationHistory(conversations, '7', null, 10);
    expect(result.map((c) => c.id).sort()).toEqual(['1', '2']);
  });

  it('getActiveConversationLabel falls back when matched history has no text', () => {
    const history = [{ id: 'abc123xyz', text: '' }];
    expect(getActiveConversationLabel('abc123xyz', history)).toBe('Conversation abc123...');
  });
});

describe('conversation-util (final_response association)', () => {
  it('associates a final_response with the preceding user message and emits it after events', () => {
    const payload = {
      id: 'c-final',
      messages: [
        { id: 'u1', role: 'user', message: 'question', sequence: 1 },
        // final_response is the first event for this user msg -> creates the group entry
        {
          id: 'f1',
          role: 'assistant',
          sequence: 2,
          metadata: { event_type: 'final_response' },
          content: 'the final answer',
        },
      ],
    };

    const result = normalizeConversationMessages(payload);
    expect(result).toEqual([
      expect.objectContaining({ id: 'u1', sender: 'user', data: 'question' }),
      expect.objectContaining({
        id: 'f1',
        sender: 'agent',
        role: 'assistant',
        data: 'the final answer',
      }),
    ]);
  });

  it('orders reasoning, tool, then final_response under one user message', () => {
    const payload = {
      id: 'c-order',
      messages: [
        { id: 'u1', role: 'user', message: 'do everything', sequence: 1 },
        {
          id: 'think1',
          role: 'assistant',
          sequence: 2,
          metadata: { event_type: 'thinking' },
          content: 'thinking...',
        },
        {
          id: 'tool1',
          role: 'tool',
          sequence: 3,
          metadata: { tool_name: 'lookup' },
          content: '{"ok": true}',
        },
        {
          id: 'final1',
          role: 'assistant',
          sequence: 4,
          metadata: { event_type: 'final_response' },
          content: 'done',
        },
      ],
    };

    const result = normalizeConversationMessages(payload);
    const order = result.map((m) => m.type || m.id);
    expect(order).toEqual(['u1', 'REASONING-group', 'TOOL_CALL-group', 'final1']);
  });
});
