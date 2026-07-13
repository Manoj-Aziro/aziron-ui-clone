import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import RcaPanel from '../RcaPanel';

describe('RcaPanel', () => {
  it('renders placeholder copy when the incident has no RCA data yet', () => {
    const { container } = render(<RcaPanel incident={{}} />);
    expect(screen.getByText('analyzing…')).toBeInTheDocument();
    expect(screen.getByText(/engine: — · LLM provider pluggable/)).toBeInTheDocument();
    expect(screen.queryByText(/PENDING INVESTIGATION/)).not.toBeInTheDocument();
    expect(screen.getByText(/No change anchor in lookback window/)).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('No evidence yet.')).toBeInTheDocument();
    expect(screen.getByText('No remediation steps yet.')).toBeInTheDocument();
    expect(screen.queryByText(/Blast radius/)).not.toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(container.querySelector('.stroke-emerald-600')).toBeInTheDocument();
    expect(container.querySelector('.stroke-amber-500')).not.toBeInTheDocument();
  });

  it('renders a complete, non-pending RCA with a change anchor and full evidence/remediation', () => {
    const incident = {
      chain_name: 'db-outage-chain',
      change_anchor: {
        ref: 'deploy-123',
        kind: 'deploy',
        service: 'orders-api',
        at: '2026-07-04T09:00:00Z',
      },
      rca: {
        model: 'gpt-5-rca',
        pending: false,
        confidence: 87,
        root_cause: 'Deploy deploy-123 introduced a connection leak',
        evidence: ['CPU spiked to 92%', '5xx rate crossed 10%'],
        remediation: ['Roll back deploy-123', 'Scale orders-api +2'],
        impacted_services: ['orders-api', 'orders-db'],
        estimated_resolution: '~10 minutes',
      },
    };
    const { container } = render(<RcaPanel incident={incident} />);
    expect(screen.getByText('engine: gpt-5-rca · LLM provider pluggable')).toBeInTheDocument();
    expect(screen.getByText('Deploy deploy-123 introduced a connection leak')).toBeInTheDocument();
    expect(screen.getByText('deploy-123')).toBeInTheDocument();
    expect(screen.getByText('db-outage-chain')).toBeInTheDocument();
    expect(screen.getByText('CPU spiked to 92%')).toBeInTheDocument();
    expect(screen.getByText('5xx rate crossed 10%')).toBeInTheDocument();
    expect(screen.getByText('Roll back deploy-123')).toBeInTheDocument();
    expect(screen.getByText('Scale orders-api +2')).toBeInTheDocument();
    expect(screen.getByText('~10 minutes')).toBeInTheDocument();
    expect(screen.getByText(/Blast radius/)).toBeInTheDocument();
    expect(screen.getByText('orders-api')).toBeInTheDocument();
    expect(screen.getByText('orders-db')).toBeInTheDocument();
    expect(screen.getByText('87%')).toBeInTheDocument();
    expect(container.querySelector('.stroke-emerald-600')).toBeInTheDocument();
  });

  it('shows the pending badge and amber ring while investigation is in progress, with no anchor', () => {
    const incident = { rca: { pending: true, confidence: 35, model: 'heuristic-v1' } };
    const { container } = render(<RcaPanel incident={incident} />);
    expect(screen.getByText(/PENDING INVESTIGATION/)).toBeInTheDocument();
    expect(screen.getByText(/No change anchor in lookback window/)).toBeInTheDocument();
    expect(screen.getByText('35%')).toBeInTheDocument();
    expect(container.querySelector('.stroke-amber-500')).toBeInTheDocument();
    expect(container.querySelector('.stroke-emerald-600')).not.toBeInTheDocument();
  });
});
