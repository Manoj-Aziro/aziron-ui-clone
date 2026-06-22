import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getChanges: vi.fn(),
  getFlowRun: vi.fn(),
  getVersions: vi.fn(),
  getSources: vi.fn(),
  studioIdeUrl: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    getChanges: (...args) => mocks.getChanges(...args),
  },
}));

vi.mock('@/services/canvasApiService', () => ({
  canvasApi: {
    getFlowRun: (...args) => mocks.getFlowRun(...args),
    getVersions: (...args) => mocks.getVersions(...args),
    getSources: (...args) => mocks.getSources(...args),
    addSource: vi.fn(),
    deleteSource: vi.fn(),
  },
  studioIdeUrl: (...args) => mocks.studioIdeUrl(...args),
}));

vi.mock('@/components/pulse/PulseChangesDiff', () => ({
  default: () => <div data-testid="changes-diff" />,
}));

vi.mock('@/components/studio/SourceCatalogSheet', () => ({
  default: () => null,
}));

vi.mock('@/components/pulse/FlowMetricsPanel', () => ({
  default: () => <div data-testid="flow-metrics" />,
}));

vi.mock('streamdown', () => ({
  Streamdown: ({ children }) => <div>{children}</div>,
}));

import EnvironmentRail from '../EnvironmentRail';

function renderRail(props = {}) {
  return render(
    <EnvironmentRail
      sessionId="session-1"
      flowRunId={null}
      flowMetrics={null}
      projectId="project-1"
      branchName="canvas-main"
      appStatus={{ ready: false, state: 'preparing' }}
      changesRefreshKey={0}
      stopping={false}
      restoring={false}
      resuming={false}
      sessionEnded={false}
      {...props}
    />
  );
}

describe('EnvironmentRail', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('canvas:railSection', 'actions');
    vi.spyOn(window, 'open').mockImplementation(() => null);
    mocks.getChanges.mockResolvedValue({ files: [] });
    mocks.getFlowRun.mockResolvedValue({ run: { status: 'completed' }, stages: [] });
    mocks.getVersions.mockResolvedValue({
      data: { bound: true, branch: 'canvas-main', versions: [] },
    });
    mocks.getSources.mockResolvedValue({ data: [] });
    mocks.studioIdeUrl.mockResolvedValue('http://ide.example.test');
  });

  it('disables Open in IDE while the dev server is still preparing', () => {
    renderRail();

    const openIde = screen.getByRole('button', { name: /open in ide/i });

    expect(openIde).toBeDisabled();
    fireEvent.click(openIde);
    expect(mocks.studioIdeUrl).not.toHaveBeenCalled();
    expect(window.open).not.toHaveBeenCalled();
  });

  it('enables Open in IDE after the dev server reports ready', async () => {
    renderRail({ appStatus: { ready: true, state: 'ready' } });

    const openIde = screen.getByRole('button', { name: /open in ide/i });

    expect(openIde).not.toBeDisabled();
    fireEvent.click(openIde);

    await waitFor(() => expect(mocks.studioIdeUrl).toHaveBeenCalledWith('session-1'));
    expect(window.open).toHaveBeenCalledWith(
      'http://ide.example.test',
      '_blank',
      'noopener'
    );
  });

  it('loads the latest flow stage checkpoint diff instead of the preview session diff', async () => {
    window.localStorage.setItem('canvas:railSection', 'changes');
    mocks.getFlowRun.mockResolvedValue({
      run: { status: 'completed' },
      stages: [
        {
          session_id: 'stage-old',
          started_at: '2026-06-19T10:00:00.000Z',
        },
        {
          session_id: 'stage-new',
          started_at: '2026-06-19T10:05:00.000Z',
        },
      ],
    });
    mocks.getChanges.mockImplementation((id) =>
      Promise.resolve({
        files:
          id === 'stage-new'
            ? [{ path: '.pulse/flow-memory.md', status: 'modified', additions: 6, deletions: 0 }]
            : [],
      })
    );

    renderRail({ sessionId: 'preview-session', flowRunId: 'flow-1' });

    await waitFor(() => expect(mocks.getChanges).toHaveBeenCalledWith('stage-new'));
    expect(await screen.findByText('.pulse/flow-memory.md')).toBeInTheDocument();
    expect(screen.getByText(/latest checkpoint/i)).toBeInTheDocument();
  });
});
