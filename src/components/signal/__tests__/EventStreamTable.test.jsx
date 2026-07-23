import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import EventStreamTable from '../EventStreamTable';

describe('EventStreamTable', () => {
  it('renders the empty-state message when events is undefined', () => {
    render(<EventStreamTable />);
    expect(
      screen.getByText('No live events match the current operational filters.')
    ).toBeInTheDocument();
  });

  it('renders the empty-state message when events is an empty array', () => {
    render(<EventStreamTable events={[]} />);
    expect(
      screen.getByText('No live events match the current operational filters.')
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

  it('surfaces reachable-weight coverage and calibrated advisory confidence when enabled', () => {
    render(
      <EventStreamTable
        events={[
          {
            event_id: 'e1',
            event_type: 'NovelAlert',
            class: 'other',
            service: 'unmapped-service',
            source: 'api',
            coverage: 0.05,
            low_coverage: true,
            confidence: 0.92,
            confidence_band: 'auto_merge',
          },
          {
            event_id: 'e2',
            event_type: 'KnownAlert',
            class: 'api_5xx',
            service: 'orders-api',
            source: 'api',
            coverage: 0.65,
            confidence: 0.61,
            confidence_band: 'suggest',
          },
        ]}
      />
    );

    expect(screen.getByText('5% low')).toHaveAttribute(
      'title',
      expect.stringContaining('Low correlation coverage')
    );
    expect(screen.getByText('65%')).toBeInTheDocument();
    expect(screen.getByText('92% auto merge')).toHaveAttribute(
      'title',
      expect.stringContaining('deterministic correlation remains authoritative')
    );
    expect(screen.getByText('61% suggest')).toBeInTheDocument();
  });

  it('shows unavailable markers when coverage and calibration flags are off', () => {
    render(
      <EventStreamTable
        events={[
          {
            event_id: 'e1',
            event_type: 'LegacyEvent',
            class: 'api_5xx',
            service: 'orders-api',
            source: 'api',
          },
        ]}
      />
    );
    expect(screen.getByLabelText('Coverage unavailable')).toBeInTheDocument();
    expect(screen.getByLabelText('Advisory confidence unavailable')).toBeInTheDocument();
  });

  it('calls onRowClick with the event id for every identified row', () => {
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
          },
          { event_type: 'PlainEvt', class: 'c', service: 's', source: 'api' },
        ]}
        onRowClick={onRowClick}
      />
    );
    const clickableRow = screen.getByText('ClickableEvt').closest('tr');
    const plainRow = screen.getByText('PlainEvt').closest('tr');
    expect(clickableRow.className).toContain('cursor-pointer');
    expect(plainRow.className).not.toContain('cursor-pointer');

    fireEvent.click(clickableRow);
    expect(onRowClick).toHaveBeenCalledWith('e1');

    fireEvent.click(plainRow);
    expect(onRowClick).toHaveBeenCalledTimes(1); // unchanged — the plain row has no click handler
  });

  it('supports keyboard inspection and does not throw without an onRowClick handler', () => {
    render(
      <EventStreamTable
        events={[
          {
            event_id: 'e1',
            event_type: 'ClickableEvt',
            class: 'c',
            service: 's',
            source: 'api',
          },
        ]}
      />
    );
    const row = screen.getByText('ClickableEvt').closest('tr');
    expect(() => fireEvent.click(row)).not.toThrow();
    expect(() => fireEvent.keyDown(row, { key: 'Enter' })).not.toThrow();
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
