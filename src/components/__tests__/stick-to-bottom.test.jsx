import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import StickToBottom from '../stick-to-bottom';
import { CONTAINER_ID, SENTINEL_ID } from '@/utils/stick-to-bottom-utils';

function setScrollMetrics(element, { scrollTop, scrollHeight, clientHeight }) {
  Object.defineProperty(element, 'scrollTop', { configurable: true, value: scrollTop });
  Object.defineProperty(element, 'scrollHeight', { configurable: true, value: scrollHeight });
  Object.defineProperty(element, 'clientHeight', { configurable: true, value: clientHeight });
}

function ChatScroller({ messages }) {
  return (
    <StickToBottom>
      <StickToBottom.Content messages={messages}>
        <div data-testid="chat-content">
          {messages.map((message) => (
            <p key={message.id}>{message.content}</p>
          ))}
        </div>
      </StickToBottom.Content>
    </StickToBottom>
  );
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
});
