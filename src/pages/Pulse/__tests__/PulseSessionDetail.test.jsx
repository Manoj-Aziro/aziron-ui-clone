import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '../../../../tests/utils/renderWithQueryClient';
import PulseSessionDetail from '../PulseSessionDetail';
import pr686 from './fixtures/pr686Review.json';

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
    flowRun: vi.fn(),
    getChanges: vi.fn(),
    getBranches: vi.fn(),
    sendSteer: vi.fn(),
    retriggerSession: vi.fn(),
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
    mocks.pulseApi.getBranches.mockResolvedValue({ branches: [] });
    mocks.pulseApi.getChanges.mockResolvedValue({ files: [], diffs: [] });
    mocks.pulseApi.flowRun.mockResolvedValue({ run: { flow_definition_id: 'flow-def-1' } });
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

    renderWithQueryClient(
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

    renderWithQueryClient(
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
      // The summary now renders in several places on the richer PR-review surface
      // (verdict hero walkthrough, posted-review outcome bar, rail summary).
      expect(screen.getAllByText('Live review output is ready').length).toBeGreaterThan(0);
    });
  });

  it('renders suggested changes and starts a multi-mode fix flow from a finding', async () => {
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
    mocks.pulseApi.startFindingFix.mockResolvedValue({
      kind: 'flow',
      flow_definition_id: 'flow-def-1',
      flow_run_id: 'flow-run-1',
    });

    renderWithQueryClient(
      <MemoryRouter initialEntries={['/pulse/sessions/session-1']}>
        <Routes>
          <Route path="/pulse/sessions/:sessionId" element={<PulseSessionDetail />} />
          <Route path="/pulse/flows/:flowId/runs/:runId" element={<div>flow run detail</div>} />
        </Routes>
      </MemoryRouter>
    );

    // Findings now render both as full-width "Inline findings" cards above the grid and
    // in the rail's Findings tab, so each body / file:line appears more than once. The
    // error finding (finding-complex) sorts ABOVE the warning finding (finding-suggestion)
    // by the corrected severity order, so it is the first Generate-fix button.
    await waitFor(() => {
      expect(screen.getAllByText('Use the validated value.').length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText('Update API and tests together.').length).toBeGreaterThan(0);
    expect(screen.getAllByText('src/app.js:12').length).toBeGreaterThan(0);
    expect(screen.getAllByText('src/api.js:20').length).toBeGreaterThan(0);

    const buttons = screen.getAllByRole('button', { name: /generate fix/i });
    expect(buttons.length).toBeGreaterThanOrEqual(2);
    // error finding sorts first → buttons[0] is finding-complex
    fireEvent.click(buttons[0]);

    await waitFor(() => {
      expect(mocks.pulseApi.startFindingFix).toHaveBeenCalledWith('session-1', 'finding-complex', {
        provision_pod: true,
        auto_approve: true,
      });
    });
    await waitFor(() => {
      expect(screen.getByText('flow run detail')).toBeInTheDocument();
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Multi-mode fix flow started');
  });

  it('routes flow-stage session URLs to the flow-run detail UI', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'stage-session-1',
      session_type: 'fix',
      status: 'failed',
      title: 'Fix stage',
      flow_run_id: 'flow-run-1',
      flow_node_id: 'rca',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.fix.mockResolvedValue({ branch_name: 'ai/flow-flow-run-1' });
    mocks.pulseApi.sessionContext.mockResolvedValue({ bundles: [] });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({ evidence: [] });
    mocks.pulseApi.flowRun.mockResolvedValue({
      run: { id: 'flow-run-1', flow_definition_id: 'flow-def-1' },
    });

    renderWithQueryClient(
      <MemoryRouter initialEntries={['/pulse/sessions/stage-session-1']}>
        <Routes>
          <Route path="/pulse/sessions/:sessionId" element={<PulseSessionDetail />} />
          <Route
            path="/pulse/flows/:flowId/runs/:runId"
            element={<div>new flow timeline UI</div>}
          />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('new flow timeline UI')).toBeInTheDocument();
    });
    expect(mocks.pulseApi.flowRun).toHaveBeenCalledWith('flow-run-1');
  });

  it('F16 · PR-review header binds repo/PR/branches/file-stats/pr_url to real #686 fields', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: '945ed590-1dea-45cf-b6f6-3a4bcf599d78',
      session_type: 'pr_review',
      status: 'completed',
      title: 'Review PR #686',
      pr_number: 686,
      pr_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/686',
      branch_name: null,
      metadata: { repo_full_name: 'MsysTechnologiesllc/aziron-ui' },
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.prReview.mockResolvedValue(pr686);
    mocks.pulseApi.sessionContext.mockResolvedValue({ bundles: [] });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({ evidence: [] });

    renderWithQueryClient(
      <MemoryRouter initialEntries={['/pulse/sessions/945ed590-1dea-45cf-b6f6-3a4bcf599d78']}>
        <Routes>
          <Route path="/pulse/sessions/:sessionId" element={<PulseSessionDetail />} />
        </Routes>
      </MemoryRouter>
    );

    // repo + PR number from output.repo_full_name / output.pr_number
    await waitFor(() => {
      expect(screen.getByText('MsysTechnologiesllc/aziron-ui')).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Review PR #686' })).toBeInTheDocument();

    // base ← head from evidence_refs.base_ref / head_ref — head verbatim, NOT truncated
    expect(
      screen.getByText(
        (_, element) => element?.textContent === 'develop ← fix/insecure-crypto-risks'
      )
    ).toBeInTheDocument();

    // file/diff chip computed from evidence_refs.files[] + changed_files: +56 −64 · 3 files
    expect(screen.getByText((_, element) => element?.textContent === '+56')).toBeInTheDocument();
    expect(screen.getByText((_, element) => element?.textContent === '−64')).toBeInTheDocument();
    expect(
      screen.getByText((_, element) => element?.textContent === '3 files')
    ).toBeInTheDocument();

    // header "Open PR" link uses the real session.pr_url
    const openPr = screen.getByRole('link', { name: /Open PR/i });
    expect(openPr).toHaveAttribute(
      'href',
      'https://github.com/MsysTechnologiesllc/aziron-ui/pull/686'
    );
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

    renderWithQueryClient(
      <MemoryRouter initialEntries={['/pulse/sessions/session-1']}>
        <Routes>
          <Route path="/pulse/sessions/:sessionId" element={<PulseSessionDetail />} />
        </Routes>
      </MemoryRouter>
    );

    // The full-panel spinner is gone — the PR-review run-page rail shows a designed
    // in-progress "Reviewing…" summary state while the run is live (RailSummary working
    // note, commit 94bafba2), and progress is followed in the consolidated timeline.
    await waitFor(() => {
      expect(screen.getByText(/Reviewing/i)).toBeInTheDocument();
    });
    // the event is surfaced in the consolidated timeline
    expect(screen.getAllByText(/Provisioning PR review sandbox/).length).toBeGreaterThan(0);
    // the swallowed 404 must not surface as an error toast
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  const renderDetail = () =>
    renderWithQueryClient(
      <MemoryRouter initialEntries={['/pulse/sessions/session-1']}>
        <Routes>
          <Route path="/pulse/sessions/:sessionId" element={<PulseSessionDetail />} />
        </Routes>
      </MemoryRouter>
    );

  it('shows the loading state then the not-found state', async () => {
    mocks.pulseApi.session.mockResolvedValue(null);
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.sessionContext.mockResolvedValue({ bundles: [] });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({ evidence: [] });
    renderDetail();
    // initial synchronous render shows the loading placeholder
    expect(screen.getByText(/Loading Pulse session/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Session not found.')).toBeInTheDocument();
    });
  });

  it('surfaces a load failure with an error toast', async () => {
    mocks.pulseApi.session.mockRejectedValue(new Error('detail boom'));
    renderDetail();
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('detail boom');
    });
  });

  it('renders an RCA session output, meta chips, and the source URL link', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'rca',
      status: 'failed',
      title: 'RCA run',
      pr_url: '',
      metadata: {
        incident_url: 'https://github.com/org/repo/issues/3',
        model: 'gpt-x',
        runner_pod: 'pod-7',
      },
      created_at: '2026-06-01T00:00:00Z',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.rca.mockResolvedValue({
      impact_summary: 'Users could not log in',
      root_cause: 'Token expiry misconfig',
      recommended_fix: 'Bump TTL',
      approval_status: 'pending',
      evidence_refs: { logs: ['a', 'b'] },
      branch_name: 'ai/rca',
    });
    mocks.pulseApi.sessionContext.mockResolvedValue({ bundles: [] });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({ evidence: [] });
    renderDetail();
    // RCA now renders on the run-page rail (commit 94bafba2): the root cause headlines
    // the summary strip AND the Evidence tab (default) — hence multiple matches — while
    // the impact summary + suggested fix live in the rail's Report tab.
    await waitFor(() => {
      expect(screen.getAllByText('Token expiry misconfig').length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Report' }));
    await waitFor(() => {
      expect(screen.getByText('Users could not log in')).toBeInTheDocument();
    });
    expect(screen.getAllByText('Bump TTL').length).toBeGreaterThan(0);
    // source URL link from metadata.incident_url
    expect(screen.getByTitle(/Open the source issue\/PR on GitHub/i)).toBeInTheDocument();
    // meta chips: runner pod + model + branch
    expect(screen.getAllByText('pod-7').length).toBeGreaterThan(0);
    expect(screen.getAllByText('gpt-x').length).toBeGreaterThan(0);
    // failed status badge renders
    expect(screen.getAllByText('failed').length).toBeGreaterThan(0);
    // Re-run RCA button is present for rca sessions
    expect(screen.getByRole('button', { name: /Re-run RCA/i })).toBeInTheDocument();
  });

  it('re-runs an RCA session and navigates to the new session', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'rca',
      status: 'completed',
      title: 'RCA run',
      completed_at: '2026-06-02T00:00:00Z',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.rca.mockResolvedValue({ root_cause: 'x', approval_status: 'approved' });
    mocks.pulseApi.sessionContext.mockResolvedValue({ bundles: [] });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({ evidence: [] });
    mocks.pulseApi.retriggerSession.mockResolvedValue({ id: 'session-2' });
    renderDetail();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Re-run RCA/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Re-run RCA/i }));
    await waitFor(() => {
      expect(mocks.pulseApi.retriggerSession).toHaveBeenCalledWith('session-1');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('RCA re-run started');
  });

  it('surfaces a re-run failure for a PR review session', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'pr_review',
      status: 'completed',
      title: 'Review PR',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.prReview.mockResolvedValue({ verdict: 'approve', findings: { comments: [] } });
    mocks.pulseApi.sessionContext.mockResolvedValue({ bundles: [] });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({ evidence: [] });
    mocks.pulseApi.retriggerSession.mockRejectedValue(new Error('rerun boom'));
    renderDetail();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Re-run review/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Re-run review/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('rerun boom');
    });
  });

  it('stops an active session and surfaces a stop failure', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'fix',
      status: 'running',
      title: 'Fix run',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.fix.mockResolvedValue({ branch_name: 'ai/fix' });
    mocks.pulseApi.sessionContext.mockResolvedValue({ bundles: [] });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({ evidence: [] });
    mocks.pulseApi.cancelSession.mockRejectedValue(new Error('stop boom'));
    renderDetail();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Stop$/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /^Stop$/i }));
    await waitFor(() => {
      expect(mocks.pulseApi.cancelSession).toHaveBeenCalledWith('session-1');
    });
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('stop boom');
    });
  });

  it('renders a fix session output with workspace + context bundles + evidence items', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'fix',
      status: 'completed',
      title: 'Fix run',
      pr_url: 'https://github.com/org/repo/pull/5',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.fix.mockResolvedValue({
      branch_name: 'ai/fix-99',
      tests_status: 'passed',
      approval_status: 'approved',
      metadata: {
        workspace: {
          pulse_id: 'pulse-99',
          runtime: 'vscode.dev+fusionx',
          branch_name: 'ai/fix-99',
        },
      },
    });
    mocks.pulseApi.sessionContext.mockResolvedValue({
      bundles: [
        {
          id: 'b1',
          bundle_type: 'retrieval',
          token_estimate: 1200,
          file_paths: ['src/a.js', 'src/b.js'],
          dependencies: { deps: ['x'] },
        },
      ],
    });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({
      evidence: [
        {
          id: 'ev1',
          title: 'Reproduced failure',
          evidence_type: 'log',
          source: 'pytest',
          confidence: 'high',
          summary: 'Test fails deterministically',
        },
      ],
    });
    renderDetail();
    await waitFor(() => {
      expect(screen.getAllByText('ai/fix-99').length).toBeGreaterThan(0);
    });
    // fix output fields
    expect(screen.getByText('passed')).toBeInTheDocument();
    expect(screen.getByText('approved')).toBeInTheDocument();
    // context bundle row
    expect(screen.getByText(/retrieval · 1200 tokens/)).toBeInTheDocument();
    expect(screen.getByText(/src\/a\.js, src\/b\.js/)).toBeInTheDocument();
    // evidence item row
    expect(screen.getByText('Reproduced failure')).toBeInTheDocument();
    expect(screen.getByText('Test fails deterministically')).toBeInTheDocument();
    // Open PR button uses session.pr_url
    expect(screen.getByRole('link', { name: /Open PR/i })).toBeInTheDocument();
    // Workspace buttons present for fix sessions
    expect(screen.getByRole('button', { name: /Review changes/i })).toBeInTheDocument();
  });

  it('opens the workspace drawer from the Workspace header button', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'fix',
      status: 'completed',
      title: 'Fix run',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.fix.mockResolvedValue({
      branch_name: 'ai/fix',
      metadata: { workspace: { pulse_id: 'pulse-1', branch_name: 'ai/fix' } },
    });
    mocks.pulseApi.sessionContext.mockResolvedValue({ bundles: [] });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({ evidence: [] });
    renderDetail();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Workspace$/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /^Workspace$/i }));
    await waitFor(() => {
      expect(screen.getByLabelText('Workspace')).toBeInTheDocument();
    });
  });
});
