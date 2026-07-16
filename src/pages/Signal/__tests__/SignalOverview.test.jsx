import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  setSearchParams: vi.fn(),
  searchParams: new URLSearchParams(),
  useSignalOverview: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  useSearchParams: () => [mocks.searchParams, mocks.setSearchParams],
}));

vi.mock('@/pages/Signal/hooks/useSignalOverview', () => ({
  useSignalOverview: () => mocks.useSignalOverview(),
}));

import SignalOverview from '../SignalOverview';

function setHook(overrides = {}) {
  mocks.useSignalOverview.mockReturnValue({
    overview: null,
    sourceHealth: null,
    serviceCoverage: [],
    loading: false,
    error: null,
    sourceHealthError: null,
    lastUpdated: null,
    reload: vi.fn(),
    ...overrides,
  });
}

describe('SignalOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.searchParams = new URLSearchParams();
  });

  it('shows the skeleton while loading with no prior overview', () => {
    setHook({ loading: true, overview: null });
    render(<SignalOverview />);
    expect(screen.getByLabelText('Loading Signal overview')).toBeInTheDocument();
  });

  it('shows an error panel with a retry action when loading failed with no data yet', () => {
    const reload = vi.fn();
    setHook({ loading: false, error: new Error('service unreachable'), overview: null, reload });
    render(<SignalOverview />);
    expect(screen.getByText('service unreachable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('falls back to a generic error message when the error has none', () => {
    setHook({ error: {}, overview: null });
    render(<SignalOverview />);
    expect(screen.getByText('Failed to load Signal overview')).toBeInTheDocument();
  });

  it('renders KPIs, the noise funnel, and the active profile once overview data arrives', () => {
    setHook({
      overview: {
        active_profile: 'demo',
        ingested: 108,
        suppressed: 104,
        incidents: 1,
        noise_reduction_pct: 96.3,
        sources: { cloudwatch: { count: 1, last_seen: '2026-07-03T00:00:00Z' } },
        activity: [],
      },
    });
    render(<SignalOverview />);
    expect(screen.getByText('demo', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('108')).toBeInTheDocument();
    expect(screen.getByText('108 accepted in this window')).toBeInTheDocument();
    expect(screen.getByText('96.3%')).toBeInTheDocument();
    expect(screen.getByText('No engine activity in this window.')).toBeInTheDocument();
    expect(screen.getByText('CloudWatch')).toBeInTheDocument();
  });

  it('renders an activity entry and navigates to its incident on click', () => {
    setHook({
      overview: {
        ingested: 10,
        activity: [
          {
            at: '2026-07-03T00:00:00Z',
            kind: 'incident',
            message: 'opened INC-1',
            detail: 'INC-1',
          },
        ],
      },
    });
    render(<SignalOverview />);
    fireEvent.click(screen.getByText('opened INC-1'));
    expect(mocks.navigate).toHaveBeenCalledWith('/signal/incidents/INC-1');
  });

  it('does not navigate when an activity entry has no detail', () => {
    setHook({
      overview: {
        ingested: 10,
        activity: [{ at: '2026-07-03T00:00:00Z', kind: 'topology', message: 'edge added' }],
      },
    });
    render(<SignalOverview />);
    fireEvent.click(screen.getByText('edge added'));
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('falls back to the generic Activity icon for an unrecognized activity kind', () => {
    setHook({
      overview: {
        ingested: 10,
        activity: [{ at: '2026-07-03T00:00:00Z', kind: 'mystery', message: 'huh' }],
      },
    });
    render(<SignalOverview />);
    expect(screen.getByText('huh')).toBeInTheDocument();
  });

  it('calls reload when the Refresh button is clicked', () => {
    const reload = vi.fn();
    setHook({ overview: { ingested: 1 }, reload });
    render(<SignalOverview />);
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('renders the source-health empty state when there are no sources yet', () => {
    setHook({ overview: { ingested: 0 } });
    render(<SignalOverview />);
    expect(
      screen.getByText('No telemetry sources are registered for this environment.')
    ).toBeInTheDocument();
  });

  it('persists a non-default time range in the URL', () => {
    setHook({ overview: { ingested: 1 } });
    render(<SignalOverview />);
    fireEvent.click(screen.getByRole('button', { name: '6h' }));
    expect(mocks.setSearchParams).toHaveBeenCalledWith(expect.objectContaining({}), {
      replace: true,
    });
    const next = mocks.setSearchParams.mock.calls[0][0];
    expect(next.get('range')).toBe('6h');
  });

  it('keeps the overview visible when source health is degraded', () => {
    setHook({
      overview: { ingested: 1 },
      sourceHealthError: new Error('source health unavailable'),
    });
    render(<SignalOverview />);
    expect(screen.getByText(/Source-health endpoint is degraded/)).toBeInTheDocument();
    expect(screen.getAllByText('1').length).toBeGreaterThan(0);
  });

  it('renders catalog service coverage and a last-known-good degradation banner', () => {
    setHook({
      overview: { ingested: 1 },
      serviceCoverage: [
        { service: 'canvas', owner: 'platform-sre', state: 'idle', last_event_at: null },
      ],
      error: new Error('refresh failed'),
    });
    render(<SignalOverview />);
    expect(screen.getByText('canvas')).toBeInTheDocument();
    expect(screen.getByText(/platform-sre/)).toBeInTheDocument();
    expect(screen.getByText(/Live refresh is degraded/)).toBeInTheDocument();
  });
});
