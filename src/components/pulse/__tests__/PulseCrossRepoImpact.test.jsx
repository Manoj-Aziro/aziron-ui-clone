import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import PulseCrossRepoImpact from '../PulseCrossRepoImpact';
import crossRepo from '@/pages/Pulse/__tests__/fixtures/crossRepoReview.json';
import pr686 from '@/pages/Pulse/__tests__/fixtures/pr686Review.json';

describe('PulseCrossRepoImpact', () => {
  // ── (b) real 3-lane graph derived from findings.cross_repo ──
  it('renders the multi-lane graph with consumer repos + downstream call-site count from data', () => {
    const { container } = render(<PulseCrossRepoImpact output={crossRepo} sessionActive={false} />);

    // header + Pulse-only chip
    expect(screen.getByText('Cross-repo blast radius')).toBeInTheDocument();
    expect(screen.getByText('Pulse only')).toBeInTheDocument();

    // per-repo tab strip: All repos + one tab per real consumer_repo (short name)
    expect(screen.getByRole('button', { name: 'All repos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'aziron-server' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'aziron-mcp' })).toBeInTheDocument();

    // readout rail: repos = 1 + 2 impacts = 3 (big number)
    const repoBig = container.querySelector('.text-\\[40px\\]');
    expect(repoBig).toBeTruthy();
    expect(repoBig.textContent).toBe('3');
    // call-sites = sum of calling_files = 2 + 1 = 3 downstream rows
    const railList = container.querySelectorAll('ul li');
    expect(railList.length).toBe(3);

    // the multi-lane impact svg exists (wide viewBox, not a 24x24 lucide icon)
    const graphSvg = Array.from(container.querySelectorAll('svg')).find(
      (s) => s.getAttribute('viewBox') !== '0 0 24 24'
    );
    expect(graphSvg).toBeTruthy();

    // seed symbol from changed_symbols is drawn in the source lane
    expect(within(graphSvg).getByText('generateProjectCode')).toBeInTheDocument();
  });

  it('click-to-trace on the seed symbol updates the readout and Reset clears it', () => {
    const { container } = render(<PulseCrossRepoImpact output={crossRepo} sessionActive={false} />);
    const graphSvg = Array.from(container.querySelectorAll('svg')).find(
      (s) => s.getAttribute('viewBox') !== '0 0 24 24'
    );
    const seed = within(graphSvg).getByText('generateProjectCode');

    expect(screen.queryByText(/Blast radius traced/i)).not.toBeInTheDocument();
    fireEvent.click(seed.closest('g'));
    expect(screen.getByText(/Blast radius traced/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reset trace/i }));
    expect(screen.queryByText(/Blast radius traced/i)).not.toBeInTheDocument();
  });

  // ── (c) honest single-repo degrade for a payload without cross_repo consumers ──
  it('degrades to the honest single-repo view with NO synthetic repo strings (pr686)', () => {
    const { container } = render(<PulseCrossRepoImpact output={pr686} sessionActive={false} />);

    // honest single-repo radius renders; no lane tabs, no consumer repos
    expect(
      screen.getByRole('img', { name: /single-repo blast radius graph/i })
    ).toBeInTheDocument();
    expect(screen.getByText('Blast radius')).toBeInTheDocument();
    expect(screen.getByText(/in-repo impact graph/i)).toBeInTheDocument();
    expect(screen.getByText(/Single-repo change/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'All repos' })).not.toBeInTheDocument();

    const graphSvg = screen.getByRole('img', { name: /single-repo blast radius graph/i });
    expect(graphSvg.getAttribute('viewBox')).toBe('0 0 760 440');
    expect(within(graphSvg).getByText('AZ')).toBeInTheDocument();
    expect(within(graphSvg).getByText('projectCode.js')).toBeInTheDocument();

    // FABRICATION BLOCKLIST: synthetic consumer repos never appear
    const dom = container.textContent || '';
    for (const banned of [
      'aziron-server',
      'aziron-mcp',
      'ProjectsHandler',
      'downstream call-sites',
    ]) {
      expect(dom).not.toContain(banned);
    }
  });

  it('keeps a visible selected treatment on the focused single-repo node', () => {
    render(<PulseCrossRepoImpact output={pr686} sessionActive={false} />);

    const graphSvg = screen.getByRole('img', { name: /single-repo blast radius graph/i });
    const firstNode = within(graphSvg).getByText('projectCode.js').closest('g');
    const nextNode = within(graphSvg).getByText('Projects.jsx').closest('g');

    expect(firstNode).toHaveAttribute('data-selected', 'true');
    expect(firstNode.querySelector('circle[stroke-width="3.5"]')).toBeTruthy();

    fireEvent.focus(nextNode);

    expect(firstNode).not.toHaveAttribute('data-selected');
    expect(nextNode).toHaveAttribute('data-selected', 'true');
    expect(nextNode.querySelector('circle[stroke-width="3.5"]')).toBeTruthy();
  });

  it('also degrades to single-repo when cross_repo_impacts is an empty array', () => {
    const emptyImpacts = {
      ...pr686,
      findings: {
        ...pr686.findings,
        cross_repo: {
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          index_status: 'indexed',
          max_depth: 3,
          changed_symbols: [
            {
              name: 'generateProjectCode',
              file: 'src/pages/invoice/shared/projectCode.js',
              kind: 'function',
            },
          ],
          served_routes: [],
          cross_repo_impacts: [],
          unlinked_dependencies: [],
        },
      },
    };
    const { container } = render(
      <PulseCrossRepoImpact output={emptyImpacts} sessionActive={false} />
    );
    expect(
      screen.getByRole('img', { name: /single-repo blast radius graph/i })
    ).toBeInTheDocument();
    expect(screen.getByText('Blast radius')).toBeInTheDocument();
    expect(screen.getByText('Pulse only')).toBeInTheDocument();
    expect(screen.getByText(/Single-repo change/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'All repos' })).not.toBeInTheDocument();
    const graphSvg = screen.getByRole('img', { name: /single-repo blast radius graph/i });
    expect(graphSvg.getAttribute('viewBox')).toBe('0 0 760 440');
    expect(within(graphSvg).getByText('generateProjectCode')).toBeInTheDocument();
    expect(container.textContent || '').not.toContain('downstream call-sites');
  });

  it('renders an explicit correlated PR-set graph when shared-trace related PRs are present', () => {
    const correlated = {
      ...pr686,
      findings: {
        ...pr686.findings,
        cross_repo: {
          repo_full_name: 'MsysTechnologiesllc/aziron-canvas',
          index_status: 'correlated_pr_set',
          max_depth: 0,
          changed_symbols: [],
          served_routes: [],
          cross_repo_impacts: [],
          unlinked_dependencies: [],
          correlation: {
            kind: 'shared_trace',
            trace_id: 'pulse-multi-repo-review-demo-20260622',
            source: 'github_open_prs',
          },
          related_prs: [
            {
              repo_full_name: 'MsysTechnologiesllc/aziron-canvas',
              pr_number: 1,
              title: '[codex] Add multi-repo review demo manifest',
              current: true,
            },
            {
              repo_full_name: 'MsysTechnologiesllc/Aziron',
              pr_number: 375,
              title: '[codex] Add multi-repo review demo manifest',
            },
            {
              repo_full_name: 'MsysTechnologiesllc/aziron-ui',
              pr_number: 694,
              title: '[codex] Add multi-repo review demo manifest',
            },
            {
              repo_full_name: 'MsysTechnologiesllc/aziron-pulse',
              pr_number: 14,
              title: '[codex] Add multi-repo review demo manifest',
            },
          ],
        },
      },
    };

    const { container } = render(
      <PulseCrossRepoImpact output={correlated} sessionActive={false} />
    );

    expect(screen.getByText('Cross-repo blast radius')).toBeInTheDocument();
    expect(screen.getByText('PR set')).toBeInTheDocument();
    expect(screen.getByText(/pulse-multi-repo-review-demo-20260622/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All repos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aziron' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'aziron-ui' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'aziron-pulse' })).toBeInTheDocument();
    expect(screen.getByText('Related pull requests')).toBeInTheDocument();
    expect(screen.queryByText(/Single-repo change/i)).not.toBeInTheDocument();

    const repoBig = container.querySelector('.text-\\[40px\\]');
    expect(repoBig).toBeTruthy();
    expect(repoBig.textContent).toBe('4');
    expect(screen.getAllByText('PR #375').length).toBeGreaterThan(0);
    expect(screen.getAllByText('PR #694').length).toBeGreaterThan(0);
    expect(screen.getAllByText('PR #14').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('[data-testid="cross-repo-flow-edge"] animate')).toHaveLength(
      3
    );
  });

  it('wraps and truncates long PR-set node titles inside SVG nodes', () => {
    const correlated = {
      ...pr686,
      findings: {
        ...pr686.findings,
        cross_repo: {
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          index_status: 'correlated_pr_set',
          max_depth: 0,
          changed_symbols: [],
          served_routes: [],
          cross_repo_impacts: [],
          unlinked_dependencies: [],
          related_prs: [
            {
              repo_full_name: 'MsysTechnologiesllc/aziron-ui',
              pr_number: 694,
              title: '[codex] Add multi-repo review demo manifest with a very long UI title',
              current: true,
            },
            {
              repo_full_name: 'MsysTechnologiesllc/Aziron',
              pr_number: 375,
              title: '[codex] Add multi-repo review demo manifest with a very long API title',
            },
          ],
        },
      },
    };

    const { container } = render(
      <PulseCrossRepoImpact output={correlated} sessionActive={false} />
    );
    const graphSvg = Array.from(container.querySelectorAll('svg')).find(
      (s) => s.getAttribute('viewBox') !== '0 0 24 24'
    );
    expect(graphSvg).toBeTruthy();

    const subtitleRows = Array.from(graphSvg.querySelectorAll('text tspan')).map(
      (node) => node.textContent || ''
    );
    expect(subtitleRows.length).toBeGreaterThan(0);
    expect(subtitleRows.every((row) => row.length <= 31)).toBe(true);
    expect(subtitleRows.join(' ')).not.toContain('click to trace');
  });

  it('renders provider API contract impacts for UI REST calls to Aziron backend routes', () => {
    const apiContract = {
      ...pr686,
      findings: {
        ...pr686.findings,
        cross_repo: {
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          index_status: 'file_dependency_graph_changed_symbol_identity',
          max_depth: 2,
          changed_symbols: [
            {
              name: 'loadPulseSession',
              file: 'src/services/pulseApiService.js',
              kind: 'function',
            },
          ],
          served_routes: [],
          cross_repo_impacts: [],
          api_contract_impacts: [
            {
              provider_repo: 'MsysTechnologiesllc/Aziron',
              service_name: 'aziron-server',
              dependency_type: 'rest-http',
              via_routes: ['GET /api/v1/pulse/sessions/{id}'],
              calling_files: ['src/services/pulseApiService.js'],
              handler_files: ['internal/handlers/pulse_sessions.go'],
              risk_level: 'high',
              confidence: 'high',
              linked: true,
              indexed: true,
            },
          ],
          unlinked_dependencies: [],
        },
      },
    };

    const { container } = render(
      <PulseCrossRepoImpact output={apiContract} sessionActive={false} />
    );

    expect(screen.getByText('Cross-repo blast radius')).toBeInTheDocument();
    expect(screen.getByText(/API contract graph/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aziron' })).toBeInTheDocument();
    expect(screen.getByText('Provider API contracts')).toBeInTheDocument();
    expect(screen.queryByText(/Single-repo change/i)).not.toBeInTheDocument();

    const graphSvg = Array.from(container.querySelectorAll('svg')).find(
      (s) => s.getAttribute('viewBox') !== '0 0 24 24'
    );
    expect(graphSvg).toBeTruthy();
    expect(graphSvg.textContent).toContain('loadPulseSession');
    expect(graphSvg.textContent).toContain('GET /api/v1/pulse/sessions');
    expect(container.textContent).toContain('src/services/pulseApiService.js');
  });

  it('shows unavailable instead of claiming single-repo when the cross-repo step failed', () => {
    render(
      <PulseCrossRepoImpact
        output={pr686}
        sessionActive={false}
        events={[
          {
            event_type: 'cross_repo_impact.failed',
            title: 'Cross-repo blast radius unavailable',
            message: 'failed to list code symbols: context deadline exceeded',
          },
        ]}
      />
    );

    expect(screen.getByText('Cross-repo blast radius unavailable')).toBeInTheDocument();
    expect(screen.getByText(/context deadline exceeded/i)).toBeInTheDocument();
    expect(screen.getByText(/Single-repo change/i)).toBeInTheDocument();
  });

  // ── running state ──
  it('stays hidden while running with no output', () => {
    const { container } = render(<PulseCrossRepoImpact output={null} sessionActive />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('button', { name: 'All repos' })).not.toBeInTheDocument();
  });

  it('renders the animated PR-set graph while running once correlation event metadata arrives', () => {
    const { container } = render(
      <PulseCrossRepoImpact
        output={null}
        sessionActive
        events={[
          {
            event_type: 'cross_repo_impact.correlated',
            status: 'success',
            title: 'Multi-repo PR set detected',
            message: '4 open PR(s) share trace pulse-multi-repo-review-demo-20260622',
            metadata: {
              trace_id: 'pulse-multi-repo-review-demo-20260622',
              source: 'explicit_pr_reference+github_open_prs',
              related_prs: [
                {
                  repo_full_name: 'MsysTechnologiesllc/aziron-ui',
                  pr_number: 694,
                  title: '[codex] Add multi-repo review demo manifest',
                  current: true,
                },
                {
                  repo_full_name: 'MsysTechnologiesllc/Aziron',
                  pr_number: 375,
                  title: '[codex] Add multi-repo review demo manifest',
                },
                {
                  repo_full_name: 'MsysTechnologiesllc/aziron-canvas',
                  pr_number: 1,
                  title: '[codex] Add multi-repo review demo manifest',
                },
                {
                  repo_full_name: 'MsysTechnologiesllc/aziron-pulse',
                  pr_number: 14,
                  title: '[codex] Add multi-repo review demo manifest',
                },
              ],
            },
          },
        ]}
      />
    );

    expect(screen.getByText('Cross-repo blast radius')).toBeInTheDocument();
    expect(screen.getByText('PR set')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'aziron-pulse' })).toBeInTheDocument();
    expect(container.querySelectorAll('[data-testid="cross-repo-flow-edge"] animate')).toHaveLength(
      3
    );
  });
});
