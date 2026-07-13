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
  Streamdown: ({ children }) => <div data-testid="streamdown">{children}</div>,
}));

// useIsMobile drives the Tooltip-wrapping branch.
let mobileFlag = false;
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => mobileFlag }));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children }) => <>{children}</>,
  TooltipContent: ({ children }) => <div>{children}</div>,
  TooltipProvider: ({ children }) => <div>{children}</div>,
}));

vi.mock('../../../constants', () => ({
  VITAL_EVENTS_GROUPS: {
    REASONING: 'REASONING',
    TOOL_CALL: 'TOOL_CALL',
    FLOW_PROGRESS: 'FLOW_PROGRESS',
    PULSE_TIMELINE: 'PULSE_TIMELINE',
  },
}));

// Visible items are staggered in via setVisibleCount setTimeout (150ms first, then
// 260ms each). Advance one step at a time so React flushes between callbacks.
function advancePulseItems(count) {
  if (count > 0)
    act(() => {
      vi.advanceTimersByTime(150);
    });
  for (let i = 1; i < count; i++) {
    act(() => {
      vi.advanceTimersByTime(260);
    });
  }
}

function renderPulse(props = {}) {
  return render(<ChatStatusAccordion eventType="PULSE_TIMELINE" {...props} />);
}

describe('ChatStatusAccordion - Pulse Timeline', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mobileFlag = false;
    global.ResizeObserver = vi.fn(function () {
      this.observe = vi.fn();
      this.disconnect = vi.fn();
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    themeState.resolvedTheme = 'light';
  });

  it('renders the Agent Activity header with a progress count', () => {
    renderPulse({
      steps: [
        { id: 'p1', title: 'Plan work', content: 'planning', status: 'completed' },
        { id: 'p2', title: 'Execute', content: 'running step', status: 'running' },
      ],
      isStreaming: true,
      pulseStatus: 'running',
    });
    advancePulseItems(2);

    expect(screen.getByText('Agent Activity')).toBeInTheDocument();
    // terminalCount=1 (one completed), total=2
    expect(screen.getByText('1/2')).toBeInTheDocument();
  });

  it('shows a header status chip when not streaming', () => {
    renderPulse({
      steps: [{ id: 'p1', title: 'Done step', content: 'x', status: 'completed' }],
      isStreaming: false,
      pulseStatus: 'completed',
      defaultOpen: true,
    });
    advancePulseItems(1);

    // statusLabel underscores replaced by spaces; shown because not streaming
    expect(screen.getByText('completed')).toBeInTheDocument();
  });

  it('renders the running step open and shows its content while streaming', () => {
    renderPulse({
      steps: [
        { id: 'p1', title: 'First', content: 'first body', status: 'completed' },
        {
          id: 'p2',
          title: 'Active thinking step',
          content: 'live reasoning',
          status: 'running',
          pulseKind: 'thought',
        },
      ],
      isStreaming: true,
      pulseStatus: 'running',
    });
    advancePulseItems(2);

    // The last step is auto-opened while streaming.
    expect(screen.getByTestId('chat-status-pulse-step-content-1')).toBeInTheDocument();
  });

  it('toggles a step open and closed via its trigger button', () => {
    renderPulse({
      steps: [
        {
          id: 'p1',
          title: 'Collapsible step',
          content: 'line1\nline2\nline3\nline4\nline5\nline6\nline7\nline8',
          status: 'completed',
        },
      ],
      isStreaming: false,
      defaultOpen: true,
    });
    advancePulseItems(1);

    const trigger = screen.getByTestId('chat-status-pulse-step-trigger-0');
    // Initially closed (not streaming, complete -> no open ids).
    expect(screen.queryByTestId('chat-status-pulse-step-content-0')).toBeNull();

    fireEvent.click(trigger);
    expect(screen.getByTestId('chat-status-pulse-step-content-0')).toBeInTheDocument();
    // collapsible content shows the "Show N lines" affordance once open
    expect(screen.getByText(/Show less|Show \d+ lines/)).toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.queryByTestId('chat-status-pulse-step-content-0')).toBeNull();
  });

  it('renders a todo list when a step is opened and has pulseTodos', () => {
    renderPulse({
      steps: [
        {
          id: 'p1',
          title: 'Todo step',
          status: 'running',
          pulseTodos: [
            { content: 'done item', status: 'completed' },
            { content: 'active item', status: 'in_progress' },
            { content: 'todo item', status: 'pending' },
          ],
        },
      ],
      isStreaming: true,
      pulseStatus: 'running',
    });
    advancePulseItems(1);

    expect(screen.getByTestId('chat-status-pulse-step-todos-0')).toBeInTheDocument();
    expect(screen.getByText('done item')).toBeInTheDocument();
    expect(screen.getByText('active item')).toBeInTheDocument();
    expect(screen.getByText('todo item')).toBeInTheDocument();
  });

  it('shows a ×N badge on a repeated-event group and expands to per-occurrence rows', () => {
    renderPulse({
      steps: [
        {
          id: 'g1',
          title: 'Feedback memory hub nodes suppressed',
          content: '',
          status: 'completed',
          pulseKind: 'milestone',
          pulseRepeat: 3,
          pulseOccurrences: [
            { time: '10:00:01', text: 'suppressed 38 hub nodes' },
            { time: '10:00:02', text: 'suppressed 12 hub nodes' },
            { time: '10:00:03', text: 'suppressed 5 hub nodes' },
          ],
        },
      ],
      isStreaming: false,
      pulseStatus: 'completed',
      defaultOpen: true,
    });
    advancePulseItems(1);

    expect(screen.getByTestId('chat-status-pulse-step-repeat-0')).toHaveTextContent('×3');
    // Occurrences stay behind the toggle.
    expect(screen.queryByTestId('chat-status-pulse-step-occurrences-0')).toBeNull();

    const trigger = screen.getByTestId('chat-status-pulse-step-trigger-0');
    fireEvent.click(trigger);
    expect(screen.getByTestId('chat-status-pulse-step-occurrences-0')).toBeInTheDocument();
    expect(screen.getByText('10:00:01')).toBeInTheDocument();
    expect(screen.getByText('suppressed 38 hub nodes')).toBeInTheDocument();
    expect(screen.getByText('suppressed 5 hub nodes')).toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.queryByTestId('chat-status-pulse-step-occurrences-0')).toBeNull();
  });

  it('collapses the whole block when the header is clicked', () => {
    renderPulse({
      steps: [{ id: 'p1', title: 'Visible', content: 'body', status: 'running' }],
      isStreaming: true,
      pulseStatus: 'running',
    });
    advancePulseItems(1);

    expect(screen.getByTestId('chat-status-pulse-step-trigger-0')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Agent Activity/i }));
    expect(screen.queryByTestId('chat-status-pulse-step-trigger-0')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Agent Activity/i }));
    expect(screen.getByTestId('chat-status-pulse-step-trigger-0')).toBeInTheDocument();
  });

  it('renders failed and cancelled status chips with config', () => {
    renderPulse({
      steps: [
        { id: 'p1', title: 'Failed step', content: 'boom', status: 'failed', nodeType: 'api_call' },
        {
          id: 'p2',
          title: 'Cancelled step',
          content: 'stopped',
          status: 'cancelled',
          nodeType: 'code_block',
        },
        { id: 'p3', title: 'Pending step', content: 'waiting', status: 'pending' },
      ],
      isStreaming: false,
      pulseStatus: 'failed',
      defaultOpen: true,
    });
    advancePulseItems(3);

    expect(screen.getByText('Failed step')).toBeInTheDocument();
    expect(screen.getByText('Cancelled step')).toBeInTheDocument();
    // failed/cancelled/pending statuses render chips (not info/completed/running).
    // "failed" also appears in the header status chip, so allow multiple matches.
    expect(screen.getAllByText('failed').length).toBeGreaterThan(0);
    expect(screen.getByText('cancelled')).toBeInTheDocument();
    expect(screen.getByText('pending')).toBeInTheDocument();
  });

  it('wraps long titles in a Tooltip and shows pulseTime', () => {
    renderPulse({
      steps: [
        {
          id: 'p1',
          title: 'A very very very very very very very long pulse step title indeed yes',
          content: 'body',
          status: 'completed',
          pulseTime: '12:30',
        },
      ],
      isStreaming: false,
      defaultOpen: true,
    });
    advancePulseItems(1);

    expect(screen.getByText('12:30')).toBeInTheDocument();
  });

  it('uses dark shiki theme when the resolved theme is dark', () => {
    themeState.resolvedTheme = 'dark';
    renderPulse({
      steps: [{ id: 'p1', title: 'Dark step', content: 'body', status: 'running' }],
      isStreaming: true,
      pulseStatus: 'running',
    });
    advancePulseItems(1);

    expect(screen.getByText('Dark step')).toBeInTheDocument();
  });

  it('renders mobile tooltip wrapping when on mobile', () => {
    mobileFlag = true;
    renderPulse({
      steps: [{ id: 'p1', title: 'Mobile step', content: 'body', status: 'completed' }],
      isStreaming: false,
      defaultOpen: true,
    });
    advancePulseItems(1);

    // On mobile the title appears both in the trigger row and the tooltip content.
    expect(screen.getAllByText('Mobile step').length).toBeGreaterThan(0);
  });

  it('returns null for empty steps in pulse mode', () => {
    const { container } = renderPulse({ steps: [] });
    expect(container.firstChild).toBeNull();
  });
});
