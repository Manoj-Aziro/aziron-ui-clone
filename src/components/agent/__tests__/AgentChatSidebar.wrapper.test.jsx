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

import AgentChatSidebarDefault, { AgentChatSidebar } from '../AgentChatSidebar';

describe('AgentChatSidebar module exports', () => {
  it('exports the component as both default and named export', () => {
    expect(AgentChatSidebarDefault).toBe(AgentChatSidebar);
  });
});
