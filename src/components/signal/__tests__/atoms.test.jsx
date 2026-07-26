import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SeverityBadge, StateBadge, SourceChip, sourceMeta, SIGNAL_SOURCES } from '../atoms';

describe('SeverityBadge', () => {
  it('renders a P-code as-is (case-insensitive)', () => {
    render(<SeverityBadge severity="p2" />);
    expect(screen.getByText('P2')).toBeInTheDocument();
  });

  it('maps a raw severity word to its P-code', () => {
    render(<SeverityBadge severity="critical" />);
    expect(screen.getByText('P1')).toBeInTheDocument();
  });

  it('falls back to P4 for an unknown severity', () => {
    render(<SeverityBadge severity="mystery" />);
    expect(screen.getByText('P4')).toBeInTheDocument();
  });

  it('falls back to P4 when severity is missing', () => {
    render(<SeverityBadge />);
    expect(screen.getByText('P4')).toBeInTheDocument();
  });
});

describe('StateBadge', () => {
  it('renders an uppercased known state', () => {
    render(<StateBadge state="open" />);
    expect(screen.getByText('OPEN')).toBeInTheDocument();
  });

  it('renders a reopen count suffix when reopenCount > 0', () => {
    render(<StateBadge state="OPEN" reopenCount={2} />);
    expect(screen.getByText('OPEN · ×3', { exact: false })).toBeInTheDocument();
  });

  it('omits the reopen suffix when reopenCount is 0 (default)', () => {
    render(<StateBadge state="RESOLVED" />);
    expect(screen.getByText('RESOLVED')).toBeInTheDocument();
  });

  it('renders an em-dash placeholder for a missing state', () => {
    render(<StateBadge />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('falls back to the OPEN tone for an unrecognized state string', () => {
    render(<StateBadge state="WEIRD" />);
    expect(screen.getByText('WEIRD')).toBeInTheDocument();
  });
});

describe('SourceChip', () => {
  it('renders the known display name for a registered source', () => {
    render(<SourceChip source="cloudwatch" />);
    expect(screen.getByText('CloudWatch')).toBeInTheDocument();
  });

  it('falls back to the raw key as the name for an unregistered source', () => {
    render(<SourceChip source="mystery-tool" />);
    expect(screen.getByText('mystery-tool')).toBeInTheDocument();
  });

  it("falls back to 'unknown' when source is missing", () => {
    render(<SourceChip />);
    expect(screen.getByText('unknown')).toBeInTheDocument();
  });
});

describe('sourceMeta', () => {
  it('returns the registered metadata for a known key', () => {
    expect(sourceMeta('jira')).toEqual(SIGNAL_SOURCES.jira);
  });

  it('returns a synthesized fallback for an unknown key', () => {
    expect(sourceMeta('nope')).toEqual({ name: 'nope', color: '#94A3B8' });
  });

  it("falls back to name 'unknown' for a nullish key", () => {
    expect(sourceMeta(undefined)).toEqual({ name: 'unknown', color: '#94A3B8' });
  });
});
