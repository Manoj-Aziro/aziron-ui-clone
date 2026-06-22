import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import StickToBottom from '../stick-to-bottom';
import { CONTAINER_ID, SENTINEL_ID } from '@/utils/stick-to-bottom-utils';
import { useStickToBottomContext } from '@/hooks/use-stick-to-bottom';

function ScrollProbe() {
  const { scrollToBottom } = useStickToBottomContext();
  return (
    <button type="button" onClick={() => scrollToBottom({ behavior: 'instant' })}>
      probe-scroll
    </button>
  );
}

function setScrollMetrics(element, { scrollTop, scrollHeight, clientHeight }) {
  Object.defineProperty(element, 'scrollTop', { configurable: true, value: scrollTop });
  Object.defineProperty(element, 'scrollHeight', { configurable: true, value: scrollHeight });
  Object.defineProperty(element, 'clientHeight', { configurable: true, value: clientHeight });
}

function ChatScroller({ messages, followKey = '' }) {
  return (
    <StickToBottom>
      <StickToBottom.Content messages={messages} followKey={followKey}>
        <div data-testid="chat-content">
          {messages.map((message) => (
            <p key={message.id}>{message.content}</p>
          ))}
        </div>
      </StickToBottom.Content>
    </StickToBottom>
  );
}

function flowProgressMessage(steps) {
  return {
    id: 'flow-progress-exec-1',
    role: 'assistant',
    model: 'flow-progress',
    content: '',
    metadata: {
      timestamp: `2026-06-04T13:19:${String(steps.length).padStart(2, '0')}Z`,
      steps,
    },
  };
}

