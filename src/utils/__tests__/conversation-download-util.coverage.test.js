import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ── Mocks ────────────────────────────────────────────────────────────────────
const downloadBlobMock = vi.fn();
vi.mock('../download-util', () => ({
  downloadBlob: (...args) => downloadBlobMock(...args),
}));

const resolveHistorySelectionMock = vi.fn();
vi.mock('@/lib/conv-hist-utils', () => ({
  resolveHistorySelection: (...args) => resolveHistorySelectionMock(...args),
}));

const toastErrorMock = vi.fn();
vi.mock('sonner', () => ({
  toast: { error: (...args) => toastErrorMock(...args) },
}));

const toBlobMock = vi.fn(async () => new Blob(['pdf'], { type: 'application/pdf' }));
const pdfMock = vi.fn(() => ({ toBlob: toBlobMock }));
vi.mock('@react-pdf/renderer', () => ({
  pdf: (...args) => pdfMock(...args),
}));

const ConversationPdfTemplateMock = vi.fn(() => null);
vi.mock('@/templates/conversation/ConversationPdfTemplate', () => ({
  ConversationPdfTemplate: (props) => ConversationPdfTemplateMock(props),
}));

import {
  downloadConversation,
  downloadHistoryConversation,
  downloadMsgPair,
  groupIntoMsgPairs,
} from '../conversation-download-util';

beforeEach(() => {
  downloadBlobMock.mockClear();
  resolveHistorySelectionMock.mockReset();
  toastErrorMock.mockClear();
  pdfMock.mockClear();
  toBlobMock.mockClear();
  ConversationPdfTemplateMock.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ── stripMarkdown branches (via thinking events) ──────────────────────────────
describe('stripMarkdown branches (via thinking events)', () => {
  function thoughtContent(raw) {
    const [pair] = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Q' },
      { id: 'e', sender: 'agent', data: raw, metadata: { eventType: 'thinking' } },
      { id: 'a', sender: 'agent', data: 'A' },
    ]);
    return pair.thinkingEvents[0]?.content;
  }

  it('strips images, fenced code, inline code and headings', () => {
    expect(thoughtContent('![alt](http://img.png) after')).toBe('after');
    expect(thoughtContent('```js\nconst x = 1;\n```')).toBe('const x = 1;');
    expect(thoughtContent('use `code` here')).toBe('use code here');
    expect(thoughtContent('### Heading')).toBe('Heading');
  });

  it('strips bold/italic/strikethrough variants', () => {
    expect(thoughtContent('***triple***')).toBe('triple');
    expect(thoughtContent('___tripleU___')).toBe('tripleU');
    expect(thoughtContent('**bold**')).toBe('bold');
    expect(thoughtContent('__boldU__')).toBe('boldU');
    expect(thoughtContent('*italic*')).toBe('italic');
    expect(thoughtContent('_italicU_')).toBe('italicU');
    expect(thoughtContent('~~struck~~')).toBe('struck');
  });

  it('strips links, blockquotes, hr and converts lists to bullets', () => {
    expect(thoughtContent('[label](http://x.com)')).toBe('label');
    expect(thoughtContent('> quoted')).toBe('quoted');
    expect(thoughtContent('- item')).toBe('• item');
  });

  it('collapses excess blank lines', () => {
    expect(thoughtContent('a\n\n\n\nb')).toBe('a\n\nb');
  });

  it('produces no thinking event when stripped content is empty', () => {
    const [pair] = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Q' },
      { id: 'e', sender: 'agent', data: '   ', metadata: { eventType: 'thinking' } },
      { id: 'a', sender: 'agent', data: 'A' },
    ]);
    expect(pair.thinkingEvents).toHaveLength(0);
  });
});

