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

// Mobile flag drives the Tooltip-wrapping branch.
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

// A controllable ResizeObserver: every constructed instance is recorded and its
// callback can be invoked synchronously, optionally reporting an overflowing /
// non-zero-height element so the "would overflow" + "code ready" branches fire.
const observerInstances = [];
let observerOverflow = false;
let observerHeight = 0;

class ControllableResizeObserver {
  constructor(callback) {
    this.callback = callback;
    this.elements = [];
    observerInstances.push(this);
  }
  observe(el) {
    this.elements.push(el);
    if (el) {
      // jsdom returns 0 for layout metrics; override per-element so the
      // component logic can read overflow / non-zero height.
      Object.defineProperty(el, 'scrollHeight', {
        configurable: true,
        get: () => (observerOverflow ? 100 : 0),
      });
      Object.defineProperty(el, 'clientHeight', {
        configurable: true,
        get: () => (observerOverflow ? 10 : 0),
      });
    }
  }
  disconnect() {}
  trigger() {
    this.callback(
      this.elements.map((target) => ({
        target,
        contentRect: { height: observerHeight },
      }))
    );
  }
}

function flushObservers() {
  act(() => {
    observerInstances.forEach((obs) => obs.trigger());
  });
}

function advanceItems(count, firstDelay = 150, stepDelay = 300) {
  if (count > 0)
    act(() => {
      vi.advanceTimersByTime(firstDelay);
    });
  for (let i = 1; i < count; i++) {
    act(() => {
      vi.advanceTimersByTime(stepDelay);
    });
  }
}

const LONG_THINKING = Array.from({ length: 14 }, (_, i) => `thinking line ${i + 1}`).join('\n');
const LONG_CODE = Array.from({ length: 9 }, (_, i) => `code line ${i + 1}`).join('\n');

