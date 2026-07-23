// Unit tests for the shared Atlas receipt grammar. The honesty contract is
// what is under test: absent fields render nothing, uncited hops get no
// file:line, and arithmetic that does not sum is refused.
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import {
  CallPath,
  CodeVerdictBadge,
  ConfidenceArithmetic,
  SimilarIncidentsPanel,
  SymbolChip,
  UntestedChangedWarning,
  latestImpactFinding,
} from '@/components/signal/codeReceipts';

const CHANGED = [
  { symbol: 'reserveAudit', file: 'services/inventory/main.go', line: 210, owner: '@team-inv' },
];

describe('CodeVerdictBadge', () => {
  it('renders emerald CORROBORATED for change_intersects', () => {
    render(<CodeVerdictBadge verdict="change_intersects" />);
    expect(screen.getByText('CODE ✓ CORROBORATED')).toBeInTheDocument();
  });

  it('renders red CONTRADICTED for change_no_intersection, compact as CODE ✗', () => {
    const { rerender } = render(<CodeVerdictBadge verdict="change_no_intersection" />);
    expect(screen.getByText('CODE ✗ CONTRADICTED')).toBeInTheDocument();
    rerender(<CodeVerdictBadge verdict="change_no_intersection" compact />);
    expect(screen.getByText('CODE ✗')).toBeInTheDocument();
  });

  it('renders nothing for unknown or absent verdicts — no "unknown" badge', () => {
    const { container } = render(<CodeVerdictBadge verdict="something_else" />);
    expect(container).toBeEmptyDOMElement();
    const { container: empty } = render(<CodeVerdictBadge />);
    expect(empty).toBeEmptyDOMElement();
  });
});

