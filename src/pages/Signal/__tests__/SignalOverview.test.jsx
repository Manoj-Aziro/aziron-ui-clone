import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  useSignalOverview: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('@/pages/Signal/hooks/useSignalOverview', () => ({
  useSignalOverview: () => mocks.useSignalOverview(),
}));

import SignalOverview from '../SignalOverview';

function setHook(overrides = {}) {
  mocks.useSignalOverview.mockReturnValue({
    overview: null,
    scenarios: [],
    loading: false,
    error: null,
    busyName: null,
    lastUpdated: null,
    reload: vi.fn(),
    runScenario: vi.fn(),
    ...overrides,
  });
}

describe('SignalOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
    // "108" appears twice: the KpiRow "Alerts ingested" card and the NoiseFunnel's
    // own "Ingested" stage both render the same overview.ingested value.
    expect(screen.getAllByText('108')).toHaveLength(2);
    expect(screen.getByText('96.3%')).toBeInTheDocument();
    expect(screen.getByText('No engine activity yet — run a scenario.')).toBeInTheDocument();
    expect(screen.getByText('CloudWatch')).toBeInTheDocument();
  });

  it('shows the no-scenario-fixtures empty state when scenarios is empty', () => {
    setHook({ overview: { ingested: 0 } });
    render(<SignalOverview />);
    expect(screen.getByText('No scenario fixtures')).toBeInTheDocument();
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

  it('runs a scenario at the requested speed from the scenario grid', () => {
    const runScenario = vi.fn();
    setHook({
      overview: { ingested: 1 },
      scenarios: [{ name: 'db-saturation', title: 'DB saturation', events: 108, duration_sec: 20 }],
      runScenario,
    });
    render(<SignalOverview />);
    fireEvent.click(screen.getByRole('button', { name: /run 2×/i }));
    expect(runScenario).toHaveBeenCalledWith('db-saturation', 2);
  });

  it('shows a running scenario state as reported by the hook', () => {
    setHook({
      overview: { ingested: 1 },
      scenarios: [
        {
          name: 'db-saturation',
          title: 'DB saturation',
          events: 108,
          duration_sec: 20,
          running: true,
          sent: 40,
        },
      ],
    });
    render(<SignalOverview />);
    expect(screen.getByText(/running · 40\/108/)).toBeInTheDocument();
  });

  it('renders the source-health empty state when there are no sources yet', () => {
    setHook({ overview: { ingested: 0 } });
    render(<SignalOverview />);
    expect(
      screen.getByText('No events received yet. Run a scenario or the simulator CLI.')
    ).toBeInTheDocument();
  });
});
