import { act, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '../../../../../tests/utils/renderWithQueryClient';
import SecurityFixDrawer from '../SecurityFixDrawer';

// Smoke tests for the in-page fix-run drawer: visibility gating, the finding context list,
// the Pulse escape hatch, and rendering of events streamed in by StageEventsLoader.

const mocks = vi.hoisted(() => ({
  pulseApi: { session: vi.fn() },
  loader: { onEvents: null, props: null },
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
}));

// StageEventsLoader owns the REST/SSE plumbing (covered by its own Pulse tests); here it is
// reduced to a tap so tests can push event batches into the drawer.
vi.mock('@/components/pulse/StageEventsLoader', () => ({
  default: (props) => {
    mocks.loader.props = props;
    mocks.loader.onEvents = props.onEvents;
    return null;
  },
}));

const FINDINGS = [
  { id: 'f-1', title: 'Hardcoded AWS key', severity: 'critical', file_path: 'src/config.js' },
  { id: 'f-2', title: 'SQL injection', severity: 'high', file_path: 'src/db.js' },
];

function renderDrawer(props = {}) {
  return renderWithQueryClient(
    <MemoryRouter>
      <SecurityFixDrawer
        open
        sessionId="fix-1"
        findings={FINDINGS}
        onClose={() => {}}
        {...props}
      />
    </MemoryRouter>
  );
}

describe('SecurityFixDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loader.onEvents = null;
    mocks.loader.props = null;
    mocks.pulseApi.session.mockResolvedValue({
      id: 'fix-1',
      status: 'running',
      started_at: new Date().toISOString(),
    });
  });

  it('renders nothing while closed and does not mount the event loader', () => {
    renderDrawer({ open: false });
    expect(screen.queryByText('AI fix run')).not.toBeInTheDocument();
    expect(mocks.loader.props).toBeNull();
  });

  it('shows the fix session header, findings being fixed, and the Pulse escape hatch', async () => {
    renderDrawer();

    expect(await screen.findByText('AI fix run')).toBeInTheDocument();
    expect(screen.getByText(/Fixing 2 findings/)).toBeInTheDocument();
    expect(screen.getByText('Hardcoded AWS key')).toBeInTheDocument();
    expect(screen.getByText('SQL injection')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open in Pulse/ })).toHaveAttribute(
      'href',
      '/pulse/sessions/fix-1'
    );
    // The loader streams for the fix session while it is active.
    expect(mocks.loader.props.sessionId).toBe('fix-1');
  });

  it('renders events streamed in by the loader and counts them in the footer', async () => {
    renderDrawer();
    await screen.findByText('AI fix run');

    act(() => {
      mocks.loader.onEvents('fix-1', [
        {
          id: 'e1',
          title: 'Session created',
          status: 'success',
          occurred_at: new Date().toISOString(),
        },
      ]);
    });

    expect(await screen.findByText('Session created')).toBeInTheDocument();
    expect(screen.getByText('1 events')).toBeInTheDocument();
  });
});
