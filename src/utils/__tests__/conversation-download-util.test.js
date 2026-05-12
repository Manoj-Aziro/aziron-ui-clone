import { describe, expect, it } from 'vitest';

import { groupIntoMsgPairs } from '../conversation-download-util';

describe('groupIntoMsgPairs', () => {
  // ── Agent-view format (sender field) ─────────────────────────────────────

  it('groups a basic agent-view user+agent pair', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Hello' },
      { id: 'a1', sender: 'agent', data: 'Hi there' },
    ];
    const pairs = groupIntoMsgPairs(messages);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].userMessage.text).toBe('Hello');
    expect(pairs[0].agentMessages).toHaveLength(1);
    expect(pairs[0].agentMessages[0].text).toBe('Hi there');
    expect(pairs[0].thinkingEvents).toHaveLength(0);
    expect(pairs[0].toolEvents).toHaveLength(0);
  });

  it('captures thinking and tool events in agent-view format', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Search for X' },
      {
        id: 'e1',
        sender: 'agent',
        data: 'reasoning content',
        metadata: { eventType: 'thinking' },
      },
      {
        id: 'e2',
        sender: 'agent',
        data: 'result json',
        metadata: { eventType: 'tool_execution_complete', tool_name: 'search_web' },
      },
      { id: 'a1', sender: 'agent', data: 'Here is the result' },
    ];
    const pairs = groupIntoMsgPairs(messages);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].thinkingEvents).toHaveLength(1);
    expect(pairs[0].thinkingEvents[0].content).toBe('reasoning content');
    expect(pairs[0].toolEvents).toHaveLength(1);
    expect(pairs[0].toolEvents[0].toolName).toBe('search_web');
    expect(pairs[0].toolEvents[0].content).toBe('result json');
    expect(pairs[0].agentMessages[0].text).toBe('Here is the result');
  });

  it('skips tool_execution_start events (no content)', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Run tool' },
      { id: 'e1', sender: 'agent', data: '', metadata: { eventType: 'tool_execution_start' } },
      { id: 'a1', sender: 'agent', data: 'Done' },
    ];
    const pairs = groupIntoMsgPairs(messages);
    expect(pairs[0].toolEvents).toHaveLength(0);
    expect(pairs[0].agentMessages[0].text).toBe('Done');
  });

  it('captures flow-notification messages', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Run flow' },
      { id: 'f1', sender: 'agent', model: 'flow-notification', data: 'Step 1 done' },
      { id: 'f2', sender: 'agent', model: 'flow-notification', data: 'Step 2 done' },
      { id: 'a1', sender: 'agent', data: 'All done' },
    ];
    const pairs = groupIntoMsgPairs(messages);
    expect(pairs[0].flowMessages).toHaveLength(2);
    expect(pairs[0].flowMessages[0].text).toBe('Step 1 done');
    expect(pairs[0].flowMessages[1].text).toBe('Step 2 done');
  });

  it('reads toolName from metadata.toolName when tool_name is absent', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Go' },
      {
        id: 'e1',
        sender: 'agent',
        data: 'output',
        metadata: { eventType: 'tool_execution_complete', toolName: 'my_tool' },
      },
      { id: 'a1', sender: 'agent', data: 'Done' },
    ];
    const [pair] = groupIntoMsgPairs(messages);
    expect(pair.toolEvents[0].toolName).toBe('my_tool');
  });

  // ── Dashboard format (role field) ─────────────────────────────────────────

  it('groups a basic dashboard user+assistant pair', () => {
    const messages = [
      { id: 'u1', role: 'user', content: 'What is 2+2?' },
      { id: 'a1', role: 'assistant', content: 'It is 4.' },
    ];
    const pairs = groupIntoMsgPairs(messages);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].userMessage.text).toBe('What is 2+2?');
    expect(pairs[0].agentMessages[0].text).toBe('It is 4.');
  });

  it('skips non-final stream-events and captures final_response', () => {
    const messages = [
      { id: 'u1', role: 'user', content: 'Tell me a joke' },
      {
        id: 's1',
        role: 'stream-event',
        content: 'thinking...',
        metadata: { event_type: 'thinking' },
      },
      {
        id: 's2',
        role: 'stream-event',
        content: 'Here is a joke.',
        metadata: { event_type: 'final_response' },
      },
    ];
    const pairs = groupIntoMsgPairs(messages);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].agentMessages).toHaveLength(1);
    expect(pairs[0].agentMessages[0].text).toBe('Here is a joke.');
  });

  it('reads content from msg.content when msg.data is absent (dashboard format)', () => {
    const messages = [
      { id: 'u1', role: 'user', content: 'Hi' },
      { id: 'a1', role: 'assistant', content: 'Hello!' },
    ];
    const [pair] = groupIntoMsgPairs(messages);
    expect(pair.userMessage.text).toBe('Hi');
    expect(pair.agentMessages[0].text).toBe('Hello!');
  });

  // ── Normalized history format (REASONING-group / TOOL_CALL-group) ─────────

  it('expands REASONING-group steps into thinkingEvents', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Think about this' },
      {
        type: 'REASONING-group',
        eventType: 'REASONING',
        eventGroupSteps: [{ content: 'Step 1 reasoning' }, { content: 'Step 2 reasoning' }],
      },
      { id: 'a1', sender: 'agent', data: 'Done' },
    ];
    const pairs = groupIntoMsgPairs(messages);
    expect(pairs[0].thinkingEvents).toHaveLength(2);
    expect(pairs[0].thinkingEvents[0].content).toBe('Step 1 reasoning');
    expect(pairs[0].thinkingEvents[1].content).toBe('Step 2 reasoning');
  });

  it('expands TOOL_CALL-group steps into toolEvents and strips "executed" suffix', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Search' },
      {
        type: 'TOOL_CALL-group',
        eventType: 'TOOL_CALL',
        eventGroupSteps: [
          { title: 'search_web executed', content: '{"results":[]}' },
          { title: 'read_file executed', content: 'file content' },
        ],
      },
      { id: 'a1', sender: 'agent', data: 'Found it' },
    ];
    const pairs = groupIntoMsgPairs(messages);
    expect(pairs[0].toolEvents).toHaveLength(2);
    expect(pairs[0].toolEvents[0].toolName).toBe('search_web');
    expect(pairs[0].toolEvents[0].content).toBe('{"results":[]}');
    expect(pairs[0].toolEvents[1].toolName).toBe('read_file');
  });

  it('skips REASONING-group steps with empty content', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Go' },
      {
        type: 'REASONING-group',
        eventType: 'REASONING',
        eventGroupSteps: [{ content: '' }, { content: '   ' }, { content: 'real thought' }],
      },
      { id: 'a1', sender: 'agent', data: 'Result' },
    ];
    const [pair] = groupIntoMsgPairs(messages);
    expect(pair.thinkingEvents).toHaveLength(1);
    expect(pair.thinkingEvents[0].content).toBe('real thought');
  });

  // ── Multiple pairs ────────────────────────────────────────────────────────

  it('splits multiple user messages into separate pairs', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'First question' },
      { id: 'a1', sender: 'agent', data: 'First answer' },
      { id: 'u2', sender: 'user', data: 'Second question' },
      { id: 'a2', sender: 'agent', data: 'Second answer' },
    ];
    const pairs = groupIntoMsgPairs(messages);
    expect(pairs).toHaveLength(2);
    expect(pairs[0].userMessage.text).toBe('First question');
    expect(pairs[0].agentMessages[0].text).toBe('First answer');
    expect(pairs[1].userMessage.text).toBe('Second question');
    expect(pairs[1].agentMessages[0].text).toBe('Second answer');
  });

  it('assigns events to the correct pair when interleaved', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Q1' },
      { id: 'e1', sender: 'agent', data: 'thought1', metadata: { eventType: 'thinking' } },
      { id: 'a1', sender: 'agent', data: 'A1' },
      { id: 'u2', sender: 'user', data: 'Q2' },
      { id: 'e2', sender: 'agent', data: 'thought2', metadata: { eventType: 'thinking' } },
      { id: 'a2', sender: 'agent', data: 'A2' },
    ];
    const pairs = groupIntoMsgPairs(messages);
    expect(pairs[0].thinkingEvents[0].content).toBe('thought1');
    expect(pairs[1].thinkingEvents[0].content).toBe('thought2');
  });

  // ── Edge cases ────────────────────────────────────────────────────────────

  it('returns empty array for empty input', () => {
    expect(groupIntoMsgPairs([])).toEqual([]);
  });

  it('returns empty array for null/non-array input', () => {
    expect(groupIntoMsgPairs(null)).toEqual([]);
    expect(groupIntoMsgPairs(undefined)).toEqual([]);
    expect(groupIntoMsgPairs('string')).toEqual([]);
  });

  it('creates a pair with null userMessage when agent messages come before any user message', () => {
    const messages = [{ id: 'a1', sender: 'agent', data: 'Welcome message' }];
    const pairs = groupIntoMsgPairs(messages);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].userMessage).toBeNull();
    expect(pairs[0].agentMessages[0].text).toBe('Welcome message');
  });

  it('keeps pairs that contain only flow-notification messages', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Run flow' },
      { id: 'f1', sender: 'agent', model: 'flow-notification', data: 'Step 1 done' },
    ];
    const pairs = groupIntoMsgPairs(messages);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].flowMessages).toHaveLength(1);
    expect(pairs[0].agentMessages).toHaveLength(0);
  });

  it('filters out pairs with no meaningful content', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: '' },
      { id: 'e1', sender: 'agent', data: '', metadata: { eventType: 'tool_execution_start' } },
    ];
    expect(groupIntoMsgPairs(messages)).toHaveLength(0);
  });

  it('strips markdown from thinking event content', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Go' },
      { id: 'e1', sender: 'agent', data: '**bold thought**', metadata: { eventType: 'thinking' } },
      { id: 'a1', sender: 'agent', data: 'Done' },
    ];
    const [pair] = groupIntoMsgPairs(messages);
    expect(pair.thinkingEvents[0].content).toBe('bold thought');
  });

  it('preserves raw markdown in agent messages (PDF template renders it)', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Show me a table' },
      { id: 'a1', sender: 'agent', data: '| Col1 | Col2 |\n|---|---|\n| a | b |' },
    ];
    const [pair] = groupIntoMsgPairs(messages);
    expect(pair.agentMessages[0].text).toBe('| Col1 | Col2 |\n|---|---|\n| a | b |');
  });
});
