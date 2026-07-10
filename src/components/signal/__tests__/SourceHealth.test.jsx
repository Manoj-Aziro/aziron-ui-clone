import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi, afterEach } from 'vitest';

import SourceHealth from '../SourceHealth';

describe('SourceHealth', () => {
  afterEach(() => vi.useRealTimers());

  it('shows the empty state when sources is missing', () => {
    render(<SourceHealth />);
    expect(
      screen.getByText('No events received yet. Run a scenario or the simulator CLI.')
    ).toBeInTheDocument();
  });

  it('shows the empty state when sources is an empty object', () => {
    render(<SourceHealth sources={{}} />);
    expect(screen.getByText(/No events received yet/)).toBeInTheDocument();
  });

  it('renders one row per source with its display name, event count, and receiving status', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-03T00:01:00Z'));
    render(
      <SourceHealth
        sources={{
          cloudwatch: { count: 42, last_seen: '2026-07-03T00:00:30Z' },
          jira: { count: 3, last_seen: '2026-07-03T00:00:00Z' },
        }}
      />
    );
    expect(screen.getByText('CloudWatch')).toBeInTheDocument();
    expect(screen.getByText(/42 events · last 30s ago/)).toBeInTheDocument();
    expect(screen.getByText('Jira')).toBeInTheDocument();
    expect(screen.getByText(/3 events · last 1m ago/)).toBeInTheDocument();
    expect(screen.getAllByText('receiving')).toHaveLength(2);
  });

  it('falls back to the raw key as the display name for an unregistered source', () => {
    render(<SourceHealth sources={{ 'custom-tool': { count: 1, last_seen: null } }} />);
    expect(screen.getByText('custom-tool')).toBeInTheDocument();
  });
});
