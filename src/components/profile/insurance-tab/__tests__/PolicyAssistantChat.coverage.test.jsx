import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import PolicyAssistantChat from '@/components/profile/insurance-tab/PolicyAssistantChat';

/* ------------------------------------------------------------------ *
 * Mutable shared state, hoisted so vi.mock factories can read it.
 * ------------------------------------------------------------------ */
const H = vi.hoisted(() => ({
  chatState: null,
  setCurrentQuery: undefined,
  dispatch: undefined,
  // groupImportantEvents impl, overridable per-test
  groupImpl: (msgs) => msgs,
}));

// ----- assets -----
vi.mock('@/assets/svg/agent-loading.svg', () => ({ default: 'agent-loading.svg' }));

// ----- useChatState hook (the source of chatState + actions) -----
vi.mock('@/hooks/useChatState', () => ({
  useChatState: () => ({
    chatState: H.chatState,
    actions: { setCurrentQuery: H.setCurrentQuery },
  }),
}));

// ----- redux dispatch + thunk -----
vi.mock('react-redux', () => ({
  useDispatch: () => H.dispatch,
}));

vi.mock('@/redux/thunks/agentMessageThunk', () => ({
  sendAgentMessage: vi.fn((payload) => ({ type: 'agent/sendAgentMessage', payload })),
}));

// ----- groupImportantEvents (imported from AgentChatSidebar, a heavy module) -----
vi.mock('@/components/agent/AgentChatSidebar', () => ({
  groupImportantEvents: (msgs) => H.groupImpl(msgs),
}));

// ----- heavy children: lightweight stubs -----
vi.mock('@/components/stick-to-bottom', () => {
  const StickToBottom = ({ children, className }) => (
    <div data-testid="stick-to-bottom" className={className}>
      {children}
    </div>
  );
  StickToBottom.Content = ({ children, className, status }) => (
    <div data-testid="stick-content" className={className} data-status={status}>
      {children}
    </div>
  );
  return { default: StickToBottom };
});

vi.mock('@/components/agent/ChatStatusAccordion', () => ({
  ChatStatusAccordion: ({ steps, eventType, isStreaming }) => (
    <div
      data-testid="status-accordion"
      data-event-type={eventType}
      data-streaming={String(isStreaming)}
    >
      {`steps:${steps?.length ?? 0}`}
    </div>
  ),
}));

vi.mock('@/components/chat/ChatMessageItem', () => ({
  default: ({ message, isStreaming, agentName }) => (
    <div
      data-testid="chat-message-item"
      data-streaming={String(isStreaming)}
      data-agent-name={agentName}
    >
      {message?.text ?? message?.id}
    </div>
  ),
}));

vi.mock('@/components/LoadingMessage', () => ({
  default: ({ userMessageCount }) => (
    <div data-testid="loading-message" data-count={userMessageCount} />
  ),
}));

// lucide-react icons: tiny stubs
vi.mock('lucide-react', () => ({
  MessageSquare: (props) => <svg data-testid="icon-message-square" {...props} />,
  SendHorizontal: (props) => <svg data-testid="icon-send" {...props} />,
}));

const { sendAgentMessage } = await import('@/redux/thunks/agentMessageThunk');

const renderChat = (agent = { id: 'agent-1', name: 'PolicyBot' }) =>
  render(<PolicyAssistantChat agent={agent} />);

beforeEach(() => {
  H.chatState = null;
  H.setCurrentQuery = vi.fn();
  H.dispatch = vi.fn();
  H.groupImpl = (msgs) => msgs;
  sendAgentMessage.mockClear();
});

