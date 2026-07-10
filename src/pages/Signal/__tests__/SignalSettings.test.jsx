import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  useSignalSettings: vi.fn(),
  windowsFormProps: null,
  maintenanceCardProps: null,
}));

vi.mock('@/pages/Signal/hooks/useSignalSettings', () => ({
  useSignalSettings: () => mocks.useSignalSettings(),
}));

// WindowsForm / MaintenanceCard are owned by other agents' batches of
// component tests — stub them and capture the props the page passes down.
vi.mock('@/components/signal/WindowsForm', () => ({
  default: (props) => {
    mocks.windowsFormProps = props;
    return <div data-testid="windows-form">windows-form-stub</div>;
  },
}));

vi.mock('@/components/signal/MaintenanceCard', () => ({
  default: (props) => {
    mocks.maintenanceCardProps = props;
    return <div data-testid="maintenance-card">maintenance-card-stub</div>;
  },
}));

import SignalSettings from '../SignalSettings';

function setHook(overrides = {}) {
  mocks.useSignalSettings.mockReturnValue({
    config: null,
    maintenance: [],
    loading: false,
    error: null,
    saving: false,
    lastUpdated: null,
    reload: vi.fn(),
    saveWindows: vi.fn(),
    switchProfile: vi.fn(),
    addMaintenance: vi.fn(),
    endMaintenance: vi.fn(),
    ...overrides,
  });
}

// SignalSettings renders a real <Link> (no useNavigate), so react-router-dom
// does not need mocking — just wrap it in a real MemoryRouter.
function renderPage() {
  return render(
    <MemoryRouter>
      <SignalSettings />
    </MemoryRouter>
  );
}

describe('SignalSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.windowsFormProps = null;
    mocks.maintenanceCardProps = null;
  });

  it('shows the skeleton while loading with no prior config', () => {
    setHook({ loading: true, config: null });
    renderPage();
    expect(screen.getByLabelText('Loading settings')).toBeInTheDocument();
  });

  it('shows an error panel with a retry action when loading failed with no data yet', () => {
    const reload = vi.fn();
    setHook({ error: new Error('settings service unreachable'), config: null, reload });
    renderPage();
    expect(screen.getByText('settings service unreachable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('falls back to a generic error message when the error has none', () => {
    setHook({ error: {}, config: null });
    renderPage();
    expect(screen.getByText('Failed to load Signal settings')).toBeInTheDocument();
  });

  it('renders engine params, the windows form, and the maintenance card once config arrives', () => {
    setHook({
      config: {
        active_profile: 'demo',
        windows: { forming_sec: 60 },
        weights: { signature: 0.3, topology: 0.25, causal: 0.2, change: 0.15, temporal: 0.1 },
        attach_threshold: 0.62,
        buffer_min_events: 3,
        confidence_gate: 80,
        jira_project: 'SIG',
        jira_mode: 'simulated',
      },
      maintenance: [{ id: 'm1', service: 'orders-db' }],
    });
    renderPage();

    expect(screen.getByText('0.3 / 0.25 / 0.2 / 0.15 / 0.1 · Σ 1.00')).toBeInTheDocument();
    expect(screen.getByText('0.62')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByText('SIG · simulated')).toBeInTheDocument();

    expect(mocks.windowsFormProps.windows).toEqual({ forming_sec: 60 });
    expect(mocks.windowsFormProps.profile).toBe('demo');
    expect(mocks.maintenanceCardProps.windows).toEqual([{ id: 'm1', service: 'orders-db' }]);

    const link = screen.getByRole('link', { name: /correlation view/i });
    expect(link).toHaveAttribute('href', '/signal/correlation');
  });

  it('shows placeholder dashes and a zero sum when the config has no engine params yet', () => {
    setHook({ config: {} });
    renderPage();
    expect(screen.getByText('0 / 0 / 0 / 0 / 0 · Σ 0.00')).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.getByText('—%')).toBeInTheDocument();
    expect(screen.getByText('— · —')).toBeInTheDocument();
  });

  it('saves lifecycle windows through the hook', () => {
    const saveWindows = vi.fn();
    setHook({ config: { windows: {} }, saveWindows });
    renderPage();
    mocks.windowsFormProps.onSave({ forming_sec: 120 });
    expect(saveWindows).toHaveBeenCalledWith({ forming_sec: 120 });
  });

  it('switches the active profile through the hook', () => {
    const switchProfile = vi.fn();
    setHook({ config: { active_profile: 'demo' }, switchProfile });
    renderPage();
    mocks.windowsFormProps.onSwitchProfile();
    expect(switchProfile).toHaveBeenCalled();
  });

  it('passes the saving flag down to the windows form', () => {
    setHook({ config: {}, saving: true });
    renderPage();
    expect(mocks.windowsFormProps.saving).toBe(true);
  });

  it('adds and ends maintenance windows through the hook', () => {
    const addMaintenance = vi.fn();
    const endMaintenance = vi.fn();
    setHook({ config: {}, addMaintenance, endMaintenance });
    renderPage();
    mocks.maintenanceCardProps.onAdd({ service: 'orders-db' });
    expect(addMaintenance).toHaveBeenCalledWith({ service: 'orders-db' });
    mocks.maintenanceCardProps.onEnd('m1');
    expect(endMaintenance).toHaveBeenCalledWith('m1');
  });
});
