import { describe, expect, it, vi, beforeEach } from 'vitest';

const { downloadBlobMock, extractDocumentDataMock, resolveHistorySelectionMock, toastMock, pdfMock } =
  vi.hoisted(() => ({
    downloadBlobMock: vi.fn(),
    extractDocumentDataMock: vi.fn(),
    resolveHistorySelectionMock: vi.fn(),
    toastMock: { error: vi.fn() },
    pdfMock: vi.fn(() => ({ toBlob: vi.fn(async () => 'pdf-blob') })),
  }));

vi.mock('../download-util', () => ({ downloadBlob: downloadBlobMock }));
vi.mock('../document-data', () => ({ extractDocumentData: extractDocumentDataMock }));
vi.mock('@/lib/conv-hist-utils', () => ({
  resolveHistorySelection: resolveHistorySelectionMock,
}));
vi.mock('sonner', () => ({ toast: toastMock }));
vi.mock('@react-pdf/renderer', () => ({ pdf: pdfMock }));
vi.mock('@/templates/conversation/ConversationPdfTemplate', () => ({
  ConversationPdfTemplate: () => null,
}));

import {
  downloadConversation,
  downloadMsgPair,
  downloadHistoryConversation,
} from '../conversation-download-util';

describe('conversation-download-util public API', () => {
  beforeEach(() => {
    downloadBlobMock.mockReset();
    extractDocumentDataMock.mockReset().mockReturnValue(null);
    resolveHistorySelectionMock.mockReset();
    toastMock.error.mockReset();
    pdfMock.mockClear();
  });

  it('downloadConversation generates a pdf and downloads it', async () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Hello' },
      { id: 'a1', sender: 'agent', data: 'World' },
    ];
    await downloadConversation(messages, 'My Title', 'Agent X');
    expect(pdfMock).toHaveBeenCalled();
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
    const [blob, fileName] = downloadBlobMock.mock.calls[0];
    expect(blob).toBe('pdf-blob');
    expect(fileName).toMatch(/^conversation-my-title-\d{4}-\d{2}-\d{2}\.pdf$/);
  });

  it('downloadConversation falls back to first user message for the title', async () => {
    const messages = [{ id: 'u1', sender: 'user', data: 'First question here' }];
    await downloadConversation(messages);
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
    expect(downloadBlobMock.mock.calls[0][1]).toMatch(/first-question-here/);
  });

  it('downloadConversation slugifies to "conversation" when title empties out', async () => {
    const messages = [{ id: 'a1', sender: 'agent', data: 'reply' }];
    // title is whitespace/symbols only -> slug becomes empty -> "conversation"
    await downloadConversation(messages, '!!!');
    expect(downloadBlobMock.mock.calls[0][1]).toMatch(/^conversation-conversation-/);
  });

  it('downloadConversation does nothing when there are no meaningful messages', async () => {
    await downloadConversation([]);
    expect(pdfMock).not.toHaveBeenCalled();
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it('downloadConversation embeds document entry when extractDocumentData returns data', async () => {
    extractDocumentDataMock.mockReturnValue({
      metadata: { title: 'Doc Title', type: 'invoice', template: 'classic' },
    });
    const messages = [
      { id: 'u1', sender: 'user', data: 'make doc' },
      { id: 'a1', sender: 'agent', data: '{"document":true}' },
    ];
    await downloadConversation(messages, 'T');
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
  });

  it('downloadConversation tolerates extractDocumentData throwing', async () => {
    extractDocumentDataMock.mockImplementation(() => {
      throw new Error('parse fail');
    });
    const messages = [
      { id: 'u1', sender: 'user', data: 'go' },
      { id: 'a1', sender: 'agent', data: 'plain text reply' },
    ];
    await downloadConversation(messages, 'T');
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
  });

  it('downloadMsgPair downloads the pair surrounding the target agent message', async () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Q1' },
      { id: 'a1', sender: 'agent', data: 'A1' },
      { id: 'u2', sender: 'user', data: 'Q2' },
      { id: 'a2', sender: 'agent', data: 'A2' },
      { id: 'u3', sender: 'user', data: 'Q3' },
    ];
    await downloadMsgPair({ id: 'a2' }, messages, 'Pair', 'AgentY');
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
    expect(downloadBlobMock.mock.calls[0][1]).toMatch(/^msg-pair-pair-/);
  });

  it('downloadMsgPair returns early for empty/invalid all-messages', async () => {
    await downloadMsgPair({ id: 'a1' }, []);
    await downloadMsgPair({ id: 'a1' }, null);
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it('downloadMsgPair returns early when the agent message is not found', async () => {
    const messages = [{ id: 'u1', sender: 'user', data: 'Q' }];
    await downloadMsgPair({ id: 'missing' }, messages);
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it('downloadMsgPair returns early when the resolved pair has no content', async () => {
    const messages = [
      { id: 'e1', sender: 'agent', data: '', metadata: { eventType: 'tool_execution_start' } },
    ];
    await downloadMsgPair({ id: 'e1' }, messages);
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it('downloadMsgPair falls back to agentName for the filename label', async () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'Q' },
      { id: 'a1', sender: 'agent', data: 'A' },
    ];
    await downloadMsgPair({ id: 'a1' }, messages, undefined, 'FallbackAgent');
    expect(downloadBlobMock.mock.calls[0][1]).toMatch(/^msg-pair-fallbackagent-/);
  });

  it('downloadHistoryConversation resolves the selection and downloads', async () => {
    resolveHistorySelectionMock.mockResolvedValue({
      agent: { name: 'History Agent' },
      normalizedMessages: [
        { id: 'u1', sender: 'user', data: 'hi' },
        { id: 'a1', sender: 'agent', data: 'reply' },
      ],
    });
    await downloadHistoryConversation({ id: 'h1', title: 'History Title', agent_id: 'ag1' });
    expect(resolveHistorySelectionMock).toHaveBeenCalled();
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
  });

  it('downloadHistoryConversation uses item.text when title absent', async () => {
    resolveHistorySelectionMock.mockResolvedValue({
      agent: null,
      normalizedMessages: [
        { id: 'u1', sender: 'user', data: 'hi' },
        { id: 'a1', sender: 'agent', data: 'reply' },
      ],
    });
    await downloadHistoryConversation({ id: 'h2', text: 'Text Title' });
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
  });

  it('downloadHistoryConversation returns early without an id', async () => {
    await downloadHistoryConversation({});
    await downloadHistoryConversation(null);
    expect(resolveHistorySelectionMock).not.toHaveBeenCalled();
  });

  it('downloadHistoryConversation toasts on failure', async () => {
    resolveHistorySelectionMock.mockRejectedValue(new Error('boom resolve'));
    await downloadHistoryConversation({ id: 'h3', title: 'X' });
    expect(toastMock.error).toHaveBeenCalledWith('boom resolve');
  });

  it('downloadHistoryConversation toasts a default message when error has none', async () => {
    resolveHistorySelectionMock.mockRejectedValue({});
    await downloadHistoryConversation({ id: 'h4', title: 'X' });
    expect(toastMock.error).toHaveBeenCalledWith('Failed to download conversation.');
  });
});
