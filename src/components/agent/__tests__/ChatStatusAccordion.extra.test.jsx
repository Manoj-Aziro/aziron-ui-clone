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
  Streamdown: ({ children, shikiTheme }) => (
    <div
      data-testid="streamdown"
      data-theme={Array.isArray(shikiTheme) ? shikiTheme.join(',') : ''}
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

describe('ChatStatusAccordion - Extended Coverage', () => {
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

  it('renders multiple reasoning steps as timeline rows', () => {
    render(
      <ChatStatusAccordion
        steps={[
          { id: 's1', content: 'Content 1' },
          { id: 's2', content: 'Content 2' },
          { id: 's3', content: 'Content 3' },
        ]}
        defaultOpen={true}
      />
    );
    advanceTimersForItems(3);

    expect(screen.getByText('Content 1')).toBeInTheDocument();
    expect(screen.getByText('Content 2')).toBeInTheDocument();
    expect(screen.getByText('Content 3')).toBeInTheDocument();
  });

  it('shows correct done/total count in TOOL_CALL header', () => {
    render(
      <ChatStatusAccordion
        steps={[
          { id: 's1', title: 'Tool A', content: 'done' },
          { id: 's2', title: 'Tool B', content: undefined },
        ]}
        eventType="TOOL_CALL"
      />
    );

    // doneCount=1 (only s1 has content), total=2
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('returns null for empty steps', () => {
    const { container } = render(<ChatStatusAccordion steps={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('returns null for null steps', () => {
    const { container } = render(<ChatStatusAccordion steps={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('reasoning block starts collapsed when not streaming', () => {
    render(<ChatStatusAccordion steps={[{ id: 's1', content: 'thought' }]} isStreaming={false} />);
    advanceTimersForItems(1);

    expect(screen.queryByText('thought')).toBeNull();
  });

  it('reasoning block starts expanded when streaming', () => {
    render(<ChatStatusAccordion steps={[{ id: 's1', content: 'thought' }]} isStreaming={true} />);
    advanceTimersForItems(1);

    expect(screen.getByText('thought')).toBeInTheDocument();
  });

  it('defaultOpen=true expands reasoning block without streaming', () => {
    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', content: 'visible thought' }]}
        defaultOpen={true}
        isStreaming={false}
      />
    );
    advanceTimersForItems(1);

    expect(screen.getByText('visible thought')).toBeInTheDocument();
  });

  it('toggles reasoning block on header button click', () => {
    render(<ChatStatusAccordion steps={[{ id: 's1', content: 'thought' }]} isStreaming={true} />);
    advanceTimersForItems(1);

    // Initially expanded (isStreaming=true)
    expect(screen.getByText('thought')).toBeInTheDocument();

    // Click to collapse
    fireEvent.click(screen.getByRole('button', { name: /Thinking/i }));
    expect(screen.queryByText('thought')).toBeNull();

    // Click to re-expand
    fireEvent.click(screen.getByRole('button', { name: /Thinking/i }));
    expect(screen.getByText('thought')).toBeInTheDocument();
  });

  it('renders tool step title in TOOL_CALL block', () => {
    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', title: 'odoo_ar_aging executed', content: '{}' }]}
        eventType="TOOL_CALL"
        defaultOpen={true}
      />
    );
    advanceTimersForItems(1);

    expect(screen.getByText('odoo_ar_aging executed')).toBeInTheDocument();
  });

  it('non-REASONING eventType renders ToolCallBlock (Tool Execution header)', () => {
    render(<ChatStatusAccordion steps={[{ id: 's1', content: 'data' }]} eventType="UNKNOWN" />);
    expect(screen.getByText('Tool Execution')).toBeInTheDocument();
  });
});
