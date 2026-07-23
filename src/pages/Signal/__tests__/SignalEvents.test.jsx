import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  setSearchParams: vi.fn(),
  searchParams: new URLSearchParams(),
  useSignalEvents: vi.fn(),
  eventStreamTableProps: null,
  eventDetailDrawerProps: null,
}));

vi.mock('react-router-dom', () => ({
  useSearchParams: () => [mocks.searchParams, mocks.setSearchParams],
}));

vi.mock('@/pages/Signal/hooks/useSignalEvents', () => ({
  useSignalEvents: (...args) => mocks.useSignalEvents(...args),
}));

// EventStreamTable owns its own row rendering/empty-state and has its own test
// file — stub it here so this page's tests stay decoupled from it, and just
// capture what SignalEvents hands down.
vi.mock('@/components/signal/EventStreamTable', () => ({
  default: (props) => {
    mocks.eventStreamTableProps = props;
    return (
      <button data-testid="event-stream-table" onClick={() => props.onRowClick('ev-7')}>
        {props.events.length} rows
      </button>
    );
  },
}));

vi.mock('@/components/signal/EventDetailDrawer', () => ({
  default: (props) => {
    mocks.eventDetailDrawerProps = props;
    return <div data-testid="event-detail-drawer">{props.eventId || 'closed'}</div>;
  },
}));

import SignalEvents from '../SignalEvents';

const EVENTS = [
  {
    event_id: 'ev-1',
    source: 'cloudwatch',
    service: 'orders-api',
    event_type: 'HighCPU',
    class: 'resource-saturation',
    decision: 'new_incident',
    timestamp: '2026-07-03T09:00:00Z',
    severity: 'critical',
    incident_id: 'INC-1',
  },
  {
    event_id: 'ev-2',
    source: 'fluentbit',
    service: 'checkout',
    event_type: 'ErrorSpike',
    class: 'error-rate',
    decision: 'observed',
    timestamp: '2026-07-03T09:01:00Z',
    severity: 'warning',
  },
];

function setHook(overrides = {}) {
  mocks.useSignalEvents.mockReturnValue({
    events: [],
    loading: false,
    error: null,
    streamError: null,
    streamStatus: 'live',
    lastUpdated: null,
    loadingMore: false,
    hasMore: false,
    reload: vi.fn(),
    loadMore: vi.fn(),
    ...overrides,
  });
}

function renderPage() {
  return render(<SignalEvents />);
}

