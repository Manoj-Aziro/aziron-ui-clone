import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import RcaPanel from '../RcaPanel';

describe('RcaPanel', () => {
  it('renders placeholder copy when the incident has no RCA data yet', () => {
    const { container } = render(<RcaPanel incident={{}} />);
    expect(screen.getByText('No RCA hypothesis has been recorded yet.')).toBeInTheDocument();
    expect(
      screen.getByText(/RCA engine: not recorded · not causally verified yet/)
    ).toBeInTheDocument();
    expect(screen.getByText('RCA hypothesis · unverified')).toBeInTheDocument();
    expect(screen.getByText(/No change anchor in lookback window/)).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('No evidence yet.')).toBeInTheDocument();
    expect(screen.getByText('No remediation steps yet.')).toBeInTheDocument();
    expect(screen.queryByText(/Blast radius/)).not.toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(container.querySelector('.stroke-emerald-600')).not.toBeInTheDocument();
    expect(container.querySelector('.stroke-amber-500')).toBeInTheDocument();
  });

  it('keeps a complete legacy RCA unverified even when its old pending flag is false', () => {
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
    expect(
      screen.getByText(/RCA engine: gpt-5-rca · not causally verified yet/)
    ).toBeInTheDocument();
    expect(screen.getByText('Correlation hypothesis · unverified')).toBeInTheDocument();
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
    expect(screen.getByText('Suggested next steps')).toBeInTheDocument();
    expect(container.querySelector('.stroke-emerald-600')).not.toBeInTheDocument();
    expect(container.querySelector('.stroke-amber-500')).toBeInTheDocument();
  });

  it('shows the pending badge and amber ring while investigation is in progress, with no anchor', () => {
    const incident = { rca: { pending: true, confidence: 35, model: 'heuristic-v1' } };
    const { container } = render(<RcaPanel incident={incident} />);
    expect(screen.getByText(/not causally verified yet/)).toBeInTheDocument();
    expect(screen.getByText(/No change anchor in lookback window/)).toBeInTheDocument();
    expect(screen.getByText('35%')).toBeInTheDocument();
    expect(container.querySelector('.stroke-amber-500')).toBeInTheDocument();
    expect(container.querySelector('.stroke-emerald-600')).not.toBeInTheDocument();
  });

  it('uses green only for a shared evidence-supported claim verdict', () => {
    const { container } = render(
      <RcaPanel
        claimVerdict="supported"
        incident={{
          rca: {
            confidence: 91,
            model: 'aziron-llm/gpt-5.4',
            root_cause: 'Pool saturation is supported by the bounded incident comparison.',
          },
        }}
      />
    );

    expect(screen.getByText('Supported root-cause claim')).toBeInTheDocument();
    expect(screen.getByText(/RCA engine: aziron-llm\/gpt-5.4/)).toBeInTheDocument();
    expect(screen.queryByText(/not causally verified yet/)).not.toBeInTheDocument();
    expect(container.querySelector('.stroke-emerald-600')).toBeInTheDocument();
    expect(container.querySelector('.stroke-amber-500')).not.toBeInTheDocument();
  });

  it('renders structured evidence execution details and refreshes on demand', () => {
    const onRefresh = vi.fn();
    render(
      <RcaPanel
        canRefresh
        onRefresh={onRefresh}
        incident={{
          evidence_status: 'degraded',
          rca: {
            evidence: [
              'normalized event evt-root — HTTP5xxSpike from prometheus on aziron-server at 2026-07-04T08:59:00Z',
            ],
          },
          evidence: [
            {
              id: 'evd-1',
              collection_id: 'collection-7',
              provider: 'prometheus',
              query_type: 'range_query',
              query: 'rate(http_requests_total[5m])',
              window_start: '2026-07-04T08:00:00Z',
              window_end: '2026-07-04T09:00:00Z',
              observed_at: '2026-07-04T09:00:05Z',
              status: 'ok',
              binding_status: 'bound',
              summary: '5xx rate breached the service baseline',
              result: '0.143',
              external_url: 'https://grafana.example/explore',
              duration_ms: 42,
            },
          ],
        }}
      />
    );
    expect(screen.getByText('prometheus')).toBeInTheDocument();
    expect(screen.getByText('evd-1')).toBeInTheDocument();
    expect(document.getElementById('signal-evidence-evd-1')).toBeInTheDocument();
    expect(screen.getByText('collection collection-7')).toBeInTheDocument();
    expect(screen.getByText('binding bound')).toBeInTheDocument();
    // citations render grouped: the descriptive tail, not the raw event id
    expect(screen.getByRole('region', { name: 'Correlated evidence' })).toHaveTextContent(
      'HTTP5xxSpike from prometheus on aziron-server'
    );
    expect(screen.getByRole('region', { name: 'Provider evidence' })).toHaveTextContent(
      '5xx rate breached the service baseline'
    );
    expect(screen.getByText('range_query')).toBeInTheDocument();
    expect(screen.getByText('rate(http_requests_total[5m])')).toBeInTheDocument();
    expect(screen.getByText('5xx rate breached the service baseline')).toBeInTheDocument();
    expect(screen.getByText('0.143')).toBeInTheDocument();
    expect(screen.getByText('42 ms')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open evidence/i })).toHaveAttribute(
      'href',
      'https://grafana.example/explore'
    );
    fireEvent.click(screen.getByRole('button', { name: /refresh evidence/i }));
    expect(onRefresh).toHaveBeenCalled();
  });

  it('derives empty provider results and overall support without mutating backend records', () => {
    const evidence = [
      {
        id: 'metric-empty',
        provider: 'prometheus',
        status: 'complete',
        summary: 'Prometheus query completed.',
        result: { metadata: { results_count: 0 }, series: [] },
      },
      {
        id: 'log-empty',
        provider: 'loki',
        status: 'ok',
        summary: 'Loki query completed.',
        result: JSON.stringify({ metadata: { results_count: 0 }, logs: [] }),
      },
      {
        id: 'trace-empty',
        provider: 'tempo',
        status: 'success',
        summary: 'Tempo query completed.',
        result: { metadata: { results_count: 0 }, traces: [] },
      },
    ];
    const original = JSON.parse(JSON.stringify(evidence));

    render(
      <RcaPanel
        incident={{
          evidence_status: 'complete',
          evidence,
          rca: { confidence: 91, root_cause: 'Possible deployment regression.' },
        }}
      />
    );

    expect(screen.getByText('no supporting evidence')).toBeInTheDocument();
    expect(screen.getAllByText('empty')).toHaveLength(3);
    expect(
      screen.getAllByText('Query executed successfully; zero observations returned.')
    ).toHaveLength(3);
    expect(screen.queryByText(/^complete$/i)).not.toBeInTheDocument();
    expect(evidence).toEqual(original);
  });

  it('preserves provider error and unavailable semantics while degrading the overall status', () => {
    render(
      <RcaPanel
        incident={{
          evidence_status: 'complete',
          evidence: [
            {
              id: 'metric-error',
              provider: 'prometheus',
              status: 'error',
              error: 'query rejected',
              result: { metadata: { results_count: 0 } },
            },
            {
              id: 'trace-unavailable',
              provider: 'tempo',
              status: 'unavailable',
              summary: 'provider unavailable',
              result: { metadata: { results_count: 0 } },
            },
          ],
        }}
      />
    );

    expect(screen.getByText('degraded')).toBeInTheDocument();
    // failed records collapse into one actionable callout; raw per-record
    // status stays available behind the disclosure
    expect(screen.getByText(/Provider evidence unavailable/)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Show 1 raw record/));
    expect(screen.getByText('error')).toBeInTheDocument();
    expect(screen.getByText('unavailable')).toBeInTheDocument();
    expect(screen.queryByText('empty')).not.toBeInTheDocument();
  });
});
