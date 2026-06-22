import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseTimeline from '../PulseTimeline';

// Complementary coverage tests for PulseTimeline.
// The sibling PulseTimeline.test.jsx already covers: pipeline summarization, live badge,
// streaming auto-expand, basic steer send, disabled composer, working state, running marker,
// per-kind icons, and failed status. These NEW cases target the remaining branches:
// the Raw log view, the empty-activity state, todo/plan steps, steer error/guard paths,
// cancelled session status, and steer-success textarea reset.

const mocks = vi.hoisted(() => ({
  sendSteer: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: { sendSteer: (...a) => mocks.sendSteer(...a) },
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...a) => mocks.toastSuccess(...a),
    error: (...a) => mocks.toastError(...a),
  },
}));

const EVENTS = [
  {
    id: 'e1',
    status: 'success',
    title: 'PR review session created',
    occurred_at: '2026-06-09T11:31:32Z',
  },
  {
    id: 'e2',
    status: 'running',
    event_type: 'agent.toolCall',
    message: '{"tool":"readFile","batchFiles":[{"path":"internal/auth/sso.go"}]}',
    occurred_at: '2026-06-09T11:31:59Z',
  },
  {
    id: 'e3',
    status: 'info',
    event_type: 'agent.say',
    message: 'Investigating the SSO provider registry now.',
    occurred_at: '2026-06-09T11:32:10Z',
  },
];

