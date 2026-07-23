import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  setSearchParams: vi.fn(),
  searchParams: new URLSearchParams(),
  useSignalIncidents: vi.fn(),
  role: 'responder',
  declareProps: null,
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
    useSearchParams: () => [mocks.searchParams, mocks.setSearchParams],
  };
});

vi.mock('@/pages/Signal/hooks/useSignalIncidents', () => ({
  useSignalIncidents: (...args) => mocks.useSignalIncidents(...args),
  STATE_FILTER_OPTIONS: [
    { value: 'all', label: 'All states' },
    { value: 'OPEN', label: 'Open' },
  ],
  SEVERITY_FILTER_OPTIONS: [
    { value: 'all', label: 'All severities' },
    { value: 'P1', label: 'P1' },
  ],
}));

vi.mock('@/pages/Signal/SignalRuntimeContext', () => ({
  useSignalRuntime: () => ({ role: mocks.role }),
}));

// Stub the dialog like the repo's PulseTickets test stubs CreateTicketDialog —
// its own behavior is covered by DeclareIncidentDialog.test.jsx.
vi.mock('@/components/signal/DeclareIncidentDialog', () => ({
  default: (props) => {
    mocks.declareProps = props;
    return props.open ? <div data-testid="declare-dialog">declare open</div> : null;
  },
}));

import SignalIncidents from '../SignalIncidents';

function setHook(overrides = {}) {
  mocks.useSignalIncidents.mockReturnValue({
    lanes: [],
    filtered: [],
    services: [],
    counts: { total: 0, open: 0, forming: 0 },
    loading: false,
    error: null,
    lastUpdated: null,
    hasMore: false,
    loadingMore: false,
    reload: vi.fn(),
    loadMore: vi.fn(),
    ...overrides,
  });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <SignalIncidents />
    </MemoryRouter>
  );
}

describe('SignalIncidents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.searchParams = new URLSearchParams();
    mocks.role = 'responder';
    mocks.declareProps = null;
  });

  it('shows the board skeleton on first load', () => {
    setHook({ loading: true, lastUpdated: null });
    renderPage();
    expect(screen.queryByText('No incidents match')).not.toBeInTheDocument();
  });

  it('shows an error state with retry when the first load fails', () => {
    const reload = vi.fn();
    setHook({ error: new Error('down'), lastUpdated: null, reload });
    renderPage();
    expect(screen.getByText('down')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('shows the empty state when no incidents match the current filters', () => {
    setHook({ lastUpdated: new Date(), filtered: [] });
    renderPage();
    expect(screen.getByText('No incidents match')).toBeInTheDocument();
  });

  it('renders the incident board when incidents are present', () => {
    setHook({
      lastUpdated: new Date(),
      filtered: [{ id: 'INC-1', title: 't', state: 'OPEN' }],
      lanes: [
        {
          id: 'OPEN',
          label: 'Open',
          dot: '#DC2626',
          note: 'note',
          items: [
            { id: 'INC-1', title: 'orders-db saturation', state: 'OPEN', service: 'orders-db' },
          ],
        },
      ],
      counts: { total: 1, open: 1, forming: 0 },
    });
    renderPage();
    expect(screen.getByText('orders-db saturation')).toBeInTheDocument();
    expect(screen.getByText(/1 loaded · 1 open · 0 forming/)).toBeInTheDocument();
  });

  it('keeps the board visible with one degraded state after a refresh failure', () => {
    setHook({
      lastUpdated: new Date(),
      error: new Error('poll failed'),
      filtered: [{ id: 'INC-1', state: 'OPEN' }],
      lanes: [{ id: 'OPEN', label: 'Open', dot: '#DC2626', note: '', items: [] }],
    });
    renderPage();
    expect(screen.getByText(/Incident refresh is degraded/)).toBeInTheDocument();
  });

  it('opens the declare dialog from the header action', () => {
    setHook();
    renderPage();
    expect(screen.queryByTestId('declare-dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /declare incident/i }));
    expect(screen.getByTestId('declare-dialog')).toBeInTheDocument();
  });

  it('does not expose incident declaration to viewers', () => {
    mocks.role = 'viewer';
    setHook();
    renderPage();
    expect(screen.queryByRole('button', { name: /declare incident/i })).not.toBeInTheDocument();
    expect(mocks.declareProps).toBeNull();
  });

  it('navigates to the new incident when the dialog declares one with an id', () => {
    setHook();
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /declare incident/i }));
    mocks.declareProps.onDeclared({ id: 'INC-42' });
    expect(mocks.navigate).toHaveBeenCalledWith('/signal/incidents/INC-42');
  });

  it('reloads instead of navigating when the declared incident has no id', () => {
    const reload = vi.fn();
    setHook({ reload });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /declare incident/i }));
    mocks.declareProps.onDeclared(null);
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
  });

  it('passes the live topology services into the declare dialog', () => {
    setHook({ services: ['orders-api', 'orders-db'] });
    renderPage();
    expect(mocks.declareProps.services).toEqual(['orders-api', 'orders-db']);
  });

  it('calls reload when the refresh button is clicked', () => {
    const reload = vi.fn();
    setHook({ lastUpdated: new Date(), reload });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('disables the refresh button while loading', () => {
    setHook({ lastUpdated: new Date(), loading: true });
    renderPage();
    expect(screen.getByRole('button', { name: /refresh/i })).toBeDisabled();
  });

  it('changes the state filter through the URL-backed Select control', () => {
    // The shared custom <Select> mirrors the raw `value` (not its label) into the
    // trigger before opening it, so "all" — not "All states" — is what's on
    // screen. Give the OTHER two selects a non-"all" value so "all" uniquely
    // identifies the state trigger among the three filter Selects.
    setHook({
      lastUpdated: new Date(),
    });
    mocks.searchParams = new URLSearchParams('severity=P2&service=orders-x');
    renderPage();
    const trigger = screen.getAllByRole('button').find((b) => b.textContent.trim() === 'all');
    fireEvent.click(trigger);
    fireEvent.click(screen.getByText('Open'));
    const next = mocks.setSearchParams.mock.calls[0][0];
    expect(next.get('state')).toBe('OPEN');
  });

  it('builds the service filter options from the live topology plus an "All services" entry', () => {
    // Same reasoning as above: give state/severity a non-"all" value so the
    // service trigger (still defaulted to "all") is the unique match.
    setHook({ lastUpdated: new Date(), services: ['orders-api'] });
    mocks.searchParams = new URLSearchParams('state=OPEN&severity=P2');
    renderPage();
    const trigger = screen.getAllByRole('button').find((b) => b.textContent.trim() === 'all');
    fireEvent.click(trigger);
    expect(screen.getByText('orders-api')).toBeInTheDocument();
  });

  it('forwards URL-backed filters and the default live window to the hook', () => {
    mocks.searchParams = new URLSearchParams(
      'range=6h&state=OPEN&severity=P1&service=orders-api&q=latency'
    );
    setHook();
    renderPage();
    expect(mocks.useSignalIncidents).toHaveBeenCalledWith({
      limit: 100,
      state: 'OPEN',
      severity: 'P1',
      service: 'orders-api',
      q: 'latency',
      from: '6h',
      origin: 'live',
    });
  });

  it('offers a Load more action for a cursor envelope', () => {
    const loadMore = vi.fn();
    setHook({
      lastUpdated: new Date(),
      hasMore: true,
      loadMore,
      filtered: [{ id: 'INC-1' }],
      lanes: [],
    });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /load more incidents/i }));
    expect(loadMore).toHaveBeenCalled();
  });
});