describe('CallPath', () => {
  it('joins hops with arrows and attaches file:line ONLY to changed symbols', () => {
    render(
      <CallPath path={['reserveAudit', 'getOrder', 'handleOrders']} changedSymbols={CHANGED} />
    );
    expect(screen.getByText('reserveAudit (main.go:210)')).toBeInTheDocument();
    // Uncited hops carry no invented location.
    expect(screen.getByText('getOrder')).toBeInTheDocument();
    expect(screen.getByText('handleOrders')).toBeInTheDocument();
    expect(screen.queryByText(/getOrder \(/)).not.toBeInTheDocument();
    expect(screen.getAllByText('→')).toHaveLength(2);
  });

  it('renders nothing for an empty path', () => {
    const { container } = render(<CallPath path={[]} changedSymbols={CHANGED} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('UntestedChangedWarning', () => {
  it('states the symbols, commit, and snapshot receipt', () => {
    render(
      <UntestedChangedWarning
        symbols={['reserveAudit']}
        commit="abc123def456"
        snapshotId="ab12ef34cd56"
      />
    );
    expect(
      screen.getByText(
        'untested change: reserveAudit — changed in abc123def with no covering test (Atlas snapshot ab12ef34)'
      )
    ).toBeInTheDocument();
  });

  it('renders nothing when the record carries no untested symbols', () => {
    const { container } = render(<UntestedChangedWarning symbols={[]} commit="abc" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ConfidenceArithmetic', () => {
  const FACTORS = [
    { label: 'base', delta: 55 },
    { label: 'change anchor · contradicted by code', delta: -10 },
    { label: 'causal chain 3/4 steps', delta: 12 },
    { label: 'source diversity 2', delta: 4 },
    { label: 'event volume', delta: 5 },
  ];

  it('renders the factor line when the deltas sum to the recorded confidence', () => {
    render(<ConfidenceArithmetic factors={FACTORS} confidence={66} />);
    expect(screen.getByText('confidence breakdown')).toBeInTheDocument();
    expect(screen.getByText(/55 base/)).toBeInTheDocument();
    expect(screen.getByText(/10 change anchor · contradicted by code/)).toBeInTheDocument();
    expect(screen.getByText('= 66')).toBeInTheDocument();
  });

  it('refuses to render arithmetic that does not sum', () => {
    render(<ConfidenceArithmetic factors={FACTORS} confidence={90} />);
    expect(screen.queryByText('confidence breakdown')).not.toBeInTheDocument();
    expect(
      screen.getByText('confidence breakdown inconsistent with the recorded total — not shown')
    ).toBeInTheDocument();
  });

  it('renders nothing without factors or without a numeric confidence', () => {
    const { container } = render(<ConfidenceArithmetic factors={[]} confidence={66} />);
    expect(container).toBeEmptyDOMElement();
    const { container: second } = render(<ConfidenceArithmetic factors={FACTORS} />);
    expect(second).toBeEmptyDOMElement();
  });
});

describe('SymbolChip', () => {
  it('renders symbol · file:line · owner with the full path as title', () => {
    render(<SymbolChip symbol={CHANGED[0]} />);
    const chip = screen.getByText(/reserveAudit · main.go:210 · @team-inv/);
    expect(chip).toHaveAttribute('title', 'services/inventory/main.go:210');
  });
});

describe('latestImpactFinding', () => {
  const record = (finding, commit, overrides = {}) => ({
    query_type: 'code_incident_impact',
    status: 'ok',
    result: JSON.stringify({ results: [{ finding, commit }] }),
    ...overrides,
  });
  const incident = (evidence, sha = 'abc123def456') => ({
    change_anchor: { commit_sha: sha },
    evidence,
  });

  it('returns the newest ok record for the anchored commit', () => {
    const inc = incident([
      record('change_intersects', 'abc123def456'),
      record('change_no_intersection', 'abc123def456'),
    ]);
    expect(latestImpactFinding(inc)?.finding).toBe('change_no_intersection');
  });

  it('skips verdicts about a different commit than the current anchor', () => {
    // Mirrors internal/correlate/code_verdict.go:40-43 — a stale verdict from a
    // previous anchor must not be presented as current.
    const inc = incident([
      record('change_intersects', 'abc123def456'),
      record('change_no_intersection', 'olddeadbeef1'),
    ]);
    expect(latestImpactFinding(inc)?.finding).toBe('change_intersects');
  });

  it('skips non-ok records and returns null without an anchor', () => {
    const inc = incident([record('change_intersects', 'abc123def456', { status: 'unavailable' })]);
    expect(latestImpactFinding(inc)).toBeNull();
    expect(latestImpactFinding({ evidence: [record('change_intersects', 'x')] })).toBeNull();
  });
});

describe('SimilarIncidentsPanel', () => {
  it('links each ref, shows the score, and quotes the outcome verbatim', () => {
    render(
      <MemoryRouter>
        <SimilarIncidentsPanel
          similar={[
            {
              id: 'INC-0871',
              title: 'Checkout latency after pool change',
              score: 0.72,
              outcome: 'resolved in 12m30s by alice — rollback build #142',
            },
          ]}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole('link', { name: /INC-0871/ })).toHaveAttribute(
      'href',
      '/signal/incidents/INC-0871'
    );
    expect(screen.getByText('72% similar')).toBeInTheDocument();
    expect(
      screen.getByText('resolved in 12m30s by alice — rollback build #142')
    ).toBeInTheDocument();
    expect(screen.getByText(/advisory — never a merge input/)).toBeInTheDocument();
  });

  it('renders WS3 match reasons only when the backend sends them', () => {
    render(
      <MemoryRouter>
        <SimilarIncidentsPanel
          similar={[
            {
              id: 'INC-1',
              score: 0.8,
              outcome: 'still open',
              match_reasons: ['same symbol acquireConn'],
            },
          ]}
        />
      </MemoryRouter>
    );
    expect(screen.getByText('Matched on: same symbol acquireConn')).toBeInTheDocument();
  });

  it('renders nothing for an empty list', () => {
    const { container } = render(
      <MemoryRouter>
        <SimilarIncidentsPanel similar={[]} />
      </MemoryRouter>
    );
    expect(container).toBeEmptyDOMElement();
  });
});