describe('SignalEvents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.searchParams = new URLSearchParams();
    mocks.eventStreamTableProps = null;
    mocks.eventDetailDrawerProps = null;
  });

  it('requests events with the page default limit', () => {
    setHook();
    renderPage();
    expect(mocks.useSignalEvents).toHaveBeenCalledWith({
      limit: 100,
      q: '',
      source: '',
      service: '',
      environment: '',
      severity: '',
      from: '24h',
      origin: 'live',
      sort: 'desc',
    });
  });

  it('shows the events skeleton on first load with nothing loaded yet', () => {
    setHook({ loading: true, events: [] });
    renderPage();
    expect(screen.getByLabelText('Loading events')).toBeInTheDocument();
    expect(screen.queryByTestId('event-stream-table')).not.toBeInTheDocument();
  });

  it('shows an error state with retry when the first load fails', () => {
    const reload = vi.fn();
    setHook({ error: new Error('stream unavailable'), events: [], reload });
    renderPage();
    expect(screen.getByText('stream unavailable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('falls back to a generic error message when the rejection has none', () => {
    setHook({ error: {}, events: [] });
    renderPage();
    expect(screen.getByText('Failed to load Signal events')).toBeInTheDocument();
  });

  it('renders the (stubbed) table with zero rows when the stream is empty but loaded', () => {
    setHook({ events: [], loading: false, error: null });
    renderPage();
    expect(screen.queryByLabelText('Loading events')).not.toBeInTheDocument();
    expect(screen.getByTestId('event-stream-table')).toBeInTheDocument();
    expect(mocks.eventStreamTableProps.events).toEqual([]);
    expect(screen.getByText('0 loaded events · live origin')).toBeInTheDocument();
  });

  it('passes all events to the table and shows the total count when unfiltered', () => {
    setHook({ events: EVENTS });
    renderPage();
    expect(mocks.eventStreamTableProps.events).toEqual(EVENTS);
    expect(screen.getByText('2 loaded events · live origin')).toBeInTheDocument();
  });

  it('writes search filters to the URL instead of filtering the loaded page locally', () => {
    const reload = vi.fn();
    setHook({ events: EVENTS, reload });
    renderPage();
    fireEvent.change(screen.getByRole('textbox', { name: /search events/i }), {
      target: { value: 'checkout' },
    });
    const next = mocks.setSearchParams.mock.calls[0][0];
    expect(next.get('q')).toBe('checkout');
    expect(mocks.eventStreamTableProps.events).toEqual(EVENTS);
    expect(reload).not.toHaveBeenCalled();
  });

  it('reads URL filters and forwards them to the hook', () => {
    mocks.searchParams = new URLSearchParams(
      'range=6h&q=timeout&source=prometheus&service=checkout&environment=stg01&severity=P1'
    );
    setHook({ events: EVENTS });
    renderPage();
    expect(mocks.useSignalEvents).toHaveBeenCalledWith({
      limit: 100,
      q: 'timeout',
      source: 'prometheus',
      service: 'checkout',
      environment: 'stg01',
      severity: 'P1',
      from: '6h',
      origin: 'live',
      sort: 'desc',
    });
  });

  it('translates the shareable 7d range into a backend-supported duration', () => {
    mocks.searchParams = new URLSearchParams('range=7d');
    setHook();
    renderPage();
    expect(mocks.useSignalEvents).toHaveBeenCalledWith(expect.objectContaining({ from: '168h' }));
  });

  it('offers cursor pagination when another page is available', () => {
    const loadMore = vi.fn();
    setHook({ events: EVENTS, hasMore: true, loadMore });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /load more events/i }));
    expect(loadMore).toHaveBeenCalled();
  });

  it('opens the event detail drawer when a table row reports a click', () => {
    setHook({ events: EVENTS });
    renderPage();
    expect(mocks.eventDetailDrawerProps.eventId).toBeNull();
    fireEvent.click(screen.getByTestId('event-stream-table'));
    expect(screen.getByTestId('event-detail-drawer')).toHaveTextContent('ev-7');
  });

  it('sends URL-backed sort direction to the server', () => {
    mocks.searchParams = new URLSearchParams('sort=asc');
    setHook({ events: EVENTS });
    renderPage();

    expect(mocks.useSignalEvents).toHaveBeenCalledWith(expect.objectContaining({ sort: 'asc' }));
    expect(screen.getByRole('button', { name: /sort events/i })).toHaveTextContent(
      'Oldest observed first'
    );
  });

  it('calls reload when the Refresh button is clicked', () => {
    const reload = vi.fn();
    setHook({ events: EVENTS, reload });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('keeps showing the table (not the skeleton) during a quiet poll once events have loaded', () => {
    setHook({ events: EVENTS, loading: true });
    renderPage();
    expect(screen.queryByLabelText('Loading events')).not.toBeInTheDocument();
    expect(screen.getByTestId('event-stream-table')).toBeInTheDocument();
  });

  it('keeps showing events despite a poll error once data had already loaded', () => {
    setHook({ events: EVENTS, error: new Error('poll failed') });
    renderPage();
    expect(screen.getByTestId('event-stream-table')).toBeInTheDocument();
    expect(screen.queryByText('poll failed')).not.toBeInTheDocument();
    expect(screen.getByText(/Event refresh is degraded/)).toBeInTheDocument();
  });

  it('shows the non-spamming polling fallback while SSE reconnects', () => {
    setHook({
      events: EVENTS,
      streamStatus: 'polling',
      streamError: new Error('stream disconnected'),
    });
    renderPage();
    expect(screen.getByText('polling fallback')).toBeInTheDocument();
    expect(screen.getByText(/Live stream is reconnecting/)).toBeInTheDocument();
  });
});
