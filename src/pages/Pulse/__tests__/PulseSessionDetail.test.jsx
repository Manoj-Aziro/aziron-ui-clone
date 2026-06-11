import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseSessionDetail from '../PulseSessionDetail';

const mocks = vi.hoisted(() => ({
  pulseApi: {
    session: vi.fn(),
    sessionEvents: vi.fn(),
    prReview: vi.fn(),
    rca: vi.fn(),
    fix: vi.fn(),
    sessionContext: vi.fn(),
    sessionEvidence: vi.fn(),
    startFindingFix: vi.fn(),
    getChanges: vi.fn(),
    sendSteer: vi.fn(),
  },
  pulseEventsUrl: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
  pulseEventsUrl: mocks.pulseEventsUrl,
}));

vi.mock('@/components/pulse/PulseIDE', () => ({
  PulseIDE: ({ pulseId }) => <div data-testid="pulse-ide">workspace:{pulseId}</div>,
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ token: 'jwt-token' }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

describe('PulseSessionDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    import.meta.env.VITE_BACKEND_BASE_URL = 'http://localhost:8080';
    mocks.pulseEventsUrl.mockResolvedValue('http://localhost:8080/events');
    window.EventSource = vi.fn(function MockEventSource() {
      return {
        addEventListener: vi.fn(),
        close: vi.fn(),
      };
    });
  });

  it('gates the vscode.dev workspace behind the drawer for fix sessions', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'fix',
      status: 'running',
      title: 'Fix issue',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.fix.mockResolvedValue({
      branch_name: 'ai/fix-123',
      tests_status: 'not_run',
      approval_status: 'pending',
      metadata: {
        workspace: {
          pulse_id: 'pulse-123',
          runtime: 'vscode.dev+fusionx',
          branch_name: 'ai/fix-123',
          workspace_url: '/api/v1/pulse/workspaces/pulse-123/ide/',
        },
      },
    });
    mocks.pulseApi.sessionContext.mockResolvedValue({ bundles: [] });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({ evidence: [] });
    mocks.pulseApi.getChanges.mockResolvedValue({ files: [], diffs: [] });

    render(
      <MemoryRouter initialEntries={['/pulse/sessions/session-1']}>
        <Routes>
          <Route path="/pulse/sessions/:sessionId" element={<PulseSessionDetail />} />
        </Routes>
      </MemoryRouter>
    );

    // The IDE is no longer always-mounted — it lives behind the lifecycle-gated Workspace drawer.
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /open editor/i })).toBeInTheDocument();
    });
    expect(screen.queryByTestId('pulse-ide')).not.toBeInTheDocument();

    // Opening the editor mounts the gated iframe (ready, because the workspace pulse_id exists).
    fireEvent.click(screen.getByRole('button', { name: /open editor/i }));
    await waitFor(() => {
      expect(screen.getByTestId('pulse-ide')).toHaveTextContent('workspace:pulse-123');
    });
  });

  it('refreshes PR review output when the timeline stream changes', async () => {
    const listeners = {};
    window.EventSource = vi.fn(function MockEventSource() {
      return {
        addEventListener: vi.fn((eventName, callback) => {
          listeners[eventName] = callback;
        }),
        close: vi.fn(),
      };
    });
    mocks.pulseApi.session
      .mockResolvedValueOnce({
        id: 'session-1',
        session_type: 'pr_review',
        status: 'running',
        title: 'Review PR',
      })
      .mockResolvedValueOnce({
        id: 'session-1',
        session_type: 'pr_review',
        status: 'completed',
        title: 'Review PR',
      });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.prReview
      .mockRejectedValueOnce(new Error('review output not ready'))
      .mockResolvedValueOnce({
        verdict: 'changes_requested',
        review_status: 'draft',
        summary: 'Live review output is ready',
        findings: { comments: [] },
      });
    mocks.pulseApi.sessionContext.mockResolvedValue({ bundles: [] });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({ evidence: [] });

    render(
      <MemoryRouter initialEntries={['/pulse/sessions/session-1']}>
        <Routes>
          <Route path="/pulse/sessions/:sessionId" element={<PulseSessionDetail />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(listeners.timeline).toBeTypeOf('function');
    });

    await act(async () => {
      listeners.timeline({
        data: JSON.stringify({
          events: [
            {
              id: 'event-1',
              status: 'success',
              title: 'Aziron LLM review completed',
              occurred_at: '2026-06-04T22:24:49.687929Z',
            },
          ],
        }),
      });
    });

    await waitFor(() => {
      expect(screen.getByText('Live review output is ready')).toBeInTheDocument();
    });
  });

  it('renders suggested changes and starts a fix session from a finding', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'pr_review',
      status: 'completed',
      title: 'Review PR',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.prReview.mockResolvedValue({
      verdict: 'request_changes',
      review_status: 'draft',
      summary: 'Two findings need attention.',
      findings: {
        comment_mapping: {
          inline_comments_count: 2,
          suggested_changes_count: 1,
          fix_session_candidates: 1,
          skipped_count: 0,
        },
        comments: [
          {
            finding_id: 'finding-suggestion',
            path: 'src/app.js',
            line: 12,
            side: 'RIGHT',
            severity: 'warning',
            body: 'Use the validated value.',
            fix_mode: 'suggestion',
            suggested_change: 'const value = validateInput(raw);',
            confidence: 'high',
          },
          {
            finding_id: 'finding-complex',
            path: 'src/api.js',
            line: 20,
            side: 'RIGHT',
            severity: 'error',
            body: 'Update API and tests together.',
            fix_mode: 'fix_session',
            fix_prompt: 'Change the API contract and update affected tests.',
            confidence: 'medium',
          },
        ],
      },
    });
    mocks.pulseApi.sessionContext.mockResolvedValue({ bundles: [] });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({ evidence: [] });
    mocks.pulseApi.startFindingFix.mockResolvedValue({ id: 'fix-session-1' });

    render(
      <MemoryRouter initialEntries={['/pulse/sessions/session-1']}>
        <Routes>
          <Route path="/pulse/sessions/:sessionId" element={<PulseSessionDetail />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('GitHub suggested change')).toBeInTheDocument();
    });
    expect(screen.getByText('const value = validateInput(raw);')).toBeInTheDocument();
    expect(
      screen.getByText('Change the API contract and update affected tests.')
    ).toBeInTheDocument();

    const buttons = screen.getAllByRole('button', { name: /generate fix/i });
    fireEvent.click(buttons[1]);

    await waitFor(() => {
      expect(mocks.pulseApi.startFindingFix).toHaveBeenCalledWith('session-1', 'finding-complex', {
        provision_pod: true,
        auto_approve: true,
      });
    });
  });

  it('shows an in-progress output state while a PR review runs (404 swallowed, no error toast)', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'pr_review',
      status: 'running',
      title: 'Review PR',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({
      events: [
        {
          id: 'event-1',
          status: 'info',
          title: 'Provisioning PR review sandbox',
          occurred_at: '2026-06-04T22:00:00Z',
        },
      ],
    });
    // pr_review row does not exist yet while running -> 404
    mocks.pulseApi.prReview.mockRejectedValue(new Error('PR review session not found'));
    mocks.pulseApi.sessionContext.mockResolvedValue({ bundles: [] });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({ evidence: [] });

    render(
      <MemoryRouter initialEntries={['/pulse/sessions/session-1']}>
        <Routes>
          <Route path="/pulse/sessions/:sessionId" element={<PulseSessionDetail />} />
        </Routes>
      </MemoryRouter>
    );

    // The full-panel spinner is gone — the output panel shows a designed "Working…" empty state
    // while the run is live, and progress is followed in the consolidated timeline.
    await waitFor(() => {
      expect(screen.getAllByText(/Working/i).length).toBeGreaterThan(0);
    });
    // the event is surfaced in the consolidated timeline
    expect(screen.getAllByText(/Provisioning PR review sandbox/).length).toBeGreaterThan(0);
    // the swallowed 404 must not surface as an error toast
    expect(mocks.toastError).not.toHaveBeenCalled();
  });
});
