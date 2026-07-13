import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import EventStreamTable from '../EventStreamTable';

describe('EventStreamTable', () => {
  it('renders the empty-state message when events is undefined', () => {
    render(<EventStreamTable />);
    expect(
      screen.getByText('No events yet — run a scenario from Overview or the simulator CLI.')
    ).toBeInTheDocument();
  });

  it('renders the empty-state message when events is an empty array', () => {
    render(<EventStreamTable events={[]} />);
    expect(
      screen.getByText('No events yet — run a scenario from Overview or the simulator CLI.')
    ).toBeInTheDocument();
  });

  it('renders every severity P-code with its tone, mapping an unrecognized severity to P4', () => {
    render(
      <EventStreamTable
        events={[
          {
            event_id: 'e1',
            event_type: 'A',
            class: 'c',
            service: 's',
            source: 'api',
            severity: 'critical',
          },
          {
            event_id: 'e2',
            event_type: 'B',
            class: 'c',
            service: 's',
            source: 'api',
            severity: 'error',
          },
          {
            event_id: 'e3',
            event_type: 'C',
            class: 'c',
            service: 's',
            source: 'api',
            severity: 'warning',
          },
          {
            event_id: 'e4',
            event_type: 'D',
            class: 'c',
            service: 's',
            source: 'api',
            severity: 'info',
          },
          {
            event_id: 'e5',
            event_type: 'E',
            class: 'c',
            service: 's',
            source: 'api',
            severity: 'mystery',
          },
        ]}
      />
    );
    expect(screen.getByText('P1').className).toContain('text-destructive');
    expect(screen.getByText('P2').className).toContain('text-warning');
    expect(screen.getByText('P3').className).toContain('text-warning');
    const p4s = screen.getAllByText('P4');
    expect(p4s).toHaveLength(2); // info -> P4, mystery -> P4 fallback
    p4s.forEach((el) => expect(el.className).toContain('text-muted-foreground'));
  });

  it('renders every known decision tag plus the fallback for an unrecognized decision, appending the incident id when present', () => {
    render(
      <EventStreamTable
        events={[
          {
            event_id: 'e1',
            event_type: 'A',
            class: 'c',
            service: 's',
            source: 'api',
            decision: 'new_incident',
            incident_id: 'INC-1',
          },
          {
            event_id: 'e2',
            event_type: 'B',
            class: 'c',
            service: 's',
            source: 'api',
            decision: 'attached',
            incident_id: 'INC-1',
          },
          {
            event_id: 'e3',
            event_type: 'C',
            class: 'c',
            service: 's',
            source: 'api',
            decision: 'suppressed',
            incident_id: 'INC-1',
          },
          {
            event_id: 'e4',
            event_type: 'D',
            class: 'c',
            service: 's',
            source: 'api',
            decision: 'buffered',
          },
          {
            event_id: 'e5',
            event_type: 'E',
            class: 'c',
            service: 's',
            source: 'api',
            decision: 'observed',
          },
          { event_id: 'e6', event_type: 'F', class: 'c', service: 's', source: 'api' },
          {
            event_id: 'e7',
            event_type: 'G',
            class: 'c',
            service: 's',
            source: 'api',
            decision: 'totally_bogus',
          },
          {
            event_id: 'e8',
            event_type: 'H',
            class: 'c',
            service: 's',
            source: 'api',
            incident_id: 'INC-5',
          },
        ]}
      />
    );
    expect(screen.getByText('new incident → INC-1').className).toContain('text-destructive');
    expect(screen.getByText('attached → INC-1').className).toContain('text-warning');
    expect(screen.getByText('suppressed → INC-1').className).toContain('text-warning');
    expect(screen.getByText('buffered').className).toContain('bg-muted border-border');

    const observed = screen.getAllByText('observed');
    expect(observed).toHaveLength(2); // explicit decision + missing-decision default
    observed.forEach((el) => expect(el.className).toContain('bg-muted/60'));

    // an unrecognized decision keeps its own label but falls back to the "observed" tone
    expect(screen.getByText('totally bogus').className).toContain('bg-muted/60');
    // missing decision (defaults to observed) combined with a present incident id
    expect(screen.getByText('observed → INC-5')).toBeInTheDocument();
  });

  it('shows the score only when truthy, formatted to two decimals', () => {
    render(
      <EventStreamTable
        events={[
          {
            event_id: 'e1',
            event_type: 'A',
            class: 'c',
            service: 's',
            source: 'api',
            score: 0.873,
          },
          { event_id: 'e2', event_type: 'B', class: 'c', service: 's', source: 'api', score: 0 },
        ]}
      />
    );
    expect(screen.getByText('0.87')).toBeInTheDocument();
    expect(screen.queryByText('0.00')).not.toBeInTheDocument();
  });

  it('calls onRowClick with the incident id when a clickable row is clicked, and only marks clickable rows with the pointer cursor', () => {
    const onRowClick = vi.fn();
    render(
      <EventStreamTable
        events={[
          {
            event_id: 'e1',
            event_type: 'ClickableEvt',
            class: 'c',
            service: 's',
            source: 'api',
            incident_id: 'INC-9',
          },
          { event_id: 'e2', event_type: 'PlainEvt', class: 'c', service: 's', source: 'api' },
        ]}
        onRowClick={onRowClick}
      />
    );
    const clickableRow = screen.getByText('ClickableEvt').closest('tr');
    const plainRow = screen.getByText('PlainEvt').closest('tr');
    expect(clickableRow.className).toContain('cursor-pointer');
    expect(plainRow.className).not.toContain('cursor-pointer');

    fireEvent.click(clickableRow);
    expect(onRowClick).toHaveBeenCalledWith('INC-9');

    fireEvent.click(plainRow);
    expect(onRowClick).toHaveBeenCalledTimes(1); // unchanged — the plain row has no click handler
  });

  it('does not throw when a clickable row is clicked without an onRowClick handler', () => {
    render(
      <EventStreamTable
        events={[
          {
            event_id: 'e1',
            event_type: 'ClickableEvt',
            class: 'c',
            service: 's',
            source: 'api',
            incident_id: 'INC-9',
          },
        ]}
      />
    );
    const row = screen.getByText('ClickableEvt').closest('tr');
    expect(() => fireEvent.click(row)).not.toThrow();
  });

  it('formats the timestamp and renders the source chip, class, and service', () => {
    render(
      <EventStreamTable
        events={[
          {
            event_id: 'e1',
            event_type: 'A',
            class: 'net-error',
            service: 'orders-api',
            source: 'cloudwatch',
            severity: 'critical',
            timestamp: '2026-07-03T09:15:30Z',
          },
        ]}
      />
    );
    expect(screen.getByText('09:15:30Z')).toBeInTheDocument();
    expect(screen.getByText('CloudWatch')).toBeInTheDocument();
    expect(screen.getByText('net-error')).toBeInTheDocument();
    expect(screen.getByText('orders-api')).toBeInTheDocument();
  });
});