describe('PulseTimeline (complementary coverage)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders the Raw log view with timestamps, titles and inline messages', () => {
    render(<PulseTimeline events={EVENTS} sessionId="s1" active />);

    // Switch to the Raw view.
    fireEvent.click(screen.getByRole('button', { name: 'Raw' }));

    // Raw log shows the raw event titles, not the summarized pipeline titles.
    expect(screen.getByText('PR review session created')).toBeInTheDocument();
    // A message renders with the " — " separator.
    expect(screen.getByText(/Investigating the SSO provider registry now\./)).toBeInTheDocument();
    // While active, the streaming footer is shown.
    expect(screen.getByText(/streaming/i)).toBeInTheDocument();
  });

  it('shows the empty Raw log placeholder when there are no events and not active', () => {
    render(<PulseTimeline events={[]} sessionId="s1" active={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Raw' }));
    expect(screen.getByText('No logs yet')).toBeInTheDocument();
    expect(screen.queryByText(/streaming/i)).not.toBeInTheDocument();
  });

  it('renders the Raw log (no placeholder) when active even with no events', () => {
    render(<PulseTimeline events={[]} sessionId="s1" active />);
    fireEvent.click(screen.getByRole('button', { name: 'Raw' }));
    // active -> streaming footer present, "No logs yet" placeholder skipped.
    expect(screen.getByText(/streaming/i)).toBeInTheDocument();
    expect(screen.queryByText('No logs yet')).not.toBeInTheDocument();
  });

  it('uses event index as the key fallback when an event has no id', () => {
    const noId = [
      { status: 'failed', title: 'boom', message: 'kaput', occurred_at: '2026-06-09T11:00:00Z' },
    ];
    render(<PulseTimeline events={noId} sessionId="s1" active={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Raw' }));
    expect(screen.getByText('boom')).toBeInTheDocument();
    expect(screen.getByText(/kaput/)).toBeInTheDocument();
  });

  it('shows the "No activity yet" empty state when idle with no events', () => {
    render(<PulseTimeline events={[]} sessionId="s1" active={false} />);
    expect(screen.getByText('No activity yet')).toBeInTheDocument();
    expect(screen.getByText(/Pipeline steps stream here/i)).toBeInTheDocument();
    // not active -> no live badge, no working state
    expect(screen.queryByText('live')).not.toBeInTheDocument();
    expect(screen.queryByText(/Working/)).not.toBeInTheDocument();
  });

  it('renders Plan steps with todos (pulseTodos branch)', () => {
    const todoEvents = [
      {
        id: 'p1',
        status: 'success',
        event_type: 'agent.toolCall',
        message:
          '{"tool":"update_todo_list","todos":[{"content":"Read auth code","status":"completed"},{"content":"Patch SSO","status":"in_progress"}]}',
        occurred_at: '2026-06-09T11:31:32Z',
      },
    ];
    render(<PulseTimeline events={todoEvents} sessionId="s1" active />);
    expect(screen.getByText('Plan')).toBeInTheDocument();
    expect(screen.getByText('Read auth code')).toBeInTheDocument();
    expect(screen.getByText('Patch SSO')).toBeInTheDocument();
  });

  it('reflects a cancelled session status on the last step', () => {
    render(
      <PulseTimeline events={EVENTS} sessionId="s1" active={false} sessionStatus="cancelled" />
    );
    expect(screen.getAllByText('cancelled').length).toBeGreaterThanOrEqual(1);
  });

  it('defaults to completed status when idle without an explicit sessionStatus', () => {
    render(<PulseTimeline events={EVENTS} sessionId="s1" active={false} />);
    // last step resolves to completed -> a completed-styled marker exists
    expect(screen.getAllByTestId('flow-step-marker').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('live')).not.toBeInTheDocument();
  });

  it('clears the composer and toasts success after a steer is sent', async () => {
    mocks.sendSteer.mockResolvedValue({});
    render(<PulseTimeline events={EVENTS} sessionId="s1" active />);
    const box = screen.getByPlaceholderText(/Steer the agent/i);
    fireEvent.change(box, { target: { value: 'try the registry' } });
    fireEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Instruction sent'));
    expect(box).toHaveValue('');
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it('toasts an error message when the steer request fails', async () => {
    mocks.sendSteer.mockRejectedValue(new Error('network down'));
    render(<PulseTimeline events={EVENTS} sessionId="s1" active />);
    const box = screen.getByPlaceholderText(/Steer the agent/i);
    fireEvent.change(box, { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('network down'));
    // text is preserved because the send failed before clearing
    expect(box).toHaveValue('hello');
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it('falls back to a generic error toast when the error has no message', async () => {
    mocks.sendSteer.mockRejectedValue({});
    render(<PulseTimeline events={EVENTS} sessionId="s1" active />);
    const box = screen.getByPlaceholderText(/Steer the agent/i);
    fireEvent.change(box, { target: { value: 'do it' } });
    fireEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to send instruction')
    );
  });

  it('does not send when the message is only whitespace', () => {
    render(<PulseTimeline events={EVENTS} sessionId="s1" active />);
    const box = screen.getByPlaceholderText(/Steer the agent/i);
    fireEvent.change(box, { target: { value: '    ' } });
    // submit the form directly; the Send button is disabled for empty trimmed text
    fireEvent.submit(box.closest('form'));
    expect(mocks.sendSteer).not.toHaveBeenCalled();
  });

  it('does not send when there is no active session (canSteer is false)', () => {
    render(<PulseTimeline events={EVENTS} sessionId="s1" active={false} />);
    const box = screen.getByPlaceholderText(/Agent is not running/i);
    fireEvent.submit(box.closest('form'));
    expect(mocks.sendSteer).not.toHaveBeenCalled();
  });

  it('does not send when there is no sessionId even while active', () => {
    render(<PulseTimeline events={EVENTS} active />);
    const box = screen.getByPlaceholderText(/Steer the agent/i);
    fireEvent.change(box, { target: { value: 'no session' } });
    fireEvent.submit(box.closest('form'));
    expect(mocks.sendSteer).not.toHaveBeenCalled();
  });

  it('keeps the composer disabled while a steer is in flight', async () => {
    let resolveSend;
    mocks.sendSteer.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSend = resolve;
        })
    );
    render(<PulseTimeline events={EVENTS} sessionId="s1" active />);
    const box = screen.getByPlaceholderText(/Steer the agent/i);
    fireEvent.change(box, { target: { value: 'wait for me' } });
    fireEvent.click(screen.getByRole('button', { name: /send/i }));

    // While sending the button label flips and inputs disable.
    await waitFor(() => expect(screen.getByRole('button', { name: /sending/i })).toBeDisabled());
    expect(box).toBeDisabled();

    resolveSend({});
    await waitFor(() => expect(screen.getByRole('button', { name: /send/i })).toBeInTheDocument());
  });

  it('toggles back to the Pipeline view after viewing Raw', () => {
    render(<PulseTimeline events={EVENTS} sessionId="s1" active />);
    fireEvent.click(screen.getByRole('button', { name: 'Raw' }));
    expect(screen.getByText('PR review session created')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pipeline' }));
    // back in pipeline view -> summarized milestone title returns
    expect(screen.getByText('Session created')).toBeInTheDocument();
  });
});
