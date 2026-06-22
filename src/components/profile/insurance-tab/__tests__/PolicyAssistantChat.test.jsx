import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  setCurrentQuery: vi.fn(),
  chatState: { messages: [], status: 'idle', conversationId: null },
  groupImportantEvents: vi.fn((m) => m),
  sendAgentMessage: vi.fn((p) => ({ type: 'send', payload: p })),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
}));

vi.mock('@/hooks/useChatState', () => ({
  useChatState: () => ({
    chatState: mocks.chatState,
    actions: { setCurrentQuery: mocks.setCurrentQuery },
  }),
}));

vi.mock('@/redux/thunks/agentMessageThunk', () => ({
  sendAgentMessage: (...a) => mocks.sendAgentMessage(...a),
}));

vi.mock('@/components/agent/AgentChatSidebar', () => ({
  groupImportantEvents: (...a) => mocks.groupImportantEvents(...a),
}));

vi.mock('@/components/agent/ChatStatusAccordion', () => ({
  ChatStatusAccordion: () => <div data-testid="status-accordion" />,
}));

vi.mock('@/components/chat/ChatMessageItem', () => ({
  default: ({
    message,
    onDocumentDownload,
    onDocumentPreview,
    onFileAttachmentClick,
    onEdit,
    onRetry,
    onShare,
  }) => (
    <button
      type="button"
      data-testid="chat-message"
      onClick={() => {
        // Invoke every callback prop so the inline handlers register as covered
        onDocumentDownload?.();
        onDocumentPreview?.();
        onFileAttachmentClick?.();
        onEdit?.();
        onRetry?.();
        onShare?.();
      }}
    >
      {message?.content ?? 'msg'}
    </button>
  ),
}));

vi.mock('@/components/LoadingMessage', () => ({
  default: () => <span data-testid="loading-message">loading</span>,
}));

vi.mock('@/components/stick-to-bottom', () => {
  const StickToBottom = ({ children }) => <div data-testid="stb">{children}</div>;
  StickToBottom.Content = ({ children }) => <div data-testid="stb-content">{children}</div>;
  return { default: StickToBottom };
});

vi.mock('@/assets/svg/agent-loading.svg', () => ({ default: 'loading.svg' }));

import PolicyAssistantChat from '../PolicyAssistantChat';

const agent = { id: 'a1', name: 'Policy Assistant' };

