import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

// Keep a reference to the EventSource instances + their listeners so tests can drive frames.
let eventSources = [];
function makeEventSource() {
  window.EventSource = vi.fn(function MockEventSource(url) {
    const listeners = {};
    const instance = {
      url,
      listeners,
      addEventListener: vi.fn((name, cb) => {
        listeners[name] = cb;
      }),
      close: vi.fn(),
      emit(name, data) {
        listeners[name]?.({ data });
      },
    };
    eventSources.push(instance);
    return instance;
  });
}

function renderAgent(sessionId = 'sess-1') {
  return render(
    <MemoryRouter initialEntries={[`/pulse/agent/${sessionId}`]}>
      <Routes>
        <Route path="/pulse/agent/:sessionId" element={<PulseAgent />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  eventSources = [];
  makeEventSource();
  mocks.pulseEventsUrl.mockResolvedValue('http://localhost:8080/events');
  mocks.pulseApi.fix.mockResolvedValue(null);
  mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
  // jsdom does not implement scrollTo on elements; stub to no-op.
  if (!Element.prototype.scrollTo) {
    Element.prototype.scrollTo = vi.fn();
  }
});

afterEach(() => {
  vi.useRealTimers();
});

describe('PulseAgent', () => {
  it('shows the loading state then the not-found state when session is null', async () => {
    mocks.pulseApi.session.mockResolvedValue(null);
    renderAgent();
    expect(screen.getByText('Loading agent…')).toBeInTheDocument();
    expect(await screen.findByText('Session not found.')).toBeInTheDocument();
  });

  it('renders the run header and empty transcript for a finished session', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'sess-1',
      title: 'Fix the login bug',
      status: 'completed',
      repo_full_name: 'org/repo',
      branch_name: 'ai/fix-1',
    });
    renderAgent();

    expect(await screen.findByText('Fix the login bug')).toBeInTheDocument();
    expect(screen.getByText('completed')).toBeInTheDocument();
    expect(screen.getByText('· org/repo')).toBeInTheDocument();
    // Branch name is split by the GitBranch icon node, so match flexibly.
    expect(
      screen.getByText((_, node) => node?.textContent?.includes('ai/fix-1') ?? false, {
        selector: 'span',
      })
    ).toBeTruthy();
    // No activity for an inactive, empty session.
    expect(screen.getByText('No activity recorded.')).toBeInTheDocument();
    // Inactive: no Stop button.
    expect(screen.queryByText('Stop')).not.toBeInTheDocument();
  });

  it('shows the Stop button + "starting" hint for an active session and stops it', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'sess-1',
      title: 'Running session',
      status: 'running',
    });
    mocks.pulseApi.cancelSession.mockResolvedValue({});
    renderAgent();

    expect(await screen.findByText('Running session')).toBeInTheDocument();
    // Active + empty transcript shows the starting hint.
    expect(screen.getByText('The agent is starting…')).toBeInTheDocument();
    expect(screen.getByText('Working…')).toBeInTheDocument();

    const stopBtn = screen.getByRole('button', { name: /Stop/ });
    fireEvent.click(stopBtn);

    await waitFor(() => expect(mocks.pulseApi.cancelSession).toHaveBeenCalledWith('sess-1'));
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Stop requested');
  });

  it('surfaces a toast when stop fails', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'sess-1',
      title: 'Running session',
      status: 'queued',
    });
    mocks.pulseApi.cancelSession.mockRejectedValue(new Error('boom-stop'));
    renderAgent();

    await screen.findByText('Running session');
    fireEvent.click(screen.getByRole('button', { name: /Stop/ }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('boom-stop'));
  });

  it('renders a View PR button when fix provides a pr_url', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'sess-1',
      title: 'Done',
      status: 'completed',
    });
    mocks.pulseApi.fix.mockResolvedValue({ pr_url: 'https://github.com/org/repo/pull/9' });
    renderAgent();

    const prLink = await screen.findByRole('link', { name: /View PR/ });
    expect(prLink).toHaveAttribute('href', 'https://github.com/org/repo/pull/9');
    expect(prLink).toHaveAttribute('target', '_blank');
  });

  it('falls back to session.pr_url when fix has none', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'sess-1',
      title: 'Done',
      status: 'completed',
      pr_url: 'https://github.com/org/repo/pull/12',
    });
    renderAgent();

    const prLink = await screen.findByRole('link', { name: /View PR/ });
    expect(prLink).toHaveAttribute('href', 'https://github.com/org/repo/pull/12');
  });

  it('renders assistant, success, tool and system/error bubbles from events', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'sess-1',
      title: 'Transcript session',
      status: 'completed',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({
      events: [
        {
          id: 'e1',
          event_type: 'agent.message',
          message: 'Hello from the agent',
          occurred_at: '2026-06-17T10:00:00Z',
        },
        {
          id: 'e2',
          event_type: 'agent.completed',
          message: '+ added line\n- removed line',
          occurred_at: '2026-06-17T10:01:00Z',
        },
        {
          id: 'e3',
          event_type: 'agent.tool_call',
          title: 'Ran a tool',
          message: 'tool output here',
        },
        {
          id: 'e4',
          event_type: 'lifecycle.start',
          status: 'error',
          title: 'Something broke',
          message: 'detail',
        },
        {
          id: 'e5',
          event_type: 'lifecycle.note',
          title: 'A system note',
        },
      ],
    });
    renderAgent();

    // assistant message
    expect(await screen.findByText('Hello from the agent')).toBeInTheDocument();
    // success bubble rendered as a diff <pre><code>
    const diff = screen.getByText(/\+ added line/);
    expect(diff.tagName.toLowerCase()).toBe('code');
    // tool bubble
    expect(screen.getByText('Ran a tool')).toBeInTheDocument();
    expect(screen.getByText('tool output here')).toBeInTheDocument();
    // error system line
    expect(screen.getByText('Something broke')).toBeInTheDocument();
    expect(screen.getByText('— detail')).toBeInTheDocument();
    // plain system note (no message)
    expect(screen.getByText('A system note')).toBeInTheDocument();
  });

  it('renders an assistant bubble falling back to title when message is empty', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'sess-1',
      title: 'Fallback session',
      status: 'completed',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({
      events: [
        {
          id: 'a1',
          event_type: 'agent.thinking',
          title: 'Thinking title',
          occurred_at: 'not-a-real-date-xyz',
        },
      ],
    });
    renderAgent();
    // message empty -> falls back to e.title
    expect(await screen.findByText('Thinking title')).toBeInTheDocument();
  });

  it('classifies fix.pr.* and status:success events as success bubbles', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'sess-1',
      title: 'PR session',
      status: 'completed',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({
      events: [
        { id: 'p1', event_type: 'fix.pr.opened', message: 'Opened PR #1' },
        { id: 'p2', event_type: 'misc', status: 'success', message: 'It worked' },
        // no id -> exercises the composite key fallback
        { event_type: 'misc', occurred_at: '2026-06-17T11:00:00Z', message: 'keyless' },
      ],
    });
    renderAgent();

    expect(await screen.findByText('Opened PR #1')).toBeInTheDocument();
    expect(screen.getByText('It worked')).toBeInTheDocument();
    // keyless: no id/status -> system line rendered as " — keyless"; also exercises
    // the composite (event_type-occurred_at) key fallback in the events.map.
    expect(screen.getByText('— keyless')).toBeInTheDocument();
  });

  it('sends steer input via the Send button and clears the textarea', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'sess-1',
      title: 'Compose session',
      status: 'completed',
    });
    mocks.pulseApi.sendSteer.mockResolvedValue({});
    renderAgent();

    await screen.findByText('Compose session');
    const textarea = screen.getByPlaceholderText(/Steer the agent/);
    const sendBtn = screen.getByRole('button', { name: /Send/ });

    // Empty input keeps Send disabled and no-op.
    expect(sendBtn).toBeDisabled();

    fireEvent.change(textarea, { target: { value: '  do the thing  ' } });
    expect(sendBtn).toBeEnabled();
    fireEvent.click(sendBtn);

    await waitFor(() =>
      expect(mocks.pulseApi.sendSteer).toHaveBeenCalledWith('sess-1', 'do the thing')
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Sent to the agent');
    await waitFor(() => expect(textarea.value).toBe(''));
  });

  it('sends via Cmd/Ctrl+Enter and ignores plain Enter and whitespace-only input', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'sess-1',
      title: 'Key session',
      status: 'completed',
    });
    mocks.pulseApi.sendSteer.mockResolvedValue({});
    renderAgent();

    await screen.findByText('Key session');
    const textarea = screen.getByPlaceholderText(/Steer the agent/);

    // whitespace-only -> send() returns early
    fireEvent.change(textarea, { target: { value: '   ' } });
    fireEvent.keyDown(textarea, { key: 'Enter', metaKey: true });
    expect(mocks.pulseApi.sendSteer).not.toHaveBeenCalled();

    fireEvent.change(textarea, { target: { value: 'steer me' } });
    // plain Enter without modifier does nothing
    fireEvent.keyDown(textarea, { key: 'Enter' });
    expect(mocks.pulseApi.sendSteer).not.toHaveBeenCalled();

    // Ctrl+Enter sends
    fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });
    await waitFor(() =>
      expect(mocks.pulseApi.sendSteer).toHaveBeenCalledWith('sess-1', 'steer me')
    );
  });

  it('shows a toast when sending steer fails', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'sess-1',
      title: 'Fail send',
      status: 'completed',
    });
    mocks.pulseApi.sendSteer.mockRejectedValue(new Error('send-broke'));
    renderAgent();

    await screen.findByText('Fail send');
    const textarea = screen.getByPlaceholderText(/Steer the agent/);
    fireEvent.change(textarea, { target: { value: 'hi' } });
    fireEvent.click(screen.getByRole('button', { name: /Send/ }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('send-broke'));
    // input not cleared on failure
    expect(textarea.value).toBe('hi');
  });

  it('shows a toast when initial load fails', async () => {
    mocks.pulseApi.session.mockRejectedValue(new Error('load-broke'));
    renderAgent();

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('load-broke'));
    // load failed but loading still resolves -> session null -> not found
    expect(await screen.findByText('Session not found.')).toBeInTheDocument();
  });

  it('updates the transcript from a timeline SSE frame and ignores malformed frames', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'sess-1',
      title: 'Live session',
      status: 'completed',
    });
    renderAgent();

    await screen.findByText('Live session');
    await waitFor(() => expect(eventSources.length).toBeGreaterThan(0));
    const es = eventSources[0];

    // Malformed JSON should be swallowed without crashing.
    act(() => {
      es.emit('timeline', 'not-json{');
    });

    act(() => {
      es.emit(
        'timeline',
        JSON.stringify({
          events: [{ id: 'live1', event_type: 'agent.message', message: 'Streamed in' }],
        })
      );
    });

    expect(await screen.findByText('Streamed in')).toBeInTheDocument();
  });

  it('closes the EventSource on unmount', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'sess-1',
      title: 'Unmount session',
      status: 'completed',
    });
    const { unmount } = renderAgent();
    await screen.findByText('Unmount session');
    await waitFor(() => expect(eventSources.length).toBeGreaterThan(0));
    const es = eventSources[0];
    unmount();
    expect(es.close).toHaveBeenCalled();
  });

  it('polls session + fix on an interval while active and clears it on unmount', async () => {
    vi.useFakeTimers();
    mocks.pulseApi.session.mockResolvedValue({
      id: 'sess-1',
      title: 'Poll session',
      status: 'running',
    });
    const clearSpy = vi.spyOn(window, 'clearInterval');

    const { unmount } = renderAgent();

    // Let the initial async load + effects settle under fake timers.
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    const callsBefore = mocks.pulseApi.session.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
    });
    expect(mocks.pulseApi.session.mock.calls.length).toBeGreaterThan(callsBefore);
    expect(mocks.pulseApi.fix).toHaveBeenCalled();

    unmount();
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });
});
