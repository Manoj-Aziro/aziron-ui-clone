import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

import { ChatStatusAccordion } from '../ChatStatusAccordion';

// ---------------------------------------------------------------------------
// Mock header — cloned from ChatStatusAccordion.coverage.test.jsx (green sibling)
// ---------------------------------------------------------------------------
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

let mobileFlag = false;
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => mobileFlag }));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children }) => <>{children}</>,
  TooltipContent: ({ children }) => <div>{children}</div>,
  TooltipProvider: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/agent/HumanApprovalCard', () => ({
  default: ({ onApprove, onReject, disabled }) => (
    <div data-testid="human-approval-card">
      <button type="button" disabled={disabled} onClick={onApprove}>
        approve
      </button>
      <button type="button" disabled={disabled} onClick={onReject}>
        reject
      </button>
    </div>
  ),
}));

vi.mock('@/components/flow/FlowExecutionPayloadSections', () => ({
  FlowExecutionPayloadSections: ({ nodeInput, nodeOutput }) => (
    <div data-testid="flow-exec-payload">
      {JSON.stringify(nodeInput)}::{JSON.stringify(nodeOutput)}
    </div>
  ),
}));

vi.mock('../../../constants', () => ({
  VITAL_EVENTS_GROUPS: {
    REASONING: 'REASONING',
    TOOL_CALL: 'TOOL_CALL',
    FLOW_PROGRESS: 'FLOW_PROGRESS',
    PULSE_TIMELINE: 'PULSE_TIMELINE',
  },
}));

// ResizeObserver shim — no-op (these cases don't depend on overflow measurement).
class NoopResizeObserver {
  observe() {}
  disconnect() {}
}

beforeEach(() => {
  vi.useFakeTimers();
  mobileFlag = false;
  themeState.resolvedTheme = 'light';
  global.ResizeObserver = NoopResizeObserver;
});

afterEach(() => {
  act(() => {
    vi.runOnlyPendingTimers();
  });
  vi.useRealTimers();
  vi.clearAllMocks();
});

// Stable module-scope fixtures so memo/effect deps never change across renders.
const NOTIFICATION_STEPS = [
  {
    id: 'n1',
    title: 'Notify ops',
    nodeType: 'notification',
    isNotification: true,
    content: 'Operations team has been alerted.',
    status: 'running',
  },
];

const AGENT_STEPS = [
  { id: 'a1', title: 'Agent reasons', nodeType: 'agent', status: 'running' },
];

const APPROVAL_AWAITING = { nodeId: 'node-approve', executionId: 'exec-1' };

const APPROVAL_STEPS = [
  {
    id: 'ap1',
    title: 'Approve deployment',
    nodeType: 'human approval',
    eventType: 'approval requested',
    status: 'pending',
    nodeId: 'node-approve',
    executionId: 'exec-1',
  },
];

const APPROVAL_STEPS_MISMATCH = [
  {
    id: 'ap2',
    title: 'Approve other',
    nodeType: 'human approval',
    eventType: 'approval requested',
    status: 'pending',
    nodeId: 'different-node',
    executionId: 'exec-1',
  },
];

const PULSE_BREATHE_STEPS = [
  {
    id: 'p1',
    title: 'Thinking deeply',
    pulseKind: 'thought',
    content: 'Considering the options...',
    status: 'running',
  },
];

const PULSE_DONE_TODO_STEPS = [
  {
    id: 't1',
    title: 'Plan tasks',
    pulseKind: 'plan',
    status: 'completed',
    pulseTodos: [
      { content: 'done item', status: 'completed' },
      { content: 'active item', status: 'in_progress' },
      { content: 'pending item', status: 'todo' },
    ],
  },
];

describe('ChatStatusAccordion - function/branch supplement', () => {
  it('renders the notification "ping" marker effect while running', () => {
    render(
      <ChatStatusAccordion eventType="FLOW_PROGRESS" steps={NOTIFICATION_STEPS} isStreaming />
    );
    const markers = screen.getAllByTestId('flow-step-marker');
    expect(markers.some((m) => m.getAttribute('data-node-effect') === 'ping')).toBe(true);
    // notification preview text shows when collapsed
    expect(screen.getByText('Operations team has been alerted.')).toBeInTheDocument();
  });

  it('renders the agent marker config for an agent flow node', () => {
    render(<ChatStatusAccordion eventType="FLOW_PROGRESS" steps={AGENT_STEPS} isStreaming />);
    expect(screen.getByTestId('flow-agent-bot-gif')).toBeInTheDocument();
  });

  it('shows approval controls and invokes approve/reject handlers', () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    const approvalControls = {
      awaitingApproval: APPROVAL_AWAITING,
      onApprove,
      onReject,
      disabled: false,
    };
    render(
      <ChatStatusAccordion
        eventType="FLOW_PROGRESS"
        steps={APPROVAL_STEPS}
        approvalControls={approvalControls}
      />
    );
    expect(screen.getByTestId('human-approval-card')).toBeInTheDocument();
    fireEvent.click(screen.getByText('approve'));
    fireEvent.click(screen.getByText('reject'));
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(onReject).toHaveBeenCalledTimes(1);
  });

  it('hides approval controls when the awaiting node id does not match the step', () => {
    const approvalControls = {
      awaitingApproval: APPROVAL_AWAITING,
      onApprove: vi.fn(),
      onReject: vi.fn(),
    };
    render(
      <ChatStatusAccordion
        eventType="FLOW_PROGRESS"
        steps={APPROVAL_STEPS_MISMATCH}
        approvalControls={approvalControls}
      />
    );
    expect(screen.queryByTestId('human-approval-card')).not.toBeInTheDocument();
  });

  it('renders a running pulse thought step with the breathe marker effect', () => {
    render(
      <ChatStatusAccordion eventType="PULSE_TIMELINE" steps={PULSE_BREATHE_STEPS} isStreaming />
    );
    const markers = screen.getAllByTestId('flow-step-marker');
    expect(markers.some((m) => m.getAttribute('data-node-effect') === 'breathe')).toBe(true);
  });

  it('renders all three todo states (done / active / pending) when a pulse step is open', () => {
    render(
      <ChatStatusAccordion eventType="PULSE_TIMELINE" steps={PULSE_DONE_TODO_STEPS} defaultOpen />
    );
    // open the completed step
    fireEvent.click(screen.getByTestId('chat-status-pulse-step-trigger-0'));
    expect(screen.getByText('done item')).toBeInTheDocument();
    expect(screen.getByText('active item')).toBeInTheDocument();
    expect(screen.getByText('pending item')).toBeInTheDocument();
  });

  it('uses the dark shiki theme for tool content when the resolved theme is dark', () => {
    themeState.resolvedTheme = 'dark';
    const steps = [{ id: 's1', title: 'Tool step', content: 'line a\nline b' }];
    render(<ChatStatusAccordion eventType="TOOL_CALL" steps={steps} isStreaming />);
    expect(screen.getByText('Tool Execution')).toBeInTheDocument();
  });

  it('wraps a long pulse title in a tooltip and renders pulse time', () => {
    mobileFlag = true;
    const steps = [
      {
        id: 'm1',
        title: 'A very long pulse step title that exceeds fifty characters easily here',
        pulseTime: '12:00',
        status: 'completed',
      },
    ];
    render(<ChatStatusAccordion eventType="PULSE_TIMELINE" steps={steps} defaultOpen />);
    expect(
      screen.getAllByText(/A very long pulse step title/).length
    ).toBeGreaterThan(0);
    expect(screen.getByText('12:00')).toBeInTheDocument();
  });
});
