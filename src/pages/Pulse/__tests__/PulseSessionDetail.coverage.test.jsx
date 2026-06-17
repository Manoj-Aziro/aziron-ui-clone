import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PulseSessionDetail from '../PulseSessionDetail';

// ---------------------------------------------------------------------------
// Hoisted mocks. These complement (do not duplicate) PulseSessionDetail.test.jsx
// which already covers: fix-workspace gating, timeline-stream refresh,
// PR-review findings + generate-fix, and the running in-progress output state.
// Here we drive the remaining branches: loading / not-found / load error,
// RCA + Fix outputs, retrigger / stop / generate-fix error paths, header
// source link + meta chips, context/evidence list + pipeline fallbacks, and
// the live-IDE workspace href + paused lifecycle state.
// ---------------------------------------------------------------------------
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
    retriggerSession: vi.fn(),
    cancelSession: vi.fn(),
  },
  pulseEventsUrl: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  navigate: vi.fn(),
  buildPipeline: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
  pulseEventsUrl: mocks.pulseEventsUrl,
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

// Drive the Context-used / RCA-evidence pipeline fallback branches deterministically.
vi.mock('@/lib/pulseTimeline', () => ({
  buildPipeline: (...args) => mocks.buildPipeline(...args),
}));

// Light stubs for the heavy timeline + drawer children -- we only test the page.
vi.mock('@/components/pulse/PulseTimeline', () => ({
  default: ({ events, active, sessionStatus }) => (
    <div data-testid="pulse-timeline" data-active={String(active)} data-status={sessionStatus}>
      timeline:{(events || []).length}
    </div>
  ),
}));

vi.mock('@/components/pulse/PulseWorkspaceDrawer', () => ({
  default: ({ open, state, pulseId, workspacePath, newTabHref, onRetry }) => (
    <div
      data-testid="workspace-drawer"
      data-open={String(open)}
      data-state={state}
      data-pulseid={pulseId || ''}
      data-workspacepath={workspacePath || ''}
      data-newtabhref={newTabHref || ''}
    >
      <button type="button" onClick={onRetry}>
        drawer-retry
      </button>
    </div>
  ),
}));

// Spy on react-router-dom navigate while keeping MemoryRouter / Routes real.
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

const EMPTY_PIPELINE = { steps: [], filesRead: [], filesEdited: [], commands: [] };

