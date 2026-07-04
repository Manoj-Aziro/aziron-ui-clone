import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  useSignalEvents: vi.fn(),
  eventStreamTableProps: null,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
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
    return <div data-testid="event-stream-table">{props.events.length} rows</div>;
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
    lastUpdated: null,
    reload: vi.fn(),
    ...overrides,
  });
}

function renderPage() {
  return render(<SignalEvents />);
}

describe('SignalEvents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.eventStreamTableProps = null;
  });

  it('requests events with the page default limit', () => {
    setHook();
    renderPage();
    expect(mocks.useSignalEvents).toHaveBeenCalledWith({ limit: 200 });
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
    expect(screen.getByText('0 / 0 events')).toBeInTheDocument();
  });

  it('passes all events to the table and shows the total count when unfiltered', () => {
    setHook({ events: EVENTS });
    renderPage();
    expect(mocks.eventStreamTableProps.events).toEqual(EVENTS);
    expect(screen.getByText('2 / 2 events')).toBeInTheDocument();
  });

  it('narrows the stream client-side by source/service/event type without refetching', () => {
    const reload = vi.fn();
    setHook({ events: EVENTS, reload });
    renderPage();
    fireEvent.change(screen.getByPlaceholderText(/filter by source, service, event type/i), {
      target: { value: 'checkout' },
    });
    expect(mocks.eventStreamTableProps.events).toEqual([EVENTS[1]]);
    expect(screen.getByText('1 / 2 events')).toBeInTheDocument();
    // Filtering is client-side only — it must never trigger a hook reload/refetch.
    expect(reload).not.toHaveBeenCalled();
  });

  it('matches the filter case-insensitively against the decision field too', () => {
    setHook({ events: EVENTS });
    renderPage();
    fireEvent.change(screen.getByPlaceholderText(/filter by source, service, event type/i), {
      target: { value: 'NEW_INCIDENT' },
    });
    expect(mocks.eventStreamTableProps.events).toEqual([EVENTS[0]]);
  });

  it('navigates to the incident when a table row reports a click', () => {
    setHook({ events: EVENTS });
    renderPage();
    mocks.eventStreamTableProps.onRowClick('INC-7');
    expect(mocks.navigate).toHaveBeenCalledWith('/signal/incidents/INC-7');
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
  });
});
