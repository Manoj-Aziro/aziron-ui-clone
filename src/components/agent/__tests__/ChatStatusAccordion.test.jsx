import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';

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
  Streamdown: ({ children, shikiTheme, rehypePlugins, components, animated, isAnimating }) => (
    <div
      data-testid="streamdown"
      data-theme={Array.isArray(shikiTheme) ? shikiTheme.join(',') : ''}
      data-rehype-count={Array.isArray(rehypePlugins) ? String(rehypePlugins.length) : '0'}
      data-has-fence-renderer={components?.['fence-renderer'] ? 'true' : 'false'}
      data-animated={animated ? 'true' : 'false'}
      data-is-animating={isAnimating ? 'true' : 'false'}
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
    FLOW_PROGRESS: 'FLOW_PROGRESS',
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

    expect(screen.getByTestId('chat-status-step-content-0')).toHaveClass(
      'rounded-md',
      'bg-muted/50',
      'px-2',
      'py-1',
      'text-xs',
      'whitespace-pre-wrap',
      '[overflow-wrap:anywhere]',
      '[&_.tl-step-code_*]:!text-xs',
      '[&_.tl-step-code_p]:!my-0',
      'dark:bg-muted/30'
    );
    expect(screen.getByTestId('chat-status-step-content-0')).not.toHaveClass(
      'border',
      'border-border/60'
    );
    expect(screen.getByTestId('streamdown')).toBeInTheDocument();
  });

  it('does not configure Streamdown fade animation for streaming tool content', () => {
    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', title: 'tool ran', content: '{}' }]}
        eventType="TOOL_CALL"
        isStreaming={true}
      />
    );
    advanceTimersForItems(1);

    expect(screen.getByTestId('streamdown')).toHaveAttribute('data-animated', 'false');
    expect(screen.getByTestId('streamdown')).toHaveAttribute('data-is-animating', 'false');
  });

  it('renders completed tool content without Streamdown fade animation', () => {
    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', title: 'tool ran', content: '{}' }]}
        eventType="TOOL_CALL"
        defaultOpen={true}
        isStreaming={false}
      />
    );
    advanceTimersForItems(1);
    fireEvent.click(screen.getByRole('button', { name: /tool ran/i }));

    expect(screen.getByTestId('streamdown')).toHaveAttribute('data-animated', 'false');
    expect(screen.getByTestId('streamdown')).toHaveAttribute('data-is-animating', 'false');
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

  it('renders flow progress header, status, progress, and node type', () => {
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'flow-step-1',
            title: 'Started: Parse User Input (Agent Call)',
            content: '{"message":"started"}',
            status: 'running',
            nodeType: 'agent_call',
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={true}
        progress={{ percentage: 64 }}
        flowStatus="running"
      />
    );
    advanceTimersForItems(1);

    expect(screen.getByText('Flow Progress')).toBeInTheDocument();
    expect(screen.getByText('64%')).toBeInTheDocument();
    expect(screen.queryByText('running')).not.toBeInTheDocument();
    expect(screen.getByText('Started: Parse User Input (Agent Call)')).toBeInTheDocument();
    expect(screen.getByText('agent call')).toBeInTheDocument();
    // Agent-call rows now use the bot GIF marker (no spark node-effect) after the
    // "active step highlight & added gif" redesign.
    expect(screen.getByTestId('flow-step-marker')).not.toHaveAttribute('data-node-effect');
    expect(screen.getByTestId('flow-agent-call-bot-gif')).toBeInTheDocument();
    expect(screen.getByTestId('streamdown')).toHaveAttribute('data-animated', 'false');
  });

  it('uses the gear GIF marker for running API call nodes', () => {
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'flow-step-api',
            title: 'Started: Fetch Customer (API Call)',
            content: '{"url":"/customers"}',
            status: 'running',
            nodeType: 'api_call',
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={true}
        progress={{ percentage: 32 }}
        flowStatus="running"
      />
    );
    advanceTimersForItems(1);

    expect(screen.getByText('api call')).toBeInTheDocument();
    expect(screen.getByTestId('flow-api-call-gear-gif')).toHaveAttribute(
      'src',
      expect.stringContaining('gear.gif')
    );
    expect(screen.getByTestId('flow-step-marker')).toHaveClass('bg-emerald-500/10');
  });

  it('renders notification content and node-type markers inside flow progress rows', () => {
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'flow-step-1',
            title: 'Completed: Extract Variables (Code Block)',
            content: '{"success":true}',
            status: 'completed',
            nodeType: 'code_block',
          },
          {
            id: 'flow-notification-1',
            title: 'Rca Status Update',
            content: 'Stage(2/8): Getting Issue Summary...',
            status: 'running',
            group: 'notification',
            isNotification: true,
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={true}
        progress={{ percentage: 72 }}
        flowStatus="running"
      />
    );
    advanceTimersForItems(2);

    expect(screen.getAllByTestId('flow-step-marker')).toHaveLength(2);
    expect(screen.getAllByTestId('flow-step-marker')[1]).toHaveAttribute(
      'data-node-effect',
      'ping'
    );
    expect(screen.getByText('code block')).toBeInTheDocument();
    expect(screen.getByText('notification')).toBeInTheDocument();
    expect(screen.getByText('Rca Status Update')).toBeInTheDocument();
    expect(screen.getByText('Stage(2/8): Getting Issue Summary...')).toBeInTheDocument();
    expect(screen.queryByTestId('chat-status-flow-step-trail')).not.toBeInTheDocument();
    expect(screen.getByTestId('chat-status-flow-step-content-1')).toBeInTheDocument();
  });

  it('notifies when a node-specific flow row is opened', () => {
    const onFlowStepOpen = vi.fn();

    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'flow-step-1',
            title: 'Jira Files Downloaded',
            content: 'Downloaded files',
            status: 'completed',
            nodeId: 'download_jira_files',
            nodeType: 'code_block',
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={false}
        defaultOpen={true}
        progress={{ percentage: 100 }}
        flowStatus="completed"
        onFlowStepOpen={onFlowStepOpen}
      />
    );
    advanceTimersForItems(1);

    fireEvent.click(screen.getByRole('button', { name: /jira files downloaded/i }));

    expect(onFlowStepOpen).toHaveBeenCalledWith(
      'download_jira_files',
      expect.objectContaining({ nodeId: 'download_jira_files' })
    );
  });

  it('uses a subtle active marker for running code block rows', () => {
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'code-step',
            title: 'Jira Files Downloaded',
            content: 'Downloading Jira files...',
            status: 'running',
            nodeType: 'code_block',
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={true}
        progress={{ percentage: 42 }}
        flowStatus="running"
      />
    );
    advanceTimersForItems(1);

    expect(screen.getByText(/code block/i)).toBeInTheDocument();
    // Running code-block rows now use a static cyan marker (no breathe node-effect)
    // after the "active step highlight & added gif" redesign.
    expect(screen.getByTestId('flow-step-marker')).not.toHaveAttribute('data-node-effect');
    expect(screen.getByTestId('flow-step-marker')).toHaveClass('bg-cyan-500/10');
  });

  it('opens failed flow steps with input and output payload sections', () => {
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'flow-step-failed',
            title: 'Failed: Upload Files (Code Block)',
            content: '```json\n{\n  "error": "SyntaxError"\n}\n```',
            status: 'failed',
            nodeType: 'code_block',
            nodeInput: {
              node_config: {
                code: 'print("hello")',
                language: 'python',
              },
            },
            nodeOutput: { error: 'SyntaxError' },
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={false}
        progress={{ percentage: 81.25 }}
        flowStatus="failed"
      />
    );
    advanceTimersForItems(1);

    expect(screen.getByText('Failed: Upload Files (Code Block)')).toBeInTheDocument();
    expect(screen.queryByTestId('chat-status-flow-step-content-0')).not.toBeInTheDocument();
    expect(screen.getByTestId('flow-execution-payload-sections')).toBeInTheDocument();
    expect(screen.getByText('node config code')).toBeInTheDocument();
    expect(screen.getByText('Node Input')).toBeInTheDocument();
    expect(screen.getByText('Node Output')).toBeInTheDocument();
  });

  it('keeps notification rows open and closes other flow details after completion', () => {
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'flow-step-1',
            title: 'Completed: Store All Jira Data (Code Block)',
            content: '{"hidden":true}',
            status: 'completed',
            nodeType: 'code_block',
          },
          {
            id: 'flow-notification-1',
            title: 'Rca Upload Complete',
            content: 'RCA Ticket Created and Files Uploaded Successfully',
            status: 'completed',
            group: 'notification',
            isNotification: true,
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={false}
        progress={{ percentage: 100 }}
        flowStatus="completed"
      />
    );
    advanceTimersForItems(2);

    expect(screen.getByText('completed')).toBeInTheDocument();
    expect(screen.queryByText('{"hidden":true}')).not.toBeInTheDocument();
    expect(
      screen.getByText('RCA Ticket Created and Files Uploaded Successfully')
    ).toBeInTheDocument();
    expect(screen.getByTestId('chat-status-flow-step-content-1')).toBeInTheDocument();
  });

  it('opens notification node-type rows even without isNotification metadata', () => {
    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'notify-node-started',
            title: 'Notify: RCA Complete',
            content:
              'RCA Analysis Complete!\n\nJira Issue: KAN-08 RCA Ticket ID:\n\nRCA processing has completed successfully.',
            status: 'running',
            nodeType: 'notification',
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={false}
        progress={{ percentage: 100 }}
        flowStatus="completed"
      />
    );
    advanceTimersForItems(1);

    expect(screen.getByText('Notify: RCA Complete')).toBeInTheDocument();
    expect(screen.getByText('notification')).toBeInTheDocument();
    expect(screen.getByText(/RCA processing has completed successfully/)).toBeInTheDocument();
    expect(screen.getByTestId('flow-step-marker')).not.toHaveAttribute('data-node-effect');
    expect(screen.getByTestId('chat-status-flow-step-content-0')).toHaveClass('mt-2');
    expect(screen.getByTestId('chat-status-flow-step-content-0')).not.toHaveClass(
      'border-indigo-500/15'
    );
  });

  it('renders approval controls for the active human approval flow step', () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();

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
            raw: { executionId: 'exec-approval' },
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={false}
        progress={{ percentage: 50 }}
        flowStatus="pending"
        approvalControls={{
          awaitingApproval: { executionId: 'exec-approval', nodeId: 'approve_scaling' },
          disabled: false,
          onApprove,
          onReject,
        }}
      />
    );
    advanceTimersForItems(1);

    fireEvent.click(screen.getByRole('button', { name: /approve/i }));
    fireEvent.click(screen.getByRole('button', { name: /reject/i }));

    expect(screen.getByTestId('chat-status-human-approval-card')).toBeInTheDocument();
    expect(screen.getByTestId('flow-step-marker')).toHaveAttribute('data-node-effect', 'approval');
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(onReject).toHaveBeenCalledTimes(1);
  });

  it('renders approval controls only once for the active input request step', () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();

    render(
      <ChatStatusAccordion
        steps={[
          {
            id: 'approval-started',
            title: 'Started Approval',
            content: 'Select Approve or Reject after reviewing the remediation.',
            status: 'running',
            eventType: 'node_started',
            nodeId: 'request_approval',
            nodeType: 'human_approval',
            raw: { executionId: 'exec-approval' },
          },
          {
            id: 'approval-required',
            title: 'Awaiting input',
            content: 'Awaiting your input to continue',
            status: 'pending',
            eventType: 'input_required',
            nodeId: 'request_approval',
            nodeType: 'human_approval',
            raw: { executionId: 'exec-approval' },
          },
        ]}
        eventType="FLOW_PROGRESS"
        isStreaming={false}
        progress={{ percentage: 54 }}
        flowStatus="pending"
        approvalControls={{
          awaitingApproval: { executionId: 'exec-approval', nodeId: 'request_approval' },
          disabled: false,
          onApprove,
          onReject,
        }}
      />
    );
    advanceTimersForItems(2);

    expect(screen.getAllByRole('button', { name: /^approve$/i })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /^reject$/i })).toHaveLength(1);
  });
});