function renderDetail(initial = '/pulse/sessions/session-1') {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <Routes>
        <Route path="/pulse/sessions/:sessionId" element={<PulseSessionDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pulseEventsUrl.mockResolvedValue('http://localhost:8080/events');
  mocks.buildPipeline.mockReturnValue(EMPTY_PIPELINE);
  // Default resolved values so each test only overrides what it cares about.
  mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
  mocks.pulseApi.sessionContext.mockResolvedValue({ bundles: [] });
  mocks.pulseApi.sessionEvidence.mockResolvedValue({ evidence: [] });
  mocks.pulseApi.prReview.mockResolvedValue(null);
  mocks.pulseApi.rca.mockResolvedValue(null);
  mocks.pulseApi.fix.mockResolvedValue(null);
  // Real (constructable) EventSource stub that never emits.
  window.EventSource = vi.fn(function MockEventSource() {
    this.addEventListener = vi.fn();
    this.close = vi.fn();
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('PulseSessionDetail - loading and error states', () => {
  it('shows the loading placeholder before the session resolves', async () => {
    let resolveSession;
    mocks.pulseApi.session.mockReturnValue(
      new Promise((resolve) => {
        resolveSession = resolve;
      })
    );

    renderDetail();

    expect(screen.getByText(/Loading Pulse session/i)).toBeInTheDocument();

    resolveSession({ id: 'session-1', session_type: 'rca', status: 'completed', title: 'X' });
    await waitFor(() => {
      expect(screen.queryByText(/Loading Pulse session/i)).not.toBeInTheDocument();
    });
  });

  it('renders "Session not found" and toasts when the session load rejects', async () => {
    mocks.pulseApi.session.mockRejectedValue(new Error('boom: session gone'));

    renderDetail();

    await waitFor(() => {
      expect(screen.getByText(/Session not found/i)).toBeInTheDocument();
    });
    expect(mocks.toastError).toHaveBeenCalledWith('boom: session gone');
  });
});

describe('PulseSessionDetail - RCA session', () => {
  it('renders RCA output fields, evidence refs, re-run button, and status badge', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'rca',
      status: 'completed',
      title: 'Investigate outage',
      created_at: '2026-06-01T10:00:00Z',
      completed_at: '2026-06-01T11:00:00Z',
      metadata: { incident_url: 'https://incidents.example/123', model: 'opus-rca' },
    });
    mocks.pulseApi.rca.mockResolvedValue({
      impact_summary: 'Checkout was down for 12 minutes',
      root_cause: 'Bad config deploy',
      recommended_fix: 'Roll back and add a guard',
      approval_status: 'approved',
      evidence_refs: { logs: ['line-1', 'line-2'] },
    });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByText('Checkout was down for 12 minutes')).toBeInTheDocument();
    });
    expect(screen.getByText('Bad config deploy')).toBeInTheDocument();
    expect(screen.getByText('Roll back and add a guard')).toBeInTheDocument();
    expect(screen.getByText('approved')).toBeInTheDocument();
    expect(screen.getByText('Evidence refs')).toBeInTheDocument();
    // JsonBlock pretty-prints the evidence object.
    expect(screen.getByText(/"line-1"/)).toBeInTheDocument();

    // completed status badge (CheckCircle path) + finished relative time.
    expect(screen.getByText('completed')).toBeInTheDocument();
    expect(screen.getByText(/finished/i)).toBeInTheDocument();
    expect(screen.getByText(/started/i)).toBeInTheDocument();

    // header source link comes from metadata.incident_url
    const link = screen.getByRole('link', { name: /Investigate outage/i });
    expect(link).toHaveAttribute('href', 'https://incidents.example/123');

    // meta chip strip shows the model
    expect(screen.getByText('opus-rca')).toBeInTheDocument();

    // Re-run RCA button present (not running) and clickable
    const rerun = screen.getByRole('button', { name: /Re-run RCA/i });
    expect(rerun).toBeEnabled();
  });

  it('re-runs an RCA and navigates to the new session id', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'rca',
      status: 'completed',
      title: 'Investigate outage',
    });
    mocks.pulseApi.rca.mockResolvedValue({ impact_summary: 'x' });
    mocks.pulseApi.retriggerSession.mockResolvedValue({ id: 'session-2' });

    renderDetail();

    const rerun = await screen.findByRole('button', { name: /Re-run RCA/i });
    fireEvent.click(rerun);

    await waitFor(() => {
      expect(mocks.pulseApi.retriggerSession).toHaveBeenCalledWith('session-1');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('RCA re-run started');
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/sessions/session-2');
  });

  it('reloads in place when retrigger returns no new id, and toasts on retrigger failure', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'pr_review',
      status: 'completed',
      title: 'Review PR',
    });
    mocks.pulseApi.prReview.mockResolvedValue({ findings: { comments: [] } });
    // First retrigger: success but no id -> falls back to load(); second: error.
    mocks.pulseApi.retriggerSession
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('cannot re-run now'));

    renderDetail();

    const rerun = await screen.findByRole('button', { name: /Re-run review/i });
    fireEvent.click(rerun);
    await waitFor(() => {
      expect(mocks.pulseApi.retriggerSession).toHaveBeenCalledTimes(1);
    });
    expect(mocks.navigate).not.toHaveBeenCalled();
    // load() called again => session fetched at least twice (initial + reload)
    await waitFor(() => {
      expect(mocks.pulseApi.session.mock.calls.length).toBeGreaterThanOrEqual(2);
    });

    fireEvent.click(screen.getByRole('button', { name: /Re-run review/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('cannot re-run now');
    });
  });
});