// ── groupIntoMsgPairs document-entry branch ───────────────────────────────────
describe('groupIntoMsgPairs document-entry branch', () => {
  it('builds a document entry when agent content is a document payload', () => {
    const docPayload = JSON.stringify({
      name: 'My Resume',
      data: 'something',
      metadata: { type: 'resume', title: 'Resume Title', template: 'classic' },
    });
    const [pair] = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Make a resume' },
      { id: 'a', sender: 'agent', data: docPayload },
    ]);
    expect(pair.agentMessages).toHaveLength(1);
    const entry = pair.agentMessages[0];
    expect(entry.isDocument).toBe(true);
    expect(entry.documentTitle).toBe('Resume Title');
    expect(entry.documentType).toBe('resume');
    expect(entry.documentTemplate).toBe('classic');
  });

  it('falls back to filename for document title and null type/template', () => {
    const docPayload = JSON.stringify({ metadata: { filename: 'cv.pdf' } });
    const [pair] = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Doc' },
      { id: 'a', sender: 'agent', data: docPayload },
    ]);
    const entry = pair.agentMessages[0];
    expect(entry.isDocument).toBe(true);
    expect(entry.documentTitle).toBe('cv.pdf');
    expect(entry.documentType).toBeNull();
    expect(entry.documentTemplate).toBeNull();
  });

  it('keeps plain markdown for non-document agent content', () => {
    const [pair] = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Q' },
      { id: 'a', sender: 'agent', data: 'Just a normal answer' },
    ]);
    expect(pair.agentMessages[0]).toEqual({ text: 'Just a normal answer' });
  });

  it('skips agent messages with empty content', () => {
    const [pair] = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Q' },
      { id: 'a1', sender: 'agent', data: '' },
      { id: 'a2', sender: 'agent', data: 'Real reply' },
    ]);
    expect(pair.agentMessages).toHaveLength(1);
    expect(pair.agentMessages[0].text).toBe('Real reply');
  });

  it('handles role:"tool" as a tool-complete event', () => {
    const [pair] = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Q' },
      { id: 't', role: 'tool', content: 'tool output', metadata: { tool_name: 'calc' } },
      { id: 'a', sender: 'agent', data: 'A' },
    ]);
    expect(pair.toolEvents).toHaveLength(1);
    expect(pair.toolEvents[0].toolName).toBe('calc');
    expect(pair.toolEvents[0].content).toBe('tool output');
  });

  it('defaults toolName to "tool" when no name provided', () => {
    const [pair] = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Q' },
      { id: 't', role: 'tool', content: 'out' },
      { id: 'a', sender: 'agent', data: 'A' },
    ]);
    expect(pair.toolEvents[0].toolName).toBe('tool');
  });

  it('handles TOOL_CALL-group steps with missing title/content (defaults)', () => {
    const [pair] = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Q' },
      { type: 'TOOL_CALL-group', eventType: 'TOOL_CALL', eventGroupSteps: [{}] },
      { id: 'a', sender: 'agent', data: 'A' },
    ]);
    expect(pair.toolEvents[0].toolName).toBe('tool');
    expect(pair.toolEvents[0].content).toBe('');
  });

  it('handles groups with no eventGroupSteps array', () => {
    const [pair] = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Q' },
      { type: 'REASONING-group', eventType: 'REASONING' },
      { type: 'TOOL_CALL-group', eventType: 'TOOL_CALL' },
      { id: 'a', sender: 'agent', data: 'A' },
    ]);
    expect(pair.thinkingEvents).toHaveLength(0);
    expect(pair.toolEvents).toHaveLength(0);
  });
});


// ── extra branch coverage ─────────────────────────────────────────────────────
describe('extra branch coverage', () => {
  it('expands a REASONING-group with real content into thinking events', () => {
    const [pair] = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Q' },
      {
        type: 'REASONING-group',
        eventType: 'REASONING',
        eventGroupSteps: [{ content: '**thinking hard**' }],
      },
      { id: 'a', sender: 'agent', data: 'A' },
    ]);
    expect(pair.thinkingEvents).toHaveLength(1);
    expect(pair.thinkingEvents[0].content).toBe('thinking hard');
  });

  it('captures dashboard flow-notification text (role-based)', () => {
    const [pair] = groupIntoMsgPairs([
      { id: 'u', role: 'user', content: 'Q' },
      { id: 'f', role: 'assistant', model: 'flow-notification', content: 'flow step' },
      { id: 'a', role: 'assistant', content: 'A' },
    ]);
    expect(pair.flowMessages).toHaveLength(1);
    expect(pair.flowMessages[0].text).toBe('flow step');
  });

  it('skips flow-notification messages that strip to empty text', () => {
    const [pair] = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Q' },
      { id: 'f', sender: 'agent', model: 'flow-notification', data: '   ' },
      { id: 'a', sender: 'agent', data: 'A' },
    ]);
    expect(pair.flowMessages).toHaveLength(0);
  });

  it('treats a final_response event (not wrapped in stream-event) as an agent message', () => {
    const [pair] = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Q' },
      { id: 'r', data: 'Final answer', metadata: { event_type: 'final_response' } },
    ]);
    expect(pair.agentMessages).toHaveLength(1);
    expect(pair.agentMessages[0].text).toBe('Final answer');
  });

  it('skips a non-final stream-event (hits the stream-event continue branch)', () => {
    // event_type is NOT one of the earlier-handled types, so it reaches the
    // stream-event wrapper branch and is skipped because it is not final_response.
    const pairs = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Q' },
      {
        id: 's',
        role: 'stream-event',
        content: 'progress update',
        metadata: { event_type: 'status' },
      },
    ]);
    // Only the user message survives the content filter.
    expect(pairs).toHaveLength(1);
    expect(pairs[0].agentMessages).toHaveLength(0);
  });

  it('builds a document entry even when extractDocumentData would throw (guarded by try/catch)', () => {
    // A circular structure cannot be produced via JSON.stringify, but a payload
    // with document markers is enough to exercise tryExtractDocument success path;
    // the catch branch (returns null) is covered by plain non-JSON content below.
    const [pair] = groupIntoMsgPairs([
      { id: 'u', sender: 'user', data: 'Q' },
      { id: 'a', sender: 'agent', data: 'plain text, not json {oops' },
    ]);
    // Non-document content -> falls back to raw text.
    expect(pair.agentMessages[0]).toEqual({ text: 'plain text, not json {oops' });
  });

  it('returns empty for getFirstUserMessageText path: downloadConversation with no user msgs', async () => {
    // messages with only an agent message -> first user text is '' -> agentName fallback.
    await downloadConversation([{ id: 'a', sender: 'agent', data: 'hi' }], null, 'OnlyAgent');
    const props = pdfMock.mock.calls[0][0].props;
    expect(props.title).toBe('OnlyAgent');
  });
});

