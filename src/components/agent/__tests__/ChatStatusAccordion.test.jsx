import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

import { ChatStatusAccordion } from '../ChatStatusAccordion';

const themeState = { resolvedTheme: 'light' };

vi.mock('next-themes', () => ({
  useTheme: () => themeState,
}));

vi.mock('@streamdown/code', () => ({ code: {} }));
vi.mock('@/components/chat/renderers/streamdownConfig', () => ({
  STREAMDOWN_COMPONENTS: { 'fence-renderer': () => null },
  STREAMDOWN_REHYPE_PLUGINS: [() => {}],
}));

vi.mock('streamdown', () => ({
  Streamdown: ({ children, shikiTheme, rehypePlugins, components }) => (
    <div
      data-testid="streamdown"
      data-theme={Array.isArray(shikiTheme) ? shikiTheme.join(',') : ''}
      data-rehype-count={Array.isArray(rehypePlugins) ? String(rehypePlugins.length) : '0'}
      data-has-fence-renderer={components?.['fence-renderer'] ? 'true' : 'false'}
    >
      {children}
    </div>
  ),
}));

vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }));

vi.mock('../../../constants', () => ({
  VITAL_EVENTS_GROUPS: {
    REASONING: 'REASONING',
    TOOL_CALL: 'TOOL_CALL',
  },
}));

// Advance the staggered-entrance timer one step at a time so React can flush
// state updates between each setTimeout callback.
function advanceTimersForItems(count) {
  if (count > 0)
    act(() => {
      vi.advanceTimersByTime(150);
    });
  for (let i = 1; i < count; i++) {
    act(() => {
      vi.advanceTimersByTime(300);
    });
  }
}

describe('ChatStatusAccordion', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    global.ResizeObserver = vi.fn(function () {
      this.observe = vi.fn();
      this.disconnect = vi.fn();
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    themeState.resolvedTheme = 'light';
  });

  it('returns null for empty or missing steps', () => {
    const { container, rerender } = render(<ChatStatusAccordion steps={[]} />);
    expect(container.firstChild).toBeNull();

    rerender(<ChatStatusAccordion steps={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders Thinking header for REASONING event type', () => {
    render(<ChatStatusAccordion steps={[{ id: 's1', content: 'thought' }]} />);
    expect(screen.getByText('Thinking')).toBeInTheDocument();
  });

  it('renders Tool Execution header for TOOL_CALL event type', () => {
    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', title: 'ran tool', content: 'result' }]}
        eventType="TOOL_CALL"
      />
    );
    expect(screen.getByText('Tool Execution')).toBeInTheDocument();
  });

  it('reasoning step content renders as plain text, not via Streamdown', () => {
    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', content: 'my reasoning' }]}
        defaultOpen={true}
        isStreaming={false}
      />
    );
    advanceTimersForItems(1);

    expect(screen.getByText('my reasoning')).toBeInTheDocument();
    expect(screen.queryByTestId('streamdown')).toBeNull();
  });

  it('tool step content renders via Streamdown', () => {
    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', title: 'tool ran', content: '{}' }]}
        eventType="TOOL_CALL"
        isStreaming={true}
      />
    );
    advanceTimersForItems(1);

    expect(screen.getByTestId('streamdown')).toBeInTheDocument();
  });

  it('wires structured fence renderer into Streamdown for tool content', () => {
    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', title: 'tool ran', content: '{}' }]}
        eventType="TOOL_CALL"
        isStreaming={true}
      />
    );
    advanceTimersForItems(1);

    expect(screen.getByTestId('streamdown')).toHaveAttribute('data-rehype-count', '1');
    expect(screen.getByTestId('streamdown')).toHaveAttribute('data-has-fence-renderer', 'true');
  });

  it('uses github-light,github-light Streamdown theme in light mode', () => {
    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', title: 'tool ran', content: '{}' }]}
        eventType="TOOL_CALL"
        isStreaming={true}
      />
    );
    advanceTimersForItems(1);

    expect(screen.getByTestId('streamdown')).toHaveAttribute(
      'data-theme',
      'github-light,github-light'
    );
  });

  it('uses github-dark,github-dark Streamdown theme in dark mode', () => {
    themeState.resolvedTheme = 'dark';
    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', title: 'tool ran', content: '{}' }]}
        eventType="TOOL_CALL"
        isStreaming={true}
      />
    );
    advanceTimersForItems(1);

    expect(screen.getByTestId('streamdown')).toHaveAttribute(
      'data-theme',
      'github-dark,github-dark'
    );
  });

  it('shows pondering working text in REASONING block while streaming', () => {
    render(<ChatStatusAccordion steps={[{ id: 's1', content: 'thought' }]} isStreaming={true} />);
    // 2 rows: the step row + the pondering sentinel
    advanceTimersForItems(2);

    expect(screen.getByText(/working/i)).toBeInTheDocument();
  });
});