describe('PulseSessionDetail - fix session', () => {
  it('renders fix output fields with workspace info and surfaces a live-IDE workspace state', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'fix',
      status: 'running',
      title: 'Fix the bug',
      metadata: {
        ide: { runner_pod: 'pod-9', port: 8443 },
        model: 'sonnet',
        runner_pod: 'pod-9',
      },
    });
    mocks.pulseApi.fix.mockResolvedValue({
      branch_name: 'ai/fix-9',
      tests_status: 'passed',
      approval_status: 'pending',
      // No workspace.pulse_id -> editorReady comes from the live IDE (hasLiveIde).
      metadata: {},
    });

    renderDetail();

    await waitFor(() => {
      expect(screen.getAllByText('ai/fix-9').length).toBeGreaterThan(0);
    });
    expect(screen.getByText('passed')).toBeInTheDocument();
    // Workspace drawer should be 'ready' because hasLiveIde is true (runner_pod + port).
    const drawer = screen.getByTestId('workspace-drawer');
    expect(drawer).toHaveAttribute('data-state', 'ready');
    // No pulse_id but live IDE => workspacePath is passed to the drawer.
    expect(drawer.getAttribute('data-workspacepath')).toContain(
      '/api/v1/pulse/sessions/session-1/ide/'
    );

    // runner chip from metadata
    expect(screen.getAllByText('pod-9').length).toBeGreaterThan(0);

    // Workspace header button + the two in-panel workspace buttons exist.
    expect(screen.getByRole('button', { name: /Review changes/i })).toBeInTheDocument();
    const openEditor = screen.getByRole('button', { name: /Open editor/i });
    fireEvent.click(openEditor);
    await waitFor(() => {
      expect(screen.getByTestId('workspace-drawer')).toHaveAttribute('data-open', 'true');
    });
  });

  it('renders fix output workspace field when a workspace pulse_id is present and builds a token href', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'fix',
      status: 'completed',
      title: 'Fix done',
    });
    mocks.pulseApi.fix.mockResolvedValue({
      branch_name: 'ai/fix-x',
      tests_status: 'passed',
      approval_status: 'approved',
      metadata: {
        workspace: {
          pulse_id: 'pulse-777',
          runtime: 'vscode.dev+fusionx',
          branch_name: 'ai/fix-x',
        },
      },
    });

    renderDetail();

    // The "Workspace" Field (label + runtime/branch value) renders for a pulse_id workspace.
    await waitFor(() => {
      // "Workspace" appears as the in-panel header, the header button, and the Field label.
      expect(screen.getAllByText('Workspace').length).toBeGreaterThan(0);
    });
    // runtime + branch appear (in the Field value and again inside the raw JsonBlock).
    expect(screen.getAllByText(/vscode.dev\+fusionx/).length).toBeGreaterThan(0);
    const drawer = screen.getByTestId('workspace-drawer');
    expect(drawer).toHaveAttribute('data-state', 'ready');
    expect(drawer).toHaveAttribute('data-pulseid', 'pulse-777');
    // newTabHref is built from getBackendBaseUrl + pulse id + token query param.
    const href = drawer.getAttribute('data-newtabhref');
    expect(href).toContain('/api/v1/pulse/workspaces/pulse-777/ide/');
    expect(href).toContain('token=jwt-token');

    // onRetry wiring => calling drawer retry triggers another load()
    fireEvent.click(within(drawer).getByText('drawer-retry'));
    await waitFor(() => {
      expect(mocks.pulseApi.session.mock.calls.length).toBeGreaterThanOrEqual(2);
    });
  });

  it('shows the preparing editor state for an active fix without an IDE endpoint', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'fix',
      status: 'running',
      title: 'Fixing',
      metadata: {},
    });
    mocks.pulseApi.fix.mockResolvedValue({ branch_name: '', metadata: {} });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByTestId('workspace-drawer')).toHaveAttribute('data-state', 'preparing');
    });
    // "editor preparing" label rendered in the in-panel workspace header.
    expect(screen.getByText(/editor preparing/i)).toBeInTheDocument();
  });

  it('shows the paused editor state when the feed carries a runner-down signal', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'fix',
      status: 'running',
      title: 'Fixing',
      metadata: {},
    });
    mocks.pulseApi.fix.mockResolvedValue({ branch_name: '', metadata: {} });
    mocks.pulseApi.sessionEvents.mockResolvedValue({
      events: [{ id: 'e1', status: 'warn', title: 'Runner went down, requeue scheduled' }],
    });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByTestId('workspace-drawer')).toHaveAttribute('data-state', 'paused');
    });
  });
});