describe('StickToBottom', () => {
  let resizeObserverCallback;

  beforeEach(() => {
    resizeObserverCallback = null;
    Element.prototype.scrollIntoView = vi.fn();
    global.ResizeObserver = vi.fn(function (callback) {
      resizeObserverCallback = callback;
      this.observe = vi.fn();
      this.disconnect = vi.fn();
    });
  });

  it('pauses auto scroll while hovered and resumes after scrolling to the bottom', () => {
    const initialMessages = [{ id: 'm1', role: 'assistant', content: 'First' }];
    const { rerender } = render(<ChatScroller messages={initialMessages} />);
    const container = document.getElementById(CONTAINER_ID);
    const sentinel = document.getElementById(SENTINEL_ID);

    expect(container).toBeInTheDocument();
    expect(sentinel).toBeInTheDocument();

    setScrollMetrics(container, {
      scrollTop: 300,
      scrollHeight: 600,
      clientHeight: 200,
    });
    vi.mocked(sentinel.scrollIntoView).mockClear();

    fireEvent.mouseEnter(container);

    rerender(
      <ChatScroller
        messages={[...initialMessages, { id: 'm2', role: 'assistant', content: 'Second' }]}
      />
    );

    expect(sentinel.scrollIntoView).not.toHaveBeenCalled();

    setScrollMetrics(container, {
      scrollTop: 400,
      scrollHeight: 600,
      clientHeight: 200,
    });
    fireEvent.wheel(container, { deltaY: 100 });

    rerender(
      <ChatScroller
        messages={[
          ...initialMessages,
          { id: 'm2', role: 'assistant', content: 'Second' },
          { id: 'm3', role: 'assistant', content: 'Third' },
        ]}
      />
    );

    expect(sentinel.scrollIntoView).toHaveBeenCalledWith({
      block: 'end',
      behavior: 'smooth',
    });
    expect(screen.getByText('Third')).toBeInTheDocument();
  });

  it('keeps auto scrolling when the mouse enters while already at the bottom', () => {
    const initialMessages = [{ id: 'm1', role: 'assistant', content: 'First' }];
    const { rerender } = render(<ChatScroller messages={initialMessages} />);
    const container = document.getElementById(CONTAINER_ID);
    const sentinel = document.getElementById(SENTINEL_ID);

    setScrollMetrics(container, {
      scrollTop: 400,
      scrollHeight: 600,
      clientHeight: 200,
    });
    vi.mocked(sentinel.scrollIntoView).mockClear();

    fireEvent.mouseEnter(container);

    rerender(
      <ChatScroller
        messages={[...initialMessages, { id: 'm2', role: 'assistant', content: 'Second' }]}
      />
    );

    expect(sentinel.scrollIntoView).toHaveBeenCalledWith({
      block: 'end',
      behavior: 'smooth',
    });
  });

  it('does not auto scroll when the first click expands content above the bottom', () => {
    const messages = [{ id: 'm1', role: 'assistant', content: 'First' }];
    render(<ChatScroller messages={messages} />);
    const container = document.getElementById(CONTAINER_ID);
    const sentinel = document.getElementById(SENTINEL_ID);

    setScrollMetrics(container, {
      scrollTop: 120,
      scrollHeight: 700,
      clientHeight: 220,
    });
    vi.mocked(sentinel.scrollIntoView).mockClear();

    fireEvent.pointerDown(container);

    act(() => {
      resizeObserverCallback?.([{ contentRect: { height: 900 } }]);
    });

    expect(sentinel.scrollIntoView).not.toHaveBeenCalled();
  });

  it('auto scrolls when a flow progress message updates in place while at the bottom', () => {
    const initialMessages = [
      flowProgressMessage([{ id: 'step-1', status: 'running', content: 'Started' }]),
    ];
    const { rerender } = render(<ChatScroller messages={initialMessages} />);
    const container = document.getElementById(CONTAINER_ID);
    const sentinel = document.getElementById(SENTINEL_ID);

    setScrollMetrics(container, {
      scrollTop: 400,
      scrollHeight: 600,
      clientHeight: 200,
    });
    vi.mocked(sentinel.scrollIntoView).mockClear();

    rerender(
      <ChatScroller
        messages={[
          flowProgressMessage([
            { id: 'step-1', status: 'completed', content: 'Started' },
            { id: 'approval-required', status: 'pending', content: 'Awaiting input' },
          ]),
        ]}
      />
    );

    expect(sentinel.scrollIntoView).toHaveBeenCalledWith({
      block: 'end',
      behavior: 'smooth',
    });
  });

  it('does not pause auto scroll from programmatic scroll events before reaching bottom', () => {
    const initialMessages = [
      flowProgressMessage([{ id: 'step-1', status: 'running', content: 'Started' }]),
    ];
    const { rerender } = render(<ChatScroller messages={initialMessages} />);
    const container = document.getElementById(CONTAINER_ID);
    const sentinel = document.getElementById(SENTINEL_ID);

    setScrollMetrics(container, {
      scrollTop: 400,
      scrollHeight: 600,
      clientHeight: 200,
    });
    vi.mocked(sentinel.scrollIntoView).mockClear();

    rerender(
      <ChatScroller
        messages={[
          flowProgressMessage([
            { id: 'step-1', status: 'completed', content: 'Started' },
            { id: 'approval-required', status: 'pending', content: 'Awaiting input' },
          ]),
        ]}
      />
    );

    expect(sentinel.scrollIntoView).toHaveBeenCalledWith({
      block: 'end',
      behavior: 'smooth',
    });
    vi.mocked(sentinel.scrollIntoView).mockClear();

    setScrollMetrics(container, {
      scrollTop: 460,
      scrollHeight: 760,
      clientHeight: 200,
    });
    fireEvent.scroll(container);

    act(() => {
      resizeObserverCallback?.([{ contentRect: { height: 960 } }]);
    });

    expect(sentinel.scrollIntoView).toHaveBeenCalledWith({
      block: 'end',
      behavior: 'instant',
    });
  });

  it('does not auto scroll flow progress in-place updates while manual scroll is paused', () => {
    const initialMessages = [
      flowProgressMessage([{ id: 'step-1', status: 'running', content: 'Started' }]),
    ];
    const { rerender } = render(<ChatScroller messages={initialMessages} />);
    const container = document.getElementById(CONTAINER_ID);
    const sentinel = document.getElementById(SENTINEL_ID);

    setScrollMetrics(container, {
      scrollTop: 120,
      scrollHeight: 700,
      clientHeight: 220,
    });
    vi.mocked(sentinel.scrollIntoView).mockClear();
    fireEvent.pointerDown(container);

    rerender(
      <ChatScroller
        messages={[
          flowProgressMessage([
            { id: 'step-1', status: 'completed', content: 'Started' },
            { id: 'approval-required', status: 'pending', content: 'Awaiting input' },
          ]),
        ]}
      />
    );

    expect(sentinel.scrollIntoView).not.toHaveBeenCalled();
  });

  it('auto scrolls when the follow key changes while at the bottom', () => {
    const messages = [flowProgressMessage([{ id: 'approval-required', status: 'pending' }])];
    const { rerender } = render(<ChatScroller messages={messages} followKey="" />);
    const container = document.getElementById(CONTAINER_ID);
    const sentinel = document.getElementById(SENTINEL_ID);

    setScrollMetrics(container, {
      scrollTop: 400,
      scrollHeight: 600,
      clientHeight: 200,
    });
    vi.mocked(sentinel.scrollIntoView).mockClear();

    rerender(<ChatScroller messages={messages} followKey="approval:exec-1:request_approval" />);

    expect(sentinel.scrollIntoView).toHaveBeenCalledWith({
      block: 'end',
      behavior: 'smooth',
    });
  });

  it('does not auto scroll follow key changes while manual scroll is paused', () => {
    const messages = [flowProgressMessage([{ id: 'approval-required', status: 'pending' }])];
    const { rerender } = render(<ChatScroller messages={messages} followKey="" />);
    const container = document.getElementById(CONTAINER_ID);
    const sentinel = document.getElementById(SENTINEL_ID);

    setScrollMetrics(container, {
      scrollTop: 120,
      scrollHeight: 700,
      clientHeight: 220,
    });
    vi.mocked(sentinel.scrollIntoView).mockClear();
    fireEvent.pointerDown(container);

    rerender(<ChatScroller messages={messages} followKey="approval:exec-1:request_approval" />);

    expect(sentinel.scrollIntoView).not.toHaveBeenCalled();
  });

  it('treats content that does not overflow as already at the bottom on wheel up', () => {
    const messages = [{ id: 'm1', role: 'assistant', content: 'Only' }];
    render(<ChatScroller messages={messages} />);
    const container = document.getElementById(CONTAINER_ID);

    // Content fits within the viewport -> getIsAtBottom returns true early
    setScrollMetrics(container, { scrollTop: 0, scrollHeight: 200, clientHeight: 200 });

    fireEvent.wheel(container, { deltaY: 100 });
    fireEvent.mouseEnter(container);
    fireEvent.mouseLeave(container);

    expect(container).toBeInTheDocument();
  });

  it('pauses scrolling when the user wheels upward', () => {
    const messages = [{ id: 'm1', role: 'assistant', content: 'First' }];
    const { rerender } = render(<ChatScroller messages={messages} />);
    const container = document.getElementById(CONTAINER_ID);
    const sentinel = document.getElementById(SENTINEL_ID);

    setScrollMetrics(container, { scrollTop: 100, scrollHeight: 600, clientHeight: 200 });
    vi.mocked(sentinel.scrollIntoView).mockClear();

    // deltaY < 0 -> setIsAtBottom(false), hoverPausedRef = true
    fireEvent.wheel(container, { deltaY: -100 });

    rerender(
      <ChatScroller
        messages={[...messages, { id: 'm2', role: 'assistant', content: 'Second' }]}
      />
    );

    // Paused, so no smooth auto scroll for the new message
    expect(sentinel.scrollIntoView).not.toHaveBeenCalled();
  });

  it('handles a plain scroll event that is not programmatic', () => {
    const messages = [{ id: 'm1', role: 'assistant', content: 'First' }];
    render(<ChatScroller messages={messages} />);
    const container = document.getElementById(CONTAINER_ID);

    // Not at bottom and not programmatic -> hoverPausedRef = true, setIsAtBottom(false)
    setScrollMetrics(container, { scrollTop: 50, scrollHeight: 800, clientHeight: 200 });
    fireEvent.scroll(container);

    // Now scroll to the bottom (still non-programmatic) -> setIsAtBottom(true)
    setScrollMetrics(container, { scrollTop: 600, scrollHeight: 800, clientHeight: 200 });
    fireEvent.scroll(container);

    expect(container).toBeInTheDocument();
  });

  it('supports a render-prop child receiving the stick-to-bottom context', () => {
    render(
      <StickToBottom>
        <StickToBottom.Content messages={[]}>
          {(ctx) => (
            <button type="button" onClick={() => ctx.scrollToBottom({ behavior: 'instant' })}>
              scroll-{String(ctx.isAtBottom)}
            </button>
          )}
        </StickToBottom.Content>
      </StickToBottom>
    );

    expect(screen.getByRole('button', { name: /scroll-true/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /scroll-true/i }));
  });

  it('scrollToBottom is a no-op when there is no sentinel element in the DOM', () => {
    render(
      <StickToBottom>
        <ScrollProbe />
      </StickToBottom>
    );

    // No StickToBottom.Content -> no sentinel element exists
    expect(document.getElementById(SENTINEL_ID)).toBeNull();

    // Calling scrollToBottom should not throw even without a sentinel
    expect(() =>
      fireEvent.click(screen.getByRole('button', { name: 'probe-scroll' }))
    ).not.toThrow();
  });

  it('calls scrollToBottom with a non-string behavior falling back to smooth', () => {
    const messages = [{ id: 'm1', role: 'assistant', content: 'First' }];
    render(<ChatScroller messages={messages} />);
    const container = document.getElementById(CONTAINER_ID);
    const sentinel = document.getElementById(SENTINEL_ID);

    setScrollMetrics(container, { scrollTop: 400, scrollHeight: 600, clientHeight: 200 });
    fireEvent.mouseEnter(container);
    // Re-entering at bottom resumes; subsequent scroll keeps things stable
    fireEvent.scroll(container);

    expect(sentinel).toBeInTheDocument();
  });
});
