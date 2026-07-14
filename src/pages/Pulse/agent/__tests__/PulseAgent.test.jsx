import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseAgent from '../PulseAgent';

const mocks = vi.hoisted(() => ({
  pulseApi: {
    session: vi.fn(),
    sessionEvents: vi.fn(),
    fix: vi.fn(),
    sendSteer: vi.fn(),
    cancelSession: vi.fn(),
  },
  pulseEventsUrl: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
  pulseEventsUrl: mocks.pulseEventsUrl,
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

const renderAgent = () =>
  render(
    <MemoryRouter initialEntries={['/pulse/agent/s1']}>
      <Routes>
        <Route path="/pulse/agent/:sessionId" element={<PulseAgent />} />
      </Routes>
    </MemoryRouter>
  );

describe('PulseAgent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom does not implement Element.scrollTo; the transcript auto-scroll effect calls it.
    Element.prototype.scrollTo = vi.fn();
    mocks.pulseEventsUrl.mockResolvedValue('http://localhost/events');
    mocks.pulseApi.fix.mockResolvedValue({});
    window.EventSource = vi.fn(function MockEventSource() {
      return { addEventListener: vi.fn(), close: vi.fn() };
    });
  });

  it('shows a not-found state when the session is null', async () => {
    mocks.pulseApi.session.mockResolvedValue(null);
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    renderAgent();
    await waitFor(() => {
      expect(screen.getByText('Session not found.')).toBeInTheDocument();
    });
  });

  it('renders a completed session with events of multiple kinds', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 's1',
      title: 'Fix the bug',
      status: 'completed',
      repo_full_name: 'org/repo',
      branch_name: 'ai/fix',
      pr_url: 'https://github.com/org/repo/pull/1',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({
      events: [
        {
          id: 'e1',
          event_type: 'agent.message',
          message: 'Looking into it',
          occurred_at: '2026-06-01T00:00:00Z',
        },
        { id: 'e2', event_type: 'agent.tool_call', title: 'Ran tool', message: 'ls -la' },
        { id: 'e3', event_type: 'agent.pr_opened', message: 'Opened PR' },
        { id: 'e4', event_type: 'lifecycle', title: 'Started', status: 'info' },
        {
          id: 'e5',
          event_type: 'fix.error',
          title: 'Failed step',
          message: 'oops',
          status: 'error',
        },
        { id: 'e6', event_type: 'agent.message', message: '+ added line\n- removed line' },
      ],
    });
    renderAgent();
    await waitFor(() => {
      expect(screen.getByText('Fix the bug')).toBeInTheDocument();
    });
    expect(screen.getByText('Looking into it')).toBeInTheDocument();
    expect(screen.getByText('org/repo', { exact: false })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view pr/i })).toBeInTheDocument();
  });

  it('renders the active/working state with a stop button and empty transcript', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 's1',
      title: 'Running session',
      status: 'running',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    renderAgent();
    await waitFor(() => {
      expect(screen.getByText('Running session')).toBeInTheDocument();
    });
    expect(screen.getByText(/agent is starting/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /stop/i })).toBeInTheDocument();
  });

  it('sends a steer message via the Send button', async () => {
    mocks.pulseApi.session.mockResolvedValue({ id: 's1', title: 'S', status: 'running' });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.sendSteer.mockResolvedValue({});
    renderAgent();
    await waitFor(() => {
      expect(screen.getByText('S')).toBeInTheDocument();
    });
    const textarea = screen.getByPlaceholderText(/Steer the agent/i);
    fireEvent.change(textarea, { target: { value: 'do this' } });
    fireEvent.click(screen.getByRole('button', { name: /send/i }));
    await waitFor(() => {
      expect(mocks.pulseApi.sendSteer).toHaveBeenCalledWith('s1', 'do this');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Sent to the agent');
  });

  it('stops the session via the Stop button', async () => {
    mocks.pulseApi.session.mockResolvedValue({ id: 's1', title: 'S', status: 'running' });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.cancelSession.mockResolvedValue({});
    renderAgent();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /stop/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /stop/i }));
    await waitFor(() => {
      expect(mocks.pulseApi.cancelSession).toHaveBeenCalledWith('s1');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Stop requested');
  });

  it('shows an error toast when loading fails', async () => {
    mocks.pulseApi.session.mockRejectedValue(new Error('load boom'));
    renderAgent();
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('load boom');
    });
  });

  it('does nothing when sending empty / whitespace input', async () => {
    mocks.pulseApi.session.mockResolvedValue({ id: 's1', title: 'S', status: 'running' });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    renderAgent();
    await waitFor(() => {
      expect(screen.getByText('S')).toBeInTheDocument();
    });
    // Empty input -> Send is disabled; type whitespace then clear to keep the trim() guard.
    const textarea = screen.getByPlaceholderText(/Steer the agent/i);
    fireEvent.change(textarea, { target: { value: '   ' } });
    // trimmed value is empty so the send button stays disabled and sendSteer is never called
    fireEvent.click(screen.getByRole('button', { name: /send/i }));
    expect(mocks.pulseApi.sendSteer).not.toHaveBeenCalled();
  });

  it('sends a steer message via Ctrl/Cmd+Enter and surfaces a send failure', async () => {
    mocks.pulseApi.session.mockResolvedValue({ id: 's1', title: 'S', status: 'running' });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.sendSteer.mockRejectedValue(new Error('send boom'));
    renderAgent();
    await waitFor(() => {
      expect(screen.getByText('S')).toBeInTheDocument();
    });
    const textarea = screen.getByPlaceholderText(/Steer the agent/i);
    fireEvent.change(textarea, { target: { value: 'steer it' } });
    // plain Enter (no modifier) must NOT send
    fireEvent.keyDown(textarea, { key: 'Enter' });
    expect(mocks.pulseApi.sendSteer).not.toHaveBeenCalled();
    // Cmd+Enter sends
    fireEvent.keyDown(textarea, { key: 'Enter', metaKey: true });
    await waitFor(() => {
      expect(mocks.pulseApi.sendSteer).toHaveBeenCalledWith('s1', 'steer it');
    });
    expect(mocks.toastError).toHaveBeenCalledWith('send boom');
  });

  it('surfaces a stop failure', async () => {
    mocks.pulseApi.session.mockResolvedValue({ id: 's1', title: 'S', status: 'running' });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.cancelSession.mockRejectedValue(new Error('stop boom'));
    renderAgent();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /stop/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /stop/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('stop boom');
    });
  });

  it('renders a failed session with the PR link sourced from the fix result', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 's1',
      title: 'Failed run',
      status: 'failed',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({
      events: [
        // tool event with no message -> tool branch with falsy message
        { id: 't1', event_type: 'agent.tool_call', title: 'Ran tool' },
        // system event without an id -> key fallback branch
        { event_type: 'lifecycle', title: 'Booting' },
      ],
    });
    mocks.pulseApi.fix.mockResolvedValue({ pr_url: 'https://github.com/org/repo/pull/9' });
    renderAgent();
    await waitFor(() => {
      expect(screen.getByText('Failed run')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /view pr/i })).toHaveAttribute(
        'href',
        'https://github.com/org/repo/pull/9'
      );
    });
    // failed status uses the red tone branch in statusTone
    expect(screen.getByText('failed')).toBeInTheDocument();
  });

  it('polls session + fix while the session is active', async () => {
    vi.useFakeTimers();
    mocks.pulseApi.session.mockResolvedValue({ id: 's1', title: 'Polling', status: 'running' });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.fix.mockResolvedValue({});
    renderAgent();
    // flush the initial load
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    mocks.pulseApi.session.mockClear();
    mocks.pulseApi.fix.mockClear();
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(mocks.pulseApi.session).toHaveBeenCalledWith('s1');
    expect(mocks.pulseApi.fix).toHaveBeenCalledWith('s1');
    vi.useRealTimers();
  });

  it('ignores rejected session/fix poll responses', async () => {
    vi.useFakeTimers();
    mocks.pulseApi.session.mockResolvedValue({ id: 's1', title: 'Polling', status: 'running' });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    renderAgent();
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    mocks.pulseApi.session.mockRejectedValue(new Error('poll boom'));
    mocks.pulseApi.fix.mockRejectedValue(new Error('fix boom'));
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
    });
    // no throw, polling rejections are swallowed
    vi.useRealTimers();
  });

  it('updates the transcript from a timeline SSE frame', async () => {
    const listeners = {};
    window.EventSource = vi.fn(function MockEventSource() {
      return {
        addEventListener: vi.fn((name, cb) => {
          listeners[name] = cb;
        }),
        close: vi.fn(),
      };
    });
    mocks.pulseApi.session.mockResolvedValue({ id: 's1', title: 'Streamed', status: 'completed' });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    renderAgent();
    await waitFor(() => {
      expect(listeners.timeline).toBeTypeOf('function');
    });
    await act(async () => {
      listeners.timeline({
        data: JSON.stringify({
          events: [{ id: 'x1', event_type: 'agent.message', message: 'Streamed text' }],
        }),
      });
    });
    await waitFor(() => {
      expect(screen.getByText('Streamed text')).toBeInTheDocument();
    });
    // malformed frame is ignored without throwing
    await act(async () => {
      listeners.timeline({ data: 'not-json' });
    });
  });
});