describe('PulseSessionDetail - stop and generate-fix error paths', () => {
  it('stops an active session and toasts success', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'rca',
      status: 'running',
      title: 'Running RCA',
    });
    mocks.pulseApi.rca.mockResolvedValue(null);
    mocks.pulseApi.cancelSession.mockResolvedValue({});

    renderDetail();

    const stop = await screen.findByRole('button', { name: /^Stop$/i });
    fireEvent.click(stop);
    await waitFor(() => {
      expect(mocks.pulseApi.cancelSession).toHaveBeenCalledWith('session-1');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Session stopped');
  });

  it('toasts when stopping the session fails', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'rca',
      status: 'running',
      title: 'Running RCA',
    });
    mocks.pulseApi.cancelSession.mockRejectedValue(new Error('stop failed'));

    renderDetail();

    const stop = await screen.findByRole('button', { name: /^Stop$/i });
    fireEvent.click(stop);
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('stop failed');
    });
  });

  it('toasts when generating a fix from a finding fails', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'pr_review',
      status: 'completed',
      title: 'Review PR',
    });
    mocks.pulseApi.prReview.mockResolvedValue({
      verdict: 'approve',
      findings: {
        comments: [
          {
            finding_id: 'f-1',
            path: 'src/x.js',
            line: 3,
            severity: 'error',
            body: 'fix me',
            fix_mode: 'fix_session',
            fix_prompt: 'do the fix',
          },
        ],
      },
    });
    mocks.pulseApi.startFindingFix.mockRejectedValue(new Error('fix create failed'));

    renderDetail();

    const btn = await screen.findByRole('button', { name: /Generate fix/i });
    fireEvent.click(btn);
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('fix create failed');
    });
    // approve verdict class branch exercised (verdict text shown)
    expect(screen.getAllByText('approve').length).toBeGreaterThan(0);
  });
});

describe('PulseSessionDetail - PR review output extras', () => {
  it('renders posted_at, no-findings note, and an Open PR header button', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'pr_review',
      status: 'failed',
      title: 'Review PR',
      pr_url: 'https://github.com/org/repo/pull/7',
    });
    mocks.pulseApi.prReview.mockResolvedValue({
      verdict: 'draft',
      review_status: 'draft',
      summary: 'Nothing to change.',
      posted_at: '2026-06-02T09:00:00Z',
      findings: { comments: [] },
    });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByText('No actionable findings recorded.')).toBeInTheDocument();
    });
    expect(screen.getByText(/Posted/i)).toBeInTheDocument();
    expect(screen.getByText('Nothing to change.')).toBeInTheDocument();
    // failed status badge (XCircle path)
    expect(screen.getByText('failed')).toBeInTheDocument();
    // Open PR header button + source link both reference the PR url.
    expect(screen.getByRole('link', { name: /Open PR/i })).toBeInTheDocument();
    const links = screen.getAllByRole('link');
    expect(links.some((a) => a.getAttribute('href') === 'https://github.com/org/repo/pull/7')).toBe(
      true
    );
  });

  it('renders an unknown status badge fallback when status is empty', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'pr_review',
      status: '',
      title: 'Review PR',
    });
    mocks.pulseApi.prReview.mockResolvedValue({ findings: { comments: [] } });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByText('unknown')).toBeInTheDocument();
    });
  });
});

