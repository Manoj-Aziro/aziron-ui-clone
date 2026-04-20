import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/agent/FilePreviewThumbnail', () => ({
  default: () => null,
}));

vi.mock('@/components/document/DocumentViewer', () => ({
  default: () => null,
}));

vi.mock('@/components/chat/ChatMessageItem', () => ({
  default: () => null,
}));

vi.mock('@/components/agent/CustomMentionsEditor', () => ({
  CustomMentionsEditor: () => null,
  default: () => null,
}));

import {
  extractReasoning,
  groupImportantEvents,
  scrollContainerToChild,
  showLeftPanel,
} from '../AgentChatSidebar.helpers';

describe('AgentChatSidebar helper functions', () => {
  it('computes left panel visibility for mobile and desktop cases', () => {
    expect(showLeftPanel(false, false)).toBe(true);
    expect(showLeftPanel(true, false)).toBe(true);
    expect(showLeftPanel(false, true)).toBe(true);
    expect(showLeftPanel(true, true)).toBe(false);
  });

  it('extracts reasoning from json code blocks and raw objects, with fallback', () => {
    const fromCodeBlock = extractReasoning('```json\n{"reasoning":"inside code block"}\n```');
    expect(fromCodeBlock).toBe('inside code block');

    const fromObject = extractReasoning('prefix {"reasoning":"from object"} suffix');
    expect(fromObject).toBe('from object');

    const badJson = extractReasoning('```json\nnot-json\n```');
    expect(badJson).toContain('not-json');

    expect(extractReasoning(null)).toBeNull();
  });

  it('groups reasoning/tool events after each user message while keeping answers inline', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'hello' },
      {
        id: 'think-1',
        sender: 'agent',
        model: 'stream-event',
        data: '```json\n{"reasoning":"plan"}\n```',
        metadata: { eventType: 'thinking', timestamp: 't1' },
      },
      {
        id: 'tool-start',
        sender: 'agent',
        model: 'stream-event',
        data: '{}',
        metadata: { eventType: 'tool_execution_start', tool_name: 'search', timestamp: 't2' },
      },
      {
        id: 'tool-complete-json',
        sender: 'agent',
        model: 'stream-event',
        data: '{"ok":true}',
        metadata: { eventType: 'tool_execution_complete', tool_name: 'search', timestamp: 't3' },
      },
      {
        id: 'tool-complete-raw',
        sender: 'agent',
        model: 'stream-event',
        data: 'raw text payload',
        metadata: { eventType: 'tool_execution_complete', tool_name: 'search', timestamp: 't4' },
      },
      { id: 'answer', sender: 'agent', data: 'final answer' },
      { id: 'u2', sender: 'user', data: 'next' },
    ];

    const grouped = groupImportantEvents(messages);

    expect(grouped[0]).toMatchObject({ sender: 'user', id: 'u1' });
    expect(grouped.some((m) => m.id === 'answer')).toBe(true);

    const groupedEvents = grouped.filter((m) => Array.isArray(m.eventGroupSteps));
    expect(groupedEvents.length).toBeGreaterThan(0);

    const reasoningGroup = groupedEvents.find(
      (m) => m.eventType && String(m.eventType).toLowerCase().includes('reason')
    );
    expect(reasoningGroup).toBeTruthy();
    expect(reasoningGroup.eventGroupSteps[0].content).toBe('plan');

    const toolGroup = groupedEvents.find(
      (m) => m.eventType && String(m.eventType).toLowerCase().includes('tool')
    );
    expect(toolGroup).toBeTruthy();
    expect(toolGroup.eventGroupSteps[0].title).toContain('executed');
    expect(toolGroup.eventGroupSteps[0].content).toContain('raw text payload');
  });

  it('scrolls container to child with offset and handles missing refs', () => {
    const scrollTo = vi.fn();
    const container = {
      scrollTop: 10,
      getBoundingClientRect: () => ({ top: 50 }),
      scrollTo,
    };
    const child = {
      getBoundingClientRect: () => ({ top: 130 }),
    };

    expect(scrollContainerToChild({ container: null, child })).toBe(false);
    expect(scrollContainerToChild({ container, child: null })).toBe(false);

    expect(scrollContainerToChild({ container, child, behavior: 'auto', offset: 20 })).toBe(true);
    expect(scrollTo).toHaveBeenCalledWith({ top: 70, behavior: 'auto' });
  });
});