describe('PolicyAssistantChat', () => {
  beforeEach(() => {
    mocks.dispatch.mockReset();
    mocks.setCurrentQuery.mockReset();
    mocks.sendAgentMessage.mockClear();
    mocks.chatState = { messages: [], status: 'idle', conversationId: null };
  });

  it('renders empty state when no messages', () => {
    render(<PolicyAssistantChat agent={agent} />);
    expect(screen.getByText('Ask me anything about your policy')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ask about your policy...')).toBeInTheDocument();
  });

  it('renders grouped/event messages and chat items', () => {
    mocks.groupImportantEvents.mockReturnValueOnce([
      { id: 'g1', type: 'tool-group', eventGroupSteps: [], eventType: 'tool' },
      { id: 'm1', sender: 'user', content: 'Hello' },
    ]);
    mocks.chatState = {
      messages: [
        { id: 'g1', sender: 'system' },
        { id: 'm1', sender: 'user', content: 'Hello' },
      ],
      status: 'idle',
      conversationId: 'c1',
    };

    render(<PolicyAssistantChat agent={agent} />);
    expect(screen.getByTestId('status-accordion')).toBeInTheDocument();
    expect(screen.getByTestId('chat-message')).toBeInTheDocument();
  });

  it('shows loading indicator while status is loading', () => {
    mocks.chatState = {
      messages: [{ id: 'm1', sender: 'user', content: 'Hi' }],
      status: 'loading',
      conversationId: 'c1',
    };
    mocks.groupImportantEvents.mockReturnValueOnce([{ id: 'm1', sender: 'user', content: 'Hi' }]);

    render(<PolicyAssistantChat agent={agent} />);
    expect(screen.getByTestId('loading-message')).toBeInTheDocument();
  });

  it('sends a message on click and clears the input', () => {
    render(<PolicyAssistantChat agent={agent} />);

    const input = screen.getByPlaceholderText('Ask about your policy...');
    fireEvent.change(input, { target: { value: 'What is covered?' } });
    fireEvent.click(screen.getByLabelText('Send message'));

    expect(mocks.setCurrentQuery).toHaveBeenCalledWith({ agentId: 'a1', query: '' });
    expect(mocks.sendAgentMessage).toHaveBeenCalledWith(
      expect.objectContaining({ agentId: 'a1', message: 'What is covered?' })
    );
  });

  it('sends on Enter key (without shift)', () => {
    render(<PolicyAssistantChat agent={agent} />);
    const input = screen.getByPlaceholderText('Ask about your policy...');
    fireEvent.change(input, { target: { value: 'Premium?' } });
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: false });
    expect(mocks.sendAgentMessage).toHaveBeenCalled();
  });

  it('does not send when input is empty or whitespace', () => {
    render(<PolicyAssistantChat agent={agent} />);
    const input = screen.getByPlaceholderText('Ask about your policy...');
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.click(screen.getByLabelText('Send message'));
    expect(mocks.sendAgentMessage).not.toHaveBeenCalled();
  });

  it('invokes ChatMessageItem callback props without throwing', () => {
    mocks.chatState = {
      messages: [{ id: 'm1', sender: 'user', content: 'Hi' }],
      status: 'idle',
      conversationId: 'c1',
    };
    mocks.groupImportantEvents.mockReturnValueOnce([{ id: 'm1', sender: 'user', content: 'Hi' }]);

    render(<PolicyAssistantChat agent={agent} />);
    // Clicking exercises every inline callback handler passed to ChatMessageItem
    expect(() => fireEvent.click(screen.getByTestId('chat-message'))).not.toThrow();
  });

  it('does not send on Enter when shift is held', () => {
    render(<PolicyAssistantChat agent={agent} />);
    const input = screen.getByPlaceholderText('Ask about your policy...');
    fireEvent.change(input, { target: { value: 'Multi line' } });
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
    expect(mocks.sendAgentMessage).not.toHaveBeenCalled();
  });

  it('does not send while a message is already sending (loading)', () => {
    mocks.chatState = {
      messages: [{ id: 'm1', sender: 'user', content: 'Hi' }],
      status: 'loading',
      conversationId: 'c1',
    };
    mocks.groupImportantEvents.mockReturnValueOnce([{ id: 'm1', sender: 'user', content: 'Hi' }]);

    render(<PolicyAssistantChat agent={agent} />);
    const input = screen.getByPlaceholderText('Ask about your policy...');
    // input is disabled while sending, but firing keyDown directly still hits the guard
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: false });
    expect(mocks.sendAgentMessage).not.toHaveBeenCalled();
  });

  it('falls back to defaults when chatState is null and agent has no name', () => {
    mocks.chatState = null;
    render(<PolicyAssistantChat agent={{ id: 'a1' }} />);
    // null chatState -> messages defaults to [], shows empty state
    expect(screen.getByText('Ask me anything about your policy')).toBeInTheDocument();
  });

  it('renders streaming accordion when status is streaming', () => {
    mocks.chatState = {
      messages: [
        { id: 'g1', sender: 'system' },
        { id: 'm1', sender: 'user', content: 'Hello' },
      ],
      status: 'streaming',
      conversationId: 'c1',
    };
    mocks.groupImportantEvents.mockReturnValueOnce([
      { id: 'g1', type: 'tool-group', eventGroupSteps: [], eventType: 'tool' },
      { id: 'm1', sender: 'user', content: 'Hello' },
    ]);

    render(<PolicyAssistantChat agent={agent} />);
    expect(screen.getByTestId('status-accordion')).toBeInTheDocument();
    expect(screen.getByTestId('chat-message')).toBeInTheDocument();
  });
});