describe('PulseSessionDetail - context bundles and evidence', () => {
  it('renders backend context bundles and evidence items when present', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'rca',
      status: 'completed',
      title: 'RCA',
    });
    mocks.pulseApi.rca.mockResolvedValue({ impact_summary: 'x' });
    mocks.pulseApi.sessionContext.mockResolvedValue({
      bundles: [
        {
          id: 'b1',
          bundle_type: 'code',
          token_estimate: 1200,
          file_paths: ['src/a.js', 'src/b.js'],
          dependencies: { imports: ['react'] },
        },
      ],
    });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({
      evidence: [
        {
          id: 'ev1',
          title: 'Reproduced crash',
          evidence_type: 'log',
          source: 'pod',
          confidence: 'high',
          summary: 'Stack trace captured',
        },
      ],
    });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByText(/code . 1200 tokens/)).toBeInTheDocument();
    });
    expect(screen.getByText('src/a.js, src/b.js')).toBeInTheDocument();
    expect(screen.getByText('Reproduced crash')).toBeInTheDocument();
    expect(screen.getByText(/log . pod . high/)).toBeInTheDocument();
    expect(screen.getByText('Stack trace captured')).toBeInTheDocument();
  });

  it('falls back to the pipeline files-read/edited list and command list', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'rca',
      status: 'completed',
      title: 'RCA',
    });
    mocks.pulseApi.rca.mockResolvedValue({ impact_summary: 'x' });
    // No backend bundles/evidence -> pipeline fallback used.
    mocks.buildPipeline.mockReturnValue({
      steps: [],
      filesRead: ['src/read-only.js'],
      filesEdited: ['src/edited.js'],
      commands: [{ command: 'pytest -q', time: '10:01' }],
    });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByText('src/edited.js')).toBeInTheDocument();
    });
    expect(screen.getByText('src/read-only.js')).toBeInTheDocument();
    expect(screen.getByText('edited')).toBeInTheDocument();
    // commands fallback in the RCA-evidence panel
    expect(screen.getByText('pytest -q')).toBeInTheDocument();
    expect(screen.getByText('10:01')).toBeInTheDocument();
    expect(screen.getByText(/file read/i)).toBeInTheDocument();
  });

  it('renders empty states when there is no context bundle or evidence', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'pr_review',
      status: 'completed',
      title: 'Review PR',
    });
    mocks.pulseApi.prReview.mockResolvedValue({ findings: { comments: [] } });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByText(/No context bundle yet/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/No root cause yet/i)).toBeInTheDocument();
  });
});

describe('PulseSessionDetail - additional interactions', () => {
  it('navigates to the new fix session after generating a fix from a finding', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'pr_review',
      status: 'completed',
      title: 'Review PR',
    });
    mocks.pulseApi.prReview.mockResolvedValue({
      verdict: 'request_changes',
      findings: {
        comments: [
          {
            finding_id: 'f-9',
            path: 'src/y.js',
            line: 4,
            severity: 'warning',
            body: 'fixable',
            fix_mode: 'fix_session',
            fix_prompt: 'fix it',
          },
        ],
      },
    });
    mocks.pulseApi.startFindingFix.mockResolvedValue({ id: 'fix-42' });

    renderDetail();

    const btn = await screen.findByRole('button', { name: /Generate fix/i });
    fireEvent.click(btn);

    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Fix session created');
    });
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/sessions/fix-42');
  });

  it('opens the workspace drawer from the header and in-panel changes buttons', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'fix',
      status: 'completed',
      title: 'Fix done',
    });
    mocks.pulseApi.fix.mockResolvedValue({
      branch_name: 'ai/fix-2',
      metadata: { workspace: { pulse_id: 'pulse-2', branch_name: 'ai/fix-2' } },
    });

    renderDetail();

    // Header "Workspace" button.
    const headerWorkspace = await screen.findByRole('button', { name: /^Workspace$/i });
    fireEvent.click(headerWorkspace);
    await waitFor(() => {
      expect(screen.getByTestId('workspace-drawer')).toHaveAttribute('data-open', 'true');
    });

    // In-panel "Review changes" button drives the changes tab too.
    fireEvent.click(screen.getByRole('button', { name: /Review changes/i }));
    expect(screen.getByTestId('workspace-drawer')).toHaveAttribute('data-open', 'true');
  });

  it('renders the no-output note for a completed session of an unknown type', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'audit',
      status: 'completed',
      title: 'Audit run',
    });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByText(/No output recorded for this session/i)).toBeInTheDocument();
    });
    // Unknown type => no output fetch endpoint is hit.
    expect(mocks.pulseApi.prReview).not.toHaveBeenCalled();
    expect(mocks.pulseApi.rca).not.toHaveBeenCalled();
    expect(mocks.pulseApi.fix).not.toHaveBeenCalled();
  });
});

describe('PulseSessionDetail - polling for active sessions', () => {
  it('polls load() on an interval while the session is active', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'rca',
      status: 'running',
      title: 'Running',
    });
    mocks.pulseApi.rca.mockResolvedValue(null);

    renderDetail();

    // Wait for the initial async load to settle and the active-session badge to mount.
    await screen.findByText('running');
    const before = mocks.pulseApi.session.mock.calls.length;

    // The active-session poll fires every 5s; allow real time to pass for one tick.
    await waitFor(
      () => {
        expect(mocks.pulseApi.session.mock.calls.length).toBeGreaterThan(before);
      },
      { timeout: 9000, interval: 250 }
    );
  });
});