describe('PolicyAssistantChat', () => {
  it('renders the empty state when there are no messages', () => {
    H.chatState = { messages: [], status: 'idle', conversationId: null };
    renderChat();

    expect(screen.getByText('Ask me anything about your policy')).toBeInTheDocument();
    expect(screen.getByTestId('icon-message-square')).toBeInTheDocument();
    // No messages and no loading indicator
    expect(screen.queryByTestId('chat-message-item')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    // empty-state class branch applied on Content
    expect(screen.getByTestId('stick-content').className).toContain('items-center');
  });

  it('handles a null chatState by defaulting to empty messages / idle status', () => {
    H.chatState = null;
    renderChat();
    expect(screen.getByText('Ask me anything about your policy')).toBeInTheDocument();
    expect(screen.getByTestId('stick-content').getAttribute('data-status')).toBe('idle');
  });

  it('renders plain chat messages and passes agent name + streaming flag for the last one', () => {
    H.chatState = {
      messages: [
        { id: 'm1', sender: 'user', text: 'Hello' },
        { id: 'm2', sender: 'assistant', text: 'Hi there' },
      ],
      status: 'streaming',
      conversationId: 'conv-9',
    };
    renderChat({ id: 'agent-1', name: 'PolicyBot' });

    const items = screen.getAllByTestId('chat-message-item');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Hello');
    expect(items[1]).toHaveTextContent('Hi there');
    // agentName forwarded
    expect(items[0].getAttribute('data-agent-name')).toBe('PolicyBot');
    // only the LAST item is marked streaming (status streaming)
    expect(items[0].getAttribute('data-streaming')).toBe('false');
    expect(items[1].getAttribute('data-streaming')).toBe('true');
    // empty-state class NOT applied
    expect(screen.getByTestId('stick-content').className).not.toContain('items-center');
  });

  it('renders a status-accordion group item (events ending in "-group")', () => {
    H.chatState = {
      messages: [{ id: 'g0', sender: 'user', text: 'x' }],
      status: 'loading',
      conversationId: null,
    };
    // Return a grouped item plus a normal message; group is in the streaming window.
    H.groupImpl = () => [
      {
        id: 'group-1',
        type: 'tool-group',
        eventType: 'tool',
        eventGroupSteps: [{ a: 1 }, { b: 2 }],
      },
      { id: 'm-last', sender: 'assistant', text: 'done' },
    ];
    renderChat();

    const accordion = screen.getByTestId('status-accordion');
    expect(accordion).toHaveTextContent('steps:2');
    expect(accordion.getAttribute('data-event-type')).toBe('tool');
    // index 0 >= length-2 (2-2=0) AND status loading -> streaming true
    expect(accordion.getAttribute('data-streaming')).toBe('true');
    // The trailing plain message is the last index -> streaming true under loading
    const item = screen.getByTestId('chat-message-item');
    expect(item.getAttribute('data-streaming')).toBe('true');
  });

  it('shows the loading indicator with the user message count when status is loading', () => {
    H.chatState = {
      messages: [
        { id: 'm1', sender: 'user', text: 'a' },
        { id: 'm2', sender: 'user', text: 'b' },
        { id: 'm3', sender: 'assistant', text: 'c' },
      ],
      status: 'loading',
      conversationId: null,
    };
    renderChat();

    const status = screen.getByRole('status');
    expect(status).toBeInTheDocument();
    const loading = screen.getByTestId('loading-message');
    // 2 user messages
    expect(loading.getAttribute('data-count')).toBe('2');
    // input disabled while sending
    expect(screen.getByPlaceholderText('Ask about your policy...')).toBeDisabled();
  });

  it('does NOT show the loading indicator when status is not loading', () => {
    H.chatState = { messages: [{ id: 'm1', sender: 'user', text: 'a' }], status: 'idle' };
    renderChat();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('updates the input value on change', () => {
    H.chatState = { messages: [], status: 'idle' };
    renderChat();
    const input = screen.getByPlaceholderText('Ask about your policy...');
    fireEvent.change(input, { target: { value: 'hello world' } });
    expect(input).toHaveValue('hello world');
  });

  it('send button is disabled when the query is empty/whitespace and enabled with text', () => {
    H.chatState = { messages: [], status: 'idle' };
    renderChat();
    const sendBtn = screen.getByLabelText('Send message');
    expect(sendBtn).toBeDisabled();

    const input = screen.getByPlaceholderText('Ask about your policy...');
    fireEvent.change(input, { target: { value: '   ' } });
    expect(sendBtn).toBeDisabled();

    fireEvent.change(input, { target: { value: 'real text' } });
    expect(sendBtn).not.toBeDisabled();
  });

  it('sends a message on button click: clears query, resets store query, dispatches thunk', () => {
    H.chatState = { messages: [], status: 'idle', conversationId: 'conv-7' };
    renderChat({ id: 'agent-42', name: 'PolicyBot' });

    const input = screen.getByPlaceholderText('Ask about your policy...');
    fireEvent.change(input, { target: { value: '  hi\n\tthere  ' } });
    fireEvent.click(screen.getByLabelText('Send message'));

    // local input cleared
    expect(input).toHaveValue('');
    // store current query reset
    expect(H.setCurrentQuery).toHaveBeenCalledWith({ agentId: 'agent-42', query: '' });
    // thunk dispatched with normalized (whitespace collapsed/trimmed) message
    expect(sendAgentMessage).toHaveBeenCalledWith({
      agentId: 'agent-42',
      message: 'hi there',
      agent: { id: 'agent-42', name: 'PolicyBot' },
      conversationId: 'conv-7',
      vaultKeys: [],
    });
    expect(H.dispatch).toHaveBeenCalledWith({
      type: 'agent/sendAgentMessage',
      payload: expect.objectContaining({ message: 'hi there' }),
    });
  });

  it('sends a message on Enter (without shift)', () => {
    H.chatState = { messages: [], status: 'idle', conversationId: null };
    renderChat({ id: 'agent-1', name: 'PolicyBot' });

    const input = screen.getByPlaceholderText('Ask about your policy...');
    fireEvent.change(input, { target: { value: 'enter-msg' } });
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: false });

    expect(sendAgentMessage).toHaveBeenCalledTimes(1);
    expect(sendAgentMessage).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'enter-msg', conversationId: null })
    );
  });

  it('does NOT send on Shift+Enter (newline)', () => {
    H.chatState = { messages: [], status: 'idle' };
    renderChat();

    const input = screen.getByPlaceholderText('Ask about your policy...');
    fireEvent.change(input, { target: { value: 'multi' } });
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });

    expect(sendAgentMessage).not.toHaveBeenCalled();
  });

  it('does NOT send on other keys (e.g. "a")', () => {
    H.chatState = { messages: [], status: 'idle' };
    renderChat();
    const input = screen.getByPlaceholderText('Ask about your policy...');
    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.keyDown(input, { key: 'a', shiftKey: false });
    expect(sendAgentMessage).not.toHaveBeenCalled();
  });

  it('does NOT send when the trimmed query is empty (whitespace only)', () => {
    H.chatState = { messages: [], status: 'idle' };
    renderChat();
    const input = screen.getByPlaceholderText('Ask about your policy...');
    fireEvent.change(input, { target: { value: '   \n\t ' } });
    // click is disabled, so invoke via Enter to hit the early-return branch
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: false });
    expect(sendAgentMessage).not.toHaveBeenCalled();
    expect(H.setCurrentQuery).not.toHaveBeenCalled();
  });

  it('does NOT send when already sending (status loading), hitting the isSending guard', () => {
    H.chatState = { messages: [], status: 'loading' };
    renderChat();
    const input = screen.getByPlaceholderText('Ask about your policy...');
    // input is disabled, but we can still fire keydown to exercise the guard
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: false });
    expect(sendAgentMessage).not.toHaveBeenCalled();
  });

  it('falls back to "Assistant" agent name when agent has no name', () => {
    H.chatState = {
      messages: [{ id: 'm1', sender: 'assistant', text: 'hi' }],
      status: 'idle',
    };
    renderChat({ id: 'agent-x' });
    expect(screen.getByTestId('chat-message-item').getAttribute('data-agent-name')).toBe(
      'Assistant'
    );
  });
});