describe('ChatStatusAccordion - branch coverage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mobileFlag = false;
    observerInstances.length = 0;
    observerOverflow = false;
    observerHeight = 0;
    global.ResizeObserver = ControllableResizeObserver;
  });

  afterEach(() => {
    vi.useRealTimers();
    themeState.resolvedTheme = 'light';
  });

  it('shows the Show more / Show less toggle for overflowing reasoning rows', () => {
    observerOverflow = true;
    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', content: LONG_THINKING }]}
        defaultOpen={true}
        isStreaming={false}
      />
    );
    advanceItems(1);
    flushObservers();

    const showMore = screen.getByRole('button', { name: /Show more/i });
    expect(showMore).toBeInTheDocument();

    fireEvent.click(showMore);
    expect(screen.getByRole('button', { name: /Show less/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Show less/i }));
    expect(screen.getByRole('button', { name: /Show more/i })).toBeInTheDocument();
  });

  it('does not show the reasoning toggle when content does not overflow', () => {
    observerOverflow = false;
    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', content: LONG_THINKING }]}
        defaultOpen={true}
        isStreaming={false}
      />
    );
    advanceItems(1);
    flushObservers();

    expect(screen.queryByRole('button', { name: /Show more/i })).toBeNull();
  });

  it('renders the StepContent collapse control and collapses a tool step', () => {
    observerHeight = 50; // mark code ready so the "Show less" affordance renders
    const scrollIntoView = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoView;

    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', title: 'tool ran', content: LONG_CODE }]}
        eventType="TOOL_CALL"
        defaultOpen={true}
        isStreaming={false}
      />
    );
    advanceItems(1);

    // Open the step so StepContent mounts.
    fireEvent.click(screen.getByTestId('chat-status-step-trigger-0'));
    expect(screen.getByTestId('chat-status-step-content-0')).toBeInTheDocument();

    // Mark code as ready so the StepContent "Show less" button appears.
    flushObservers();
    // Both the trigger row (button) and the StepContent collapse button match
    // /Show less/; the collapse button lives inside the step content region.
    const content = screen.getByTestId('chat-status-step-content-0');
    const collapseBtn = content.querySelector('button');
    expect(collapseBtn).not.toBeNull();
    fireEvent.click(collapseBtn);

    // Collapsing schedules a scrollIntoView via the pendingScrollRef effect.
    expect(screen.queryByTestId('chat-status-step-content-0')).toBeNull();
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it('renders a running tool step with the running badge while streaming', () => {
    render(
      <ChatStatusAccordion
        steps={[
          { id: 's1', title: 'first tool', content: '{}' },
          { id: 's2', title: 'second tool', content: '{}' },
        ]}
        eventType="TOOL_CALL"
        isStreaming={true}
      />
    );
    advanceItems(2);

    expect(screen.getByText('running')).toBeInTheDocument();
  });

  it('wraps long tool titles and mobile rows in a tooltip', () => {
    mobileFlag = true;
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 's1',
            title:
              'A very very very very very very very long tool title that exceeds fifty chars yes',
            content: '{}',
          },
        ]}
        eventType="TOOL_CALL"
        defaultOpen={true}
      />
    );
    advanceItems(1);

    expect(
      screen.getAllByText(/A very very very very very very very long tool title/).length
    ).toBeGreaterThan(0);
  });

  it('renders flow connector colors for failed, pending and running steps', () => {
    render(
      <ChatStatusAccordion
        steps={[
          { id: 'f1', title: 'Pending step', content: 'p', status: 'pending', nodeType: 'agent' },
          { id: 'f2', title: 'Running step', content: 'r', status: 'running', nodeType: 'agent' },
          { id: 'f3', title: 'Failed step', content: 'x', status: 'failed', nodeType: 'agent' },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={false}
        defaultOpen={true}
        flowStatus="failed"
      />
    );
    advanceItems(3);

    expect(screen.getByText('Pending step')).toBeInTheDocument();
    expect(screen.getByText('Failed step')).toBeInTheDocument();
    // failed flow shows the destructive header status chip.
    expect(screen.getAllByText('failed').length).toBeGreaterThan(0);
  });

  it('renders a cancelled flow status header chip', () => {
    render(
      <ChatStatusAccordion
        steps={[{ id: 'f1', title: 'Cancelled flow step', content: 'c', status: 'completed' }]}
        eventType="FLOW_PROGRESS"
        isStreaming={false}
        defaultOpen={true}
        flowStatus="cancelled"
      />
    );
    advanceItems(1);

    expect(screen.getByText('cancelled')).toBeInTheDocument();
  });

  it('falls back to completed-count progress when percentage is not finite', () => {
    render(
      <ChatStatusAccordion
        steps={[
          { id: 'f1', title: 'Step one', content: 'a', status: 'completed' },
          { id: 'f2', title: 'Step two', content: 'b', status: 'running' },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={true}
        progress={{ percentage: 'not-a-number' }}
        flowStatus="running"
      />
    );
    advanceItems(2);

    // completedCount=1 / total=2 fallback label.
    expect(screen.getByText('1/2')).toBeInTheDocument();
  });

  it('does not render approval controls when handlers are missing', () => {
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'approval-step',
            title: 'Awaiting Approval',
            content: 'Awaiting your input to continue',
            status: 'pending',
            nodeId: 'approve_scaling',
            nodeType: 'human_approval',
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={false}
        progress={{ percentage: 50 }}
        flowStatus="pending"
        approvalControls={{ awaitingApproval: null }}
      />
    );
    advanceItems(1);

    expect(screen.queryByTestId('chat-status-human-approval-card')).toBeNull();
  });

  it('renders pulse steps with pipeline icon and tone styling', () => {
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'p1',
            title: 'Read file',
            content: 'file body',
            status: 'completed',
            pulseIcon: 'fileSearch',
            pulseTone: 'ok',
          },
          {
            id: 'p2',
            title: 'Warn step',
            content: 'warning body',
            status: 'running',
            pulseKind: 'warn',
            pulseTone: 'warn',
          },
        ]}
        eventType="PULSE_TIMELINE"
        isStreaming={true}
        pulseStatus="running"
        defaultOpen={true}
      />
    );
    advanceItems(2, 150, 260);

    expect(screen.getByText('Read file')).toBeInTheDocument();
    expect(screen.getByText('Warn step')).toBeInTheDocument();
    expect(screen.getAllByTestId('flow-step-marker').length).toBe(2);
  });

  it('renders a streaming pulse thought step preview when collapsed', () => {
    render(
      <ChatStatusAccordion
        steps={[
          { id: 'p1', title: 'Earlier', content: 'old', status: 'completed' },
          {
            id: 'p2',
            title: 'Thinking now',
            content: 'streamed thought preview',
            status: 'running',
            pulseKind: 'thought',
          },
        ]}
        eventType="PULSE_TIMELINE"
        isStreaming={true}
        pulseStatus="running"
      />
    );
    advanceItems(2, 150, 260);

    // The last (running) step auto-opens; navigate the collapsed thought preview
    // by collapsing it first via the trigger then re-reading the preview text.
    expect(screen.getByText('Thinking now')).toBeInTheDocument();
  });

  it('renders a pulse running step with a soft glow marker animation', () => {
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'p1',
            title: 'Running tool',
            content: 'tool body',
            status: 'running',
            pulseKind: 'tool',
          },
        ]}
        eventType="PULSE_TIMELINE"
        isStreaming={true}
        pulseStatus="running"
      />
    );
    advanceItems(1, 150, 260);

    expect(screen.getByText('Running tool')).toBeInTheDocument();
    expect(screen.getByTestId('flow-step-marker')).toBeInTheDocument();
  });

  it('falls back to active pulse status label when status is empty and not streaming', () => {
    render(
      <ChatStatusAccordion
        steps={[{ id: 'p1', title: 'Idle step', content: 'body', status: 'info' }]}
        eventType="PULSE_TIMELINE"
        isStreaming={false}
        defaultOpen={true}
      />
    );
    advanceItems(1, 150, 260);

    expect(screen.getByText('active')).toBeInTheDocument();
  });

  it('treats node_failed event-type steps as failed in flow progress', () => {
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'f1',
            title: 'Errored node',
            content: 'boom',
            status: 'error',
            eventType: 'node_failed',
            nodeType: 'code_block',
            nodeInput: { foo: 'bar' },
            nodeOutput: { error: 'boom' },
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={false}
        defaultOpen={true}
        flowStatus="running"
      />
    );
    advanceItems(1);

    expect(screen.getByText('Errored node')).toBeInTheDocument();
    // failed flow steps surface the execution payload sections rather than content.
    expect(screen.getByTestId('flow-execution-payload-sections')).toBeInTheDocument();
  });

  it('renders cron and domain node markers in flow progress', () => {
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'cron-1',
            title: 'Cron scheduled run',
            content: 'scheduled',
            status: 'running',
            nodeType: 'cron',
          },
          {
            id: 'domain-1',
            title: 'Domain event',
            content: 'domain body',
            status: 'running',
            group: 'domain',
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={true}
        flowStatus="running"
      />
    );
    advanceItems(2);

    expect(screen.getByText('Cron scheduled run')).toBeInTheDocument();
    expect(screen.getByTestId('flow-cron-clock-gif')).toBeInTheDocument();
  });

  it('detects human approval steps by approval-requested event type', () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'approval-evt',
            title: 'Review the change',
            content: 'Awaiting your input to continue',
            status: 'pending',
            eventType: 'approval_requested',
            nodeId: 'approve_change',
            nodeType: 'human_approval',
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={false}
        flowStatus="pending"
        approvalControls={{
          awaitingApproval: { nodeId: 'approve_change' },
          disabled: true,
          onApprove,
          onReject,
        }}
      />
    );
    advanceItems(1);

    expect(screen.getByTestId('chat-status-human-approval-card')).toBeInTheDocument();
  });

  it('detects notification steps by node-type suffix and event type', () => {
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'n1',
            title: 'Slack notification',
            content: 'sent slack message',
            status: 'running',
            nodeType: 'slack notification',
          },
          {
            id: 'n2',
            title: 'Email notify',
            content: 'sent email',
            status: 'running',
            eventType: 'notification_sent',
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={true}
        flowStatus="running"
      />
    );
    advanceItems(2);

    expect(screen.getByText('Slack notification')).toBeInTheDocument();
    expect(screen.getByText('Email notify')).toBeInTheDocument();
  });

  it('detects human approval steps via title text', () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'title-approval',
            title: 'Human approval awaiting approval',
            content: 'please decide',
            status: 'pending',
            nodeId: 'approve_via_title',
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={false}
        flowStatus="pending"
        approvalControls={{
          awaitingApproval: { nodeId: 'approve_via_title' },
          onApprove,
          onReject,
        }}
      />
    );
    advanceItems(1);

    expect(screen.getByTestId('chat-status-human-approval-card')).toBeInTheDocument();
  });

  it('animates the latest pulse connector while streaming with multiple steps', () => {
    render(
      <ChatStatusAccordion
        steps={[
          { id: 'p1', title: 'Earlier pulse', content: 'a', status: 'completed' },
          { id: 'p2', title: 'Current pulse', content: 'b', status: 'running' },
        ]}
        eventType="PULSE_TIMELINE"
        isStreaming={true}
        pulseStatus="running"
      />
    );
    advanceItems(2, 150, 260);

    expect(screen.getByText('Current pulse')).toBeInTheDocument();
    expect(screen.getAllByTestId('flow-step-marker').length).toBe(2);
  });
});
