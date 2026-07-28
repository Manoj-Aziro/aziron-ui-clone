import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import SecurityScanTimeline from '../SecurityScanTimeline';

// Smoke coverage for the phase-grouped scan timeline: phase rail + groups, live badge,
// auto-open running phase, collapsed finished phases, the Raw log view, and the empty state.

const at = (seconds) => new Date(Date.UTC(2026, 0, 1, 0, 0, seconds)).toISOString();

const EVENTS = [
  { id: 'e1', event_type: 'session.created', title: 'Session created', created_at: at(0) },
  { id: 'e2', title: 'Runner claimed the job', created_at: at(4) },
  { id: 'e3', event_type: 'security.scan.started', title: 'Scan started', created_at: at(10) },
  {
    id: 'e4',
    title: 'Running gitleaks secret sweep',
    message: 'sweeping tracked files',
    created_at: at(20),
  },
];

const RUNNING_SCAN = { id: 'scan-1', status: 'running', started_at: at(0) };
const DONE_SCAN = {
  id: 'scan-1',
  status: 'completed',
  started_at: at(0),
  finished_at: at(90),
};

describe('SecurityScanTimeline', () => {
  it('renders the phase rail with a live badge and auto-opens the running phase', () => {
    render(<SecurityScanTimeline events={EVENTS} scan={RUNNING_SCAN} active />);

    expect(screen.getByText('Scan activity')).toBeInTheDocument();
    expect(screen.getByText('live')).toBeInTheDocument();
    // Phase labels appear in the rail and the group list.
    expect(screen.getAllByText('Prepare').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Scan').length).toBeGreaterThan(0);
    expect(screen.getAllByText('AI triage').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Report').length).toBeGreaterThan(0);
    // The running scan phase streams its conversation (the gitleaks step is visible).
    expect(screen.getByText(/gitleaks/i)).toBeInTheDocument();
    // Later phases wait their turn.
    expect(screen.getAllByText('Waiting').length).toBeGreaterThan(0);
  });

  it('starts collapsed for a finished scan and expands via the accordion toggle', () => {
    render(<SecurityScanTimeline events={EVENTS} scan={DONE_SCAN} active={false} />);

    expect(screen.queryByText('live')).not.toBeInTheDocument();
    // Collapsed: only the header row with the event count summary.
    expect(screen.getByText('4 events')).toBeInTheDocument();
    expect(screen.queryByText('Prepare')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /toggle scan activity/i }));

    // Expanded: finished phases (prepare + scan) show their per-phase counts, collapsed rows.
    expect(screen.getAllByText(/2 events/)).toHaveLength(2);
    expect(screen.queryByText(/gitleaks/i)).not.toBeInTheDocument();

    // Opening the Scan phase reveals its steps.
    fireEvent.click(screen.getByRole('button', { name: /^ScanDone/ }));
    expect(screen.getByText(/gitleaks/i)).toBeInTheDocument();
  });

  it('renders the Raw log view with raw titles and messages', () => {
    render(<SecurityScanTimeline events={EVENTS} scan={RUNNING_SCAN} active />);

    fireEvent.click(screen.getByRole('button', { name: 'Raw' }));
    expect(screen.getByText('Session created')).toBeInTheDocument();
    expect(screen.getByText(/sweeping tracked files/)).toBeInTheDocument();
    expect(screen.getByText(/streaming/i)).toBeInTheDocument();
  });

  it('shows the empty state for a scan with no recorded activity', () => {
    render(<SecurityScanTimeline events={[]} scan={DONE_SCAN} active={false} />);
    fireEvent.click(screen.getByRole('button', { name: /toggle scan activity/i }));
    expect(screen.getByText('No scan activity recorded')).toBeInTheDocument();
  });

  it('shows the event count and stream state in the footer when expanded', () => {
    render(
      <SecurityScanTimeline
        events={EVENTS}
        scan={DONE_SCAN}
        active={false}
        liveState="Persisted session activity"
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /toggle scan activity/i }));
    // The elapsed clock lives in the page-level hero/posture band, not the timeline footer.
    expect(screen.queryByText(/elapsed/)).not.toBeInTheDocument();
    expect(screen.getByText('4 events')).toBeInTheDocument();
    expect(screen.getByText('Persisted session activity')).toBeInTheDocument();
  });
});
