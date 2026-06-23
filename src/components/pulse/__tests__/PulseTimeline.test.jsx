import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseTimeline from '../PulseTimeline';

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
    status: 'success',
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

describe('PulseTimeline', () => {
  beforeEach(() => vi.clearAllMocks());

  it('summarizes the event feed into readable pipeline steps', () => {
    render(<PulseTimeline events={EVENTS} sessionId="s1" active />);
    // lifecycle → normalized milestone title
    expect(screen.getByText('Session created')).toBeInTheDocument();
    // tool payload → human-readable step (not raw JSON)
    expect(screen.getByText('Read internal/auth/sso.go')).toBeInTheDocument();
    // prose agent turn → reasoning card
    expect(screen.getByText('Agent reasoning')).toBeInTheDocument();
    // page title + accordion header + live badge
    expect(screen.getByRole('heading', { name: 'Timeline' })).toBeInTheDocument();
    expect(screen.getByText(/Agent Activity/)).toBeInTheDocument();
    expect(screen.getByText('live')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pipeline' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Raw' })).toBeInTheDocument();
  });

  it('renders the docked timeline footer with run, model, elapsed, and status', () => {
    render(
      <PulseTimeline
        events={EVENTS}
        sessionId="a9f3c12e-1111-2222-3333-444444444444"
        session={{
          id: 'a9f3c12e-1111-2222-3333-444444444444',
          status: 'completed',
          created_at: '2026-06-22T03:53:51Z',
          completed_at: '2026-06-22T03:54:58Z',
          metadata: { llm_usage: { model: 'gpt-5.4' } },
        }}
        active={false}
        sessionStatus="completed"
        steerEnabled={false}
      />
    );

    expect(screen.getByText('run')).toBeInTheDocument();
    expect(screen.getByText('a9f3c12e')).toBeInTheDocument();
    expect(screen.getByText('gpt-5.4')).toBeInTheDocument();
    expect(screen.getByText('elapsed')).toBeInTheDocument();
    expect(screen.getByText('1:07')).toBeInTheDocument();
    expect(screen.getAllByText('completed').length).toBeGreaterThanOrEqual(1);
  });

  it('renders the footer model from queued session metadata before usage is recorded', () => {
    render(
      <PulseTimeline
        events={EVENTS}
        sessionId="50e94e13-1111-2222-3333-444444444444"
        session={{
          id: '50e94e13-1111-2222-3333-444444444444',
          status: 'running',
          created_at: '2026-06-22T03:53:51Z',
          metadata: { llm_model: 'claude-sonnet-4-6' },
        }}
        active
        sessionStatus="running"
        steerEnabled={false}
      />
    );

    expect(screen.getByText('50e94e13')).toBeInTheDocument();
    expect(screen.getByText('claude-sonnet-4-6')).toBeInTheDocument();
    expect(screen.getByText('agent working')).toBeInTheDocument();
  });

  it('falls back to the llm.usage event when the session metadata has no model yet', () => {
    render(
      <PulseTimeline
        events={[
          ...EVENTS,
          {
            id: 'usage',
            event_type: 'llm.usage',
            message: 'pulse_pr_review · in 2 · out 2344 · cache r0/w7356 · gpt-5.4',
          },
        ]}
        sessionId="s1"
        session={{ id: 's1', status: 'running', created_at: '2026-06-22T03:53:51Z' }}
        active
        sessionStatus="running"
        steerEnabled={false}
      />
    );

    expect(screen.getByText('gpt-5.4')).toBeInTheDocument();
  });

  it('keeps agent reasoning inline and drops the live badge when not streaming', () => {
    const { rerender } = render(<PulseTimeline events={EVENTS} sessionId="s1" active />);
    // newest reasoning card streams its detail inline while live
    expect(screen.getByText(/Investigating the SSO provider registry/)).toBeInTheDocument();
    expect(screen.getByText('live')).toBeInTheDocument();

    // once the session is no longer active, the live badge is gone but reasoning
    // stays inline (PulseThoughtList always renders thought detail — no collapse).
    rerender(<PulseTimeline events={EVENTS} sessionId="s1" active={false} />);
    expect(screen.queryByText('live')).not.toBeInTheDocument();
    expect(screen.getByText(/Investigating the SSO provider registry/)).toBeInTheDocument();
  });

  it('sends a steer message via the composer', async () => {
    mocks.sendSteer.mockResolvedValue({});
    render(<PulseTimeline events={EVENTS} sessionId="s1" active />);
    const box = screen.getByPlaceholderText(/Steer the agent/i);
    fireEvent.change(box, { target: { value: 'look in internal/auth' } });
    fireEvent.click(screen.getByRole('button', { name: /send/i }));
    await waitFor(() => {
      expect(mocks.sendSteer).toHaveBeenCalledWith('s1', 'look in internal/auth');
    });
  });

  it('disables the composer when the session is not active', () => {
    render(<PulseTimeline events={EVENTS} sessionId="s1" active={false} />);
    expect(screen.getByPlaceholderText(/Agent is not running/i)).toBeDisabled();
  });

  it('shows a working state while active before timeline steps arrive', () => {
    render(<PulseTimeline events={[]} sessionId="s1" active />);
    expect(screen.getByText(/Working/i)).toBeInTheDocument();
    expect(screen.queryByText(/No activity yet/i)).not.toBeInTheDocument();
  });

  it('marks only the last step as running while active', () => {
    render(<PulseTimeline events={EVENTS} sessionId="s1" active sessionStatus="running" />);
    expect(screen.queryByText(/Working/)).not.toBeInTheDocument();
    const markers = screen.getAllByTestId('flow-step-marker');
    const runningMarkers = markers.filter(
      (node) => node.className.includes('animate') || node.getAttribute('data-node-effect')
    );
    expect(runningMarkers).toHaveLength(1);
  });

  it('shows distinct icons per step kind (not all flags)', () => {
    render(
      <PulseTimeline events={EVENTS} sessionId="s1" active={false} sessionStatus="completed" />
    );
    expect(document.querySelector('.lucide-flag')).toBeTruthy();
    expect(document.querySelector('.lucide-file-search')).toBeTruthy();
    expect(document.querySelector('.lucide-brain')).toBeTruthy();
  });

  it('reflects failed session status when the run stops', () => {
    render(<PulseTimeline events={EVENTS} sessionId="s1" active={false} sessionStatus="failed" />);
    expect(screen.getAllByText('failed').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('live')).not.toBeInTheDocument();
  });

  it('reflects a cancelled session status', () => {
    render(
      <PulseTimeline events={EVENTS} sessionId="s1" active={false} sessionStatus="cancelled" />
    );
    // renders without throwing in the cancelled branch
    expect(screen.getByRole('heading', { name: 'Timeline' })).toBeInTheDocument();
  });

  it('renders an empty "No activity yet" state when idle with no events', () => {
    render(<PulseTimeline events={[]} sessionId="s1" active={false} />);
    expect(screen.getByText(/No activity yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/Working/i)).not.toBeInTheDocument();
  });

  it('switches to the Raw view and renders the streaming log', () => {
    render(<PulseTimeline events={EVENTS} sessionId="s1" active />);
    fireEvent.click(screen.getByRole('button', { name: 'Raw' }));
    // raw log shows the streaming indicator while active
    expect(screen.getByText(/streaming/i)).toBeInTheDocument();
  });

  it('renders the Raw view empty-log state when idle', () => {
    render(<PulseTimeline events={[]} sessionId="s1" active={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Raw' }));
    expect(screen.getByText(/No logs yet/i)).toBeInTheDocument();
  });

  it('renders raw log rows with status tones for failed/success/running events', () => {
    const rawEvents = [
      { id: 'r1', status: 'failed', title: 'Crashed', message: 'stack trace' },
      { id: 'r2', status: 'success', title: 'Passed' },
      { id: 'r3', status: 'running', title: 'In flight' },
      { id: 'r4', status: 'info', title: 'Note' },
    ];
    render(<PulseTimeline events={rawEvents} sessionId="s1" active={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Raw' }));
    expect(screen.getByText('Crashed')).toBeInTheDocument();
    expect(screen.getByText(/stack trace/)).toBeInTheDocument();
    expect(screen.getByText('Passed')).toBeInTheDocument();
    expect(screen.getByText('In flight')).toBeInTheDocument();
  });

  it('shows an error toast when steering fails', async () => {
    mocks.sendSteer.mockRejectedValue(new Error('steer broke'));
    render(<PulseTimeline events={EVENTS} sessionId="s1" active />);
    fireEvent.change(screen.getByPlaceholderText(/Steer the agent/i), {
      target: { value: 'do something' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('steer broke');
    });
  });

  it('does not steer when the message is blank', () => {
    render(<PulseTimeline events={EVENTS} sessionId="s1" active />);
    fireEvent.click(screen.getByRole('button', { name: /send/i }));
    expect(mocks.sendSteer).not.toHaveBeenCalled();
  });
});