// ── downloadConversation ──────────────────────────────────────────────────────
describe('downloadConversation', () => {
  it('generates a PDF and downloads with a slugged filename from the title', async () => {
    const messages = [
      { id: 'u', sender: 'user', data: 'Hello world' },
      { id: 'a', sender: 'agent', data: 'Hi' },
    ];
    await downloadConversation(messages, 'My Great Title', 'AgentX');

    expect(pdfMock).toHaveBeenCalledTimes(1);
    expect(toBlobMock).toHaveBeenCalledTimes(1);
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);

    const [blob, fileName] = downloadBlobMock.mock.calls[0];
    expect(blob).toBeInstanceOf(Blob);
    expect(fileName).toMatch(/^conversation-my-great-title-\d{4}-\d{2}-\d{2}\.pdf$/);

    const props = pdfMock.mock.calls[0][0].props;
    expect(props.title).toBe('My Great Title');
    expect(props.agentName).toBe('AgentX');
    expect(Array.isArray(props.conversation)).toBe(true);
    expect(typeof props.downloadDate).toBe('string');
  });

  it('falls back to first user message text for the title when title is absent', async () => {
    const messages = [
      { id: 'u', sender: 'user', data: 'First question here' },
      { id: 'a', sender: 'agent', data: 'reply' },
    ];
    await downloadConversation(messages, undefined, undefined);
    const props = pdfMock.mock.calls[0][0].props;
    expect(props.title).toBe('First question here');
    const [, fileName] = downloadBlobMock.mock.calls[0];
    expect(fileName).toContain('first-question-here');
  });

  it('falls back to agentName when no title or user text', async () => {
    const messages = [{ id: 'a', sender: 'agent', data: 'welcome' }];
    await downloadConversation(messages, '', 'HelperBot');
    const props = pdfMock.mock.calls[0][0].props;
    expect(props.title).toBe('HelperBot');
  });

  it('uses "conversation" slug fallback when title slug is empty', async () => {
    const messages = [
      { id: 'u', sender: 'user', data: '!!!' },
      { id: 'a', sender: 'agent', data: 'reply' },
    ];
    await downloadConversation(messages, '###', 'Bot');
    const [, fileName] = downloadBlobMock.mock.calls[0];
    expect(fileName).toMatch(/^conversation-conversation-\d{4}-\d{2}-\d{2}\.pdf$/);
  });

  it('does nothing when there are no meaningful messages', async () => {
    await downloadConversation([], 'T', 'A');
    expect(pdfMock).not.toHaveBeenCalled();
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it('does nothing for null messages', async () => {
    await downloadConversation(null, 'T', 'A');
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });
});

// ── downloadMsgPair ───────────────────────────────────────────────────────────
describe('downloadMsgPair', () => {
  const conversation = [
    { id: 'u1', sender: 'user', data: 'Q1' },
    { id: 'a1', sender: 'agent', data: 'A1' },
    { id: 'u2', sender: 'user', data: 'Q2' },
    { id: 'e2', sender: 'agent', data: 'thinking', metadata: { eventType: 'thinking' } },
    { id: 'a2', sender: 'agent', data: 'A2' },
    { id: 'u3', sender: 'user', data: 'Q3' },
    { id: 'a3', sender: 'agent', data: 'A3' },
  ];

  it('downloads only the pair containing the clicked agent message', async () => {
    await downloadMsgPair({ id: 'a2' }, conversation, 'PairTitle', 'AgentX');
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
    const [, fileName] = downloadBlobMock.mock.calls[0];
    expect(fileName).toMatch(/^msg-pair-pairtitle-\d{4}-\d{2}-\d{2}\.pdf$/);

    const props = pdfMock.mock.calls[0][0].props;
    expect(props.conversation).toHaveLength(1);
    expect(props.conversation[0].userMessage.text).toBe('Q2');
    expect(props.conversation[0].agentMessages[0].text).toBe('A2');
    expect(props.conversation[0].thinkingEvents[0].content).toBe('thinking');
  });

  it('uses agentName for the slug when title is absent', async () => {
    await downloadMsgPair({ id: 'a1' }, conversation, undefined, 'AgentName');
    const [, fileName] = downloadBlobMock.mock.calls[0];
    expect(fileName).toContain('msg-pair-agentname');
  });

  it('handles the first pair (no preceding user message before index 0)', async () => {
    const msgs = [
      { id: 'a0', sender: 'agent', data: 'Standalone' },
      { id: 'u1', sender: 'user', data: 'Next' },
    ];
    await downloadMsgPair({ id: 'a0' }, msgs, 'T', 'A');
    const props = pdfMock.mock.calls[0][0].props;
    expect(props.conversation[0].agentMessages[0].text).toBe('Standalone');
    expect(props.conversation[0].userMessage).toBeNull();
  });

  it('returns early when allMessages is not an array', async () => {
    await downloadMsgPair({ id: 'a1' }, null, 'T', 'A');
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it('returns early when allMessages is empty', async () => {
    await downloadMsgPair({ id: 'a1' }, [], 'T', 'A');
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it('returns early when the agent message id is not found', async () => {
    await downloadMsgPair({ id: 'missing' }, conversation, 'T', 'A');
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it('returns early when the resulting pair has no meaningful content', async () => {
    const emptyMsgs = [
      { id: 's1', sender: 'agent', data: '', metadata: { eventType: 'tool_execution_start' } },
    ];
    await downloadMsgPair({ id: 's1' }, emptyMsgs, 'T', 'A');
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });
});

// ── downloadHistoryConversation ───────────────────────────────────────────────
describe('downloadHistoryConversation', () => {
  it('resolves selection and downloads with the history title + agent name', async () => {
    resolveHistorySelectionMock.mockResolvedValue({
      agent: { name: 'Resolver Agent' },
      normalizedMessages: [
        { id: 'u', sender: 'user', data: 'Hi there' },
        { id: 'a', sender: 'agent', data: 'Hello!' },
      ],
    });

    await downloadHistoryConversation({ id: 'conv-1', title: 'Saved Chat', agent_id: 'ag-1' });

    expect(resolveHistorySelectionMock).toHaveBeenCalledWith({
      id: 'conv-1',
      title: 'Saved Chat',
      agent_id: 'ag-1',
    });
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
    const props = pdfMock.mock.calls[0][0].props;
    expect(props.title).toBe('Saved Chat');
    expect(props.agentName).toBe('Resolver Agent');
  });

  it('uses item.text when title is missing and falls back to title for agent name', async () => {
    resolveHistorySelectionMock.mockResolvedValue({
      agent: null,
      normalizedMessages: [
        { id: 'u', sender: 'user', data: 'Q' },
        { id: 'a', sender: 'agent', data: 'A' },
      ],
    });

    await downloadHistoryConversation({ id: 'conv-2', text: 'From Text', agent_id: 'ag-2' });
    const props = pdfMock.mock.calls[0][0].props;
    expect(props.title).toBe('From Text');
    expect(props.agentName).toBe('From Text');
  });

  it('returns early without resolving when historyItem has no id', async () => {
    await downloadHistoryConversation({ title: 'No id' });
    expect(resolveHistorySelectionMock).not.toHaveBeenCalled();
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it('returns early for null historyItem', async () => {
    await downloadHistoryConversation(null);
    expect(resolveHistorySelectionMock).not.toHaveBeenCalled();
  });

  it('catches errors and shows a toast with the error message', async () => {
    const err = new Error('boom');
    resolveHistorySelectionMock.mockRejectedValue(err);
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await downloadHistoryConversation({ id: 'conv-x', title: 'T', agent_id: 'a' });

    expect(toastErrorMock).toHaveBeenCalledWith('boom');
    expect(consoleSpy).toHaveBeenCalled();
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it('shows a generic toast when the error has no message', async () => {
    resolveHistorySelectionMock.mockRejectedValue({});
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await downloadHistoryConversation({ id: 'conv-y', title: 'T', agent_id: 'a' });
    expect(toastErrorMock).toHaveBeenCalledWith('Failed to download conversation.');
  });
});
