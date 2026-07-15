import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import CorrelationTimeline from '../CorrelationTimeline';

describe('CorrelationTimeline', () => {
  it('renders the empty state when events is omitted (default prop)', () => {
    render(<CorrelationTimeline />);
    expect(screen.getByText('No events.')).toBeInTheDocument();
  });

  it('renders the empty state when events is an empty array', () => {
    render(<CorrelationTimeline events={[]} />);
    expect(screen.getByText('No events.')).toBeInTheDocument();
  });

  it('renders event type, service, source chip, and the formatted timestamp', () => {
    const { container } = render(
      <CorrelationTimeline
        events={[
          {
            id: 'ev-1',
            event_type: 'HighCPU',
            service: 'orders-api',
            source: 'cloudwatch',
            timestamp: '2026-07-03T09:15:30Z',
          },
        ]}
      />
    );
    expect(screen.getByText('HighCPU')).toBeInTheDocument();
    expect(screen.getByText('· orders-api')).toBeInTheDocument();
    expect(screen.getByText('CloudWatch')).toBeInTheDocument();
    expect(screen.getByText('09:15:30Z')).toBeInTheDocument();
    expect(screen.getByText('ev-1')).toBeInTheDocument();
    expect(container.querySelector('#signal-event-ev-1')).toHaveAttribute('tabindex', '-1');
  });

  it('shows the reason line only when present', () => {
    const { rerender } = render(
      <CorrelationTimeline
        events={[
          {
            id: 'ev-1',
            event_type: 'A',
            service: 's',
            source: 'api',
            reason: 'matched signature hash',
          },
        ]}
      />
    );
    expect(screen.getByText('matched signature hash')).toBeInTheDocument();

    rerender(
      // omits `id` to also exercise the `event.id || \`${timestamp}-${i}\`` key fallback
      <CorrelationTimeline
        events={[
          { event_type: 'A', service: 's', source: 'api', timestamp: '2026-07-03T00:00:00Z' },
        ]}
      />
    );
    expect(screen.queryByText('matched signature hash')).not.toBeInTheDocument();
  });

  it('shows the score badge only when score is truthy, formatted to two decimals', () => {
    const { rerender } = render(
      <CorrelationTimeline
        events={[{ id: 'ev-1', event_type: 'A', service: 's', source: 'api', score: 0.873 }]}
      />
    );
    expect(screen.getByText('score 0.87')).toBeInTheDocument();

    rerender(
      <CorrelationTimeline
        events={[{ id: 'ev-2', event_type: 'A', service: 's', source: 'api', score: 0 }]}
      />
    );
    expect(screen.queryByText(/score/)).not.toBeInTheDocument();
  });

  it('renders every known correlation decision tone plus the fallback for an unrecognized decision, defaulting a missing decision to observed', () => {
    render(
      <CorrelationTimeline
        events={[
          {
            id: '1',
            event_type: 'NewIncidentEvt',
            service: 's',
            source: 'api',
            decision: 'new_incident',
          },
          { id: '2', event_type: 'AttachedEvt', service: 's', source: 'api', decision: 'attached' },
          {
            id: '3',
            event_type: 'SuppressedEvt',
            service: 's',
            source: 'api',
            decision: 'suppressed',
          },
          { id: '4', event_type: 'BufferedEvt', service: 's', source: 'api', decision: 'buffered' },
          { id: '5', event_type: 'ObservedEvt', service: 's', source: 'api', decision: 'observed' },
          { id: '6', event_type: 'DefaultedEvt', service: 's', source: 'api' },
          {
            id: '7',
            event_type: 'MysteryEvt',
            service: 's',
            source: 'api',
            decision: 'totally_bogus',
          },
        ]}
      />
    );

    expect(screen.getByText('new incident').className).toContain('bg-red-100');
    expect(screen.getByText('attached').className).toContain('bg-amber-100');
    expect(screen.getByText('suppressed').className).toContain('bg-amber-100');
    expect(screen.getByText('buffered').className).toContain('bg-slate-100');

    const observed = screen.getAllByText('observed');
    expect(observed).toHaveLength(2); // explicit decision + missing-decision default
    observed.forEach((el) => expect(el.className).toContain('bg-slate-50'));

    // an unrecognized decision keeps its own label but falls back to the "observed" tone
    expect(screen.getByText('totally bogus').className).toContain('bg-slate-50');
  });

  it('renders dimension tags for every known dimension plus an unknown-key fallback, filtering out non-positive weights', () => {
    render(
      <CorrelationTimeline
        events={[
          {
            id: '1',
            event_type: 'A',
            service: 's',
            source: 'api',
            dimensions: {
              signature: 1,
              topology: 1,
              causal: 1,
              change: 1,
              temporal: 1,
              bogus: 2,
              zeroed: 0,
              negative: -1,
            },
          },
        ]}
      />
    );
    expect(screen.getByText('signature').className).toContain('bg-violet-50');
    expect(screen.getByText('topology').className).toContain('bg-cyan-50');
    expect(screen.getByText('causal').className).toContain('bg-amber-50');
    expect(screen.getByText('change').className).toContain('bg-red-50');
    expect(screen.getByText('temporal').className).toContain('bg-slate-50');
    // an unrecognized dimension key falls back to the temporal tone
    expect(screen.getByText('bogus').className).toContain('bg-slate-50');
    expect(screen.queryByText('zeroed')).not.toBeInTheDocument();
    expect(screen.queryByText('negative')).not.toBeInTheDocument();
  });

  it('renders no dimension tags when dimensions is absent or has no positive weights', () => {
    const { rerender, container } = render(
      <CorrelationTimeline events={[{ id: '1', event_type: 'A', service: 's', source: 'api' }]} />
    );
    expect(container.querySelectorAll('.tracking-wide')).toHaveLength(0);

    rerender(
      <CorrelationTimeline
        events={[
          { id: '2', event_type: 'A', service: 's', source: 'api', dimensions: { signature: 0 } },
        ]}
      />
    );
    expect(container.querySelectorAll('.tracking-wide')).toHaveLength(0);
  });
});
